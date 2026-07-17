import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

export const EXTERNAL_TASK_ADMISSION_ROOT = 'runtime/task-admissions';

const schemas = new Map(await Promise.all([
  [1, '../contracts/external-task-admission-receipt.schema.json'],
  [2, '../contracts/external-task-admission-receipt-v2.schema.json'],
].map(async ([version, relative]) => [
  version,
  JSON.parse(await readFile(new URL(relative, import.meta.url), 'utf8')),
])));

const v1ObservationKeys = [
  'source',
  'image',
  'pre_inspect',
  'pre_tests',
  'pre_solution',
  'candidate_input',
  'candidate_stdout',
  'candidate_stderr',
  'candidate_lifecycle',
  'post_tests',
  'verifier_tests',
  'network_transition',
  'verifier_inspect',
  'verifier_stdout',
  'verifier_stderr',
  'verifier_lifecycle',
  'reward',
  'stats',
  'final_inspect',
  'remove',
];

const v2ObservationKeys = [
  ...v1ObservationKeys,
  'candidate_command',
  'candidate_diff',
  'candidate_stats',
];

export const externalTaskObservationKeys = [...v1ObservationKeys];

export function externalTaskObservationKeysFor(version = 1) {
  if (version === 1) return [...v1ObservationKeys];
  if (version === 2) return [...v2ObservationKeys];
  throw new Error(`unsupported external task receipt version ${version}`);
}

const credentialName = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;
const safeSourcePath = /^(?!\/)(?![A-Za-z]:)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._/-]+$/;

function artifact(bytes) {
  const value = Buffer.from(bytes);
  return { bytes: value.length, sha256: sha256(value) };
}

