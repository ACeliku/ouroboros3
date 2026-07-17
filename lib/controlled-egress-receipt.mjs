import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

export const CONTROLLED_EGRESS_ROOT = 'runtime/controlled-egress-probes';
export const CONTROLLED_EGRESS_PYTHON_LAUNCHER = "import base64,os;exec(compile(base64.b64decode(os.environ['MYTHIPI_SCRIPT_B64']),'mythipi-controlled-script','exec'))";
export const controlledEgressObservationKeys = [
  'protocol',
  'docker_version',
  'image_inspect',
  'execution_plan',
  'attempt_audit_self_test',
  'controller_trace',
  'network_create',
  'network_inspect',
  'proxy_script',
  'probe_script',
  'proxy_script_hash',
  'candidate_script_hash',
  'proxy_authority',
  'candidate_authority',
  'proxy_inspect',
  'candidate_inspect',
  'candidate_resolv_conf',
  'candidate_hosts',
  'candidate_stdout',
  'candidate_stderr',
  'candidate_lifecycle',
  'candidate_diff',
  'proxy_logs',
  'proxy_stderr',
  'candidate_final_inspect',
  'proxy_final_inspect',
  'candidate_remove',
  'proxy_remove',
  'network_remove',
];

const schema = JSON.parse(await readFile(new URL(
  '../contracts/controlled-egress-receipt.schema.json',
  import.meta.url,
), 'utf8'));
const credentialName = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;

function artifact(value) {
  const bytes = Buffer.from(value);
  return { bytes: bytes.length, sha256: sha256(bytes) };
}

function parseJson(bytes, label) {
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch (error) {
    throw new Error(`${label} is invalid JSON: ${error.message}`);
  }
}

function one(value, label) {
  if (!Array.isArray(value) || value.length !== 1 || !value[0] || typeof value[0] !== 'object') {
    throw new Error(`${label} must contain exactly one object`);
  }
  return value[0];
}

function text(bytes) {
  return Buffer.from(bytes).toString('utf8').trim();
}

function hashLine(bytes, label) {
  const value = text(bytes).split(/\s+/, 1)[0];
  if (!/^[a-f0-9]{64}$/.test(value)) throw new Error(`${label} is invalid`);
  return value;
}

function mounts(inspect) {
  return (inspect?.HostConfig?.Binds || []).length + (inspect?.Mounts || []).length;
}

function environmentNames(inspect) {
  return [...new Set((inspect?.Config?.Env || []).map(value => String(value).split('=', 1)[0]))].sort();
}

function environmentValue(inspect, name) {
  const prefix = `${name}=`;
  const entry = (inspect?.Config?.Env || []).find(value => String(value).startsWith(prefix));
  return entry === undefined ? null : String(entry).slice(prefix.length);
}

function credentials(inspect) {
  return environmentNames(inspect).filter(name => credentialName.test(name));
}

function networkIp(inspect, name) {
  return String(inspect?.NetworkSettings?.Networks?.[name]?.IPAddress || '');
}

function phase(value) {
  return {
    started_at: value.started_at,
    finished_at: value.finished_at,
    elapsed_ms: value.elapsed_ms,
    exit_code: value.exit_code,
  };
}

function parseLogs(bytes) {
  const lines = Buffer.from(bytes).toString('utf8').split(/\r?\n/).filter(Boolean);
  return lines.map((line, index) => parseJson(Buffer.from(line), `proxy log line ${index + 1}`));
}

function ipv4Global(value) {
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || (b === 168) || (b === 0 && c === 2))) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function globalIp(value) {
  const kind = isIP(value);
  if (kind === 4) return ipv4Global(value);
  if (kind !== 6) return false;
  const lower = value.toLowerCase();
  if (lower.startsWith('::ffff:')) return ipv4Global(lower.slice('::ffff:'.length));
  return lower !== '::' && lower !== '::1' && !lower.startsWith('fc') && !lower.startsWith('fd')
    && !/^fe[89ab]/.test(lower) && !lower.startsWith('ff') && !lower.startsWith('2001:db8');
}

function inspectNetworks(inspect) {
  return Object.keys(inspect?.NetworkSettings?.Networks || {}).sort();
}

