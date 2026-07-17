#!/usr/bin/env python3
"""Minimal controller-owned HTTP(S) proxy with fail-closed destination policy."""

import argparse
import datetime
import ipaddress
import json
import select
import socket
import socketserver
import threading
import time
import urllib.parse


ALLOWED_METHODS = {
    "CONNECT",
    "DELETE",
    "GET",
    "HEAD",
    "OPTIONS",
    "PATCH",
    "POST",
    "PUT",
}
MAX_HEADER_BYTES = 65536
HEADER_TIMEOUT_SECONDS = 15
IDLE_TIMEOUT_SECONDS = 120


class PolicyDenied(Exception):
    def __init__(self, reason, resolved_ips=None):
        super().__init__(reason)
        self.reason = reason
        self.resolved_ips = resolved_ips or []


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")


def allowed_ip(value):
    address = ipaddress.ip_address(value)
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    return address.is_global and not (
        address.is_unspecified
        or address.is_loopback
        or address.is_private
        or address.is_link_local
        or address.is_multicast
        or address.is_reserved
    )


def normalize_host(value):
    host = value.strip().lower().rstrip(".")
    if not host or any(character.isspace() or ord(character) < 33 for character in host):
        raise PolicyDenied("invalid_host")
    if "@" in host or "/" in host or "?" in host or "#" in host:
        raise PolicyDenied("invalid_host")
    return host


def parse_authority(value):
    authority = value.strip()
    if not authority or "@" in authority or "/" in authority or "?" in authority or "#" in authority:
        raise PolicyDenied("invalid_authority")
    if authority.startswith("["):
        close = authority.find("]")
        if close < 0 or close + 1 >= len(authority) or authority[close + 1] != ":":
            raise PolicyDenied("invalid_authority")
        host = authority[1:close]
        port_text = authority[close + 2:]
    else:
        if authority.count(":") != 1:
            raise PolicyDenied("invalid_authority")
        host, port_text = authority.rsplit(":", 1)
    try:
        port = int(port_text)
    except ValueError as error:
        raise PolicyDenied("invalid_port") from error
    if port < 1 or port > 65535:
        raise PolicyDenied("invalid_port")
    return normalize_host(host), port


def parse_http_target(value):
    parsed = urllib.parse.urlsplit(value)
    if parsed.scheme.lower() != "http" or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
        raise PolicyDenied("invalid_http_target")
    try:
        port = parsed.port or 80
    except ValueError as error:
        raise PolicyDenied("invalid_port") from error
    host = normalize_host(parsed.hostname)
    path = parsed.path or "/"
    if parsed.query:
        path = f"{path}?{parsed.query}"
    return host, port, path


def resolve_public(host, port):
    try:
        answers = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as error:
        raise PolicyDenied("dns_error") from error
    unique = {}
    for family, socktype, protocol, _, sockaddr in answers:
        ip = sockaddr[0]
        unique[(family, ip)] = (family, socktype, protocol, sockaddr)
    ordered = sorted(unique.values(), key=lambda item: (item[0] != socket.AF_INET, item[3][0]))
    resolved_ips = [item[3][0] for item in ordered]
    if not ordered or any(not allowed_ip(ip) for ip in resolved_ips):
        raise PolicyDenied("non_global_destination", resolved_ips)
    return ordered, resolved_ips


def connect_resolved(answers):
    last_error = None
    for family, socktype, protocol, sockaddr in answers:
        upstream = socket.socket(family, socktype, protocol)
        upstream.settimeout(15)
        try:
            upstream.connect(sockaddr)
            upstream.settimeout(None)
            return upstream
        except OSError as error:
            last_error = error
            upstream.close()
    raise last_error or OSError("no resolved address connected")


def read_request(client):
    client.settimeout(HEADER_TIMEOUT_SECONDS)
    data = bytearray()
    while b"\r\n\r\n" not in data:
        chunk = client.recv(8192)
        if not chunk:
            raise PolicyDenied("empty_request")
        data.extend(chunk)
        if len(data) > MAX_HEADER_BYTES:
            raise PolicyDenied("headers_too_large")
    header_bytes, body = bytes(data).split(b"\r\n\r\n", 1)
    lines = header_bytes.decode("iso-8859-1").split("\r\n")
    request = lines[0].split(" ")
    if len(request) != 3 or not request[2].startswith("HTTP/"):
        raise PolicyDenied("invalid_request_line")
    method = request[0].upper()
    if method not in ALLOWED_METHODS:
        raise PolicyDenied("method_denied")
    headers = []
    for line in lines[1:]:
        if ":" not in line:
            raise PolicyDenied("invalid_header")
        name, value = line.split(":", 1)
        headers.append((name.strip(), value.lstrip()))
    return method, request[1], request[2], headers, body