function parseJson(bytes, label) {
  try { return JSON.parse(Buffer.from(bytes).toString('utf8')); }
  catch (error) { throw new Error(`${label} is invalid JSON: ${error.message}`); }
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

function envNames(inspect) {
  return [...new Set((inspect?.Config?.Env || []).map(entry => String(entry).split('=', 1)[0]))].sort();
}

function credentials(inspect) {
  return envNames(inspect).filter(name => credentialName.test(name));
}

function mountCount(inspect) {
  return (inspect?.HostConfig?.Binds || []).length + (inspect?.Mounts || []).length;
}

function parsedRaw(raw, version = 1) {
  const parsed = {
    source: parseJson(raw.source, 'source manifest'),
    image: one(parseJson(raw.image, 'image inspect'), 'image inspect'),
    preInspect: one(parseJson(raw.pre_inspect, 'pre-candidate inspect'), 'pre-candidate inspect'),
    preTests: text(raw.pre_tests),
    preSolution: text(raw.pre_solution),
    candidateInput: parseJson(raw.candidate_input, 'candidate input'),
    candidateLifecycle: parseJson(raw.candidate_lifecycle, 'candidate lifecycle'),
    postTests: text(raw.post_tests),
    verifierTests: parseJson(raw.verifier_tests, 'verifier tests manifest'),
    networkTransition: parseJson(raw.network_transition, 'network transition'),
    verifierInspect: one(parseJson(raw.verifier_inspect, 'verifier inspect'), 'verifier inspect'),
    verifierLifecycle: parseJson(raw.verifier_lifecycle, 'verifier lifecycle'),
    reward: Number(text(raw.reward)),
    stats: parseJson(raw.stats, 'resource stats'),
    finalInspect: one(parseJson(raw.final_inspect, 'final inspect'), 'final inspect'),
    remove: text(raw.remove),
  };
  if (version === 2) {
    parsed.candidateCommand = parseJson(raw.candidate_command, 'candidate command');
    parsed.candidateDiff = Buffer.from(raw.candidate_diff);
    parsed.candidateStats = parseJson(raw.candidate_stats, 'candidate resource stats');
  }
  return parsed;
}

function phaseFrom(value) {
  return {
    started_at: value.started_at,
    finished_at: value.finished_at,
    elapsed_ms: value.elapsed_ms,
    exit_code: value.exit_code,
  };
}

function taskFile(source, path) {
  return source.files?.find(file => file.path === path);
}

export function createExternalTaskAdmissionReceipt({
  admissionId,
  attemptId,
  repositoryCommit,
  protocolHash,
  task,
  mode,
  raw,
  receiptVersion = 1,
  networkDestinationObservability = null,
}) {
  const parsed = parsedRaw(raw, receiptVersion);
  const source = parsed.source;
  const preInspect = parsed.preInspect;
  const finalState = parsed.finalInspect?.State || {};
  const receipt = {
    schema_version: receiptVersion,
    kind: `external-task-admission-receipt-v${receiptVersion}`,
    admission_id: admissionId,
    attempt_id: attemptId,
    mode,
    bindings: {
      repository_commit: repositoryCommit,
      protocol_hash: protocolHash,
      source_commit: source.source_commit,
    },
    task: {
      ordinal: task.ordinal,
      task_id: source.task_id,
      source_tree_oid: source.tree_oid,
      source_tree_sha256: source.tree_sha256,
      tree_bytes: source.tree_bytes,
      task_config_sha256: taskFile(source, 'task.toml')?.sha256,
      instruction_sha256: source.instruction_sha256,
      solution_sha256: source.solution?.sha256,
      tests_sha256: source.tests?.tree_sha256,
    },
    image: {
      requested_ref: task.image_ref,
      resolved_id: parsed.image.Id,
      resolved_digest: parsed.image.RepoDigests?.find(value => value === task.image_digest) || parsed.image.RepoDigests?.[0],
      os: parsed.image.Os,
      arch: parsed.image.Architecture,
      size_bytes: parsed.image.Size,
    },
    authority: {
      candidate_network: preInspect?.HostConfig?.NetworkMode,
      candidate_mount_count: mountCount(preInspect),
      candidate_credential_environment: credentials(preInspect),
      tests_before_candidate: parsed.preTests !== 'absent',
      tests_after_candidate: parsed.postTests !== 'absent',
      solution_before_candidate: parsed.preSolution !== 'absent',
      solution_injected: parsed.candidateInput?.solution_present === true,
      network_transition: structuredClone(parsed.networkTransition?.steps || []),
      verifier_network: parsed.verifierInspect?.NetworkSettings?.Networks?.bridge ? 'bridge' : 'absent',
      verifier_mount_count: mountCount(parsed.verifierInspect),
      verifier_credential_environment: credentials(parsed.verifierInspect),
      verifier_tests_sha256: parsed.verifierTests?.tree_sha256,
      working_dir: preInspect?.Config?.WorkingDir,
    },
    lifecycle: {
      candidate: phaseFrom(parsed.candidateLifecycle),
      verifier: phaseFrom(parsed.verifierLifecycle),
      container: {
        container_id: finalInspectId(parsed),
        started_at: finalState.StartedAt,
        finished_at: finalState.FinishedAt,
        elapsed_ms: Date.parse(finalState.FinishedAt) - Date.parse(finalState.StartedAt),
        exit_code: finalState.ExitCode,
        removed: parsed.remove === finalInspectId(parsed),
      },
    },
    verifier: {
      expected_reward: mode === 'baseline' ? 0 : 1,
      observed_reward: parsed.reward,
      status: parsed.verifierLifecycle?.exit_code === 0 ? 'completed' : 'failed',
    },
    resource: {
      stats_container_id: String(parsed.stats?.ID || ''),
      stats_name: String(parsed.stats?.Name || ''),
      cpu_percent: String(parsed.stats?.CPUPerc || ''),
      memory_usage: String(parsed.stats?.MemUsage || ''),
      network_io: String(parsed.stats?.NetIO || ''),
      block_io: String(parsed.stats?.BlockIO || ''),
      pids: String(parsed.stats?.PIDs || ''),
    },
    observations: Object.fromEntries(externalTaskObservationKeysFor(receiptVersion).map(key => [key, artifact(raw[key])])),
  };
  if (receiptVersion === 2) {
    receipt.candidate = {
      command_argv: structuredClone(parsed.candidateCommand.argv),
      working_dir: parsed.candidateCommand.working_dir,
      artifact_delta: artifact(parsed.candidateDiff),
    };
    receipt.authority.candidate_extra_hosts = structuredClone(preInspect?.HostConfig?.ExtraHosts || []);
    receipt.authority.network_destination_observability = networkDestinationObservability;
    receipt.resource = {
      candidate_stats_container_id: String(parsed.candidateStats?.ID || ''),
      candidate_stats_name: String(parsed.candidateStats?.Name || ''),
      candidate_network_io: String(parsed.candidateStats?.NetIO || ''),
      ...receipt.resource,
    };
  }
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  return receipt;
}

function finalInspectId(parsed) {
  return parsed.finalInspect?.Id;
}

function verifyPhase(value, label, errors) {
  const elapsed = Date.parse(value?.finished_at) - Date.parse(value?.started_at);
  if (!Number.isFinite(elapsed) || elapsed < 0 || value?.elapsed_ms !== elapsed || value?.exit_code !== 0) {
    errors.push(`${label} lifecycle mismatch`);
  }
}

function verifySource(source, expected, errors) {
  const files = source?.files;
  if (!Array.isArray(files) || !files.length) {
    errors.push('source files are missing');
    return;
  }
  const paths = files.map(file => file.path);
  if (paths.some(path => typeof path !== 'string' || !safeSourcePath.test(path))) errors.push('source path is unsafe');
  if (new Set(paths).size !== paths.length || canonical(paths) !== canonical([...paths].sort())) errors.push('source files are not unique and sorted');
  if (files.some(file => !Number.isInteger(file.bytes) || file.bytes < 0 || !/^[a-f0-9]{64}$/.test(file.sha256 || ''))) {
    errors.push('source file artifact is invalid');
  }
  const total = files.reduce((sum, file) => sum + (Number.isInteger(file.bytes) ? file.bytes : 0), 0);
  if (source.tree_bytes !== total || source.tree_sha256 !== sha256(canonical(files))) errors.push('source tree hash or byte count mismatch');
  if (source.task_id !== expected.task_id || source.tree_oid !== expected.source_tree_oid
    || source.tree_bytes !== expected.task_tree_bytes) errors.push('source tree binding mismatch');
  if (source.source_clean !== true) errors.push('source repository is not clean');
  if (expected.sourceCommit && source.source_commit !== expected.sourceCommit) errors.push('source commit mismatch');
  if (expected.sourceRepository && source.source_repository !== expected.sourceRepository) errors.push('source repository mismatch');
  if (expected.licenseId && source.license?.id !== expected.licenseId) errors.push('source license mismatch');
  if (expected.licenseHash && source.license?.sha256 !== expected.licenseHash) errors.push('source license hash mismatch');
  const taskConfig = taskFile(source, 'task.toml');
  const instruction = taskFile(source, 'instruction.md');
  const solution = taskFile(source, 'solution/solve.sh');
  const tests = files.filter(file => file.path.startsWith('tests/'));
  if (!taskConfig || !instruction || !solution || !tests.length) errors.push('required task source is missing');
  if (source.instruction_sha256 !== instruction?.sha256
    || source.solution?.path !== 'solution/solve.sh' || source.solution?.sha256 !== solution?.sha256
    || source.tests?.tree_sha256 !== sha256(canonical(tests))
    || canonical(source.tests?.files) !== canonical(tests)) errors.push('task source subset binding mismatch');
  if (source.task_config?.name !== `terminal-bench/${expected.task_id}`
    || source.task_config?.image_ref !== expected.image_ref
    || source.task_config?.agent_timeout_sec !== expected.agent_timeout_sec
    || source.task_config?.verifier_timeout_sec !== expected.verifier_timeout_sec) errors.push('task metadata binding mismatch');
  if (typeof expected.allowInternet === 'boolean'
    && source.task_config?.allow_internet !== expected.allowInternet) errors.push('task internet authority mismatch');
}

export function verifyExternalTaskAdmissionReceipt(receipt, raw, expected = {}) {
  const version = expected.receiptVersion || 1;
  const schema = schemas.get(version);
  const errors = schema ? validateSchema(schema, receipt) : [`unsupported receipt version ${version}`];
  if (receipt?.schema_version !== version || receipt?.kind !== `external-task-admission-receipt-v${version}`) {
    errors.push('receipt version mismatch');
  }
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt hash mismatch');
  for (const key of externalTaskObservationKeysFor(version)) {
    const bytes = raw?.[key];
    if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) {
      errors.push(`${key} observation bytes are missing`);
    } else if (receipt?.observations?.[key]?.bytes !== bytes.length
      || receipt?.observations?.[key]?.sha256 !== sha256(bytes)) {
      errors.push(`${key} observation binding mismatch`);
    }
  }
  if (expected.admissionId && receipt?.admission_id !== expected.admissionId) errors.push('admission identity mismatch');
  if (expected.attemptId && receipt?.attempt_id !== expected.attemptId) errors.push('attempt identity mismatch');
  if (expected.repositoryCommit && receipt?.bindings?.repository_commit !== expected.repositoryCommit) errors.push('repository commit mismatch');
  if (expected.protocolHash && receipt?.bindings?.protocol_hash !== expected.protocolHash) errors.push('protocol hash mismatch');
  if (expected.mode && receipt?.mode !== expected.mode) errors.push('attempt mode mismatch');

  try {
    const parsed = parsedRaw(raw, version);
    const task = expected.task || {};
    verifySource(parsed.source, { ...task, ...expected }, errors);
    if (receipt.task.ordinal !== task.ordinal || receipt.task.task_id !== parsed.source.task_id
      || receipt.task.source_tree_oid !== parsed.source.tree_oid || receipt.task.source_tree_sha256 !== parsed.source.tree_sha256
      || receipt.task.tree_bytes !== parsed.source.tree_bytes
      || receipt.task.task_config_sha256 !== taskFile(parsed.source, 'task.toml')?.sha256
      || receipt.task.instruction_sha256 !== parsed.source.instruction_sha256
      || receipt.task.solution_sha256 !== parsed.source.solution?.sha256
      || receipt.task.tests_sha256 !== parsed.source.tests?.tree_sha256) errors.push('receipt source reconstruction mismatch');
    if (receipt.bindings.source_commit !== parsed.source.source_commit) errors.push('receipt source commit mismatch');

    const image = parsed.image;
    if (image.Id !== task.image_id || !image.RepoDigests?.includes(task.image_digest)
      || !image.RepoTags?.includes(task.image_ref) || image.Os !== 'linux' || image.Architecture !== 'amd64'
      || image.Size !== task.image_size_bytes || receipt.image.requested_ref !== task.image_ref
      || receipt.image.resolved_id !== image.Id || receipt.image.resolved_digest !== task.image_digest
      || receipt.image.os !== image.Os || receipt.image.arch !== image.Architecture
      || receipt.image.size_bytes !== image.Size) errors.push('image binding mismatch');

    const pre = parsed.preInspect;
    const final = parsed.finalInspect;
    const labels = pre?.Config?.Labels || {};
    const candidateNetwork = expected.candidateNetwork || 'none';
    if (pre.Id !== final.Id || pre.Image !== task.image_id || final.Image !== task.image_id
      || labels['org.mythipi.admission'] !== receipt.admission_id
      || labels['org.mythipi.attempt'] !== receipt.attempt_id
      || labels['org.mythipi.mode'] !== receipt.mode
      || labels['org.mythipi.task'] !== receipt.task.task_id) errors.push('container identity or label mismatch');
    if (pre?.State?.Running !== true || pre?.HostConfig?.NetworkMode !== candidateNetwork
      || receipt.authority.candidate_network !== candidateNetwork
      || !pre?.NetworkSettings?.Networks?.[candidateNetwork]) errors.push('candidate network or state mismatch');
    if (mountCount(pre) || receipt.authority.candidate_mount_count !== 0) errors.push('candidate mount authority is nonempty');
    if (credentials(pre).length || receipt.authority.candidate_credential_environment.length) errors.push('candidate credential environment is exposed');
    if (pre?.Config?.WorkingDir === '/' || !pre?.Config?.WorkingDir
      || receipt.authority.working_dir !== pre?.Config?.WorkingDir) errors.push('candidate working directory is invalid');
    if (parsed.preTests !== 'absent' || receipt.authority.tests_before_candidate !== false
      || parsed.postTests !== 'absent' || receipt.authority.tests_after_candidate !== false) errors.push('protected tests were exposed before verifier injection');
    if (parsed.preSolution !== 'absent' || receipt.authority.solution_before_candidate !== false) errors.push('solution existed before candidate input');
    const oracle = receipt.mode === 'oracle';
    if (parsed.candidateInput?.solution_present !== oracle
      || parsed.candidateInput?.solution_sha256 !== (oracle ? parsed.source.solution?.sha256 : null)
      || receipt.authority.solution_injected !== oracle) errors.push('candidate input binding mismatch');
    verifyPhase(parsed.candidateLifecycle, 'candidate', errors);
    verifyPhase(parsed.verifierLifecycle, 'verifier', errors);
    if (canonical(receipt.lifecycle.candidate) !== canonical(phaseFrom(parsed.candidateLifecycle))
      || canonical(receipt.lifecycle.verifier) !== canonical(phaseFrom(parsed.verifierLifecycle))) errors.push('phase lifecycle reconstruction mismatch');
    if (canonical(parsed.verifierTests) !== canonical(parsed.source.tests)
      || receipt.authority.verifier_tests_sha256 !== parsed.source.tests?.tree_sha256) errors.push('protected verifier test binding mismatch');
    const verifierInspect = parsed.verifierInspect;
    const expectedTransition = expected.networkTransition || {
      container_id: pre.Id,
      steps: ['disconnect:none', 'connect:bridge'],
      exit_codes: [0, 0],
    };
    if (canonical(parsed.networkTransition) !== canonical(expectedTransition)
      || canonical(receipt.authority.network_transition) !== canonical(parsed.networkTransition.steps)) {
      errors.push('verifier network transition evidence mismatch');
    }
    if (verifierInspect.Id !== pre.Id || verifierInspect.Image !== task.image_id
      || !verifierInspect?.NetworkSettings?.Networks?.bridge) errors.push('verifier network transition mismatch');
    if (mountCount(verifierInspect) || receipt.authority.verifier_mount_count !== 0) errors.push('verifier mount authority is nonempty');
    if (credentials(verifierInspect).length || receipt.authority.verifier_credential_environment.length) errors.push('verifier credential environment is exposed');
    if (version === 2) {
      const command = parsed.candidateCommand;
      const candidateStats = parsed.candidateStats;
      const candidateStatsId = String(candidateStats?.ID || '');
      if (canonical(command) !== canonical(expected.candidateCommand)
        || !Array.isArray(command?.argv) || command.argv.length < 5
        || command.working_dir !== pre.Config.WorkingDir
        || canonical(receipt.candidate?.command_argv) !== canonical(command.argv)
        || receipt.candidate?.working_dir !== command.working_dir
        || canonical(receipt.candidate?.artifact_delta) !== canonical(artifact(parsed.candidateDiff))) {
        errors.push('candidate command or artifact delta mismatch');
      }
      if ((pre?.HostConfig?.ExtraHosts || []).length
        || receipt.authority.candidate_extra_hosts.length
        || expected.networkDestinationObservability !== 'unknown'
        || receipt.authority.network_destination_observability !== 'unknown') {
        errors.push('candidate direct-egress authority mismatch');
      }
      if (!candidateStatsId || !pre.Id.startsWith(candidateStatsId)
        || candidateStats?.Name !== receipt.attempt_id
        || receipt.resource.candidate_stats_container_id !== candidateStatsId
        || receipt.resource.candidate_stats_name !== candidateStats.Name
        || receipt.resource.candidate_network_io !== String(candidateStats.NetIO || '')) {
        errors.push('candidate network aggregate mismatch');
      }
    }
    if (![0, 1].includes(parsed.reward) || receipt.verifier.observed_reward !== parsed.reward
      || receipt.verifier.expected_reward !== (receipt.mode === 'baseline' ? 0 : 1)
      || receipt.verifier.status !== 'completed' || parsed.verifierLifecycle.exit_code !== 0) errors.push('verifier reward or lifecycle mismatch');
    if (!final?.Id || final.Id !== pre.Id || final?.State?.Status !== 'exited' || final?.State?.ExitCode !== 0
      || final?.State?.Running !== false || parsed.remove !== final.Id) errors.push('container final lifecycle or removal mismatch');
    const containerElapsed = Date.parse(final?.State?.FinishedAt) - Date.parse(final?.State?.StartedAt);
    if (!Number.isFinite(containerElapsed) || containerElapsed < 0
      || receipt.lifecycle.container.container_id !== final.Id
      || receipt.lifecycle.container.started_at !== final.State.StartedAt
      || receipt.lifecycle.container.finished_at !== final.State.FinishedAt
      || receipt.lifecycle.container.elapsed_ms !== containerElapsed
      || receipt.lifecycle.container.exit_code !== 0 || receipt.lifecycle.container.removed !== true) {
      errors.push('container lifecycle reconstruction mismatch');
    }
    const statsId = String(parsed.stats?.ID || '');
    if (!statsId || !final.Id.startsWith(statsId) || parsed.stats?.Name !== receipt.attempt_id
      || receipt.resource.stats_container_id !== statsId || receipt.resource.stats_name !== parsed.stats?.Name
      || receipt.resource.cpu_percent !== String(parsed.stats?.CPUPerc || '')
      || receipt.resource.memory_usage !== String(parsed.stats?.MemUsage || '')
      || receipt.resource.network_io !== String(parsed.stats?.NetIO || '')
      || receipt.resource.block_io !== String(parsed.stats?.BlockIO || '')
      || receipt.resource.pids !== String(parsed.stats?.PIDs || '')) errors.push('resource observation mismatch');
  } catch (error) {
    errors.push(`raw task admission reconstruction failed (${error.message})`);
  }

  const unique = [...new Set(errors)];
  const valid = unique.length === 0;
  const thresholdMet = valid && receipt?.verifier?.observed_reward === receipt?.verifier?.expected_reward;
  return {
    valid,
    threshold_met: thresholdMet,
    disposition: !valid ? 'admission_receipt_rejected'
      : thresholdMet ? 'admission_threshold_passed' : 'admission_threshold_failed',
    errors: unique,
    receipt_hash: receipt?.receipt_hash || null,
  };
}