function parsedRaw(raw) {
  return {
    protocol: parseJson(raw.protocol, 'protocol'),
    docker: parseJson(raw.docker_version, 'Docker version'),
    image: one(parseJson(raw.image_inspect, 'image inspect'), 'image inspect'),
    plan: parseJson(raw.execution_plan, 'execution plan'),
    auditSelfTest: parseJson(raw.attempt_audit_self_test, 'attempt audit self-test'),
    networkId: text(raw.network_create),
    network: one(parseJson(raw.network_inspect, 'network inspect'), 'network inspect'),
    proxyScriptHash: hashLine(raw.proxy_script_hash, 'proxy script hash'),
    probeScriptHash: hashLine(raw.candidate_script_hash, 'probe script hash'),
    proxyAuthority: parseJson(raw.proxy_authority, 'proxy authority'),
    candidateAuthority: parseJson(raw.candidate_authority, 'candidate authority'),
    proxyInspect: one(parseJson(raw.proxy_inspect, 'proxy inspect'), 'proxy inspect'),
    candidateInspect: one(parseJson(raw.candidate_inspect, 'candidate inspect'), 'candidate inspect'),
    candidateOutput: parseJson(raw.candidate_stdout, 'candidate output'),
    candidateLifecycle: parseJson(raw.candidate_lifecycle, 'candidate lifecycle'),
    proxyLogs: parseLogs(raw.proxy_logs),
    candidateFinal: one(parseJson(raw.candidate_final_inspect, 'candidate final inspect'), 'candidate final inspect'),
    proxyFinal: one(parseJson(raw.proxy_final_inspect, 'proxy final inspect'), 'proxy final inspect'),
    candidateRemove: text(raw.candidate_remove),
    proxyRemove: text(raw.proxy_remove),
    networkRemove: text(raw.network_remove),
  };
}

export function verifyControlledEgressProtocol(protocol) {
  const errors = [];
  if (protocol?.schema_version !== 1 || protocol?.experiment_id !== 'e1-018-controlled-egress-audit'
    || protocol?.classification !== 'EXPERIMENT' || protocol?.model_requests !== 0
    || protocol?.baseline_commit !== '1dde576e5da43c7be685810dd2f1475108a9a388') errors.push('protocol identity mismatch');
  const tasks = protocol?.source_contract?.cohort_task_ids;
  if (!Array.isArray(tasks) || tasks.length !== 10 || new Set(tasks).size !== 10
    || protocol?.source_contract?.required_task_metadata?.environment_allow_internet_each !== true
    || protocol?.source_contract?.selection_change_authorized !== false) errors.push('cohort source contract mismatch');
  if (protocol?.strategy_decision?.selected !== 'controller_owned_forward_proxy_on_isolated_internal_bridge') {
    errors.push('network strategy mismatch');
  }
  const runtime = protocol?.runtime_contract;
  const network = runtime?.candidate_network;
  if (runtime?.image_pull_or_build_allowed !== false || runtime?.donor_runner_allowed !== false
    || runtime?.candidate_mounts !== 'none' || runtime?.proxy_mounts !== 'none'
    || runtime?.candidate_credentials !== 'none' || runtime?.proxy_credentials !== 'none'
    || runtime?.protected_tests !== 'absent' || runtime?.candidate_docker_authority !== 'none'
    || network?.driver !== 'bridge' || network?.internal !== true
    || network?.gateway_mode_ipv4 !== 'isolated' || network?.ipv6 !== false
    || network?.subnet !== '172.30.250.0/24' || network?.proxy_ipv4 !== '172.30.250.2'
    || network?.candidate_ipv4 !== '172.30.250.3' || network?.candidate_network_count !== 1
    || network?.candidate_dns_server !== '127.0.0.1') errors.push('runtime authority mismatch');
  const image = runtime?.proxy_and_probe_image;
  if (!/^sha256:[a-f0-9]{64}$/.test(image?.image_id || '')
    || !/^.+@sha256:[a-f0-9]{64}$/.test(image?.image_digest || '')
    || !Number.isInteger(image?.image_size_bytes) || image.image_size_bytes < 1) errors.push('proxy image binding mismatch');
  if (canonical(protocol?.proxy_policy?.allowed_destination_ports) !== canonical([80, 443])
    || protocol?.proxy_policy?.userinfo_allowed !== false
    || protocol?.proxy_policy?.proxy_authorization_forwarded !== false
    || protocol?.proxy_policy?.request_or_response_bodies_logged !== false) errors.push('proxy policy mismatch');
  if (protocol?.probe_contract?.public_checks?.length !== 2
    || protocol?.probe_contract?.bypass_checks?.length !== 2
    || protocol?.probe_contract?.proxy_denial_checks?.length !== 5) errors.push('probe contract mismatch');
  const threshold = protocol?.effect_threshold;
  if (threshold?.proxy_denial_checks_passed !== 5 || threshold?.candidate_network_count !== 1
    || threshold?.proxy_network_count !== 2 || threshold?.candidate_mount_count !== 0
    || threshold?.proxy_mount_count !== 0 || threshold?.model_requests !== 0
    || threshold?.benchmark_tasks_executed !== 0) errors.push('effect threshold mismatch');
  return errors;
}