def origin_request(method, path, version, headers, host, port):
    excluded = {"connection", "proxy-authorization", "proxy-connection"}
    forwarded = [(name, value) for name, value in headers if name.lower() not in excluded | {"host"}]
    host_header = host if port == 80 else f"{host}:{port}"
    lines = [f"{method} {path} {version}", f"Host: {host_header}"]
    lines.extend(f"{name}: {value}" for name, value in forwarded)
    lines.append("Connection: close")
    return ("\r\n".join(lines) + "\r\n\r\n").encode("iso-8859-1")


def relay(client, upstream):
    client.settimeout(None)
    upstream.settimeout(None)
    candidate_to_upstream = 0
    upstream_to_candidate = 0
    last_activity = time.monotonic()
    while time.monotonic() - last_activity < IDLE_TIMEOUT_SECONDS:
        readable, _, _ = select.select([client, upstream], [], [], 1)
        if not readable:
            continue
        for source in readable:
            target = upstream if source is client else client
            try:
                chunk = source.recv(65536)
            except OSError:
                return candidate_to_upstream, upstream_to_candidate
            if not chunk:
                return candidate_to_upstream, upstream_to_candidate
            try:
                target.sendall(chunk)
            except OSError:
                return candidate_to_upstream, upstream_to_candidate
            if source is client:
                candidate_to_upstream += len(chunk)
            else:
                upstream_to_candidate += len(chunk)
            last_activity = time.monotonic()
    return candidate_to_upstream, upstream_to_candidate


class ProxyServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, address):
        super().__init__(address, ProxyHandler)
        self.sequence = 0
        self.sequence_lock = threading.Lock()

    def next_request_id(self):
        with self.sequence_lock:
            self.sequence += 1
            return f"request-{self.sequence:04d}"


class ProxyHandler(socketserver.BaseRequestHandler):
    def handle(self):
        request_id = self.server.next_request_id()
        started_at = utc_now()
        method = "UNKNOWN"
        host = ""
        port = 0
        resolved_ips = []
        decision = "denied"
        reason = "request_error"
        candidate_to_upstream = 0
        upstream_to_candidate = 0
        upstream = None
        try:
            method, target, version, headers, body = read_request(self.request)
            if method == "CONNECT":
                host, port = parse_authority(target)
                if port != 443:
                    raise PolicyDenied("port_denied")
                answers, resolved_ips = resolve_public(host, port)
                upstream = connect_resolved(answers)
                self.request.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                candidate_to_upstream, upstream_to_candidate = relay(self.request, upstream)
            else:
                host, port, path = parse_http_target(target)
                if port != 80:
                    raise PolicyDenied("port_denied")
                answers, resolved_ips = resolve_public(host, port)
                upstream = connect_resolved(answers)
                initial = origin_request(method, path, version, headers, host, port) + body
                upstream.sendall(initial)
                candidate_to_upstream = len(initial)
                relayed_up, upstream_to_candidate = relay(self.request, upstream)
                candidate_to_upstream += relayed_up
            decision = "allowed"
            reason = "policy_allowed"
        except PolicyDenied as error:
            reason = error.reason
            resolved_ips = error.resolved_ips
            try:
                self.request.sendall(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            except OSError:
                pass
        except OSError:
            decision = "error"
            reason = "upstream_error"
            try:
                self.request.sendall(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            except OSError:
                pass
        finally:
            if upstream is not None:
                upstream.close()
            record = {
                "schema_version": 1,
                "request_id": request_id,
                "started_at": started_at,
                "finished_at": utc_now(),
                "client_ip": self.client_address[0],
                "method": method,
                "host": host,
                "port": port,
                "resolved_ips": resolved_ips,
                "decision": decision,
                "reason": reason,
                "candidate_to_upstream_bytes": candidate_to_upstream,
                "upstream_to_candidate_bytes": upstream_to_candidate,
            }
            print(json.dumps(record, sort_keys=True, separators=(",", ":")), flush=True)


def self_test():
    public = ["8.8.8.8", "2606:4700:4700::1111"]
    denied = [
        "0.0.0.0",
        "127.0.0.1",
        "10.0.0.1",
        "169.254.169.254",
        "224.0.0.1",
        "240.0.0.1",
        "::",
        "::1",
        "::ffff:127.0.0.1",
    ]
    invalid = ["", "example.com", "user@example.com:443", "example.com:0", "2001:db8::1:443", "[::1"]
    if not all(allowed_ip(value) for value in public):
        raise SystemExit("public address self-test failed")
    if any(allowed_ip(value) for value in denied):
        raise SystemExit("denied address self-test failed")
    rejected = 0
    for value in invalid:
        try:
            parse_authority(value)
        except PolicyDenied:
            rejected += 1
    if rejected != len(invalid):
        raise SystemExit("authority parser self-test failed")
    print(json.dumps({
        "status": "pass",
        "public_addresses_allowed": len(public),
        "denied_addresses": len(denied),
        "invalid_authorities": rejected,
    }, sort_keys=True, separators=(",", ":")))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=3128)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return
    with ProxyServer((args.host, args.port)) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
