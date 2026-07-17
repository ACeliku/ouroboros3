import assert from 'node:assert/strict';
import test from 'node:test';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  EXTERNAL_TASK_ADMISSION_ROOT,
  createExternalTaskAdmissionReceipt,
  externalTaskObservationKeysFor,
  verifyExternalTaskAdmissionReceipt,
} from '../lib/external-task-admission.mjs';
import { independentlyReplayExternalTaskAdmissionReceipt } from '../lib/external-task-admission-replay.mjs';
import {
  resolveExternalTaskAdmissionProtocol,
  verifyExternalTaskAdmissionProtocol,
} from '../lib/external-task-source.mjs';
import { readFile } from 'node:fs/promises';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildExternalTaskSourceManifest } from '../lib/external-task-source.mjs';

const protocol = JSON.parse(await readFile(new URL('../config/e1-executable-task-admission-017.json', import.meta.url), 'utf8'));
const directProtocol = JSON.parse(await readFile(new URL('../config/e1-executable-task-admission-019.json', import.meta.url), 'utf8'));

test('frozen admission protocol selects ten tasks outside governed run projection', () => {
  assert.deepEqual(verifyExternalTaskAdmissionProtocol(protocol), []);
  assert.equal(EXTERNAL_TASK_ADMISSION_ROOT, 'runtime/task-admissions');
  assert.equal(EXTERNAL_TASK_ADMISSION_ROOT.startsWith('runs/'), false);
});

test('direct-egress successor inherits the exact cohort and rejects hash or internet drift', () => {
  const resolved = resolveExternalTaskAdmissionProtocol(directProtocol, protocol);
  assert.deepEqual(resolved.errors, []);
  assert.deepEqual(resolved.protocol.candidates, protocol.candidates);
  assert.equal(resolved.protocol.source.commit, protocol.source.commit);
  assert.equal(resolved.protocol.execution_contract.candidate_network, 'bridge');
  assert.equal(resolved.receipt_version, 2);
  assert.deepEqual(verifyExternalTaskAdmissionProtocol(directProtocol, { inheritedProtocol: protocol }), []);

  const changedHash = structuredClone(directProtocol);
  changedHash.frozen_cohort.protocol_hash = '0'.repeat(64);
  assert.match(verifyExternalTaskAdmissionProtocol(changedHash, { inheritedProtocol: protocol }).join('; '), /cohort hash/);
});

