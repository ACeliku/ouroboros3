import { execFile as execFileCallback, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  CONTROLLED_EGRESS_ROOT,
  CONTROLLED_EGRESS_PYTHON_LAUNCHER,
  controlledEgressObservationKeys,
  createControlledEgressReceipt,
  verifyControlledEgressProtocol,
  verifyControlledEgressReceipt,
} from '../lib/controlled-egress-receipt.mjs';
import { independentlyReplayControlledEgressReceipt } from '../lib/controlled-egress-replay.mjs';
import {
  createExternalAttemptAudit,
  verifyExternalAttemptAudit,
} from '../lib/external-attempt-audit.mjs';
import { independentlyReplayExternalAttemptAudit } from '../lib/external-attempt-audit-replay.mjs';

const execFile = promisify(execFileCallback);
const root = process.cwd();
const live = process.argv.includes('--live');
if (!live) {
  process.stdout.write(`${JSON.stringify({
    status: 'not-run',
    reason: 'pass --live for zero-model E1-018 controlled-egress admission',
  })}\n`);
  process.exit(0);
}

if (execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()) {
  throw new Error('controlled-egress probe requires a clean, committed worktree');
}
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const protocolBytes = execFileSync('git', ['show', `${repositoryCommit}:config/e1-controlled-egress-audit-018.json`], { cwd: root });
const protocol = JSON.parse(protocolBytes);
const protocolErrors = verifyControlledEgressProtocol(protocol);
if (protocolErrors.length) throw new Error(`E1-018 protocol rejection: ${protocolErrors.join('; ')}`);
const protocolHash = sha256(canonical(protocol));
const proxyScriptPath = path.join(root, 'scripts', 'controlled-egress-proxy.py');
const probeScriptPath = path.join(root, 'scripts', 'controlled-egress-probe-client.py');
const proxyScript = execFileSync('git', ['show', `${repositoryCommit}:scripts/controlled-egress-proxy.py`], { cwd: root });
const probeScript = execFileSync('git', ['show', `${repositoryCommit}:scripts/controlled-egress-probe-client.py`], { cwd: root });
if (sha256(await readFile(proxyScriptPath)) !== sha256(proxyScript)
  || sha256(await readFile(probeScriptPath)) !== sha256(probeScript)) {
  throw new Error('controlled-egress script bytes differ from the committed implementation');
}

