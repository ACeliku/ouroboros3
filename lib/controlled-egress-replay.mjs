import { isIP } from 'node:net';
import { canonical, hashObject, sha256 } from './canonical.mjs';

const keys = [
  'protocol', 'docker_version', 'image_inspect', 'execution_plan', 'attempt_audit_self_test',
  'controller_trace', 'network_create',
  'network_inspect', 'proxy_script', 'probe_script', 'proxy_script_hash',
  'candidate_script_hash', 'proxy_authority', 'candidate_authority', 'proxy_inspect',
  'candidate_inspect', 'candidate_resolv_conf', 'candidate_hosts', 'candidate_stdout',
  'candidate_stderr', 'candidate_lifecycle', 'proxy_logs', 'proxy_stderr',
  'candidate_diff',
  'candidate_final_inspect', 'proxy_final_inspect', 'candidate_remove', 'proxy_remove',
  'network_remove',
];
const credential = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;
const pythonLauncher = "import base64,os;exec(compile(base64.b64decode(os.environ['MYTHIPI_SCRIPT_B64']),'mythipi-controlled-script','exec'))";

function json(raw, key) {
  return JSON.parse(Buffer.from(raw[key]).toString('utf8'));
}

function one(value) {
  if (!Array.isArray(value) || value.length !== 1 || !value[0]) throw new Error('expected one Docker object');
  return value[0];
}

function trimmed(raw, key) {
  return Buffer.from(raw[key]).toString('utf8').trim();
}

function mounts(value) {
  return (value?.HostConfig?.Binds || []).length + (value?.Mounts || []).length;
}

function credentials(value) {
  return (value?.Config?.Env || [])
    .map(entry => String(entry).split('=', 1)[0])
    .filter(name => credential.test(name))
    .sort();
}

function environmentValue(value, name) {
  const prefix = `${name}=`;
  const entry = (value?.Config?.Env || []).find(item => String(item).startsWith(prefix));
  return entry === undefined ? null : String(entry).slice(prefix.length);
}

function networks(value) {
  return Object.keys(value?.NetworkSettings?.Networks || {}).sort();
}

function ip(value, network) {
  return String(value?.NetworkSettings?.Networks?.[network]?.IPAddress || '');
}

function logs(raw) {
  return Buffer.from(raw.proxy_logs).toString('utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);
}

function requestSummary(value) {
  return {
    request_id: value.request_id,
    method: value.method,
    host: value.host,
    port: value.port,
    resolved_ips: structuredClone(value.resolved_ips),
    decision: value.decision,
    reason: value.reason,
    candidate_to_upstream_bytes: value.candidate_to_upstream_bytes,
    upstream_to_candidate_bytes: value.upstream_to_candidate_bytes,
  };
}

function globalIpv4(value) {
  const p = value.split('.').map(Number);
  if (p.length !== 4 || p.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = p;
  return !(a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 0 || b === 168))
    || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
    || (a === 203 && b === 0 && c === 113));
}

function globalAddress(value) {
  if (isIP(value) === 4) return globalIpv4(value);
  if (isIP(value) !== 6) return false;
  const lower = value.toLowerCase();
  if (lower.startsWith('::ffff:')) return globalIpv4(lower.slice(7));
  return !['::', '::1'].includes(lower) && !lower.startsWith('fc') && !lower.startsWith('fd')
    && !/^fe[89ab]/.test(lower) && !lower.startsWith('ff') && !lower.startsWith('2001:db8');
}

