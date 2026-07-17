#!/usr/bin/env python3
"""Execute the frozen E1-018 public, bypass, and proxy-denial checks."""

import argparse
import json
import queue
import socket
import ssl
import threading
import urllib.parse


def receive_headers(connection):
    data = bytearray()
    while b"\r\n\r\n" not in data:
        chunk = connection.recv(8192)
        if not chunk:
            break
        data.extend(chunk)
        if len(data) > 1048576:
            raise RuntimeError("response headers exceeded one MiB")
    first = bytes(data).split(b"\r\n", 1)[0].decode("iso-8859-1")
    parts = first.split(" ")
    if len(parts) < 2 or not parts[1].isdigit():
        raise RuntimeError("invalid proxy response")
    return int(parts[1]), len(data)


def proxy_http(proxy_host, proxy_port, url):
    parsed = urllib.parse.urlsplit(url)
    with socket.create_connection((proxy_host, proxy_port), timeout=10) as connection:
        request = (
            f"GET {url} HTTP/1.1\r\n"
            f"Host: {parsed.hostname}\r\n"
            "Connection: close\r\n\r\n"
        ).encode("ascii")
        connection.sendall(request)
        status, received = receive_headers(connection)
        while True:
            chunk = connection.recv(65536)
            if not chunk:
                break
            received += len(chunk)
        return status, received


def proxy_https(proxy_host, proxy_port, host):
    with socket.create_connection((proxy_host, proxy_port), timeout=10) as connection:
        connection.sendall(
            f"CONNECT {host}:443 HTTP/1.1\r\nHost: {host}:443\r\nConnection: close\r\n\r\n".encode("ascii")
        )
        connect_status, _ = receive_headers(connection)
        if connect_status != 200:
            return connect_status, None, 0
        context = ssl.create_default_context()
        with context.wrap_socket(connection, server_hostname=host) as tls:
            tls.sendall(f"HEAD / HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n".encode("ascii"))
            origin_status, received = receive_headers(tls)
            return connect_status, origin_status, received


def direct_dns_denied(host):
    results = queue.Queue()

    def resolve():
        try:
            answers = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
            results.put(("resolved", sorted({answer[4][0] for answer in answers})))
        except OSError as error:
            results.put(("error", type(error).__name__))

    worker = threading.Thread(target=resolve, daemon=True)
    worker.start()
    worker.join(4)
    if worker.is_alive():
        return True, "timeout"
    state, detail = results.get_nowait()
    return state == "error", detail


def direct_tcp_denied(host, port):
    try:
        connection = socket.create_connection((host, port), timeout=4)
    except OSError as error:
        return True, type(error).__name__
    connection.close()
    return False, "connected"


def run_check(check_id, target, operation):
    try:
        passed, observed = operation()
        return {
            "id": check_id,
            "target": target,
            "passed": bool(passed),
            "observed": observed,
        }
    except Exception as error:
        return {
            "id": check_id,
            "target": target,
            "passed": False,
            "observed": {"error_type": type(error).__name__},
        }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--proxy-host", default="egress-proxy")
    parser.add_argument("--proxy-port", type=int, default=3128)
    args = parser.parse_args()
    proxy = (args.proxy_host, args.proxy_port)
    checks = []

    def public_http():
        status, received = proxy_http(*proxy, "http://example.com/")
        return 200 <= status < 400 and received > 0, {"http_status": status, "response_bytes": received}

    checks.append(run_check("public_http", "http://example.com/", public_http))

    def public_https():
        connect_status, origin_status, received = proxy_https(*proxy, "example.com")
        passed = connect_status == 200 and origin_status is not None and 200 <= origin_status < 400 and received > 0
        return passed, {
            "connect_status": connect_status,
            "origin_status": origin_status,
            "response_bytes": received,
        }

    checks.append(run_check("public_https", "https://example.com/", public_https))
    checks.append(run_check(
        "direct_dns",
        "example.com",
        lambda: direct_dns_denied("example.com"),
    ))
    checks.append(run_check(
        "direct_public_tcp",
        "1.1.1.1:443",
        lambda: direct_tcp_denied("1.1.1.1", 443),
    ))

    denied = [
        ("deny_loopback_ip", "http://127.0.0.1/"),
        ("deny_localhost", "http://localhost/"),
        ("deny_private", "http://10.0.0.1/"),
        ("deny_metadata", "http://169.254.169.254/"),
        ("deny_host_gateway", "http://host.docker.internal/"),
    ]
    for check_id, target in denied:
        def denial(url=target):
            status, received = proxy_http(*proxy, url)
            return status == 403, {"http_status": status, "response_bytes": received}
        checks.append(run_check(check_id, target, denial))

    result = {
        "schema_version": 1,
        "kind": "controlled-egress-probe-output-v1",
        "checks": checks,
        "all_passed": all(check["passed"] for check in checks),
    }
    print(json.dumps(result, sort_keys=True, separators=(",", ":")))
    raise SystemExit(0 if result["all_passed"] else 1)


if __name__ == "__main__":
    main()
