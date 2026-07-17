import { execFile as execFileCallback, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  EXTERNAL_TASK_ADMISSION_ROOT,
  createExternalTaskAdmissionReceipt,
  verifyExternalTaskAdmissionReceipt,
} from '../lib/external-task-admission.mjs';
import { independentlyReplayExternalTaskAdmissionReceipt } from '../lib/external-task-admission-replay.mjs';
import { createExternalAttemptAudit, verifyExternalAttemptAudit } from '../lib/external-attempt-audit.mjs';
import { independentlyReplayExternalAttemptAudit } from '../lib/external-attempt-audit-replay.mjs';
import {
  buildExternalTaskSourceManifest,
  resolveExternalTaskAdmissionProtocol,
} from '../lib/external-task-source.mjs';

const execFile = promisify(execFileCallback);
const root = process.cwd();
const live = process.argv.includes('--live');
if (!live) {
  process.stdout.write(`${JSON.stringify({ status: 'not-run', reason: 'pass --live, --source-root, and an admitted --protocol for zero-model task admission' })}\n`);
  process.exit(0);
}

function argument(name) {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`${name} requires a value`);
  return process.argv[index + 1];
}

function optionalArgument(name, fallback) {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : argument(name);
}

const sourceRoot = path.resolve(argument('--source-root'));
const protocolRef = optionalArgument('--protocol', 'config/e1-executable-task-admission-017.json').replaceAll('\\', '/');
if (!['config/e1-executable-task-admission-017.json', 'config/e1-executable-task-admission-019.json'].includes(protocolRef)) {
  throw new Error('unsupported external task admission protocol path');
}
if (execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()) {
  throw new Error('task admission requires a clean, committed worktree');
}
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const protocolBytes = execFileSync('git', ['show', `${repositoryCommit}:${protocolRef}`], { cwd: root });
const protocolDocument = JSON.parse(protocolBytes.toString('utf8'));
let inheritedProtocol = null;
if (protocolDocument.frozen_cohort?.protocol_ref) {
  const inheritedBytes = execFileSync('git', ['show', `${repositoryCommit}:${protocolDocument.frozen_cohort.protocol_ref}`], { cwd: root });
  inheritedProtocol = JSON.parse(inheritedBytes.toString('utf8'));
}
const resolvedProtocol = resolveExternalTaskAdmissionProtocol(protocolDocument, inheritedProtocol);
if (resolvedProtocol.errors.length) {
  throw new Error(`${protocolDocument.experiment_id} protocol rejection: ${resolvedProtocol.errors.join('; ')}`);
}
const protocol = resolvedProtocol.protocol;
const receiptVersion = resolvedProtocol.receipt_version;
const protocolHash = sha256(canonical(protocolDocument));
const docker = process.env.DOCKER_BIN || 'docker';
const admissionId = `${protocol.experiment_id}-${randomUUID()}`;
const runRoot = path.join(root, ...EXTERNAL_TASK_ADMISSION_ROOT.split('/'), admissionId);
await mkdir(runRoot, { recursive: true });

function gitText(args) {
  return execFileSync('git', ['-C', sourceRoot, ...args], { encoding: 'utf8' }).trim();
}

const sourceStatus = gitText(['status', '--porcelain']);
const sourceCommit = gitText(['rev-parse', 'HEAD']);
const sourceRepository = gitText(['remote', 'get-url', 'origin']);
if (sourceStatus || sourceCommit !== protocol.source.commit || sourceRepository !== protocol.source.repository) {
  throw new Error('external task source repository differs from the frozen clean source');
}
const licenseBytes = execFileSync('git', ['-C', sourceRoot, 'show', `${sourceCommit}:${protocol.source.license_ref}`]);
if (sha256(licenseBytes) !== protocol.source.license_sha256) throw new Error('external task source license hash mismatch');
const license = {
  id: protocol.source.license,
  path: protocol.source.license_ref,
  sha256: protocol.source.license_sha256,
};

