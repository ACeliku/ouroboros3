import { canonical, hashObject, sha256 } from './canonical.mjs';

export const TASK_SUBSTRATE_VERSION = 'delegation-task-substrate-v1';
export const TASK_SUBSTRATE_SEED = 'phoenix-e1-064-two-domain-task-substrate-v1';
export const TB_SOURCE_COMMIT = '2fd12b88aafdd04a52c298e3940bcb189f9766d6';
export const SWE_DATASET_REVISION = 'c104f840cc67f8b6eec6f759ebc8b2693d585d4a';
export const SWE_DATASET_INDEX_HASH = '04d7ec9b5b15c926020b75d98634192d0035dde5fe4fb666757d55afad196963';
export const SWE_HARNESS_COMMIT = '726c5461e2ef52d83cf1ea2107870a8bb3328d57';
export const MAIN_TASKS_PER_DOMAIN = 10;
export const RESERVE_TASKS_PER_DOMAIN = 10;

export const OUTCOME_EXPOSED_TB_TASKS = Object.freeze([
  'constraints-scheduling',
  'polyglot-c-py',
  'tune-mjcf',
  'extract-elf',
  'sanitize-git-repo',
  'regex-log',
  'chess-best-move',
  'llm-inference-batching-scheduler',
  'sqlite-db-truncate',
  'query-optimize',
]);

export const OUTCOME_EXPOSED_SWE_TASKS = Object.freeze([
  'django__django-14631',
]);

const HASH = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const MODELS = Object.freeze(['gpt-5.6-luna', 'gpt-5.6-terra', 'gpt-5.6-sol']);
const EFFORTS = Object.freeze(['low', 'medium', 'high', 'xhigh']);
const PROHIBITED_SELECTION_KEYS = /^(?:reward|rewards|outcome|outcomes|score|scores|success|accuracy|cost|costs|difficulty|category|model_output|transcript)$/i;

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

function assertExactKeys(value, keys, label) {
  assertObject(value, label);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (canonical(actual) !== canonical(expected)) {
    throw new Error(`${label} fields differ: ${actual.join(',')}`);
  }
}

function assertString(value, label) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty string`);
  }
}

function assertHash(value, label) {
  if (typeof value !== 'string' || !HASH.test(value)) {
    throw new TypeError(`${label} must be SHA-256`);
  }
}

function assertCommit(value, label) {
  if (typeof value !== 'string' || !COMMIT.test(value)) {
    throw new TypeError(`${label} must be a commit hash`);
  }
}

function hasProhibitedSelectionKey(value) {
  if (Array.isArray(value)) return value.some(hasProhibitedSelectionKey);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => PROHIBITED_SELECTION_KEYS.test(key)
    || hasProhibitedSelectionKey(child));
}

function seal(value, hashField) {
  value[hashField] = hashObject(value, [hashField]);
  return value;
}

export function deriveSweImageTag(instanceId) {
  assertString(instanceId, 'SWE instance ID');
  return `swebench/sweb.eval.x86_64.${instanceId.toLowerCase()}:latest`
    .replaceAll('__', '_1776_');
}

function tomlSection(text, name) {
  const lines = text.split(/\r?\n/);
  const body = [];
  let active = false;
  for (const line of lines) {
    const heading = line.match(/^\[([^\]]+)\]\s*$/)?.[1];
    if (heading) {
      if (active) break;
      active = heading === name;
    } else if (active) body.push(line);
  }
  return body.join('\n');
}

function tomlString(section, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return section.match(new RegExp(`^${escaped}\\s*=\\s*"([^"]+)"\\s*$`, 'm'))?.[1] ?? null;
}