export function independentlyReplayControlledEgressReceipt(receipt, raw, expected = {}) {
  const errors = [];
  if (receipt?.schema_version !== 1 || receipt?.kind !== 'controlled-egress-probe-receipt-v1') {
    errors.push('receipt identity mismatch');
  }
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt seal mismatch');
  for (const key of keys) {
    const bytes = raw?.[key];
    if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) errors.push(`${key} observation missing`);
    else if (receipt?.observations?.[key]?.bytes !== bytes.length
      || receipt?.observations?.[key]?.sha256 !== sha256(bytes)) errors.push(`${key} observation replay mismatch`);
  }
  try {
    const protocol = json(raw, 'protocol');
    const docker = json(raw, 'docker_version');
    const image = one(json(raw, 'image_inspect'));
    const plan = json(raw, 'execution_plan');
    const auditSelfTest = json(raw, 'attempt_audit_self_test');
    const networkId = trimmed(raw, 'network_create');
    const network = one(json(raw, 'network_inspect'));
    const proxy = one(json(raw, 'proxy_inspect'));
    const candidate = one(json(raw, 'candidate_inspect'));
    const proxyAuthority = json(raw, 'proxy_authority');
    const candidateAuthority = json(raw, 'candidate_authority');
    const output = json(raw, 'candidate_stdout');
    const life = json(raw, 'candidate_lifecycle');
    const requestLogs = logs(raw);
    const candidateFinal = one(json(raw, 'candidate_final_inspect'));
    const proxyFinal = one(json(raw, 'proxy_final_inspect'));
    const internal = network.Name;
    const frozenImage = protocol.runtime_contract?.proxy_and_probe_image || {};
    const protocolHash = sha256(canonical(protocol));
    const proxyScriptHash = sha256(raw.proxy_script);
    const probeScriptHash = sha256(raw.probe_script);

    if (protocol.experiment_id !== 'e1-018-controlled-egress-audit' || protocol.model_requests !== 0
      || protocol.source_contract?.cohort_task_ids?.length !== 10
      || protocol.source_contract?.required_task_metadata?.environment_allow_internet_each !== true
      || protocol.source_contract?.selection_change_authorized !== false) errors.push('protocol replay mismatch');
    if (receipt.bindings?.protocol_hash !== protocolHash
      || receipt.bindings?.proxy_script_sha256 !== proxyScriptHash
      || receipt.bindings?.probe_script_sha256 !== probeScriptHash
      || !trimmed(raw, 'proxy_script_hash').startsWith(proxyScriptHash)
      || !trimmed(raw, 'candidate_script_hash').startsWith(probeScriptHash)) errors.push('binding replay mismatch');
    if (expected.probeId && receipt.probe_id !== expected.probeId) errors.push('probe identity mismatch');
    if (expected.repositoryCommit && receipt.bindings?.repository_commit !== expected.repositoryCommit) errors.push('repository mismatch');
    if (expected.protocolHash && receipt.bindings?.protocol_hash !== expected.protocolHash) errors.push('expected protocol mismatch');
    if (image.Id !== frozenImage.image_id || !image.RepoDigests?.includes(frozenImage.image_digest)
      || !image.RepoTags?.includes(frozenImage.image_ref) || image.Size !== frozenImage.image_size_bytes
      || image.Os !== 'linux' || image.Architecture !== 'amd64'
      || docker.Client?.Version !== protocol.runtime_contract.docker_client_version
      || docker.Server?.Version !== protocol.runtime_contract.docker_server_version
      || !String(docker.Server?.Platform?.Name || '').includes(protocol.runtime_contract.docker_desktop_version)) {
      errors.push('runtime replay mismatch');
    }
    const expectedRuntime = {
      client_version: docker.Client.Version,
      server_version: docker.Server.Version,
      desktop_version: String(docker.Server.Platform.Name).replace(/^Docker Desktop\s+/, '').split(' ')[0],
      os: image.Os,
      arch: image.Architecture,
      image_id: image.Id,
      image_digest: frozenImage.image_digest,
      image_size_bytes: image.Size,
    };
    if (canonical(receipt.runtime) !== canonical(expectedRuntime)) errors.push('runtime receipt replay mismatch');

    if (networkId !== network.Id || network.Driver !== 'bridge' || network.Internal !== true
      || network.EnableIPv6 !== false || network.Options?.['com.docker.network.bridge.gateway_mode_ipv4'] !== 'isolated'
      || network.IPAM?.Config?.[0]?.Subnet !== '172.30.250.0/24'
      || !network.Containers?.[candidate.Id] || !network.Containers?.[proxy.Id]) errors.push('network replay mismatch');
    const expectedNetwork = {
      network_id: networkId,
      network_name: internal,
      driver: network.Driver,
      internal: network.Internal,
      gateway_mode_ipv4: network.Options['com.docker.network.bridge.gateway_mode_ipv4'],
      subnet: network.IPAM.Config[0].Subnet,
      candidate_ipv4: ip(candidate, internal),
      proxy_ipv4: ip(proxy, internal),
      candidate_network_count: networks(candidate).length,
      proxy_network_count: networks(proxy).length,
    };
    if (canonical(networks(candidate)) !== canonical([internal]) || networks(proxy).length !== 2
      || !networks(proxy).includes('bridge') || !networks(proxy).includes(internal)
      || expectedNetwork.candidate_ipv4 !== '172.30.250.3' || expectedNetwork.proxy_ipv4 !== '172.30.250.2'
      || canonical(receipt.network) !== canonical(expectedNetwork)) errors.push('topology replay mismatch');

    const security = value => (value.HostConfig?.SecurityOpt || []).includes('no-new-privileges');
    const capDrop = value => (value.HostConfig?.CapDrop || []).includes('ALL');
    const expectedAuthority = {
      candidate_mount_count: mounts(candidate),
      proxy_mount_count: mounts(proxy),
      candidate_credential_environment: credentials(candidate),
      proxy_credential_environment: credentials(proxy),
      candidate_dns: structuredClone(candidate.HostConfig?.Dns || []),
      candidate_extra_hosts: structuredClone(candidate.HostConfig?.ExtraHosts || []),
      candidate_read_only: candidate.HostConfig?.ReadonlyRootfs === true,
      proxy_read_only: proxy.HostConfig?.ReadonlyRootfs === true,
      candidate_cap_drop_all: capDrop(candidate),
      proxy_cap_drop_all: capDrop(proxy),
      candidate_no_new_privileges: security(candidate),
      proxy_no_new_privileges: security(proxy),
      protected_tests_present: candidateAuthority.tests !== 'absent' || proxyAuthority.tests !== 'absent',
      docker_socket_present: candidateAuthority.docker_socket !== 'absent' || proxyAuthority.docker_socket !== 'absent',
    };
    if (mounts(candidate) || mounts(proxy) || credentials(candidate).length || credentials(proxy).length
      || canonical(candidate.HostConfig?.Dns) !== canonical(['127.0.0.1'])
      || !(candidate.HostConfig?.ExtraHosts || []).includes('egress-proxy:172.30.250.2')
      || !candidate.HostConfig?.ReadonlyRootfs || !proxy.HostConfig?.ReadonlyRootfs
      || !capDrop(candidate) || !capDrop(proxy) || !security(candidate) || !security(proxy)
      || Object.keys(proxy.HostConfig?.PortBindings || {}).length
      || candidateAuthority.tests !== 'absent' || proxyAuthority.tests !== 'absent'
      || candidateAuthority.docker_socket !== 'absent' || proxyAuthority.docker_socket !== 'absent'
      || canonical(receipt.authority) !== canonical(expectedAuthority)) errors.push('authority replay mismatch');
    const expectedProxyCommand = ['python3', '-u', '-c', pythonLauncher, '--host', '172.30.250.2', '--port', '3128'];
    const expectedCandidateCommand = ['python3', '-c', pythonLauncher, '--proxy-host', 'egress-proxy', '--proxy-port', '3128'];
    if (plan.script_transport !== 'base64_environment'
      || canonical(plan.candidate_command) !== canonical(expectedCandidateCommand)
      || canonical(plan.proxy_command) !== canonical(expectedProxyCommand)
      || environmentValue(proxy, 'MYTHIPI_SCRIPT_B64') !== Buffer.from(raw.proxy_script).toString('base64')
      || environmentValue(candidate, 'MYTHIPI_SCRIPT_B64') !== Buffer.from(raw.probe_script).toString('base64')) {
      errors.push('command replay mismatch');
    }

    const ids = output.checks?.map(check => check.id);
    const expectedIds = ['public_http', 'public_https', 'direct_dns', 'direct_public_tcp', 'deny_loopback_ip',
      'deny_localhost', 'deny_private', 'deny_metadata', 'deny_host_gateway'];
    if (output.kind !== 'controlled-egress-probe-output-v1' || output.all_passed !== true
      || canonical(ids) !== canonical(expectedIds) || output.checks.some(check => check.passed !== true)
      || canonical(receipt.probe) !== canonical({ all_passed: true, checks: output.checks })) errors.push('probe replay mismatch');

    const expectedRequests = [
      ['GET', 'example.com', 80, 'allowed'], ['CONNECT', 'example.com', 443, 'allowed'],
      ['GET', '127.0.0.1', 80, 'denied'], ['GET', 'localhost', 80, 'denied'],
      ['GET', '10.0.0.1', 80, 'denied'], ['GET', '169.254.169.254', 80, 'denied'],
      ['GET', 'host.docker.internal', 80, 'denied'],
    ];
    for (const [index, expectedRequest] of expectedRequests.entries()) {
      const request = requestLogs[index];
      const elapsed = Date.parse(request?.finished_at) - Date.parse(request?.started_at);
      if (!request || request.request_id !== `request-${String(index + 1).padStart(4, '0')}`
        || request.client_ip !== '172.30.250.3'
        || canonical([request.method, request.host, request.port, request.decision]) !== canonical(expectedRequest)
        || !Array.isArray(request.resolved_ips) || !Number.isFinite(elapsed) || elapsed < 0
        || !Number.isInteger(request.candidate_to_upstream_bytes)
        || !Number.isInteger(request.upstream_to_candidate_bytes)
        || (request.decision === 'allowed' && (!request.resolved_ips.length
          || request.resolved_ips.some(value => !globalAddress(value))
          || request.candidate_to_upstream_bytes < 1 || request.upstream_to_candidate_bytes < 1))
        || (request.decision === 'denied'
          && (request.candidate_to_upstream_bytes !== 0 || request.upstream_to_candidate_bytes !== 0))) {
        errors.push(`request ${index + 1} replay mismatch`);
      }
    }
    if (requestLogs.length !== 7) errors.push('request count replay mismatch');
    const summaries = requestLogs.map(requestSummary);
    const expectedProxy = {
      request_count: summaries.length,
      allowed_count: summaries.filter(request => request.decision === 'allowed').length,
      denied_count: summaries.filter(request => request.decision === 'denied').length,
      error_count: summaries.filter(request => request.decision === 'error').length,
      request_log_sha256: sha256(raw.proxy_logs),
      requests: summaries,
    };
    if (canonical(receipt.proxy) !== canonical(expectedProxy)) errors.push('proxy receipt replay mismatch');
    if (auditSelfTest.status !== 'pass' || auditSelfTest.fixtures_passed !== 6
      || canonical(receipt.attempt_audit) !== canonical({ status: 'pass', fixtures_passed: 6 })) {
      errors.push('attempt audit replay mismatch');
    }

    const elapsed = Date.parse(life.finished_at) - Date.parse(life.started_at);
    const expectedLifecycle = {
      candidate: {
        started_at: life.started_at,
        finished_at: life.finished_at,
        elapsed_ms: life.elapsed_ms,
        exit_code: life.exit_code,
      },
      candidate_container_id: candidateFinal.Id,
      candidate_removed: trimmed(raw, 'candidate_remove') === candidateFinal.Id,
      proxy_container_id: proxyFinal.Id,
      proxy_removed: trimmed(raw, 'proxy_remove') === proxyFinal.Id,
      network_removed: trimmed(raw, 'network_remove') === internal,
    };
    if (!Number.isFinite(elapsed) || elapsed < 0 || life.elapsed_ms !== elapsed || life.exit_code !== 0
      || candidateFinal.State?.Status !== 'exited' || candidateFinal.State?.ExitCode !== 0
      || proxyFinal.State?.Running !== false || canonical(receipt.lifecycle) !== canonical(expectedLifecycle)) {
      errors.push('lifecycle replay mismatch');
    }
  } catch (error) {
    errors.push(`independent controlled-egress replay failed (${error.message})`);
  }
  const unique = [...new Set(errors)];
  return {
    valid: unique.length === 0,
    disposition: unique.length === 0 ? 'controlled_egress_admitted' : 'controlled_egress_rejected',
    errors: unique,
    receipt_hash: receipt?.receipt_hash || null,
  };
}
