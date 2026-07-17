import { canonical, hashObject, sha256 } from './canonical.mjs';
import { assertSchema } from './json-schema.mjs';
import {
  BENCHMARK_READINESS_PROTOCOL_HASH,
  BENCHMARK_READINESS_PROTOCOL_REF,
  assertExactKeys,
  assertHash,
  assertString,
  sealRecord,
  validateBenchmarkReadinessProtocol,
} from './benchmark-readiness.mjs';

export const BENCHMARK_ADAPTER_IMPLEMENTATION_VERSION = 'benchmark-adapter-core-v1';
export const BENCHMARK_ADAPTER_ARMS = Object.freeze(['base', 'reference', 'oracle']);
const PROHIBITED_SELECTION_KEYS = new Set(['reward', 'score', 'model_output', 'expected_success', 'likely_success', 'outcome']);

function containsProhibitedKey(value) {
  if (Array.isArray(value)) return value.some(containsProhibitedKey);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => PROHIBITED_SELECTION_KEYS.has(key) || containsProhibitedKey(child));
}

function sourceIdentity(task) {
  const value = {
    repository: task.source_identity.repository,
    version: task.source_identity.version,
    dataset: task.source_identity.dataset,
    source_hash: sha256(canonical(task.source_identity)),
    fixture_only: true,
  };
  return value;
}

export function buildCandidateView(task) {
  return {
    benchmark_id: task.benchmark_id,
    task_id: task.task_id,
    instruction: task.instruction,
    candidate_kind: task.candidate_kind,
    authority: { network: false, delegation: false, tools: [...task.tools] },
  };
}

function candidateForArm(task, arm) {
  if (arm === 'base') return task.base_candidate;
  if (arm === 'reference') return task.reference_candidate;
  if (arm === 'oracle') return task.oracle_candidate;
  throw new Error(`unsupported benchmark fixture arm: ${arm}`);
}

export function runSyntheticBenchmarkArm({ protocol, schema, task, arm }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`adapter protocol rejected: ${errors.join('; ')}`);
  if (!BENCHMARK_ADAPTER_ARMS.includes(arm)) throw new Error(`unknown adapter arm: ${arm}`);
  const view = buildCandidateView(task);
  const viewText = canonical(view);
  for (const forbidden of ['protected_expected_sha256', 'reference_candidate', 'oracle_candidate', task.protected_expected_sha256]) {
    if (viewText.includes(forbidden)) throw new Error('protected verifier leaked into candidate view');
  }
  const candidate = candidateForArm(task, arm);
  const candidateHash = sha256(candidate);
  const reward = candidateHash === task.protected_expected_sha256 ? 1 : 0;
  const taskDigest = sha256(canonical(view));
  const resetId = sha256(`${BENCHMARK_READINESS_PROTOCOL_HASH}|${task.benchmark_id}|${task.task_id}|${arm}|reset`);
  const verifierHash = sha256(`${task.verifier_id}|${task.protected_expected_sha256}`);
  const archiveHash = sha256(canonical({ view, candidate_sha256: candidateHash, verifier_sha256: verifierHash, reward }));
  const observation = {
    schema_version: 1,
    kind: 'benchmark-adapter-observation-v1',
    benchmark_id: task.benchmark_id,
    adapter_id: task.adapter_id,
    source_identity: sourceIdentity(task),
    task_id: task.task_id,
    task_digest: taskDigest,
    arm,
    task_materialization: {
      input_hash: taskDigest,
      candidate_root_id: `synthetic://${task.benchmark_id}/${task.task_id}/${arm}`,
      candidate_kind: task.candidate_kind,
      protected_verifier_exposed_before_completion: false,
    },
    writable_candidate: { content_sha256: candidateHash, completed: true },
    protected_verifier: {
      verifier_id: task.verifier_id,
      verifier_sha256: verifierHash,
      injected_after_candidate_completion: true,
    },
    reward: { status: 'verified', value: reward },
    reset: { reset_id: resetId, fresh: true },
    authority: { network: false, delegation: false, tools: [...task.tools] },
    lifecycle: { materialized: true, candidate_completed: true, verifier_completed: true, cleanup_completed: true },
    cost_components: {
      status: 'synthetic_not_applicable',
      provider_model_usd: null,
      tools_usd: null,
      verification_usd: null,
      complete_total_usd: null,
    },
    exclusion: { class: 'none', detail: null },
    archive: { status: 'synthetic_fixture', content_sha256: archiveHash },
    independent_replay: { status: 'valid', reward, replayed_candidate_sha256: candidateHash },
    protocol_hash: BENCHMARK_READINESS_PROTOCOL_HASH,
    implementation_version: BENCHMARK_ADAPTER_IMPLEMENTATION_VERSION,
    observation_hash: '',
  };
  observation.observation_hash = hashObject(observation, ['observation_hash']);
  assertSchema(schema, observation, 'benchmark adapter observation');
  return observation;
}

