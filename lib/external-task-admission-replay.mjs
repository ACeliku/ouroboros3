import { canonical, hashObject, sha256 } from './canonical.mjs';

const v1Keys = [
  'source', 'image', 'pre_inspect', 'pre_tests', 'pre_solution', 'candidate_input',
  'candidate_stdout', 'candidate_stderr', 'candidate_lifecycle', 'post_tests',
  'verifier_tests', 'network_transition', 'verifier_inspect', 'verifier_stdout', 'verifier_stderr',
  'verifier_lifecycle', 'reward', 'stats', 'final_inspect', 'remove',
];
const v2Keys = [...v1Keys, 'candidate_command', 'candidate_diff', 'candidate_stats'];
const credential = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;

function json(raw, key) {
  return JSON.parse(Buffer.from(raw[key]).toString('utf8'));
}

function one(value) {
  if (!Array.isArray(value) || value.length !== 1 || !value[0] || typeof value[0] !== 'object') {
    throw new Error('expected one Docker object');
  }
  return value[0];
}

function trimmed(raw, key) {
  return Buffer.from(raw[key]).toString('utf8').trim();
}

function envCredentials(inspect) {
  return (inspect?.Config?.Env || [])
    .map(value => String(value).split('=', 1)[0])
    .filter(name => credential.test(name));
}

function mounts(inspect) {
  return (inspect?.HostConfig?.Binds || []).length + (inspect?.Mounts || []).length;
}

function validPhase(value) {
  const elapsed = Date.parse(value?.finished_at) - Date.parse(value?.started_at);
  return Number.isFinite(elapsed) && elapsed >= 0 && value?.elapsed_ms === elapsed && value?.exit_code === 0;
}

function receiptPhase(value) {
  return {
    started_at: value.started_at,
    finished_at: value.finished_at,
    elapsed_ms: value.elapsed_ms,
    exit_code: value.exit_code,
  };
}