test('task source manifest uses platform-independent bytewise path order', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'mythipi-task-source-'));
  try {
    const taskRoot = path.join(temp, 'fixture-task');
    await mkdir(path.join(taskRoot, 'environment'), { recursive: true });
    await mkdir(path.join(taskRoot, 'solution'), { recursive: true });
    await mkdir(path.join(taskRoot, 'tests'), { recursive: true });
    const taskToml = `
[task]
name = "terminal-bench/fixture-task"
[metadata]
difficulty = "easy"
category = "test"
expert_time_estimate_min = 1
[verifier]
timeout_sec = 10
[agent]
timeout_sec = 10
[environment]
docker_image = "example/fixture:20251031"
cpus = 1
memory_mb = 128
storage_mb = 256
gpus = 0
allow_internet = true
`.trimStart();
    const contents = new Map([
      ['.gitignore', 'ignored\n'],
      ['README.md', 'readme\n'],
      ['environment/Dockerfile', 'FROM scratch\n'],
      ['instruction.md', 'instruction\n'],
      ['solution/solve.sh', '#!/bin/sh\n'],
      ['task.toml', taskToml],
      ['tests/test.sh', '#!/bin/sh\n'],
    ]);
    for (const [relative, value] of contents) await writeFile(path.join(taskRoot, ...relative.split('/')), value);
    const treeBytes = [...contents.values()].reduce((total, value) => total + Buffer.byteLength(value), 0);
    const candidate = {
      ...task,
      task_tree_bytes: treeBytes,
      expert_time_estimate_min: 1,
      agent_timeout_sec: 10,
      verifier_timeout_sec: 10,
    };
    const manifest = await buildExternalTaskSourceManifest({
      sourceRoot: temp,
      sourceRepository: 'https://example.test/tasks.git',
      sourceCommit: 'e'.repeat(40),
      sourceClean: true,
      license: { id: 'Apache-2.0', path: 'LICENSE', sha256: '6'.repeat(64) },
      candidate,
      treeOid: candidate.source_tree_oid,
    });
    assert.deepEqual(manifest.files.map(file => file.path), [...contents.keys()].sort());
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

const protocolHash = 'a'.repeat(64);
const repositoryCommit = 'b'.repeat(40);
const task = {
  ordinal: 1,
  task_id: 'fixture-task',
  source_tree_oid: 'c'.repeat(40),
  task_tree_bytes: 120,
  expert_time_estimate_min: 15,
  agent_timeout_sec: 900,
  verifier_timeout_sec: 900,
  image_ref: 'example/fixture:20251031',
  image_id: `sha256:${'d'.repeat(64)}`,
  image_digest: `example/fixture@sha256:${'d'.repeat(64)}`,
  image_size_bytes: 5000,
};

function sourceManifest() {
  const files = [
    { path: 'instruction.md', bytes: 12, sha256: '1'.repeat(64) },
    { path: 'solution/solve.sh', bytes: 18, sha256: '2'.repeat(64) },
    { path: 'task.toml', bytes: 30, sha256: '3'.repeat(64) },
    { path: 'tests/test.sh', bytes: 20, sha256: '4'.repeat(64) },
    { path: 'tests/test_outputs.py', bytes: 40, sha256: '5'.repeat(64) },
  ];
  const tests = files.filter(file => file.path.startsWith('tests/'));
  return {
    source_repository: 'https://github.com/laude-institute/terminal-bench-2.git',
    source_commit: 'e'.repeat(40),
    source_clean: true,
    license: { id: 'Apache-2.0', path: 'LICENSE', sha256: '6'.repeat(64) },
    task_id: task.task_id,
    tree_oid: task.source_tree_oid,
    tree_bytes: task.task_tree_bytes,
    tree_sha256: sha256(canonical(files)),
    files,
    task_config: {
      name: `terminal-bench/${task.task_id}`,
      image_ref: task.image_ref,
      agent_timeout_sec: task.agent_timeout_sec,
      verifier_timeout_sec: task.verifier_timeout_sec,
      allow_internet: true,
    },
    instruction_sha256: files[0].sha256,
    solution: { path: files[1].path, sha256: files[1].sha256 },
    tests: { files: tests, tree_sha256: sha256(canonical(tests)) },
  };
}

function fixture(mode = 'baseline', reward = mode === 'baseline' ? 0 : 1, network = 'none') {
  const admissionId = network === 'bridge' ? 'e1-019-test-admission' : 'e1-017-test-admission';
  const attemptId = `${admissionId}-${task.task_id}-${mode}`;
  const containerId = 'f'.repeat(64);
  const source = sourceManifest();
  const labels = {
    'org.mythipi.admission': admissionId,
    'org.mythipi.attempt': attemptId,
    'org.mythipi.mode': mode,
    'org.mythipi.task': task.task_id,
  };
  const startedAt = '2026-07-13T17:10:00.000Z';
  const finishedAt = '2026-07-13T17:10:04.000Z';
  const inspect = {
    Id: containerId,
    Image: task.image_id,
    Config: { WorkingDir: '/app', Env: ['PATH=/usr/bin', `MYTHIPI_ATTEMPT_ID=${attemptId}`], Labels: labels },
    HostConfig: { NetworkMode: network, Binds: null, ExtraHosts: null },
    Mounts: [],
    NetworkSettings: { Networks: { [network]: {} } },
    State: { Running: true, Status: 'running', ExitCode: 0, StartedAt: startedAt, FinishedAt: '0001-01-01T00:00:00Z' },
  };
  const verifierInspect = structuredClone(inspect);
  verifierInspect.NetworkSettings.Networks.bridge = { NetworkID: 'bridge-id' };
  const finalInspect = structuredClone(verifierInspect);
  finalInspect.State = { Running: false, Status: 'exited', ExitCode: 0, StartedAt: startedAt, FinishedAt: finishedAt };
  const commandArgv = mode === 'oracle'
    ? ['exec', '-w', '/app', containerId, '/bin/bash', '/solution/solve.sh']
    : ['exec', '-w', '/app', containerId, '/bin/true'];
  const networkTransition = network === 'bridge'
    ? { container_id: containerId, steps: [], exit_codes: [] }
    : { container_id: containerId, steps: ['disconnect:none', 'connect:bridge'], exit_codes: [0, 0] };
  const candidateStats = {
    ID: containerId.slice(0, 12),
    Name: attemptId,
    CPUPerc: '0.00%',
    MemUsage: '1MiB / 2GiB',
    NetIO: network === 'bridge' ? '5kB / 7kB' : '0B / 0B',
    BlockIO: '1kB / 2kB',
    PIDs: '2',
  };
  const raw = {
    source: Buffer.from(`${JSON.stringify(source)}\n`),
    image: Buffer.from(`${JSON.stringify([{
      Id: task.image_id,
      RepoDigests: [task.image_digest],
      RepoTags: [task.image_ref],
      Os: 'linux',
      Architecture: 'amd64',
      Size: task.image_size_bytes,
      Config: { WorkingDir: '/app' },
    }])}\n`),
    pre_inspect: Buffer.from(`${JSON.stringify([inspect])}\n`),
    pre_tests: Buffer.from('absent\n'),
    pre_solution: Buffer.from('absent\n'),
    candidate_input: Buffer.from(`${JSON.stringify({
      solution_present: mode === 'oracle',
      solution_sha256: mode === 'oracle' ? source.solution.sha256 : null,
    })}\n`),
    candidate_stdout: Buffer.from(''),
    candidate_stderr: Buffer.from(''),
    candidate_lifecycle: Buffer.from(`${JSON.stringify({
      started_at: '2026-07-13T17:10:00.500Z',
      finished_at: '2026-07-13T17:10:01.000Z',
      elapsed_ms: 500,
      exit_code: 0,
    })}\n`),
    post_tests: Buffer.from('absent\n'),
    ...(network === 'bridge' ? {
      candidate_command: Buffer.from(`${JSON.stringify({ argv: commandArgv, working_dir: '/app' })}\n`),
      candidate_diff: Buffer.from(mode === 'oracle' ? 'C /app/move.txt\n' : ''),
      candidate_stats: Buffer.from(`${JSON.stringify(candidateStats)}\n`),
    } : {}),
    verifier_tests: Buffer.from(`${JSON.stringify(source.tests)}\n`),
    network_transition: Buffer.from(`${JSON.stringify(networkTransition)}\n`),
    verifier_inspect: Buffer.from(`${JSON.stringify([verifierInspect])}\n`),
    verifier_stdout: Buffer.from('pytest output\n'),
    verifier_stderr: Buffer.from(''),
    verifier_lifecycle: Buffer.from(`${JSON.stringify({
      started_at: '2026-07-13T17:10:01.500Z',
      finished_at: '2026-07-13T17:10:03.500Z',
      elapsed_ms: 2000,
      exit_code: 0,
    })}\n`),
    reward: Buffer.from(`${reward}\n`),
    stats: Buffer.from(`${JSON.stringify({
      ID: containerId.slice(0, 12),
      Name: attemptId,
      CPUPerc: '0.01%',
      MemUsage: '2MiB / 2GiB',
      NetIO: '1kB / 2kB',
      BlockIO: '3kB / 4kB',
      PIDs: '2',
    })}\n`),
    final_inspect: Buffer.from(`${JSON.stringify([finalInspect])}\n`),
    remove: Buffer.from(`${containerId}\n`),
  };
  const expected = {
    admissionId,
    attemptId,
    repositoryCommit,
    protocolHash,
    task,
    mode,
    ...(network === 'bridge' ? {
      receiptVersion: 2,
      candidateNetwork: 'bridge',
      allowInternet: true,
      candidateCommand: { argv: commandArgv, working_dir: '/app' },
      networkTransition,
      networkDestinationObservability: 'unknown',
    } : {}),
  };
  const receipt = createExternalTaskAdmissionReceipt({ ...expected, raw });
  return { expected, raw, receipt };
}

function dispositions(value) {
  return [
    verifyExternalTaskAdmissionReceipt(value.receipt, value.raw, value.expected),
    independentlyReplayExternalTaskAdmissionReceipt(value.receipt, value.raw, value.expected),
  ];
}

test('baseline zero and oracle one are independently admitted', () => {
  for (const value of [fixture('baseline', 0), fixture('oracle', 1)]) {
    for (const result of dispositions(value)) {
      assert.equal(result.valid, true, result.errors.join('; '));
      assert.equal(result.threshold_met, true);
      assert.equal(result.disposition, 'admission_threshold_passed');
    }
  }
});

test('V2 direct-egress receipts bind command, delta, aggregate I/O, and unknown destinations', () => {
  assert.deepEqual(externalTaskObservationKeysFor(2).slice(-3), ['candidate_command', 'candidate_diff', 'candidate_stats']);
  for (const value of [fixture('baseline', 0, 'bridge'), fixture('oracle', 1, 'bridge')]) {
    assert.equal(value.receipt.schema_version, 2);
    assert.equal(value.receipt.kind, 'external-task-admission-receipt-v2');
    assert.equal(value.receipt.authority.candidate_network, 'bridge');
    assert.equal(value.receipt.authority.network_destination_observability, 'unknown');
    assert.equal(value.receipt.resource.candidate_network_io, value.receipt.mode === 'oracle' ? '5kB / 7kB' : '5kB / 7kB');
    for (const result of dispositions(value)) {
      assert.equal(result.valid, true, result.errors.join('; '));
      assert.equal(result.threshold_met, true);
    }
  }
});

test('V2 direct-egress receipts reject destination overclaims and missing candidate evidence', () => {
  const overclaim = fixture('oracle', 1, 'bridge');
  overclaim.receipt.authority.network_destination_observability = 'complete';
  overclaim.receipt.receipt_hash = hashObject(overclaim.receipt, ['receipt_hash']);
  for (const result of dispositions(overclaim)) assert.equal(result.valid, false);

  const missing = fixture('oracle', 1, 'bridge');
  delete missing.raw.candidate_stats;
  for (const result of dispositions(missing)) {
    assert.equal(result.valid, false);
    assert.match(result.errors.join('; '), /candidate_stats/);
  }

  const offline = fixture('oracle', 1, 'bridge');
  const source = JSON.parse(offline.raw.source.toString('utf8'));
  source.task_config.allow_internet = false;
  offline.raw.source = Buffer.from(`${JSON.stringify(source)}\n`);
  offline.receipt = createExternalTaskAdmissionReceipt({ ...offline.expected, raw: offline.raw });
  for (const result of dispositions(offline)) {
    assert.equal(result.valid, false);
    assert.match(result.errors.join('; '), /internet authority/);
  }
});

test('raw verifier output mutation fails both receipt verifiers', () => {
  const value = fixture('oracle', 1);
  value.raw.verifier_stdout = Buffer.from('changed\n');
  for (const result of dispositions(value)) {
    assert.equal(result.valid, false);
    assert.match(result.errors.join('; '), /observation binding/);
  }
});

test('resealed candidate network, mount, test exposure, and image mutations fail closed', () => {
  for (const mutate of [
    receipt => { receipt.authority.candidate_network = 'bridge'; },
    receipt => { receipt.authority.candidate_mount_count = 1; },
    receipt => { receipt.authority.tests_before_candidate = true; },
    receipt => { receipt.authority.network_transition.reverse(); },
    receipt => { receipt.image.resolved_id = `sha256:${'9'.repeat(64)}`; },
  ]) {
    const value = fixture('baseline', 0);
    mutate(value.receipt);
    value.receipt.receipt_hash = hashObject(value.receipt, ['receipt_hash']);
    for (const result of dispositions(value)) assert.equal(result.valid, false);
  }
});

test('integrity-valid reward misses remain threshold failures rather than infrastructure exclusions', () => {
  for (const value of [fixture('baseline', 1), fixture('oracle', 0)]) {
    for (const result of dispositions(value)) {
      assert.equal(result.valid, true, result.errors.join('; '));
      assert.equal(result.threshold_met, false);
      assert.equal(result.disposition, 'admission_threshold_failed');
    }
  }
});

test('wrong expected source and image bindings are rejected by both verifiers', () => {
  const value = fixture('oracle', 1);
  value.expected = {
    ...value.expected,
    task: { ...value.expected.task, source_tree_oid: '0'.repeat(40), image_size_bytes: 5001 },
  };
  for (const result of dispositions(value)) {
    assert.equal(result.valid, false);
    assert.match(result.errors.join('; '), /source tree|image/);
  }
});