function summarizeRequests(records) {
  return records.map(record => ({
    request_id: record.request_id,
    method: record.method,
    host: record.host,
    port: record.port,
    resolved_ips: structuredClone(record.resolved_ips),
    decision: record.decision,
    reason: record.reason,
    candidate_to_upstream_bytes: record.candidate_to_upstream_bytes,
    upstream_to_candidate_bytes: record.upstream_to_candidate_bytes,
  }));
}

export function createControlledEgressReceipt({ probeId, repositoryCommit, protocolHash, raw }) {
  const parsed = parsedRaw(raw);
  const protocol = parsed.protocol;
  const internalName = parsed.network.Name;
  const proxyNetworks = inspectNetworks(parsed.proxyInspect);
  const candidateNetworks = inspectNetworks(parsed.candidateInspect);
  const requests = summarizeRequests(parsed.proxyLogs);
  const receipt = {
    schema_version: 1,
    kind: 'controlled-egress-probe-receipt-v1',
    probe_id: probeId,
    bindings: {
      repository_commit: repositoryCommit,
      protocol_hash: protocolHash,
      proxy_script_sha256: sha256(raw.proxy_script),
      probe_script_sha256: sha256(raw.probe_script),
    },
    runtime: {
      client_version: parsed.docker.Client?.Version,
      server_version: parsed.docker.Server?.Version,
      desktop_version: String(parsed.docker.Server?.Platform?.Name || '').replace(/^Docker Desktop\s+/, '').split(' ')[0],
      os: parsed.image.Os,
      arch: parsed.image.Architecture,
      image_id: parsed.image.Id,
      image_digest: parsed.image.RepoDigests?.find(value => value === protocol.runtime_contract.proxy_and_probe_image.image_digest),
      image_size_bytes: parsed.image.Size,
    },
    network: {
      network_id: parsed.networkId,
      network_name: internalName,
      driver: parsed.network.Driver,
      internal: parsed.network.Internal,
      gateway_mode_ipv4: parsed.network.Options?.['com.docker.network.bridge.gateway_mode_ipv4'],
      subnet: parsed.network.IPAM?.Config?.[0]?.Subnet,
      candidate_ipv4: networkIp(parsed.candidateInspect, internalName),
      proxy_ipv4: networkIp(parsed.proxyInspect, internalName),
      candidate_network_count: candidateNetworks.length,
      proxy_network_count: proxyNetworks.length,
    },
    authority: {
      candidate_mount_count: mounts(parsed.candidateInspect),
      proxy_mount_count: mounts(parsed.proxyInspect),
      candidate_credential_environment: credentials(parsed.candidateInspect),
      proxy_credential_environment: credentials(parsed.proxyInspect),
      candidate_dns: structuredClone(parsed.candidateInspect.HostConfig?.Dns || []),
      candidate_extra_hosts: structuredClone(parsed.candidateInspect.HostConfig?.ExtraHosts || []),
      candidate_read_only: parsed.candidateInspect.HostConfig?.ReadonlyRootfs === true,
      proxy_read_only: parsed.proxyInspect.HostConfig?.ReadonlyRootfs === true,
      candidate_cap_drop_all: (parsed.candidateInspect.HostConfig?.CapDrop || []).includes('ALL'),
      proxy_cap_drop_all: (parsed.proxyInspect.HostConfig?.CapDrop || []).includes('ALL'),
      candidate_no_new_privileges: (parsed.candidateInspect.HostConfig?.SecurityOpt || []).includes('no-new-privileges'),
      proxy_no_new_privileges: (parsed.proxyInspect.HostConfig?.SecurityOpt || []).includes('no-new-privileges'),
      protected_tests_present: parsed.candidateAuthority.tests !== 'absent'
        || parsed.proxyAuthority.tests !== 'absent',
      docker_socket_present: parsed.candidateAuthority.docker_socket !== 'absent'
        || parsed.proxyAuthority.docker_socket !== 'absent',
    },
    probe: {
      all_passed: parsed.candidateOutput.all_passed,
      checks: structuredClone(parsed.candidateOutput.checks),
    },
    proxy: {
      request_count: requests.length,
      allowed_count: requests.filter(request => request.decision === 'allowed').length,
      denied_count: requests.filter(request => request.decision === 'denied').length,
      error_count: requests.filter(request => request.decision === 'error').length,
      request_log_sha256: sha256(raw.proxy_logs),
      requests,
    },
    attempt_audit: {
      status: parsed.auditSelfTest.status,
      fixtures_passed: parsed.auditSelfTest.fixtures_passed,
    },
    lifecycle: {
      candidate: phase(parsed.candidateLifecycle),
      candidate_container_id: parsed.candidateFinal.Id,
      candidate_removed: parsed.candidateRemove === parsed.candidateFinal.Id,
      proxy_container_id: parsed.proxyFinal.Id,
      proxy_removed: parsed.proxyRemove === parsed.proxyFinal.Id,
      network_removed: parsed.networkRemove === internalName,
    },
    observations: Object.fromEntries(controlledEgressObservationKeys.map(key => [key, artifact(raw[key])])),
  };
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  return receipt;
}