function tomlPositiveInteger(section, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const raw = section.match(new RegExp(`^${escaped}\\s*=\\s*([0-9]+(?:\\.[0-9]+)?)\\s*$`, 'm'))?.[1];
  if (!raw) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

export function parseTbTaskManifest(text) {
  assertString(text, 'TB task manifest');
  const environment = tomlSection(text, 'environment');
  const verifier = tomlSection(text, 'verifier');
  const agent = tomlSection(text, 'agent');
  const imageRef = tomlString(environment, 'docker_image');
  const verifierTimeout = tomlPositiveInteger(verifier, 'timeout_sec');
  const agentTimeout = tomlPositiveInteger(agent, 'timeout_sec');
  if (!imageRef || !verifierTimeout || !agentTimeout) {
    throw new Error('TB task manifest lacks image or integer timeouts');
  }
  return {
    image_ref: imageRef,
    agent_timeout_sec: agentTimeout,
    verifier_timeout_sec: verifierTimeout,
  };
}

export function buildSweEligibleFrame(index) {
  assertExactKeys(index, [
    'schema_version', 'kind', 'dataset_revision', 'split', 'task_count',
    'raw_task_content_retained', 'tasks', 'index_hash',
  ], 'SWE dataset index');
  if (index.schema_version !== 1
    || index.kind !== 'swe-bench-verified-task-index-v1'
    || index.dataset_revision !== SWE_DATASET_REVISION
    || index.split !== 'test'
    || index.task_count !== 500
    || index.raw_task_content_retained !== false
    || !Array.isArray(index.tasks)
    || index.tasks.length !== 500
    || index.index_hash !== SWE_DATASET_INDEX_HASH
    || index.index_hash !== hashObject(index, ['index_hash'])) {
    throw new Error('SWE dataset index identity mismatch');
  }
  const tasks = index.tasks.map(row => {
    assertCommit(row.base_commit, 'SWE base commit');
    assertString(row.instance_id, 'SWE instance ID');
    assertString(row.repo, 'SWE repository');
    assertObject(row.content, 'SWE content metadata');
    assertObject(row.tests, 'SWE tests metadata');
    const sourceBinding = {
      dataset_revision: index.dataset_revision,
      repo: row.repo,
      version: row.version ?? null,
      base_commit: row.base_commit,
      environment_setup_commit: row.environment_setup_commit ?? null,
      image_tag: deriveSweImageTag(row.instance_id),
      content: structuredClone(row.content),
      tests: structuredClone(row.tests),
    };
    return {
      task_id: row.instance_id,
      task_digest: sha256(canonical(sourceBinding)),
      source_binding: sourceBinding,
    };
  }).sort((left, right) => left.task_id.localeCompare(right.task_id));
  if (new Set(tasks.map(task => task.task_id)).size !== 500) {
    throw new Error('SWE eligible frame contains duplicate task IDs');
  }
  return seal({
    schema_version: 1,
    kind: 'delegation-campaign-eligible-frame-v1',
    benchmark_id: 'swe-bench-verified-pinned',
    source_revision: SWE_DATASET_REVISION,
    raw_task_content_retained: false,
    task_count: tasks.length,
    tasks,
    frame_hash: '',
  }, 'frame_hash');
}

export function buildTbEligibleFrame({ sourceCommit, taskRows }) {
  assertCommit(sourceCommit, 'TB source commit');
  if (sourceCommit !== TB_SOURCE_COMMIT) throw new Error('TB source commit drift');
  if (!Array.isArray(taskRows) || taskRows.length !== 89) {
    throw new Error('TB eligible frame must contain exactly 89 tasks');
  }
  const tasks = taskRows.map(row => {
    assertExactKeys(row, [
      'task_id', 'source_tree_oid', 'task_manifest_sha256', 'image_ref',
      'agent_timeout_sec', 'verifier_timeout_sec',
    ], 'TB task row');
    assertString(row.task_id, 'TB task ID');
    if (!/^[a-f0-9]{40}$/.test(row.source_tree_oid)) throw new Error('TB tree OID is invalid');
    assertHash(row.task_manifest_sha256, 'TB task manifest hash');
    assertString(row.image_ref, 'TB image ref');
    for (const key of ['agent_timeout_sec', 'verifier_timeout_sec']) {
      if (!Number.isInteger(row[key]) || row[key] < 1) throw new Error(`TB ${key} is invalid`);
    }
    const sourceBinding = {
      source_commit: sourceCommit,
      source_tree_oid: row.source_tree_oid,
      task_manifest_sha256: row.task_manifest_sha256,
      image_ref: row.image_ref,
      agent_timeout_sec: row.agent_timeout_sec,
      verifier_timeout_sec: row.verifier_timeout_sec,
    };
    return {
      task_id: row.task_id,
      task_digest: sha256(canonical(sourceBinding)),
      source_binding: sourceBinding,
    };
  }).sort((left, right) => left.task_id.localeCompare(right.task_id));
  if (new Set(tasks.map(task => task.task_id)).size !== 89) {
    throw new Error('TB eligible frame contains duplicate task IDs');
  }
  return seal({
    schema_version: 1,
    kind: 'delegation-campaign-eligible-frame-v1',
    benchmark_id: 'terminal-bench-source-2fd12b88',
    source_revision: sourceCommit,
    raw_task_content_retained: false,
    task_count: tasks.length,
    tasks,
    frame_hash: '',
  }, 'frame_hash');
}

export function buildRewardBlindSlice({
  frame,
  excludedTaskIds,
  seed = TASK_SUBSTRATE_SEED,
  mainSize = MAIN_TASKS_PER_DOMAIN,
  reserveSize = RESERVE_TASKS_PER_DOMAIN,
}) {
  assertObject(frame, 'eligible frame');
  assertHash(frame.frame_hash, 'eligible frame hash');
  if (frame.frame_hash !== hashObject(frame, ['frame_hash'])) throw new Error('eligible frame hash drift');
  assertString(seed, 'selection seed');
  if (!Array.isArray(excludedTaskIds) || excludedTaskIds.some(id => typeof id !== 'string' || !id)) {
    throw new TypeError('excluded task IDs must be strings');
  }
  if (!Number.isInteger(mainSize) || mainSize < 1 || !Number.isInteger(reserveSize) || reserveSize < 1) {
    throw new Error('slice sizes must be positive integers');
  }
  if (hasProhibitedSelectionKey(frame.tasks)) throw new Error('eligible frame contains prohibited selection fields');
  const excluded = new Set(excludedTaskIds);
  const candidates = frame.tasks.filter(task => !excluded.has(task.task_id));
  if (candidates.length < mainSize + reserveSize) throw new Error('eligible frame is too small after exclusions');
  const ranked = candidates.map(task => ({
    task,
    rank_hash: sha256(`${seed}\0${frame.benchmark_id}\0${frame.frame_hash}\0${task.task_id}\0${task.task_digest}`),
  })).sort((left, right) => left.rank_hash.localeCompare(right.rank_hash)
    || left.task.task_id.localeCompare(right.task.task_id));
  const selected = ranked.slice(0, mainSize + reserveSize).map((row, index) => ({
    ordinal: index + 1,
    disposition: index < mainSize ? 'main' : 'ordered_reserve',
    task_id: row.task.task_id,
    task_digest: row.task.task_digest,
    rank_hash: row.rank_hash,
    source_binding: structuredClone(row.task.source_binding),
    zero_model_quality_status: frame.benchmark_id === 'swe-bench-verified-pinned'
      ? 'pending_uniform_gate' : 'source_bound_pending_runtime_gate',
  }));
  return seal({
    schema_version: 1,
    kind: 'delegation-campaign-reward-blind-slice-v1',
    benchmark_id: frame.benchmark_id,
    source_revision: frame.source_revision,
    seed,
    algorithm: 'sha256-rank-without-replacement-v1',
    preimage: 'seed NUL benchmark_id NUL frame_hash NUL task_id NUL task_digest',
    frame_hash: frame.frame_hash,
    frame_task_count: frame.task_count,
    excluded_outcome_exposed_task_ids: [...excluded].sort(),
    eligible_after_exclusion: candidates.length,
    main_size: mainSize,
    reserve_size: reserveSize,
    selected,
    selection_inputs: ['seed', 'benchmark_id', 'frame_hash', 'task_id', 'task_digest'],
    outcome_fields_read: false,
    difficulty_fields_read: false,
    sample_hash: '',
  }, 'sample_hash');
}

export function validateRecipientPolicy(policy, roleBytes) {
  assertObject(policy, 'recipient runtime policy');
  if (!Buffer.isBuffer(roleBytes)) throw new TypeError('recipient role bytes are required');
  const errors = [];
  if (policy.schema_version !== 1
    || policy.policy_version !== 'artifact-recipient-runtime-v1'
    || policy.runtime !== 'omp'
    || policy.runtime_version !== '16.4.6'
    || policy.receipt_profile !== 'artifact_recipient'
    || policy.controller_owned !== true
    || policy.omp_task_profile !== false) errors.push('recipient policy identity mismatch');
  if (policy.role_contract_ref !== 'config/artifact-recipient-role-v1.md'
    || policy.role_contract_sha256 !== sha256(roleBytes)) errors.push('recipient role binding mismatch');
  if (policy.authority?.delegation !== false
    || canonical(policy.authority?.host_tools) !== canonical(['candidate_exec'])
    || policy.authority?.web !== false
    || policy.authority?.session_persistence !== false
    || policy.authority?.model_fallback !== false
    || policy.authority?.auto_retry !== false
    || policy.authority?.protected_verifier_visible !== false) errors.push('recipient authority mismatch');
  if (!Array.isArray(policy.routes) || policy.routes.length !== 2) errors.push('recipient route count mismatch');
  const expected = ['gpt-5.6-luna|medium', 'gpt-5.6-sol|medium'];
  const actual = (policy.routes ?? []).map(route => `${route.model}|${route.effort}`).sort();
  if (canonical(actual) !== canonical(expected)
    || (policy.routes ?? []).some(route => route.provider !== 'openai-codex'
      || route.live_receipt_required !== true || route.fallback_allowed !== false)) {
    errors.push('recipient route binding mismatch');
  }
  return [...new Set(errors)];
}

export function buildRecipientRouteCensus({ policy, roleBytes }) {
  const errors = validateRecipientPolicy(policy, roleBytes);
  if (errors.length) throw new Error(`recipient policy rejected: ${errors.join('; ')}`);
  const admitted = new Set(policy.routes.map(route => `${route.model}|${route.effort}`));
  const rows = MODELS.flatMap(model => EFFORTS.map(effort => {
    const cellId = `${model}|${effort}`;
    const staticAdmission = admitted.has(cellId);
    return {
      cell_id: cellId,
      model,
      effort,
      common_recipient_contract_admitted: staticAdmission,
      admission_scope: staticAdmission
        ? 'static_launch_candidate_pending_live_receipt'
        : 'not_admitted',
      live_route_probe_performed: false,
      receipt_verified_execution_count: 0,
      actual_route_status: 'unknown_until_live_receipt',
    };
  }));
  return seal({
    schema_version: 1,
    kind: 'delegation-campaign-recipient-route-census-v1',
    policy_version: policy.policy_version,
    role_contract_ref: policy.role_contract_ref,
    role_contract_sha256: policy.role_contract_sha256,
    row_count: rows.length,
    rows,
    admitted_common_recipient_cells: rows.filter(row => row.common_recipient_contract_admitted).length,
    live_route_probes: 0,
    model_requests: 0,
    configured_intent_is_execution_evidence: false,
    static_admission_is_execution_evidence: false,
    sol_driver_authority_preserved: true,
    census_hash: '',
  }, 'census_hash');
}