export function independentlyReplayExternalTaskAdmissionReceipt(receipt, raw, expected = {}) {
  const errors = [];
  const version = expected.receiptVersion || 1;
  const keys = version === 2 ? v2Keys : v1Keys;
  if (receipt?.schema_version !== version || receipt?.kind !== `external-task-admission-receipt-v${version}`) errors.push('receipt identity mismatch');
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt seal mismatch');
  for (const key of keys) {
    const bytes = raw?.[key];
    if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) {
      errors.push(`${key} observation missing`);
      continue;
    }
    if (receipt?.observations?.[key]?.bytes !== bytes.length
      || receipt?.observations?.[key]?.sha256 !== sha256(bytes)) errors.push(`${key} observation binding mismatch`);
  }
  if (expected.admissionId && receipt?.admission_id !== expected.admissionId) errors.push('admission mismatch');
  if (expected.attemptId && receipt?.attempt_id !== expected.attemptId) errors.push('attempt mismatch');
  if (expected.repositoryCommit && receipt?.bindings?.repository_commit !== expected.repositoryCommit) errors.push('repository mismatch');
  if (expected.protocolHash && receipt?.bindings?.protocol_hash !== expected.protocolHash) errors.push('protocol mismatch');
  if (expected.mode && receipt?.mode !== expected.mode) errors.push('mode mismatch');

  try {
    const task = expected.task || {};
    const source = json(raw, 'source');
    const image = one(json(raw, 'image'));
    const pre = one(json(raw, 'pre_inspect'));
    const candidateInput = json(raw, 'candidate_input');
    const candidateLife = json(raw, 'candidate_lifecycle');
    const verifierTests = json(raw, 'verifier_tests');
    const networkTransition = json(raw, 'network_transition');
    const verifierInspect = one(json(raw, 'verifier_inspect'));
    const verifierLife = json(raw, 'verifier_lifecycle');
    const reward = Number(trimmed(raw, 'reward'));
    const stats = json(raw, 'stats');
    const final = one(json(raw, 'final_inspect'));
    const candidateCommand = version === 2 ? json(raw, 'candidate_command') : null;
    const candidateDiff = version === 2 ? Buffer.from(raw.candidate_diff) : null;
    const candidateStats = version === 2 ? json(raw, 'candidate_stats') : null;
    const files = source.files;
    const paths = Array.isArray(files) ? files.map(file => file.path) : [];
    const bytes = Array.isArray(files) ? files.reduce((sum, file) => sum + file.bytes, 0) : -1;
    const tests = Array.isArray(files) ? files.filter(file => file.path.startsWith('tests/')) : [];
    const taskConfig = Array.isArray(files) ? files.find(file => file.path === 'task.toml') : null;
    const instruction = Array.isArray(files) ? files.find(file => file.path === 'instruction.md') : null;
    const solution = Array.isArray(files) ? files.find(file => file.path === 'solution/solve.sh') : null;
    if (!Array.isArray(files) || !files.length || new Set(paths).size !== paths.length
      || canonical(paths) !== canonical([...paths].sort()) || bytes !== source.tree_bytes
      || source.tree_sha256 !== sha256(canonical(files))) errors.push('source tree replay mismatch');
    if (source.task_id !== task.task_id || source.tree_oid !== task.source_tree_oid
      || source.tree_bytes !== task.task_tree_bytes || receipt.task?.source_tree_oid !== source.tree_oid
      || receipt.task?.source_tree_sha256 !== source.tree_sha256 || receipt.task?.tree_bytes !== source.tree_bytes) {
      errors.push('source tree expected binding mismatch');
    }
    if (source.source_clean !== true || receipt.bindings?.source_commit !== source.source_commit
      || (expected.sourceCommit && source.source_commit !== expected.sourceCommit)
      || (expected.sourceRepository && source.source_repository !== expected.sourceRepository)
      || (expected.licenseId && source.license?.id !== expected.licenseId)
      || (expected.licenseHash && source.license?.sha256 !== expected.licenseHash)) errors.push('source authority replay mismatch');
    if (!taskConfig || !instruction || !solution || !tests.length
      || source.instruction_sha256 !== instruction?.sha256 || source.solution?.sha256 !== solution?.sha256
      || source.tests?.tree_sha256 !== sha256(canonical(tests))
      || canonical(source.tests?.files) !== canonical(tests)
      || receipt.task?.task_config_sha256 !== taskConfig?.sha256
      || receipt.task?.instruction_sha256 !== instruction?.sha256
      || receipt.task?.solution_sha256 !== solution?.sha256
      || receipt.task?.tests_sha256 !== source.tests?.tree_sha256) errors.push('source subset replay mismatch');
    if (source.task_config?.name !== `terminal-bench/${task.task_id}`
      || source.task_config?.image_ref !== task.image_ref
      || source.task_config?.agent_timeout_sec !== task.agent_timeout_sec
      || source.task_config?.verifier_timeout_sec !== task.verifier_timeout_sec
      || receipt.task?.ordinal !== task.ordinal || receipt.task?.task_id !== task.task_id) errors.push('task metadata replay mismatch');
    if (typeof expected.allowInternet === 'boolean'
      && source.task_config?.allow_internet !== expected.allowInternet) errors.push('task internet authority replay mismatch');

    if (image.Id !== task.image_id || !image.RepoDigests?.includes(task.image_digest)
      || !image.RepoTags?.includes(task.image_ref) || image.Os !== 'linux' || image.Architecture !== 'amd64'
      || image.Size !== task.image_size_bytes || receipt.image?.requested_ref !== task.image_ref
      || receipt.image?.resolved_id !== image.Id || receipt.image?.resolved_digest !== task.image_digest
      || receipt.image?.size_bytes !== image.Size) errors.push('image replay mismatch');
    const labels = pre?.Config?.Labels || {};
    const candidateNetwork = expected.candidateNetwork || 'none';
    if (pre.Id !== final.Id || pre.Image !== task.image_id || final.Image !== task.image_id
      || labels['org.mythipi.admission'] !== receipt.admission_id
      || labels['org.mythipi.attempt'] !== receipt.attempt_id
      || labels['org.mythipi.mode'] !== receipt.mode
      || labels['org.mythipi.task'] !== task.task_id) errors.push('container replay identity mismatch');
    if (pre?.State?.Running !== true || pre?.HostConfig?.NetworkMode !== candidateNetwork
      || receipt.authority?.candidate_network !== candidateNetwork || !pre?.NetworkSettings?.Networks?.[candidateNetwork]
      || mounts(pre) !== 0
      || receipt.authority?.candidate_mount_count !== 0 || envCredentials(pre).length
      || receipt.authority?.candidate_credential_environment?.length
      || !pre?.Config?.WorkingDir || pre.Config.WorkingDir === '/'
      || receipt.authority?.working_dir !== pre.Config.WorkingDir) errors.push('candidate authority replay mismatch');
    if (trimmed(raw, 'pre_tests') !== 'absent' || trimmed(raw, 'post_tests') !== 'absent'
      || trimmed(raw, 'pre_solution') !== 'absent' || receipt.authority?.tests_before_candidate !== false
      || receipt.authority?.tests_after_candidate !== false || receipt.authority?.solution_before_candidate !== false) {
      errors.push('candidate isolation replay mismatch');
    }
    const oracle = receipt.mode === 'oracle';
    if (candidateInput.solution_present !== oracle
      || candidateInput.solution_sha256 !== (oracle ? source.solution?.sha256 : null)
      || receipt.authority?.solution_injected !== oracle) errors.push('candidate input replay mismatch');
    if (!validPhase(candidateLife) || !validPhase(verifierLife)
      || canonical(receipt.lifecycle?.candidate) !== canonical(receiptPhase(candidateLife))
      || canonical(receipt.lifecycle?.verifier) !== canonical(receiptPhase(verifierLife))) errors.push('phase lifecycle replay mismatch');
    const expectedTransition = expected.networkTransition || {
      container_id: pre.Id,
      steps: ['disconnect:none', 'connect:bridge'],
      exit_codes: [0, 0],
    };
    if (canonical(verifierTests) !== canonical(source.tests)
      || receipt.authority?.verifier_tests_sha256 !== source.tests?.tree_sha256
      || canonical(networkTransition) !== canonical(expectedTransition)
      || canonical(receipt.authority?.network_transition) !== canonical(networkTransition.steps)
      || verifierInspect.Id !== pre.Id || !verifierInspect?.NetworkSettings?.Networks?.bridge
      || mounts(verifierInspect) !== 0 || receipt.authority?.verifier_mount_count !== 0
      || envCredentials(verifierInspect).length || receipt.authority?.verifier_credential_environment?.length) {
      errors.push('verifier authority replay mismatch');
    }
    if (version === 2) {
      const candidateStatsId = String(candidateStats?.ID || '');
      const delta = { bytes: candidateDiff.length, sha256: sha256(candidateDiff) };
      if (canonical(candidateCommand) !== canonical(expected.candidateCommand)
        || !Array.isArray(candidateCommand?.argv) || candidateCommand.argv.length < 5
        || candidateCommand.working_dir !== pre.Config.WorkingDir
        || canonical(receipt.candidate?.command_argv) !== canonical(candidateCommand.argv)
        || receipt.candidate?.working_dir !== candidateCommand.working_dir
        || canonical(receipt.candidate?.artifact_delta) !== canonical(delta)) {
        errors.push('candidate command or delta replay mismatch');
      }
      if ((pre?.HostConfig?.ExtraHosts || []).length || receipt.authority?.candidate_extra_hosts?.length
        || expected.networkDestinationObservability !== 'unknown'
        || receipt.authority?.network_destination_observability !== 'unknown') {
        errors.push('candidate destination authority replay mismatch');
      }
      if (!candidateStatsId || !pre.Id.startsWith(candidateStatsId) || candidateStats?.Name !== receipt.attempt_id
        || receipt.resource?.candidate_stats_container_id !== candidateStatsId
        || receipt.resource?.candidate_stats_name !== candidateStats.Name
        || receipt.resource?.candidate_network_io !== String(candidateStats.NetIO || '')) {
        errors.push('candidate network aggregate replay mismatch');
      }
    }
    const expectedReward = receipt.mode === 'baseline' ? 0 : 1;
    if (![0, 1].includes(reward) || receipt.verifier?.observed_reward !== reward
      || receipt.verifier?.expected_reward !== expectedReward || receipt.verifier?.status !== 'completed'
      || verifierLife.exit_code !== 0) errors.push('reward replay mismatch');
    const containerElapsed = Date.parse(final?.State?.FinishedAt) - Date.parse(final?.State?.StartedAt);
    if (final?.State?.Running !== false || final?.State?.Status !== 'exited' || final?.State?.ExitCode !== 0
      || trimmed(raw, 'remove') !== final.Id || !Number.isFinite(containerElapsed) || containerElapsed < 0
      || receipt.lifecycle?.container?.container_id !== final.Id
      || receipt.lifecycle?.container?.started_at !== final.State.StartedAt
      || receipt.lifecycle?.container?.finished_at !== final.State.FinishedAt
      || receipt.lifecycle?.container?.elapsed_ms !== containerElapsed
      || receipt.lifecycle?.container?.exit_code !== 0 || receipt.lifecycle?.container?.removed !== true) {
      errors.push('container lifecycle replay mismatch');
    }
    const statsId = String(stats.ID || '');
    if (!final.Id.startsWith(statsId) || stats.Name !== receipt.attempt_id
      || receipt.resource?.stats_container_id !== statsId || receipt.resource?.stats_name !== stats.Name
      || receipt.resource?.cpu_percent !== String(stats.CPUPerc || '')
      || receipt.resource?.memory_usage !== String(stats.MemUsage || '')
      || receipt.resource?.network_io !== String(stats.NetIO || '')
      || receipt.resource?.block_io !== String(stats.BlockIO || '')
      || receipt.resource?.pids !== String(stats.PIDs || '')) errors.push('resource replay mismatch');
  } catch (error) {
    errors.push(`independent task replay failed (${error.message})`);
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