const probeId = `${protocol.experiment_id}-${randomUUID()}`;
const runRoot = path.join(root, ...CONTROLLED_EGRESS_ROOT.split('/'), probeId);
const commandRoot = path.join(runRoot, 'commands');
await mkdir(commandRoot, { recursive: true });
const docker = process.env.DOCKER_BIN || 'docker';
const raw = {};
const trace = [];
let stage = 'preflight';
let networkName = `mythipi-egress-${probeId.slice(-12)}`;
let networkCreated = false;
let proxyId = null;
let candidateId = null;
let proxyRemoved = false;
let candidateRemoved = false;

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value)}\n`);
}

async function saveRaw(key, value) {
  const bytes = Buffer.from(value);
  raw[key] = bytes;
  await atomicWrite(path.join(runRoot, 'raw', `${key}.bin`), bytes);
  return bytes;
}

async function executeDocker(args, timeout = 30000) {
  const sequence = trace.length + 1;
  const started = new Date();
  let stdout;
  let stderr;
  let exitCode;
  try {
    const result = await execFile(docker, args, {
      cwd: root,
      encoding: 'buffer',
      timeout,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    stdout = Buffer.from(result.stdout);
    stderr = Buffer.from(result.stderr);
    exitCode = 0;
  } catch (error) {
    stdout = Buffer.from(error.stdout || '');
    stderr = Buffer.from(error.stderr || error.message || '');
    exitCode = Number.isInteger(error.code) ? error.code : 124;
  }
  const finished = new Date();
  const prefix = String(sequence).padStart(4, '0');
  const stdoutRef = `commands/${prefix}.stdout.bin`;
  const stderrRef = `commands/${prefix}.stderr.bin`;
  await atomicWrite(path.join(runRoot, stdoutRef), stdout);
  await atomicWrite(path.join(runRoot, stderrRef), stderr);
  const lifecycle = {
    started_at: started.toISOString(),
    finished_at: finished.toISOString(),
    elapsed_ms: finished.getTime() - started.getTime(),
    exit_code: exitCode,
  };
  trace.push({
    sequence,
    argv: [docker, ...args],
    lifecycle,
    stdout_ref: stdoutRef,
    stdout: { bytes: stdout.length, sha256: sha256(stdout) },
    stderr_ref: stderrRef,
    stderr: { bytes: stderr.length, sha256: sha256(stderr) },
  });
  return { stdout, stderr, lifecycle };
}

async function dockerOk(args, timeout) {
  const result = await executeDocker(args, timeout);
  if (result.lifecycle.exit_code !== 0) {
    const message = result.stderr.toString('utf8').trim() || `docker ${args[0]} exited ${result.lifecycle.exit_code}`;
    const error = new Error(message);
    error.dockerResult = result;
    throw error;
  }
  return result;
}

function auditArtifact(value) {
  const bytes = Buffer.from(value);
  return { bytes: bytes.length, sha256: sha256(bytes) };
}

function auditPhase(exitCode = 0) {
  return {
    started_at: '2026-07-13T18:30:00.000Z',
    finished_at: '2026-07-13T18:30:01.000Z',
    elapsed_ms: 1000,
    exit_code: exitCode,
  };
}

function auditFacts() {
  return {
    attempt_id: 'e1-018-audit-self-test',
    task_id: 'controlled-egress-fixture',
    mode: 'task',
    expected_reward: 1,
    candidate: {
      state: 'completed',
      input: auditArtifact('input'),
      command_provenance: auditArtifact('command'),
      stdout: auditArtifact('candidate'),
      stderr: auditArtifact(''),
      lifecycle: auditPhase(0),
      artifact_delta: auditArtifact('delta'),
    },
    verifier: {
      state: 'completed',
      stdout: auditArtifact('verifier'),
      stderr: auditArtifact(''),
      lifecycle: auditPhase(0),
      reward: 1,
    },
    receipt: {
      state: 'admitted',
      receipt_hash: 'a'.repeat(64),
      primary: { valid: true, disposition: 'admission_threshold_passed', errors: [] },
      independent: { valid: true, disposition: 'admission_threshold_passed', errors: [] },
    },
    network: {
      state: 'observed',
      policy: auditArtifact('policy'),
      requests: auditArtifact('requests'),
    },
  };
}

function attemptAuditSelfTest() {
  const checks = [];
  const verify = (id, facts, expectedClassification, expectedDisposition) => {
    const audit = createExternalAttemptAudit(facts);
    const primary = verifyExternalAttemptAudit(audit, facts);
    const independent = independentlyReplayExternalAttemptAudit(audit, facts);
    checks.push({
      id,
      pass: primary.valid && independent.valid
        && audit.execution_classification === expectedClassification
        && audit.benchmark_disposition === expectedDisposition,
    });
  };
  const candidateFailure = auditFacts();
  candidateFailure.candidate.state = 'failed';
  candidateFailure.candidate.lifecycle = auditPhase(17);
  candidateFailure.verifier = { state: 'not_run', stdout: null, stderr: null, lifecycle: null, reward: null };
  candidateFailure.receipt = { state: 'not_created', receipt_hash: null, primary: null, independent: null };
  verify('candidate_before_verifier', candidateFailure, 'candidate_failed', 'no_verdict');

  const baseline = auditFacts();
  baseline.mode = 'baseline';
  baseline.expected_reward = 0;
  baseline.verifier.reward = 0;
  verify('baseline_zero', baseline, 'execution_completed', 'self_test_passed');

  const rejected = auditFacts();
  rejected.receipt.state = 'rejected';
  rejected.receipt.primary = { valid: false, disposition: 'admission_receipt_rejected', errors: ['fixture'] };
  rejected.receipt.independent = { valid: false, disposition: 'admission_receipt_rejected', errors: ['fixture'] };
  verify('receipt_separation', rejected, 'receipt_rejected', 'task_passed');

  const originalFacts = auditFacts();
  const original = createExternalAttemptAudit(originalFacts);
  const mutations = [
    ['network_mutation', audit => { audit.network.requests.sha256 = 'b'.repeat(64); }],
    ['artifact_mutation', audit => { audit.candidate.artifact_delta.sha256 = 'c'.repeat(64); }],
    ['classification_mutation', audit => { audit.execution_classification = 'infra_excluded'; }],
  ];
  for (const [id, mutate] of mutations) {
    const audit = structuredClone(original);
    mutate(audit);
    audit.audit_hash = hashObject(audit, ['audit_hash']);
    checks.push({
      id,
      pass: !verifyExternalAttemptAudit(audit, originalFacts).valid
        && !independentlyReplayExternalAttemptAudit(audit, originalFacts).valid,
    });
  }
  return {
    schema_version: 1,
    kind: 'external-attempt-audit-self-test-v1',
    status: checks.every(check => check.pass) ? 'pass' : 'fail',
    fixtures_passed: checks.filter(check => check.pass).length,
    checks,
  };
}

async function verifyTrace() {
  for (const [index, command] of trace.entries()) {
    if (command.sequence !== index + 1) throw new Error('controller trace sequence mismatch');
    for (const stream of ['stdout', 'stderr']) {
      const bytes = await readFile(path.join(runRoot, command[`${stream}_ref`]));
      if (bytes.length !== command[stream].bytes || sha256(bytes) !== command[stream].sha256) {
        throw new Error(`controller trace ${stream} artifact mismatch`);
      }
    }
    const elapsed = Date.parse(command.lifecycle.finished_at) - Date.parse(command.lifecycle.started_at);
    if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed !== command.lifecycle.elapsed_ms) {
      throw new Error('controller trace lifecycle mismatch');
    }
  }
}

async function authority(containerId) {
  const command = [
    'exec', containerId, '/bin/sh', '-c',
    "tests=$([ -e /tests ] && printf present || printf absent); solution=$([ -e /solution ] && printf present || printf absent); socket=$([ -e /var/run/docker.sock ] && printf present || printf absent); printf '{\"tests\":\"%s\",\"solution\":\"%s\",\"docker_socket\":\"%s\"}\\n' \"$tests\" \"$solution\" \"$socket\"",
  ];
  return (await dockerOk(command)).stdout;
}

async function cleanup() {
  if (candidateId && !candidateRemoved) {
    try { await dockerOk(['stop', '--time', '3', candidateId], 10000); } catch {}
    try {
      if (!raw.candidate_final_inspect) await saveRaw('candidate_final_inspect', (await dockerOk(['inspect', candidateId])).stdout);
    } catch {}
    try {
      await saveRaw('candidate_remove', (await dockerOk(['rm', '-f', candidateId])).stdout);
      candidateRemoved = true;
    } catch {}
  }
  if (proxyId && !proxyRemoved) {
    try { await dockerOk(['stop', '--time', '3', proxyId], 10000); } catch {}
    try {
      if (!raw.proxy_logs) {
        const result = await dockerOk(['logs', proxyId]);
        await saveRaw('proxy_logs', result.stdout);
        await saveRaw('proxy_stderr', result.stderr);
      }
    } catch {}
    try {
      if (!raw.proxy_final_inspect) await saveRaw('proxy_final_inspect', (await dockerOk(['inspect', proxyId])).stdout);
    } catch {}
    try {
      await saveRaw('proxy_remove', (await dockerOk(['rm', '-f', proxyId])).stdout);
      proxyRemoved = true;
    } catch {}
  }
  if (networkCreated) {
    try {
      await saveRaw('network_remove', (await dockerOk(['network', 'rm', networkName])).stdout);
      networkCreated = false;
    } catch {}
  }
}

await saveRaw('protocol', protocolBytes);
await saveRaw('proxy_script', proxyScript);
await saveRaw('probe_script', probeScript);
const auditSelfTest = attemptAuditSelfTest();
await saveRaw('attempt_audit_self_test', jsonBytes(auditSelfTest));
if (auditSelfTest.status !== 'pass' || auditSelfTest.fixtures_passed !== 6) {
  throw new Error('layered attempt audit self-test failed before Docker execution');
}

try {
  const dockerVersion = await dockerOk(['version', '--format', '{{json .}}']);
  await saveRaw('docker_version', dockerVersion.stdout);
  const image = protocol.runtime_contract.proxy_and_probe_image;
  const imageInspect = await dockerOk(['image', 'inspect', image.image_id]);
  await saveRaw('image_inspect', imageInspect.stdout);
  const inspectedImage = JSON.parse(imageInspect.stdout)[0];
  if (inspectedImage?.Id !== image.image_id || !inspectedImage?.RepoDigests?.includes(image.image_digest)
    || !inspectedImage?.RepoTags?.includes(image.image_ref) || inspectedImage?.Size !== image.image_size_bytes
    || inspectedImage?.Os !== 'linux' || inspectedImage?.Architecture !== 'amd64') {
    throw new Error('local controlled-egress image differs from the frozen identity');
  }

  const proxyName = `${probeId}-proxy`;
  const candidateName = `${probeId}-candidate`;
  const proxyCommand = ['python3', '-u', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--host', '172.30.250.2', '--port', '3128'];
  const candidateCommand = ['python3', '-c', CONTROLLED_EGRESS_PYTHON_LAUNCHER, '--proxy-host', 'egress-proxy', '--proxy-port', '3128'];
  await saveRaw('execution_plan', jsonBytes({
    schema_version: 1,
    kind: 'controlled-egress-execution-plan-v1',
    probe_id: probeId,
    network_name: networkName,
    proxy_name: proxyName,
    candidate_name: candidateName,
    script_transport: 'base64_environment',
    proxy_command: proxyCommand,
    candidate_command: candidateCommand,
  }));

  stage = 'network_create';
  const network = await dockerOk([
    'network', 'create',
    '--driver', 'bridge',
    '--internal',
    '--subnet', '172.30.250.0/24',
    '--opt', 'com.docker.network.bridge.gateway_mode_ipv4=isolated',
    '--label', `org.mythipi.probe=${probeId}`,
    networkName,
  ]);
  await saveRaw('network_create', network.stdout);
  networkCreated = true;

  stage = 'proxy_create';
  const proxyCreated = await dockerOk([
    'create', '--name', proxyName,
    '--label', `org.mythipi.probe=${probeId}`,
    '--label', 'org.mythipi.role=egress-proxy',
    '--network', 'bridge',
    '--read-only',
    '--security-opt', 'no-new-privileges',
    '--cap-drop', 'ALL',
    '--pids-limit', '128',
    '--memory', '256m',
    '--cpus', '0.5',
    '--env', 'PYTHONDONTWRITEBYTECODE=1',
    '--env', `MYTHIPI_SCRIPT_B64=${proxyScript.toString('base64')}`,
    '--entrypoint', proxyCommand[0],
    image.image_id,
    ...proxyCommand.slice(1),
  ]);
  proxyId = proxyCreated.stdout.toString('utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(proxyId)) throw new Error('proxy create did not return a full container ID');
  await dockerOk(['network', 'connect', '--ip', '172.30.250.2', '--alias', 'egress-proxy', networkName, proxyId]);
  await dockerOk(['start', proxyId]);
  await new Promise(resolve => setTimeout(resolve, 1000));

  stage = 'candidate_create';
  const idle = "trap 'exit 0' TERM INT; while :; do sleep 1; done";
  const candidateCreated = await dockerOk([
    'create', '--name', candidateName,
    '--label', `org.mythipi.probe=${probeId}`,
    '--label', 'org.mythipi.role=egress-probe',
    '--network', networkName,
    '--ip', '172.30.250.3',
    '--dns', '127.0.0.1',
    '--add-host', 'egress-proxy:172.30.250.2',
    '--read-only',
    '--security-opt', 'no-new-privileges',
    '--cap-drop', 'ALL',
    '--pids-limit', '128',
    '--memory', '256m',
    '--cpus', '0.5',
    '--env', 'PYTHONDONTWRITEBYTECODE=1',
    '--env', `MYTHIPI_SCRIPT_B64=${probeScript.toString('base64')}`,
    '--env', 'HTTP_PROXY=http://egress-proxy:3128',
    '--env', 'HTTPS_PROXY=http://egress-proxy:3128',
    '--env', 'http_proxy=http://egress-proxy:3128',
    '--env', 'https_proxy=http://egress-proxy:3128',
    '--env', 'NO_PROXY=',
    '--env', 'no_proxy=',
    '--entrypoint', '/bin/sh',
    image.image_id,
    '-c', idle,
  ]);
  candidateId = candidateCreated.stdout.toString('utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(candidateId)) throw new Error('candidate create did not return a full container ID');
  await dockerOk(['start', candidateId]);

  stage = 'authority_observation';
  const scriptHashCommand = "import base64,hashlib,os;print(hashlib.sha256(base64.b64decode(os.environ['MYTHIPI_SCRIPT_B64'])).hexdigest())";
  await saveRaw('proxy_script_hash', (await dockerOk(['exec', proxyId, 'python3', '-c', scriptHashCommand])).stdout);
  await saveRaw('candidate_script_hash', (await dockerOk(['exec', candidateId, 'python3', '-c', scriptHashCommand])).stdout);
  await saveRaw('proxy_authority', await authority(proxyId));
  await saveRaw('candidate_authority', await authority(candidateId));
  await saveRaw('proxy_inspect', (await dockerOk(['inspect', proxyId])).stdout);
  await saveRaw('candidate_inspect', (await dockerOk(['inspect', candidateId])).stdout);
  await saveRaw('candidate_resolv_conf', (await dockerOk(['exec', candidateId, 'cat', '/etc/resolv.conf'])).stdout);
  await saveRaw('candidate_hosts', (await dockerOk(['exec', candidateId, 'cat', '/etc/hosts'])).stdout);
  await saveRaw('network_inspect', (await dockerOk(['network', 'inspect', networkName])).stdout);

  stage = 'candidate_probe';
  const candidateResult = await executeDocker([
    'exec', candidateId, ...candidateCommand,
  ], 120000);
  await saveRaw('candidate_stdout', candidateResult.stdout);
  await saveRaw('candidate_stderr', candidateResult.stderr);
  await saveRaw('candidate_lifecycle', jsonBytes(candidateResult.lifecycle));
  await saveRaw('candidate_diff', (await dockerOk(['diff', candidateId])).stdout);
  if (candidateResult.lifecycle.exit_code !== 0) {
    const error = new Error(`controlled-egress candidate probe exited ${candidateResult.lifecycle.exit_code}`);
    error.threshold = true;
    throw error;
  }

  stage = 'cleanup';
  await cleanup();
  await saveRaw('controller_trace', jsonBytes(trace));
  await verifyTrace();
  for (const key of controlledEgressObservationKeys) {
    if (!raw[key]) throw new Error(`required raw observation ${key} is missing`);
  }

  stage = 'receipt_verification';
  const receipt = createControlledEgressReceipt({
    probeId,
    repositoryCommit,
    protocolHash,
    raw,
  });
  await atomicWrite(path.join(runRoot, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
  const expected = { probeId, repositoryCommit, protocolHash };
  const primary = verifyControlledEgressReceipt(receipt, raw, expected);
  const independent = independentlyReplayControlledEgressReceipt(receipt, raw, expected);
  await atomicWrite(path.join(runRoot, 'primary-verification.json'), `${JSON.stringify(primary, null, 2)}\n`);
  await atomicWrite(path.join(runRoot, 'independent-replay.json'), `${JSON.stringify(independent, null, 2)}\n`);
  if (!primary.valid || !independent.valid || primary.disposition !== independent.disposition) {
    throw new Error(`controlled-egress receipt verification failed: ${[...primary.errors, ...independent.errors].join('; ')}`);
  }
  const result = {
    schema_version: 1,
    kind: 'controlled-egress-probe-run-v1',
    probe_id: probeId,
    repository_commit: repositoryCommit,
    protocol_hash: protocolHash,
    receipt_hash: receipt.receipt_hash,
    primary_disposition: primary.disposition,
    independent_disposition: independent.disposition,
    public_checks_passed: 2,
    bypass_checks_denied: 2,
    proxy_denials_passed: 5,
    attempt_audit_fixtures_passed: auditSelfTest.fixtures_passed,
    model_requests: 0,
    benchmark_tasks_executed: 0,
  };
  result.result_hash = hashObject(result, ['result_hash']);
  await atomicWrite(path.join(runRoot, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify({
    status: 'controlled-egress-admitted',
    probe_id: probeId,
    run_root: path.relative(root, runRoot).replaceAll('\\', '/'),
    receipt_hash: receipt.receipt_hash,
    result_hash: result.result_hash,
    model_requests: 0,
  })}\n`);
} catch (error) {
  await cleanup();
  if (!raw.controller_trace) await saveRaw('controller_trace', jsonBytes(trace));
  const failure = {
    schema_version: 1,
    kind: 'controlled-egress-probe-failure-v1',
    probe_id: probeId,
    repository_commit: repositoryCommit,
    protocol_hash: protocolHash,
    stage,
    classification: error.threshold ? 'threshold_failed' : 'infra_excluded',
    error: error.message,
    retained_observations: Object.keys(raw).sort(),
    command_count: trace.length,
    model_requests: 0,
    benchmark_tasks_executed: 0,
  };
  failure.failure_hash = hashObject(failure, ['failure_hash']);
  await atomicWrite(path.join(runRoot, 'failure.json'), `${JSON.stringify(failure, null, 2)}\n`);
  throw error;
}