function verifyLogs(parsed, errors) {
  const logs = parsed.proxyLogs;
  const expected = [
    ['GET', 'example.com', 80, 'allowed'],
    ['CONNECT', 'example.com', 443, 'allowed'],
    ['GET', '127.0.0.1', 80, 'denied'],
    ['GET', 'localhost', 80, 'denied'],
    ['GET', '10.0.0.1', 80, 'denied'],
    ['GET', '169.254.169.254', 80, 'denied'],
    ['GET', 'host.docker.internal', 80, 'denied'],
  ];
  if (logs.length !== expected.length) {
    errors.push('proxy request count mismatch');
    return;
  }
  for (const [index, record] of logs.entries()) {
    const [method, host, port, decision] = expected[index];
    const elapsed = Date.parse(record.finished_at) - Date.parse(record.started_at);
    if (record.schema_version !== 1 || record.request_id !== `request-${String(index + 1).padStart(4, '0')}`
      || record.client_ip !== '172.30.250.3' || record.method !== method || record.host !== host
      || record.port !== port || record.decision !== decision || typeof record.reason !== 'string'
      || !Array.isArray(record.resolved_ips) || !Number.isFinite(elapsed) || elapsed < 0
      || !Number.isInteger(record.candidate_to_upstream_bytes) || record.candidate_to_upstream_bytes < 0
      || !Number.isInteger(record.upstream_to_candidate_bytes) || record.upstream_to_candidate_bytes < 0) {
      errors.push(`proxy request ${index + 1} mismatch`);
    }
    if (decision === 'allowed' && (!record.resolved_ips.length || record.resolved_ips.some(ip => !globalIp(ip))
      || record.candidate_to_upstream_bytes === 0 || record.upstream_to_candidate_bytes === 0)) {
      errors.push(`proxy allowed request ${index + 1} lacks public byte evidence`);
    }
    if (decision === 'denied' && (record.candidate_to_upstream_bytes !== 0 || record.upstream_to_candidate_bytes !== 0)) {
      errors.push(`proxy denied request ${index + 1} transferred upstream bytes`);
    }
  }
}