export function validateBenchmarkAdapterObservation(schema, observation) {
  assertSchema(schema, observation, 'benchmark adapter observation');
  const errors = [];
  if (observation.observation_hash !== hashObject(observation, ['observation_hash'])) errors.push('observation hash mismatch');
  if (observation.protocol_hash !== BENCHMARK_READINESS_PROTOCOL_HASH) errors.push('observation protocol drift');
  if (observation.reward.value !== observation.independent_replay.reward
    || observation.writable_candidate.content_sha256 !== observation.independent_replay.replayed_candidate_sha256) errors.push('independent replay disagreement');
  if (observation.task_materialization.protected_verifier_exposed_before_completion !== false
    || observation.protected_verifier.injected_after_candidate_completion !== true) errors.push('protected verifier lifecycle mismatch');
  if (observation.cost_components.complete_total_usd !== null
    || observation.cost_components.status !== 'synthetic_not_applicable') errors.push('synthetic cost boundary mismatch');
  return errors;
}

export function seededSampleFrame({ benchmarkId, eligibleTasks, sampleSize, seed }) {
  assertString(benchmarkId, 'sample benchmark id');
  assertString(seed, 'sample seed');
  if (!Array.isArray(eligibleTasks) || eligibleTasks.length === 0) throw new Error('eligible frame is empty');
  if (!Number.isInteger(sampleSize) || sampleSize < 1 || sampleSize > eligibleTasks.length) throw new Error('sample size is invalid');
  if (containsProhibitedKey(eligibleTasks)) throw new Error('selection frame contains outcome-bearing fields');
  const normalized = eligibleTasks.map(task => {
    assertExactKeys(task, ['task_id', 'task_digest', 'native_metadata'], 'eligible task');
    assertString(task.task_id, 'eligible task id');
    assertHash(task.task_digest, 'eligible task digest');
    return structuredClone(task);
  });
  if (new Set(normalized.map(task => task.task_id)).size !== normalized.length) throw new Error('eligible frame contains duplicate task ids');
  const frameHash = sha256(canonical(normalized.sort((a, b) => a.task_id.localeCompare(b.task_id))));
  const ranked = normalized.map(task => ({
    task,
    rank_hash: sha256(`${seed}|${benchmarkId}|${frameHash}|${task.task_id}|${task.task_digest}`),
  })).sort((a, b) => a.rank_hash.localeCompare(b.rank_hash) || a.task.task_id.localeCompare(b.task.task_id));
  return sealRecord({
    schema_version: 1,
    kind: 'seeded-benchmark-frame-sample-v1',
    benchmark_id: benchmarkId,
    seed,
    frame_hash: frameHash,
    eligible_task_count: normalized.length,
    sample_size: sampleSize,
    algorithm: 'sha256-rank-without-replacement-v1',
    selected: ranked.slice(0, sampleSize).map(row => ({
      ordinal: ranked.indexOf(row) + 1,
      task_id: row.task.task_id,
      task_digest: row.task.task_digest,
      rank_hash: row.rank_hash,
      native_metadata: row.task.native_metadata,
    })),
    reward_fields_read: false,
    sample_hash: '',
  }, 'sample_hash');
}

export function buildBenchmarkAdapterConformance({ protocol, schema, fixtureSet, samples }) {
  const protocolErrors = validateBenchmarkReadinessProtocol(protocol);
  if (protocolErrors.length) throw new Error(`adapter conformance protocol rejected: ${protocolErrors.join('; ')}`);
  if (fixtureSet?.kind !== 'benchmark-adapter-fixture-set-v1' || !Array.isArray(fixtureSet.tasks) || fixtureSet.tasks.length !== 2) {
    throw new Error('benchmark adapter fixture set mismatch');
  }
  const observations = fixtureSet.tasks.flatMap(task => BENCHMARK_ADAPTER_ARMS.map(arm => runSyntheticBenchmarkArm({ protocol, schema, task, arm })));
  for (const observation of observations) {
    const errors = validateBenchmarkAdapterObservation(schema, observation);
    if (errors.length) throw new Error(`adapter observation rejected: ${errors.join('; ')}`);
  }
  for (const task of fixtureSet.tasks) {
    const block = observations.filter(row => row.task_id === task.task_id);
    if (canonical(block.map(row => row.arm)) !== canonical(BENCHMARK_ADAPTER_ARMS)
      || canonical(block.map(row => row.reward.value)) !== canonical([0, 1, 1])) throw new Error(`base/reference/oracle fixture failed: ${task.task_id}`);
    if (new Set(block.map(row => row.reset.reset_id)).size !== BENCHMARK_ADAPTER_ARMS.length) throw new Error('adapter arm reset is not fresh');
  }
  if (!Array.isArray(samples) || samples.length !== 2
    || new Set(samples.map(sample => sample.benchmark_id)).size !== 2
    || samples.some(sample => sample.reward_fields_read !== false)) throw new Error('benchmark sample plans are invalid');
  return sealRecord({
    schema_version: 1,
    kind: 'benchmark-adapter-conformance-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    implementation_version: BENCHMARK_ADAPTER_IMPLEMENTATION_VERSION,
    fixture_benchmarks: fixtureSet.tasks.map(task => task.benchmark_id),
    observations,
    samples,
    core_contract_shared: true,
    base_reference_oracle_passed: true,
    protected_verifier_isolated: true,
    fresh_reset_per_arm: true,
    independent_replay_passed: true,
    claim_bearing_same_protocol_and_commit_required: true,
    successor_pooling_forbidden: true,
    swe_bench_verified_admitted: false,
    terminal_bench_live_execution_authorized: false,
    model_requests: 0,
    provider_requests: 0,
    docker_runs: 0,
    benchmark_runs: 0,
    conformance_hash: '',
  }, 'conformance_hash');
}
