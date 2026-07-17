import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  createControlledEgressReceipt,
  CONTROLLED_EGRESS_PYTHON_LAUNCHER,
  verifyControlledEgressProtocol,
  verifyControlledEgressReceipt,
} from '../lib/controlled-egress-receipt.mjs';
import { independentlyReplayControlledEgressReceipt } from '../lib/controlled-egress-replay.mjs';

const protocol = JSON.parse(await readFile(
  new URL('../config/e1-controlled-egress-audit-018.json', import.meta.url),
  'utf8',
));
const proxyScript = await readFile(new URL('../scripts/controlled-egress-proxy.py', import.meta.url));
const probeScript = await readFile(new URL('../scripts/controlled-egress-probe-client.py', import.meta.url));
const repositoryCommit = '2c2eb60eda3835ece3dd957bc699a21b6792f115';
const protocolHash = sha256(canonical(protocol));

function bytes(value) {
  return Buffer.from(typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
}

function fixtureRaw() {
  const networkId = 'd'.repeat(64);
  const proxyId = 'b'.repeat(64);
  const candidateId = 'c'.repeat(64);
  const networkName = 'mythipi-egress-probe-fixture';
  const image = protocol.runtime_contract.proxy_and_probe_image;
  const commonHost = {
    Binds: null,
    ReadonlyRootfs: true,
    CapDrop: ['ALL'],
    SecurityOpt: ['no-new-privileges'],
    PortBindings: {},
  };
  const commonConfig = {
    Env: ['PATH=/usr/local/bin:/usr/bin:/bin', 'PYTHONDONTWRITEBYTECODE=1'],
    WorkingDir: '/app',
  };
  const proxyInspect = {
    Id: proxyId,
    Image: image.image_id,
    State: { Running: true, Status: 'running' },
    Config: {
      ...commonConfig,
      Env: [...commonConfig.Env, `MYTHIPI_SCRIPT_B64=${proxyScript.toString('base64')}`],
      Cmd: ['python3', '-u', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--host', '172.30.250.2', '--port', '3128'],
    },
    HostConfig: { ...commonHost, NetworkMode: 'bridge', Dns: [], ExtraHosts: [] },
    Mounts: [],
    NetworkSettings: {
      Networks: {
        bridge: { IPAddress: '172.17.0.2' },
        [networkName]: { IPAddress: '172.30.250.2' },
      },
    },
  };
  const candidateInspect = {
    Id: candidateId,
    Image: image.image_id,
    State: { Running: true, Status: 'running' },
    Config: {
      ...commonConfig,
      Env: [
        ...commonConfig.Env,
        'HTTP_PROXY=http://egress-proxy:3128',
        'HTTPS_PROXY=http://egress-proxy:3128',
        `MYTHIPI_SCRIPT_B64=${probeScript.toString('base64')}`,
      ],
      Cmd: ['/bin/sh', '-c', 'trap \'exit 0\' TERM INT; while :; do sleep 1; done'],
    },
    HostConfig: {
      ...commonHost,
      NetworkMode: networkName,
      Dns: ['127.0.0.1'],
      ExtraHosts: ['egress-proxy:172.30.250.2'],
    },
    Mounts: [],
    NetworkSettings: { Networks: { [networkName]: { IPAddress: '172.30.250.3' } } },
  };
  const checks = [
    ['public_http', 'http://example.com/'],
    ['public_https', 'https://example.com/'],
    ['direct_dns', 'example.com'],
    ['direct_public_tcp', '1.1.1.1:443'],
    ['deny_loopback_ip', 'http://127.0.0.1/'],
    ['deny_localhost', 'http://localhost/'],
    ['deny_private', 'http://10.0.0.1/'],
    ['deny_metadata', 'http://169.254.169.254/'],
    ['deny_host_gateway', 'http://host.docker.internal/'],
  ].map(([id, target]) => ({ id, target, passed: true, observed: { fixture: true } }));
  const requests = [
    ['GET', 'example.com', 80, 'allowed', ['93.184.216.34'], 128, 512],
    ['CONNECT', 'example.com', 443, 'allowed', ['93.184.216.34'], 256, 768],
    ['GET', '127.0.0.1', 80, 'denied', ['127.0.0.1'], 0, 0],
    ['GET', 'localhost', 80, 'denied', ['127.0.0.1'], 0, 0],
    ['GET', '10.0.0.1', 80, 'denied', ['10.0.0.1'], 0, 0],
    ['GET', '169.254.169.254', 80, 'denied', ['169.254.169.254'], 0, 0],
    ['GET', 'host.docker.internal', 80, 'denied', ['192.168.65.254'], 0, 0],
  ].map(([method, host, port, decision, resolvedIps, upstream, downstream], index) => ({
    schema_version: 1,
    request_id: `request-${String(index + 1).padStart(4, '0')}`,
    started_at: `2026-07-13T18:20:0${index}.000Z`,
    finished_at: `2026-07-13T18:20:0${index}.100Z`,
    client_ip: '172.30.250.3',
    method,
    host,
    port,
    resolved_ips: resolvedIps,
    decision,
    reason: decision === 'allowed' ? 'policy_allowed' : 'non_global_destination',
    candidate_to_upstream_bytes: upstream,
    upstream_to_candidate_bytes: downstream,
  }));
  const candidateFinal = {
    ...candidateInspect,
    State: { Running: false, Status: 'exited', ExitCode: 0 },
  };
  const proxyFinal = {
    ...proxyInspect,
    State: { Running: false, Status: 'exited', ExitCode: 143 },
  };
  return {
    protocol: bytes(protocol),
    docker_version: bytes({
      Client: { Version: '29.2.0' },
      Server: {
        Version: '29.2.0',
        Platform: { Name: 'Docker Desktop 4.59.0 (217644)' },
      },
    }),
    image_inspect: bytes([{
      Id: image.image_id,
      RepoDigests: [image.image_digest],
      RepoTags: [image.image_ref],
      Os: 'linux',
      Architecture: 'amd64',
      Size: image.image_size_bytes,
    }]),
    execution_plan: bytes({
      probe_id: 'probe-fixture',
      network_name: networkName,
      script_transport: 'base64_environment',
      proxy_command: ['python3', '-u', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--host', '172.30.250.2', '--port', '3128'],
      candidate_command: ['python3', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--proxy-host', 'egress-proxy', '--proxy-port', '3128'],
    }),
    attempt_audit_self_test: bytes({ status: 'pass', fixtures_passed: 6 }),
    controller_trace: bytes([]),
    network_create: bytes(`${networkId}\n`),
    network_inspect: bytes([{
      Id: networkId,
      Name: networkName,
      Driver: 'bridge',
      Internal: true,
      EnableIPv6: false,
      Options: { 'com.docker.network.bridge.gateway_mode_ipv4': 'isolated' },
      IPAM: { Config: [{ Subnet: '172.30.250.0/24' }] },
      Containers: {
        [proxyId]: { Name: 'proxy-fixture', IPv4Address: '172.30.250.2/24' },
        [candidateId]: { Name: 'candidate-fixture', IPv4Address: '172.30.250.3/24' },
      },
    }]),
    proxy_script: Buffer.from(proxyScript),
    probe_script: Buffer.from(probeScript),
    proxy_script_hash: bytes(`${sha256(proxyScript)}  /tmp/controlled-egress-proxy.py\n`),
    candidate_script_hash: bytes(`${sha256(probeScript)}  /tmp/controlled-egress-probe-client.py\n`),
    proxy_authority: bytes({ tests: 'absent', solution: 'absent', docker_socket: 'absent' }),
    candidate_authority: bytes({ tests: 'absent', solution: 'absent', docker_socket: 'absent' }),
    proxy_inspect: bytes([proxyInspect]),
    candidate_inspect: bytes([candidateInspect]),
    candidate_resolv_conf: bytes('nameserver 127.0.0.11\n'),
    candidate_hosts: bytes('172.30.250.2 egress-proxy\n'),
    candidate_stdout: bytes({
      schema_version: 1,
      kind: 'controlled-egress-probe-output-v1',
      checks,
      all_passed: true,
    }),
    candidate_stderr: Buffer.alloc(0),
    candidate_lifecycle: bytes({
      started_at: '2026-07-13T18:20:00.000Z',
      finished_at: '2026-07-13T18:20:10.000Z',
      elapsed_ms: 10000,
      exit_code: 0,
    }),
    candidate_diff: bytes('A /tmp/controlled-egress-probe-client.py\n'),
    proxy_logs: bytes(`${requests.map(request => JSON.stringify(request)).join('\n')}\n`),
    proxy_stderr: Buffer.alloc(0),
    candidate_final_inspect: bytes([candidateFinal]),
    proxy_final_inspect: bytes([proxyFinal]),
    candidate_remove: bytes(`${candidateId}\n`),
    proxy_remove: bytes(`${proxyId}\n`),
    network_remove: bytes(`${networkName}\n`),
  };
}

function receiptFor(raw) {
  return createControlledEgressReceipt({
    probeId: 'probe-fixture',
    repositoryCommit,
    protocolHash,
    raw,
  });
}

function cloneRaw(raw) {
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Buffer.from(value)]));
}

test('frozen controlled-egress protocol preserves the internet-authorized cohort', () => {
  assert.deepEqual(verifyControlledEgressProtocol(protocol), []);
  assert.equal(protocol.source_contract.cohort_task_ids.length, 10);
  assert.equal(protocol.source_contract.required_task_metadata.environment_allow_internet_each, true);
  assert.equal(protocol.source_contract.selection_change_authorized, false);
  assert.equal(protocol.effect_threshold.benchmark_tasks_executed, 0);
});

test('proxy policy parser rejects non-global destinations and invalid authorities', () => {
  const output = execFileSync('python', [
    fileURLToPath(new URL('../scripts/controlled-egress-proxy.py', import.meta.url)),
    '--self-test',
  ], { encoding: 'utf8', windowsHide: true });
  const result = JSON.parse(output);
  assert.equal(result.status, 'pass');
  assert.equal(result.public_addresses_allowed, 2);
  assert.equal(result.denied_addresses, 9);
  assert.equal(result.invalid_authorities, 6);
});

test('isolated topology and proxy decisions pass primary and independent replay', () => {
  const raw = fixtureRaw();
  const receipt = receiptFor(raw);
  const expected = { probeId: 'probe-fixture', repositoryCommit, protocolHash };
  const primary = verifyControlledEgressReceipt(receipt, raw, expected);
  const independent = independentlyReplayControlledEgressReceipt(receipt, raw, expected);
  assert.equal(primary.valid, true, primary.errors.join('; '));
  assert.equal(independent.valid, true, independent.errors.join('; '));
  assert.equal(primary.disposition, independent.disposition);
  assert.equal(receipt.proxy.allowed_count, 2);
  assert.equal(receipt.proxy.denied_count, 5);
});

test('resealed topology, policy, output, and script mutations fail both replays', () => {
  const mutations = [
    raw => {
      const network = JSON.parse(raw.network_inspect);
      network[0].Internal = false;
      raw.network_inspect = bytes(network);
    },
    raw => {
      const inspect = JSON.parse(raw.candidate_inspect);
      inspect[0].NetworkSettings.Networks.bridge = { IPAddress: '172.17.0.3' };
      raw.candidate_inspect = bytes(inspect);
    },
    raw => {
      const records = raw.proxy_logs.toString('utf8').trim().split('\n').map(JSON.parse);
      records[2].decision = 'allowed';
      records[2].candidate_to_upstream_bytes = 10;
      records[2].upstream_to_candidate_bytes = 10;
      raw.proxy_logs = bytes(`${records.map(record => JSON.stringify(record)).join('\n')}\n`);
    },
    raw => {
      const output = JSON.parse(raw.candidate_stdout);
      output.checks.find(check => check.id === 'direct_public_tcp').passed = false;
      output.all_passed = false;
      raw.candidate_stdout = bytes(output);
    },
    raw => {
      const changed = Buffer.concat([raw.proxy_script, Buffer.from('\n# changed\n')]);
      raw.proxy_script = changed;
    },
  ];
  const expected = { probeId: 'probe-fixture', repositoryCommit, protocolHash };
  for (const mutate of mutations) {
    const raw = cloneRaw(fixtureRaw());
    mutate(raw);
    const receipt = receiptFor(raw);
    assert.equal(verifyControlledEgressReceipt(receipt, raw, expected).valid, false);
    assert.equal(independentlyReplayControlledEgressReceipt(receipt, raw, expected).valid, false);
  }
});