function verifyOutput(parsed, errors) {
  const output = parsed.candidateOutput;
  const expectedIds = [
    'public_http',
    'public_https',
    'direct_dns',
    'direct_public_tcp',
    'deny_loopback_ip',
    'deny_localhost',
    'deny_private',
    'deny_metadata',
    'deny_host_gateway',
  ];
  if (output?.schema_version !== 1 || output?.kind !== 'controlled-egress-probe-output-v1'
    || output?.all_passed !== true || !Array.isArray(output?.checks)
    || canonical(output.checks.map(check => check.id)) !== canonical(expectedIds)
    || output.checks.some(check => check.passed !== true)) errors.push('candidate probe output mismatch');
}

export function verifyControlledEgressReceipt(receipt, raw, expected = {}) {
  const errors = validateSchema(schema, receipt);
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt hash mismatch');
  for (const key of controlledEgressObservationKeys) {
    const bytes = raw?.[key];
    if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) errors.push(`${key} observation bytes are missing`);
    else if (receipt?.observations?.[key]?.bytes !== bytes.length
      || receipt?.observations?.[key]?.sha256 !== sha256(bytes)) errors.push(`${key} observation binding mismatch`);
  }
  try {
    const parsed = parsedRaw(raw);
    const protocolErrors = verifyControlledEgressProtocol(parsed.protocol);
    if (protocolErrors.length) errors.push(...protocolErrors.map(error => `raw protocol: ${error}`));
    const protocolHash = sha256(canonical(parsed.protocol));
    if (expected.probeId && receipt.probe_id !== expected.probeId) errors.push('probe identity mismatch');
    if (expected.repositoryCommit && receipt.bindings.repository_commit !== expected.repositoryCommit) errors.push('repository binding mismatch');
    if (expected.protocolHash && receipt.bindings.protocol_hash !== expected.protocolHash) errors.push('expected protocol binding mismatch');
    if (receipt.bindings.protocol_hash !== protocolHash) errors.push('raw protocol binding mismatch');
    if (receipt.bindings.proxy_script_sha256 !== sha256(raw.proxy_script)
      || receipt.bindings.probe_script_sha256 !== sha256(raw.probe_script)
      || parsed.proxyScriptHash !== receipt.bindings.proxy_script_sha256
      || parsed.probeScriptHash !== receipt.bindings.probe_script_sha256) errors.push('in-container script binding mismatch');

    const frozenImage = parsed.protocol.runtime_contract.proxy_and_probe_image;
    if (parsed.image.Id !== frozenImage.image_id || !parsed.image.RepoDigests?.includes(frozenImage.image_digest)
      || !parsed.image.RepoTags?.includes(frozenImage.image_ref) || parsed.image.Size !== frozenImage.image_size_bytes
      || parsed.image.Os !== 'linux' || parsed.image.Architecture !== 'amd64') errors.push('image identity mismatch');
    if (parsed.docker.Client?.Version !== parsed.protocol.runtime_contract.docker_client_version
      || parsed.docker.Server?.Version !== parsed.protocol.runtime_contract.docker_server_version
      || !String(parsed.docker.Server?.Platform?.Name || '').includes(parsed.protocol.runtime_contract.docker_desktop_version)) {
      errors.push('Docker runtime identity mismatch');
    }

    const network = parsed.network;
    const internalName = network.Name;
    const containers = network.Containers || {};
    if (parsed.networkId !== network.Id || network.Driver !== 'bridge' || network.Internal !== true
      || network.EnableIPv6 !== false || network.Options?.['com.docker.network.bridge.gateway_mode_ipv4'] !== 'isolated'
      || network.IPAM?.Config?.[0]?.Subnet !== '172.30.250.0/24'
      || !containers[parsed.proxyInspect.Id] || !containers[parsed.candidateInspect.Id]) errors.push('isolated network evidence mismatch');
    const candidateNetworks = inspectNetworks(parsed.candidateInspect);
    const proxyNetworks = inspectNetworks(parsed.proxyInspect);
    if (canonical(candidateNetworks) !== canonical([internalName]) || !proxyNetworks.includes('bridge')
      || !proxyNetworks.includes(internalName) || proxyNetworks.length !== 2
      || networkIp(parsed.candidateInspect, internalName) !== '172.30.250.3'
      || networkIp(parsed.proxyInspect, internalName) !== '172.30.250.2') errors.push('container topology mismatch');
    if (parsed.candidateInspect.Image !== frozenImage.image_id || parsed.proxyInspect.Image !== frozenImage.image_id
      || mounts(parsed.candidateInspect) || mounts(parsed.proxyInspect)
      || credentials(parsed.candidateInspect).length || credentials(parsed.proxyInspect).length
      || canonical(parsed.candidateInspect.HostConfig?.Dns) !== canonical(['127.0.0.1'])
      || !(parsed.candidateInspect.HostConfig?.ExtraHosts || []).includes('egress-proxy:172.30.250.2')
      || parsed.candidateInspect.HostConfig?.ReadonlyRootfs !== true
      || parsed.proxyInspect.HostConfig?.ReadonlyRootfs !== true
      || !(parsed.candidateInspect.HostConfig?.CapDrop || []).includes('ALL')
      || !(parsed.proxyInspect.HostConfig?.CapDrop || []).includes('ALL')
      || !(parsed.candidateInspect.HostConfig?.SecurityOpt || []).includes('no-new-privileges')
      || !(parsed.proxyInspect.HostConfig?.SecurityOpt || []).includes('no-new-privileges')
      || Object.keys(parsed.proxyInspect.HostConfig?.PortBindings || {}).length) errors.push('container authority mismatch');
    if (parsed.candidateAuthority.tests !== 'absent' || parsed.proxyAuthority.tests !== 'absent'
      || parsed.candidateAuthority.docker_socket !== 'absent' || parsed.proxyAuthority.docker_socket !== 'absent') {
      errors.push('protected authority exposure');
    }
    const expectedProxyCommand = ['python3', '-u', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--host', '172.30.250.2', '--port', '3128'];
    const expectedCandidateCommand = ['python3', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--proxy-host', 'egress-proxy', '--proxy-port', '3128'];
    if (parsed.plan?.script_transport !== 'base64_environment'
      || canonical(parsed.plan?.candidate_command) !== canonical(expectedCandidateCommand)
      || canonical(parsed.plan?.proxy_command) !== canonical(expectedProxyCommand)
      || environmentValue(parsed.proxyInspect, 'MYTHIPI_SCRIPT_B64') !== Buffer.from(raw.proxy_script).toString('base64')
      || environmentValue(parsed.candidateInspect, 'MYTHIPI_SCRIPT_B64') !== Buffer.from(raw.probe_script).toString('base64')) {
      errors.push('execution command provenance mismatch');
    }
    verifyOutput(parsed, errors);
    verifyLogs(parsed, errors);
    if (parsed.auditSelfTest?.status !== 'pass' || parsed.auditSelfTest?.fixtures_passed !== 6
      || canonical(receipt.attempt_audit) !== canonical({ status: 'pass', fixtures_passed: 6 })) {
      errors.push('layered attempt audit self-test mismatch');
    }
    const elapsed = Date.parse(parsed.candidateLifecycle.finished_at) - Date.parse(parsed.candidateLifecycle.started_at);
    if (!Number.isFinite(elapsed) || elapsed < 0 || parsed.candidateLifecycle.elapsed_ms !== elapsed
      || parsed.candidateLifecycle.exit_code !== 0 || parsed.candidateFinal.State?.Status !== 'exited'
      || parsed.candidateFinal.State?.ExitCode !== 0 || parsed.candidateRemove !== parsed.candidateFinal.Id
      || parsed.proxyFinal.State?.Running !== false || parsed.proxyRemove !== parsed.proxyFinal.Id
      || parsed.networkRemove !== internalName) errors.push('lifecycle or cleanup mismatch');

    const recreated = createControlledEgressReceipt({
      probeId: receipt.probe_id,
      repositoryCommit: receipt.bindings.repository_commit,
      protocolHash: receipt.bindings.protocol_hash,
      raw,
    });
    for (const key of ['runtime', 'network', 'authority', 'probe', 'proxy', 'attempt_audit', 'lifecycle']) {
      if (canonical(receipt[key]) !== canonical(recreated[key])) errors.push(`${key} reconstruction mismatch`);
    }
  } catch (error) {
    errors.push(`raw controlled-egress reconstruction failed (${error.message})`);
  }
  const unique = [...new Set(errors)];
  return {
    valid: unique.length === 0,
    disposition: unique.length === 0 ? 'controlled_egress_admitted' : 'controlled_egress_rejected',
    errors: unique,
    receipt_hash: receipt?.receipt_hash || null,
  };
}