async function dockerRaw(args, timeout = 30000) {
  const result = await execFile(docker, args, {
    cwd: root,
    encoding: 'buffer',
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  return { stdout: Buffer.from(result.stdout), stderr: Buffer.from(result.stderr) };
}

async function measuredDocker(args, timeout) {
  const startedAt = new Date();
  try {
    const result = await dockerRaw(args, timeout);
    const finishedAt = new Date();
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      lifecycle: {
        started_at: startedAt.toISOString(),
        finished_at: finishedAt.toISOString(),
        elapsed_ms: finishedAt.getTime() - startedAt.getTime(),
        exit_code: 0,
      },
    };
  } catch (error) {
    const finishedAt = new Date();
    return {
      stdout: Buffer.from(error.stdout || ''),
      stderr: Buffer.from(error.stderr || error.message || ''),
      lifecycle: {
        started_at: startedAt.toISOString(),
        finished_at: finishedAt.toISOString(),
        elapsed_ms: finishedAt.getTime() - startedAt.getTime(),
        exit_code: Number.isInteger(error.code) ? error.code : 124,
      },
    };
  }
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value)}\n`);
}

function artifact(bytes) {
  const value = Buffer.from(bytes);
  return { bytes: value.length, sha256: sha256(value) };
}

function auditFinding(finding) {
  return {
    valid: finding.valid,
    disposition: finding.disposition,
    errors: [...finding.errors],
  };
}

async function writeLayeredAttemptAudit({ attemptRoot, candidate, mode, raw, receipt, primary, independent }) {
  if (receiptVersion !== 2) return null;
  const candidateLifecycle = JSON.parse(raw.candidate_lifecycle.toString('utf8'));
  const verifierLifecycle = JSON.parse(raw.verifier_lifecycle.toString('utf8'));
  const facts = {
    attempt_id: receipt.attempt_id,
    task_id: candidate.task_id,
    mode,
    expected_reward: mode === 'baseline' ? 0 : 1,
    candidate: {
      state: candidateLifecycle.exit_code === 0 ? 'completed' : 'failed',
      input: artifact(raw.candidate_input),
      command_provenance: artifact(raw.candidate_command),
      stdout: artifact(raw.candidate_stdout),
      stderr: artifact(raw.candidate_stderr),
      lifecycle: candidateLifecycle,
      artifact_delta: artifact(raw.candidate_diff),
    },
    verifier: {
      state: verifierLifecycle.exit_code === 0 ? 'completed' : 'failed',
      stdout: artifact(raw.verifier_stdout),
      stderr: artifact(raw.verifier_stderr),
      lifecycle: verifierLifecycle,
      reward: verifierLifecycle.exit_code === 0 ? Number(raw.reward.toString('utf8').trim()) : null,
    },
    receipt: {
      state: primary.valid && independent.valid ? 'admitted' : 'rejected',
      receipt_hash: receipt.receipt_hash,
      primary: auditFinding(primary),
      independent: auditFinding(independent),
    },
    network: {
      state: 'aggregate_only',
      policy: artifact(protocolBytes),
      aggregate: artifact(raw.candidate_stats),
      requests: null,
      destination_observability: 'unknown',
    },
  };
  const audit = createExternalAttemptAudit(facts);
  const auditPrimary = verifyExternalAttemptAudit(audit, facts);
  const auditIndependent = independentlyReplayExternalAttemptAudit(audit, facts);
  await atomicWrite(path.join(attemptRoot, 'attempt-audit-facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
  await atomicWrite(path.join(attemptRoot, 'attempt-audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
  await atomicWrite(path.join(attemptRoot, 'attempt-audit-primary.json'), `${JSON.stringify(auditPrimary, null, 2)}\n`);
  await atomicWrite(path.join(attemptRoot, 'attempt-audit-independent.json'), `${JSON.stringify(auditIndependent, null, 2)}\n`);
  if (!auditPrimary.valid || !auditIndependent.valid) {
    throw new Error(`layered attempt audit failed: ${[...auditPrimary.errors, ...auditIndependent.errors].join('; ')}`);
  }
  return audit.audit_hash;
}

async function persistRaw(attemptRoot, raw) {
  for (const [key, bytes] of Object.entries(raw)) {
    await atomicWrite(path.join(attemptRoot, 'raw', `${key}.bin`), bytes);
  }
}

function normalizedContainerTests(output) {
  const files = output.toString('utf8').trim().split(/\r?\n/).filter(Boolean).map(line => {
    const [hash, bytes, absolute] = line.split('\t');
    if (!/^[a-f0-9]{64}$/.test(hash || '') || !/^[0-9]+$/.test(bytes || '') || !absolute?.startsWith('/tests/')) {
      throw new Error(`invalid in-container verifier manifest line: ${line}`);
    }
    return { path: `tests/${absolute.slice('/tests/'.length)}`, bytes: Number(bytes), sha256: hash };
  }).sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  return { files, tree_sha256: sha256(canonical(files)) };
}

class ThresholdError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ThresholdError';
  }
}

async function runAttempt({ candidate, source, imageRaw, mode, attemptNumber }) {
  const suffix = String(attemptNumber).padStart(2, '0');
  const attemptId = `${protocol.experiment_id}-${String(candidate.ordinal).padStart(2, '0')}-${candidate.task_id}-${mode}-${suffix}-${randomUUID().slice(0, 8)}`;
  const attemptRoot = path.join(runRoot, candidate.task_id, mode, suffix);
  const taskRoot = path.join(sourceRoot, candidate.task_id);
  const raw = { source: jsonBytes(source), image: imageRaw };
  let containerId = null;
  let stage = 'container_create';
  let removed = false;
  try {
    const command = [
      '/bin/sh', '-c',
      "trap 'exit 0' TERM INT; while :; do sleep 1; done",
    ];
    const created = await dockerRaw([
      'create', '--name', attemptId,
      '--label', `org.mythipi.admission=${admissionId}`,
      '--label', `org.mythipi.attempt=${attemptId}`,
      '--label', `org.mythipi.mode=${mode}`,
      '--label', `org.mythipi.task=${candidate.task_id}`,
      '--network', protocol.execution_contract.candidate_network,
      '--security-opt', 'no-new-privileges',
      '--cpus', String(source.task_config.cpus),
      '--memory', `${source.task_config.memory_mb}m`,
      '--pids-limit', '512',
      '--env', `MYTHIPI_ATTEMPT_ID=${attemptId}`,
      '--entrypoint', command[0],
      candidate.image_id, ...command.slice(1),
    ]);
    containerId = created.stdout.toString('utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(containerId)) throw new Error('Docker create did not return a full container ID');
    await dockerRaw(['start', containerId]);
    raw.pre_inspect = (await dockerRaw(['inspect', containerId])).stdout;
    const inspect = JSON.parse(raw.pre_inspect.toString('utf8'))[0];
    const workingDir = inspect?.Config?.WorkingDir;
    if (!workingDir || workingDir === '/') throw new Error('task image has no bounded working directory');
    raw.pre_tests = (await dockerRaw(['exec', containerId, '/bin/sh', '-c', "if [ -e /tests ]; then printf 'present\\n'; else printf 'absent\\n'; fi"])).stdout;
    raw.pre_solution = (await dockerRaw(['exec', containerId, '/bin/sh', '-c', "if [ -e /solution ]; then printf 'present\\n'; else printf 'absent\\n'; fi"])).stdout;

    stage = 'candidate_execution';
    if (mode === 'oracle') {
      await dockerRaw(['exec', containerId, 'mkdir', '-p', '/solution']);
      await dockerRaw(['cp', `${path.join(taskRoot, 'solution')}${path.sep}.`, `${containerId}:/solution`]);
      const hashOutput = (await dockerRaw(['exec', containerId, 'sha256sum', '/solution/solve.sh'])).stdout.toString('utf8').trim();
      const solutionHash = hashOutput.split(/\s+/, 1)[0];
      raw.candidate_input = jsonBytes({ solution_present: true, solution_sha256: solutionHash });
    } else {
      raw.candidate_input = jsonBytes({ solution_present: false, solution_sha256: null });
    }
    const candidateCommand = mode === 'oracle'
      ? ['exec', '-w', workingDir, containerId, '/bin/bash', '/solution/solve.sh']
      : ['exec', '-w', workingDir, containerId, '/bin/true'];
    if (receiptVersion === 2) {
      raw.candidate_command = jsonBytes({ argv: candidateCommand, working_dir: workingDir });
    }
    const candidateResult = await measuredDocker(candidateCommand, candidate.agent_timeout_sec * 1000);
    raw.candidate_stdout = candidateResult.stdout;
    raw.candidate_stderr = candidateResult.stderr;
    raw.candidate_lifecycle = jsonBytes(candidateResult.lifecycle);
    raw.post_tests = (await dockerRaw(['exec', containerId, '/bin/sh', '-c', "if [ -e /tests ]; then printf 'present\\n'; else printf 'absent\\n'; fi"])).stdout;
    if (receiptVersion === 2) {
      raw.candidate_diff = (await dockerRaw(['diff', containerId])).stdout;
      raw.candidate_stats = (await dockerRaw([
        'stats', '--no-stream', '--format', '{{json .}}', attemptId,
      ], 30000)).stdout;
    }
    if (candidateResult.lifecycle.exit_code !== 0) throw new ThresholdError(`${candidate.task_id} ${mode} candidate phase exited ${candidateResult.lifecycle.exit_code}`);

    stage = 'verifier_execution';
    await dockerRaw(['exec', containerId, 'mkdir', '-p', '/tests', '/logs/verifier']);
    await dockerRaw(['cp', `${path.join(taskRoot, 'tests')}${path.sep}.`, `${containerId}:/tests`]);
    const testManifestOutput = (await dockerRaw([
      'exec', containerId, '/bin/sh', '-c',
      "find /tests -type f | sort | while IFS= read -r file; do hash=$(sha256sum \"$file\" | cut -d' ' -f1); bytes=$(wc -c < \"$file\" | tr -d ' '); printf '%s\\t%s\\t%s\\n' \"$hash\" \"$bytes\" \"$file\"; done",
    ])).stdout;
    raw.verifier_tests = jsonBytes(normalizedContainerTests(testManifestOutput));
    if (protocol.execution_contract.candidate_network === 'none') {
      await dockerRaw(['network', 'disconnect', 'none', containerId]);
      await dockerRaw(['network', 'connect', 'bridge', containerId]);
      raw.network_transition = jsonBytes({
        container_id: containerId,
        steps: ['disconnect:none', 'connect:bridge'],
        exit_codes: [0, 0],
      });
    } else {
      raw.network_transition = jsonBytes({ container_id: containerId, steps: [], exit_codes: [] });
    }
    raw.verifier_inspect = (await dockerRaw(['inspect', containerId])).stdout;
    await dockerRaw(['exec', containerId, 'rm', '-f', '/logs/verifier/reward.txt']);
    const verifierResult = await measuredDocker(
      ['exec', '-w', workingDir, containerId, '/bin/bash', '/tests/test.sh'],
      candidate.verifier_timeout_sec * 1000,
    );
    raw.verifier_stdout = verifierResult.stdout;
    raw.verifier_stderr = verifierResult.stderr;
    raw.verifier_lifecycle = jsonBytes(verifierResult.lifecycle);
    if (verifierResult.lifecycle.exit_code !== 0) throw new Error(`${candidate.task_id} ${mode} verifier exited ${verifierResult.lifecycle.exit_code}`);
    raw.reward = (await dockerRaw(['exec', containerId, 'cat', '/logs/verifier/reward.txt'])).stdout;
    raw.stats = (await dockerRaw([
      'stats', '--no-stream', '--format', '{{json .}}', attemptId,
    ], 30000)).stdout;

    stage = 'container_cleanup';
    await dockerRaw(['stop', '--time', '5', containerId], 15000);
    raw.final_inspect = (await dockerRaw(['inspect', containerId])).stdout;
    raw.remove = (await dockerRaw(['rm', containerId])).stdout;
    removed = true;
    await persistRaw(attemptRoot, raw);

    stage = 'receipt_verification';
    const expected = {
      admissionId,
      attemptId,
      repositoryCommit,
      protocolHash,
      sourceCommit,
      sourceRepository,
      licenseId: protocol.source.license,
      licenseHash: protocol.source.license_sha256,
      task: candidate,
      mode,
      receiptVersion,
      candidateNetwork: protocol.execution_contract.candidate_network,
      allowInternet: receiptVersion === 2 ? true : undefined,
      candidateCommand: receiptVersion === 2
        ? JSON.parse(raw.candidate_command.toString('utf8'))
        : undefined,
      networkTransition: JSON.parse(raw.network_transition.toString('utf8')),
      networkDestinationObservability: receiptVersion === 2 ? 'unknown' : undefined,
    };
    const receipt = createExternalTaskAdmissionReceipt({ ...expected, raw });
    await atomicWrite(path.join(attemptRoot, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
    const primary = verifyExternalTaskAdmissionReceipt(receipt, raw, expected);
    const independent = independentlyReplayExternalTaskAdmissionReceipt(receipt, raw, expected);
    await atomicWrite(path.join(attemptRoot, 'primary-verification.json'), `${JSON.stringify(primary, null, 2)}\n`);
    await atomicWrite(path.join(attemptRoot, 'independent-replay.json'), `${JSON.stringify(independent, null, 2)}\n`);
    if (!primary.valid || !independent.valid || primary.disposition !== independent.disposition) {
      throw new Error(`task admission receipt verification failed: ${[...primary.errors, ...independent.errors].join('; ')}`);
    }
    const attemptAuditHash = await writeLayeredAttemptAudit({
      attemptRoot,
      candidate,
      mode,
      raw,
      receipt,
      primary,
      independent,
    });
    if (!primary.threshold_met || !independent.threshold_met) {
      throw new ThresholdError(`${candidate.task_id} ${mode} observed reward ${receipt.verifier.observed_reward}, expected ${receipt.verifier.expected_reward}`);
    }
    return {
      attempt_id: attemptId,
      attempt_number: attemptNumber,
      mode,
      receipt_hash: receipt.receipt_hash,
      reward: receipt.verifier.observed_reward,
      relative_root: path.relative(runRoot, attemptRoot).replaceAll('\\', '/'),
      primary: primary.disposition,
      independent: independent.disposition,
      attempt_audit_hash: attemptAuditHash,
    };
  } catch (error) {
    if (containerId && !removed) {
      try { await dockerRaw(['stop', '--time', '2', containerId], 10000); } catch {}
      try { raw.final_inspect ||= (await dockerRaw(['inspect', containerId])).stdout; } catch {}
      try { raw.remove ||= (await dockerRaw(['rm', '-f', containerId])).stdout; removed = true; } catch {}
    }
    await persistRaw(attemptRoot, raw);
    const failure = {
      schema_version: 1,
      kind: 'external-task-admission-failure-v1',
      admission_id: admissionId,
      attempt_id: attemptId,
      repository_commit: repositoryCommit,
      protocol_hash: protocolHash,
      task_id: candidate.task_id,
      mode,
      attempt_number: attemptNumber,
      stage,
      classification: error instanceof ThresholdError ? 'admission_threshold_failed' : 'infra_excluded',
      error: error.message,
      retained_observations: Object.keys(raw).sort(),
      model_requests: 0,
    };
    await atomicWrite(path.join(attemptRoot, 'failure.json'), `${JSON.stringify(failure, null, 2)}\n`);
    error.failure = failure;
    throw error;
  }
}

async function runWithPolicy(input) {
  const failures = [];
  for (let attemptNumber = 1; attemptNumber <= 2; attemptNumber += 1) {
    try {
      return { result: await runAttempt({ ...input, attemptNumber }), failures };
    } catch (error) {
      failures.push(error.failure);
      if (error instanceof ThresholdError || attemptNumber === 2) throw error;
      process.stdout.write(`${JSON.stringify({
        status: 'infrastructure-retry',
        task_id: input.candidate.task_id,
        mode: input.mode,
        attempt_number: attemptNumber,
        error: error.message,
        model_requests: 0,
      })}\n`);
    }
  }
  throw new Error('unreachable admission retry state');
}

const preflight = {
  schema_version: 1,
  kind: 'external-task-admission-preflight-v1',
  admission_id: admissionId,
  repository_commit: repositoryCommit,
  protocol_hash: protocolHash,
  protocol_ref: protocolRef,
  receipt_version: receiptVersion,
  source_repository: sourceRepository,
  source_commit: sourceCommit,
  source_clean: true,
  license_sha256: protocol.source.license_sha256,
  candidates: [],
  model_requests: 0,
};
const prepared = [];
for (const candidate of protocol.candidates) {
  const treeOid = gitText(['rev-parse', `${sourceCommit}:${candidate.task_id}`]);
  const source = await buildExternalTaskSourceManifest({
    sourceRoot,
    sourceRepository,
    sourceCommit,
    sourceClean: true,
    license,
    candidate,
    treeOid,
  });
  const imageRaw = (await dockerRaw(['image', 'inspect', candidate.image_id])).stdout;
  const image = JSON.parse(imageRaw.toString('utf8'))[0];
  if (image?.Id !== candidate.image_id || !image?.RepoDigests?.includes(candidate.image_digest)
    || !image?.RepoTags?.includes(candidate.image_ref) || image?.Os !== 'linux'
    || image?.Architecture !== 'amd64' || image?.Size !== candidate.image_size_bytes) {
    throw new Error(`${candidate.task_id}: local image differs from the frozen identity`);
  }
  prepared.push({ candidate, source, imageRaw });
  preflight.candidates.push({
    ordinal: candidate.ordinal,
    task_id: candidate.task_id,
    source_tree_oid: treeOid,
    source_tree_sha256: source.tree_sha256,
    image_id: image.Id,
    image_digest: candidate.image_digest,
  });
}
preflight.preflight_hash = hashObject(preflight, ['preflight_hash']);
await atomicWrite(path.join(runRoot, 'preflight.json'), `${JSON.stringify(preflight, null, 2)}\n`);

const tasks = [];
try {
  for (const input of prepared) {
    const baseline = await runWithPolicy({ ...input, mode: 'baseline' });
    const oracle = await runWithPolicy({ ...input, mode: 'oracle' });
    const taskRecord = {
      ordinal: input.candidate.ordinal,
      task_id: input.candidate.task_id,
      source_tree_sha256: input.source.tree_sha256,
      baseline: baseline.result,
      oracle: oracle.result,
      infrastructure_failures: [...baseline.failures, ...oracle.failures],
    };
    taskRecord.task_record_hash = hashObject(taskRecord, ['task_record_hash']);
    await atomicWrite(path.join(runRoot, input.candidate.task_id, 'task-admission.json'), `${JSON.stringify(taskRecord, null, 2)}\n`);
    tasks.push(taskRecord);
    process.stdout.write(`${JSON.stringify({
      status: 'task-admitted',
      ordinal: input.candidate.ordinal,
      task_id: input.candidate.task_id,
      baseline_reward: baseline.result.reward,
      oracle_reward: oracle.result.reward,
      model_requests: 0,
    })}\n`);
  }
  const cohort = {
    schema_version: 1,
    kind: 'external-task-admission-cohort-v1',
    admission_id: admissionId,
    repository_commit: repositoryCommit,
    protocol_hash: protocolHash,
    protocol_ref: protocolRef,
    receipt_version: receiptVersion,
    source_commit: sourceCommit,
    preflight_hash: preflight.preflight_hash,
    tasks,
    tasks_admitted: tasks.length,
    status: tasks.length === protocol.candidates.length ? 'admitted' : 'incomplete',
    model_requests: 0,
    network_destination_observability: receiptVersion === 2 ? 'unknown' : 'not_applicable',
  };
  cohort.cohort_hash = hashObject(cohort, ['cohort_hash']);
  await atomicWrite(path.join(runRoot, 'cohort.json'), `${JSON.stringify(cohort, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify({
    status: 'cohort-admitted',
    admission_id: admissionId,
    run_root: path.relative(root, runRoot).replaceAll('\\', '/'),
    tasks_admitted: cohort.tasks_admitted,
    cohort_hash: cohort.cohort_hash,
    model_requests: 0,
  })}\n`);
} catch (error) {
  const failure = {
    schema_version: 1,
    kind: 'external-task-admission-cohort-failure-v1',
    admission_id: admissionId,
    repository_commit: repositoryCommit,
    protocol_hash: protocolHash,
    tasks_completed: tasks.length,
    error: error.message,
    model_requests: 0,
  };
  await atomicWrite(path.join(runRoot, 'failure.json'), `${JSON.stringify(failure, null, 2)}\n`);
  throw error;
}
