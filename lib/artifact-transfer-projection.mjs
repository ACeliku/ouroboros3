import { canonical, hashObject, sha256 } from './canonical.mjs';
import {
  classifyArtifactBenefit,
  classifyCrossover,
  classifyStrictSubstitution,
  classifyTwoDomainSpecificity,
  holmAdjust,
  stratifiedTaskBootstrap,
  summarizeArtifactContrast,
} from './artifact-transfer-statistics.mjs';
import {
  NORMALIZED_PROVIDER_COST_POLICY_HASH,
  projectNativeCodexUsage,
  projectNormalizedProviderCost,
  projectOmpReceiptUsage,
} from './normalized-provider-cost.mjs';

export const ARTIFACT_TRANSFER_PROTOCOL_REF = 'config/e1-artifact-transfer-zero-request-launch-package-044.json';
export const ARTIFACT_TRANSFER_PROTOCOL_HASH = 'cf185ebbf68a2a5039dd46ee6dd5c6f3bcb0914f0ae5822e66339147ff8ee41e';
export const ARTIFACT_TRANSFER_PROTOCOL_FILE_SHA256 = '0c428629045fa4781b9a5a4b1e0ab2b4ec235b9fb4511d7f18e2c89690c7a675';
export const ARTIFACT_TRANSFER_PROTOCOL_BYTES = 34256;
export const ARTIFACT_TRANSFER_ENVIRONMENT_REF = 'config/artifact-transfer-environment-lock-v1.json';
export const ARTIFACT_TRANSFER_ENVIRONMENT_HASH = '73e75efab7704d0861c7ed06e4d5ac8baf2eabe6f5d87907ee6ded5c0c14cdcd';

const HASH = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const CONDITIONS = ['matched', 'crossed', 'null'];
const MODELS = ['gpt-5.6-luna', 'gpt-5.6-terra', 'gpt-5.6-sol'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh'];
const CONTENT_KEYS = [
  'diagnosis',
  'facts',
  'constraints',
  'evidence_handles',
  'hypotheses',
  'suggested_checks',
  'uncertainties',
  'unresolved_gaps',
];
const ARTIFACT_KEYS = [
  'schema_version', 'kind', 'record_class', 'artifact_id', 'task_binding', 'donor_binding', 'content',
  'content_sha256', 'token_count', 'token_count_basis', 'receipt_binding', 'archive_binding',
  'admission_disposition', 'artifact_payload_sha256',
];
const OBSERVATION_KEYS = [
  'schema_version', 'kind', 'record_class', 'row_id', 'block_id', 'phase', 'task_binding', 'condition',
  'artifact_assignment', 'treatment_binding', 'recipient_binding', 'verifier_binding', 'outcome',
  'complete_cost', 'repository_commit', 'archive_replay', 'row_payload_sha256',
];
const FORBIDDEN_CONTENT_PATTERNS = [
  /protected[- ]tests?/i,
  /verifier (?:output|result|reward)/i,
  /\breward\s*[:=]\s*[01]\b/i,
  /^diff --git /m,
  /^\+\+\+ b\//m,
  /^--- a\//m,
  /\bfinal (?:answer|solution|command sequence)\b/i,
  /hidden[- ]chain[- ]of[- ]thought/i,
  /chain[- ]of[- ]thought (?:access|transplantation|measurement)/i,
  /prior arm output/i,
];

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object`);
}

function assertExactKeys(value, keys, label) {
  assertObject(value, label);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} fields differ: ${actual.join(',')}`);
  }
}

function assertString(value, label) {
  if (typeof value !== 'string' || !value) throw new TypeError(`${label} must be a non-empty string`);
}

function assertHash(value, label) {
  if (typeof value !== 'string' || !HASH.test(value)) throw new TypeError(`${label} must be SHA-256`);
}

function assertCommit(value, label) {
  if (typeof value !== 'string' || !COMMIT.test(value)) throw new TypeError(`${label} must be a commit hash`);
}

function assertEnum(value, values, label) {
  if (!values.includes(value)) throw new Error(`${label} is not admitted: ${value}`);
}

function assertMoneyOrNull(value, label) {
  if (value !== null && (!Number.isFinite(value) || value < 0)) throw new TypeError(`${label} must be non-negative or null`);
}

function closeEnough(left, right) {
  return Math.abs(left - right) <= 1e-10;
}

function arithmeticMean(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function deriveUint32(...parts) {
  return Number.parseInt(sha256(parts.join('|')).slice(0, 8), 16) >>> 0;
}

function cellId(model, effort) {
  return `${model}|${effort}`;
}

function payloadHash(value, hashKey) {
  return hashObject(value, [hashKey]);
}

export function validateArtifactTransferProtocol(protocol, environment) {
  const errors = [];
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH
    || protocol?.experiment_id !== 'e1-044-artifact-transfer-zero-request-launch-package'
    || protocol?.protocol_revision !== 2 || protocol?.classification !== 'EXPERIMENT') {
    errors.push('artifact-transfer protocol identity mismatch');
  }
  if (sha256(canonical(environment)) !== ARTIFACT_TRANSFER_ENVIRONMENT_HASH
    || protocol?.source_bindings?.environment_lock?.ref !== ARTIFACT_TRANSFER_ENVIRONMENT_REF
    || protocol?.simulation_contract?.environment_lock_canonical_sha256 !== ARTIFACT_TRANSFER_ENVIRONMENT_HASH) {
    errors.push('artifact-transfer environment identity mismatch');
  }
  if (protocol?.candidate_grid?.candidate_cell_count !== 12
    || protocol?.scientific_object?.primary_contrast !== 'matched versus crossed artifact specificity'
    || protocol?.simulation_contract?.scenarios?.length !== 8
    || protocol?.simulation_contract?.candidate_designs?.length !== 5) {
    errors.push('artifact-transfer scientific identity mismatch');
  }
  if (protocol?.implementation_boundary?.model_requests !== 0
    || protocol?.implementation_boundary?.benchmark_runs !== 0
    || protocol?.implementation_boundary?.live_flag_behavior !== 'fail_closed') {
    errors.push('artifact-transfer live boundary mismatch');
  }
  return [...new Set(errors)];
}

function validateContent(content) {
  assertExactKeys(content, CONTENT_KEYS, 'artifact content');
  assertString(content.diagnosis, 'artifact diagnosis');
  for (const key of CONTENT_KEYS.slice(1)) {
    if (!Array.isArray(content[key]) || content[key].some(item => typeof item !== 'string' || !item)) {
      throw new TypeError(`artifact ${key} must be non-empty strings`);
    }
  }
  const text = [content.diagnosis, ...CONTENT_KEYS.slice(1).flatMap(key => content[key])].join('\n');
  for (const pattern of FORBIDDEN_CONTENT_PATTERNS) {
    if (pattern.test(text)) throw new Error(`artifact content matches forbidden pattern: ${pattern.source}`);
  }
}

export function validateArtifactRecord(artifact) {
  assertExactKeys(artifact, ARTIFACT_KEYS, 'artifact');
  if (artifact.schema_version !== 1 || artifact.kind !== 'artifact-transfer-artifact-v1') {
    throw new Error('artifact identity mismatch');
  }
  assertEnum(artifact.record_class, ['canonical_evidence', 'synthetic_disconfirmation'], 'artifact record_class');
  assertString(artifact.artifact_id, 'artifact_id');
  assertExactKeys(artifact.task_binding,
    ['task_id', 'benchmark_id', 'phase', 'task_checkpoint_sha256'], 'artifact task binding');
  assertString(artifact.task_binding.task_id, 'artifact task_id');
  assertString(artifact.task_binding.benchmark_id, 'artifact benchmark_id');
  assertEnum(artifact.task_binding.phase, ['screen', 'confirmation'], 'artifact phase');
  assertHash(artifact.task_binding.task_checkpoint_sha256, 'artifact task checkpoint');
  assertExactKeys(artifact.donor_binding, [
    'stable_policy_id', 'protocol_ref', 'protocol_sha256', 'profile', 'provider', 'model', 'effort',
    'contract_ref', 'contract_sha256', 'repository_commit',
  ], 'artifact donor binding');
  assertString(artifact.donor_binding.stable_policy_id, 'donor stable policy');
  assertString(artifact.donor_binding.protocol_ref, 'donor protocol ref');
  assertHash(artifact.donor_binding.protocol_sha256, 'donor protocol hash');
  if (artifact.donor_binding.profile !== 'phoenix_scout'
    || artifact.donor_binding.provider !== 'openai-codex'
    || artifact.donor_binding.model !== 'gpt-5.6-luna'
    || artifact.donor_binding.effort !== 'medium') {
    throw new Error('artifact donor route drift');
  }
  assertString(artifact.donor_binding.contract_ref, 'donor contract ref');
  assertHash(artifact.donor_binding.contract_sha256, 'donor contract hash');
  assertCommit(artifact.donor_binding.repository_commit, 'donor repository commit');
  validateContent(artifact.content);
  assertHash(artifact.content_sha256, 'artifact content hash');
  if (artifact.content_sha256 !== sha256(canonical(artifact.content))) throw new Error('artifact content hash drift');
  if (!Number.isInteger(artifact.token_count) || artifact.token_count < 1) throw new TypeError('artifact token_count must be positive');
  assertEnum(artifact.token_count_basis, ['runtime_reported', 'synthetic_utf8_quarter_ceil'], 'token count basis');
  assertExactKeys(artifact.receipt_binding, ['status', 'ref', 'sha256', 'provider', 'model', 'effort'], 'artifact receipt');
  assertString(artifact.receipt_binding.ref, 'artifact receipt ref');
  assertHash(artifact.receipt_binding.sha256, 'artifact receipt hash');
  if (artifact.receipt_binding.provider !== 'openai-codex'
    || artifact.receipt_binding.model !== 'gpt-5.6-luna'
    || artifact.receipt_binding.effort !== 'medium') throw new Error('artifact receipt route drift');
  assertExactKeys(artifact.archive_binding, ['status', 'ref', 'sha256'], 'artifact archive');
  assertString(artifact.archive_binding.ref, 'artifact archive ref');
  assertHash(artifact.archive_binding.sha256, 'artifact archive hash');
  const synthetic = artifact.record_class === 'synthetic_disconfirmation';
  if (synthetic) {
    if (artifact.receipt_binding.status !== 'synthetic_fixture'
      || artifact.archive_binding.status !== 'synthetic_fixture'
      || artifact.admission_disposition !== 'synthetic_fixture_only'
      || artifact.token_count_basis !== 'synthetic_utf8_quarter_ceil') {
      throw new Error('synthetic artifact disposition mismatch');
    }
  } else if (artifact.receipt_binding.status !== 'receipt_verified'
    || artifact.archive_binding.status !== 'independently_replayed'
    || artifact.admission_disposition !== 'admitted'
    || artifact.token_count_basis !== 'runtime_reported') {
    throw new Error('canonical artifact disposition mismatch');
  }
  assertHash(artifact.artifact_payload_sha256, 'artifact payload hash');
  if (artifact.artifact_payload_sha256 !== payloadHash(artifact, 'artifact_payload_sha256')) {
    throw new Error('artifact payload hash drift');
  }
  return artifact;
}

export function createCrossedDerangement(artifacts, {
  protocolHash = ARTIFACT_TRANSFER_PROTOCOL_HASH,
} = {}) {
  if (!Array.isArray(artifacts) || artifacts.length < 2) throw new TypeError('derangement requires at least two artifacts');
  artifacts.forEach(validateArtifactRecord);
  const benchmark = artifacts[0].task_binding.benchmark_id;
  const phase = artifacts[0].task_binding.phase;
  if (artifacts.some(artifact => artifact.task_binding.benchmark_id !== benchmark
    || artifact.task_binding.phase !== phase)) throw new Error('derangement partition drift');
  const ordered = [...artifacts].sort((left, right) => left.artifact_payload_sha256.localeCompare(right.artifact_payload_sha256)
    || left.task_binding.task_id.localeCompare(right.task_binding.task_id));
  const seedHash = sha256(`${protocolHash}|${benchmark}|${phase}`);
  const shift = 1 + (Number.parseInt(seedHash.slice(0, 8), 16) % (ordered.length - 1));
  const assignments = ordered.map((target, index) => ({
    target_task_id: target.task_binding.task_id,
    source_artifact_id: ordered[(index + shift) % ordered.length].artifact_id,
    source_task_id: ordered[(index + shift) % ordered.length].task_binding.task_id,
    source_content_sha256: ordered[(index + shift) % ordered.length].content_sha256,
  }));
  if (assignments.some(row => row.target_task_id === row.source_task_id)) throw new Error('derangement fixed point');
  if (new Set(assignments.map(row => row.source_artifact_id)).size !== ordered.length) throw new Error('derangement is not one-to-one');
  return {
    benchmark_id: benchmark,
    phase,
    task_count: ordered.length,
    seed_hash: seedHash,
    shift,
    assignments,
    assignment_hash: sha256(canonical(assignments)),
    reward_fields_read: false,
  };
}

export function buildCrossedDerangements(artifacts) {
  const groups = new Map();
  for (const artifact of artifacts) {
    validateArtifactRecord(artifact);
    const key = `${artifact.task_binding.benchmark_id}|${artifact.task_binding.phase}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(artifact);
  }
  return [...groups.values()].map(group => createCrossedDerangement(group))
    .sort((left, right) => left.benchmark_id.localeCompare(right.benchmark_id) || left.phase.localeCompare(right.phase));
}

function validateCompleteCost(cost, condition) {
  assertExactKeys(cost, [
    'status', 'currency', 'recipient_provider_usd', 'artifact_generation_provider_usd',
    'tool_execution_usd', 'verification_usd', 'human_attention_usd', 'information_value_total_usd',
    'single_use_product_total_usd', 'actual_subscription_spend_status',
  ], 'observation complete cost');
  if (cost.currency !== 'USD' || cost.actual_subscription_spend_status !== 'unknown') {
    throw new Error('observation cost identity mismatch');
  }
  for (const key of [
    'recipient_provider_usd', 'artifact_generation_provider_usd', 'tool_execution_usd',
    'verification_usd', 'human_attention_usd', 'information_value_total_usd', 'single_use_product_total_usd',
  ]) assertMoneyOrNull(cost[key], `observation ${key}`);
  if (cost.status === 'unknown') {
    if ([
      cost.recipient_provider_usd, cost.artifact_generation_provider_usd, cost.tool_execution_usd,
      cost.verification_usd, cost.human_attention_usd, cost.information_value_total_usd,
      cost.single_use_product_total_usd,
    ].some(value => value !== null)) throw new Error('unknown cost must not contain inferred zeros');
    return;
  }
  if (cost.status !== 'complete') throw new Error('observation cost status is not admitted');
  const information = cost.recipient_provider_usd + cost.tool_execution_usd
    + cost.verification_usd + cost.human_attention_usd;
  const product = information + cost.artifact_generation_provider_usd;
  if (!closeEnough(cost.information_value_total_usd, information)
    || !closeEnough(cost.single_use_product_total_usd, product)) throw new Error('observation cost arithmetic drift');
  if (condition === 'null' && cost.artifact_generation_provider_usd !== 0) throw new Error('null arm has artifact-generation cost');
}

export function validateObservationRecord(row) {
  assertExactKeys(row, OBSERVATION_KEYS, 'observation');
  if (row.schema_version !== 1 || row.kind !== 'artifact-transfer-observation-v1') {
    throw new Error('observation identity mismatch');
  }
  assertEnum(row.record_class, ['canonical_evidence', 'synthetic_disconfirmation'], 'observation record_class');
  assertString(row.row_id, 'row_id');
  assertString(row.block_id, 'block_id');
  assertEnum(row.phase, ['screen', 'confirmation'], 'observation phase');
  assertExactKeys(row.task_binding,
    ['task_id', 'benchmark_id', 'benchmark_stratum', 'task_checkpoint_sha256'], 'observation task binding');
  assertString(row.task_binding.task_id, 'observation task_id');
  assertString(row.task_binding.benchmark_id, 'observation benchmark_id');
  if (row.task_binding.benchmark_stratum !== null) assertString(row.task_binding.benchmark_stratum, 'benchmark stratum');
  assertHash(row.task_binding.task_checkpoint_sha256, 'observation task checkpoint');
  assertEnum(row.condition, CONDITIONS, 'observation condition');
  assertExactKeys(row.artifact_assignment, ['artifact_id', 'source_task_id', 'content_sha256'], 'artifact assignment');
  assertExactKeys(row.treatment_binding, ['stable_policy_id', 'protocol_ref', 'protocol_sha256'], 'treatment binding');
  assertString(row.treatment_binding.stable_policy_id, 'stable treatment policy');
  if (row.treatment_binding.protocol_ref !== ARTIFACT_TRANSFER_PROTOCOL_REF
    || row.treatment_binding.protocol_sha256 !== ARTIFACT_TRANSFER_PROTOCOL_HASH) {
    throw new Error('observation protocol drift');
  }
  assertExactKeys(row.recipient_binding, [
    'contract_ref', 'contract_sha256', 'configured_provider', 'configured_model', 'configured_effort',
    'actual_provider', 'actual_model', 'actual_effort', 'route_status', 'tools', 'delegation_disabled',
    'budget_sha256', 'stopping_rule_id',
  ], 'recipient binding');
  assertString(row.recipient_binding.contract_ref, 'recipient contract ref');
  assertHash(row.recipient_binding.contract_sha256, 'recipient contract hash');
  if (row.recipient_binding.configured_provider !== 'openai-codex'
    || row.recipient_binding.actual_provider !== 'openai-codex'
    || row.recipient_binding.configured_model !== row.recipient_binding.actual_model
    || row.recipient_binding.configured_effort !== row.recipient_binding.actual_effort) {
    throw new Error('recipient route fallback or coercion');
  }
  assertEnum(row.recipient_binding.configured_model, MODELS, 'recipient model');
  assertEnum(row.recipient_binding.configured_effort, EFFORTS, 'recipient effort');
  if (!Array.isArray(row.recipient_binding.tools) || row.recipient_binding.tools.some(tool => typeof tool !== 'string' || !tool)) {
    throw new TypeError('recipient tools must be strings');
  }
  if (row.recipient_binding.delegation_disabled !== true) throw new Error('recipient delegation is not disabled');
  assertHash(row.recipient_binding.budget_sha256, 'recipient budget hash');
  assertString(row.recipient_binding.stopping_rule_id, 'recipient stopping rule');
  assertExactKeys(row.verifier_binding, ['verifier_id', 'tests_sha256', 'exposed_to_recipient'], 'verifier binding');
  assertString(row.verifier_binding.verifier_id, 'verifier id');
  assertHash(row.verifier_binding.tests_sha256, 'verifier tests hash');
  if (row.verifier_binding.exposed_to_recipient !== false) throw new Error('verifier exposed to recipient');
  assertExactKeys(row.outcome, ['status', 'reward', 'exclusion_class'], 'observation outcome');
  if (row.outcome.status === 'verified') {
    if (![0, 1].includes(row.outcome.reward) || row.outcome.exclusion_class !== null) {
      throw new Error('verified outcome drift');
    }
  } else if (row.outcome.status === 'infra_excluded') {
    if (row.outcome.reward !== null || typeof row.outcome.exclusion_class !== 'string' || !row.outcome.exclusion_class) {
      throw new Error('infrastructure exclusion drift');
    }
  } else throw new Error('observation outcome status is not admitted');
  validateCompleteCost(row.complete_cost, row.condition);
  assertCommit(row.repository_commit, 'observation repository commit');
  assertExactKeys(row.archive_replay, ['status', 'archive_ref', 'archive_sha256', 'replay_sha256'], 'archive replay');
  assertString(row.archive_replay.archive_ref, 'archive ref');
  assertHash(row.archive_replay.archive_sha256, 'archive hash');
  assertHash(row.archive_replay.replay_sha256, 'replay hash');
  const synthetic = row.record_class === 'synthetic_disconfirmation';
  if ((synthetic && (row.recipient_binding.route_status !== 'synthetic_fixture'
    || row.archive_replay.status !== 'synthetic_fixture'))
    || (!synthetic && (row.recipient_binding.route_status !== 'receipt_verified'
      || row.archive_replay.status !== 'independently_replayed'))) {
    throw new Error('observation evidence-class disposition drift');
  }
  assertHash(row.row_payload_sha256, 'row payload hash');
  if (row.row_payload_sha256 !== payloadHash(row, 'row_payload_sha256')) throw new Error('row payload hash drift');
  return row;
}

export function buildSyntheticArtifacts(fixture) {
  if (fixture?.record_class !== 'synthetic_disconfirmation' || !Array.isArray(fixture.tasks)) {
    throw new Error('synthetic fixture identity mismatch');
  }
  return fixture.tasks.map(task => {
    const contentSha = sha256(canonical(task.artifact_content));
    const receiptRef = `synthetic://receipt/${task.task_id}`;
    const archiveRef = `synthetic://archive/${task.task_id}`;
    const artifact = {
      schema_version: 1,
      kind: 'artifact-transfer-artifact-v1',
      record_class: 'synthetic_disconfirmation',
      artifact_id: `artifact:${task.benchmark_id}:${task.task_id}`,
      task_binding: {
        task_id: task.task_id,
        benchmark_id: task.benchmark_id,
        phase: task.phase,
        task_checkpoint_sha256: task.task_checkpoint_sha256,
      },
      donor_binding: {
        stable_policy_id: fixture.donor_contract.stable_policy_id,
        protocol_ref: fixture.donor_contract.protocol_ref,
        protocol_sha256: fixture.donor_contract.protocol_sha256,
        profile: 'phoenix_scout',
        provider: 'openai-codex',
        model: 'gpt-5.6-luna',
        effort: 'medium',
        contract_ref: fixture.donor_contract.contract_ref,
        contract_sha256: fixture.donor_contract.contract_sha256,
        repository_commit: fixture.repository_commit,
      },
      content: structuredClone(task.artifact_content),
      content_sha256: contentSha,
      token_count: Math.max(1, Math.ceil(Buffer.byteLength(canonical(task.artifact_content)) / 4)),
      token_count_basis: 'synthetic_utf8_quarter_ceil',
      receipt_binding: {
        status: 'synthetic_fixture',
        ref: receiptRef,
        sha256: sha256(receiptRef),
        provider: 'openai-codex',
        model: 'gpt-5.6-luna',
        effort: 'medium',
      },
      archive_binding: {
        status: 'synthetic_fixture',
        ref: archiveRef,
        sha256: sha256(archiveRef),
      },
      admission_disposition: 'synthetic_fixture_only',
      artifact_payload_sha256: '',
    };
    artifact.artifact_payload_sha256 = payloadHash(artifact, 'artifact_payload_sha256');
    return validateArtifactRecord(artifact);
  });
}

export function buildSyntheticObservations(fixture, artifacts) {
  const artifactByTask = new Map(artifacts.map(artifact => [artifact.task_binding.task_id, artifact]));
  const taskById = new Map(fixture.tasks.map(task => [task.task_id, task]));
  const derangements = buildCrossedDerangements(artifacts);
  const crossedByTask = new Map(derangements.flatMap(item => item.assignments)
    .map(assignment => [assignment.target_task_id, assignment]));
  const rows = [];
  for (const outcome of fixture.outcomes) {
    const task = taskById.get(outcome.task_id);
    if (!task) throw new Error(`synthetic outcome task is unknown: ${outcome.task_id}`);
    const [model, effort] = outcome.cell_id.split('|');
    if (!fixture.recipient_cells.some(cell => cell.model === model && cell.effort === effort)) {
      throw new Error(`synthetic outcome cell is unknown: ${outcome.cell_id}`);
    }
    for (const condition of CONDITIONS) {
      const ownArtifact = artifactByTask.get(task.task_id);
      const crossed = crossedByTask.get(task.task_id);
      const assigned = condition === 'matched' ? {
        artifact_id: ownArtifact.artifact_id,
        source_task_id: task.task_id,
        content_sha256: ownArtifact.content_sha256,
      } : condition === 'crossed' ? {
        artifact_id: crossed.source_artifact_id,
        source_task_id: crossed.source_task_id,
        content_sha256: crossed.source_content_sha256,
      } : { artifact_id: null, source_task_id: null, content_sha256: null };
      const recipientCost = fixture.recipient_cost_usd[outcome.cell_id][condition];
      const artifactCost = condition === 'null' ? 0 : fixture.artifact_generation_provider_usd;
      const zeros = fixture.zero_marginal_components;
      const informationCost = recipientCost + zeros.tool_execution_usd
        + zeros.verification_usd + zeros.human_attention_usd;
      const rowId = `${task.task_id}|${outcome.cell_id}|${condition}`;
      const archiveRef = `synthetic://recipient-archive/${rowId}`;
      const row = {
        schema_version: 1,
        kind: 'artifact-transfer-observation-v1',
        record_class: 'synthetic_disconfirmation',
        row_id: rowId,
        block_id: `${task.task_id}|${outcome.cell_id}`,
        phase: task.phase,
        task_binding: {
          task_id: task.task_id,
          benchmark_id: task.benchmark_id,
          benchmark_stratum: task.benchmark_stratum,
          task_checkpoint_sha256: task.task_checkpoint_sha256,
        },
        condition,
        artifact_assignment: assigned,
        treatment_binding: {
          stable_policy_id: `artifact-context/${condition}/v1`,
          protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
          protocol_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
        },
        recipient_binding: {
          contract_ref: fixture.recipient_contract.ref,
          contract_sha256: fixture.recipient_contract.sha256,
          configured_provider: 'openai-codex',
          configured_model: model,
          configured_effort: effort,
          actual_provider: 'openai-codex',
          actual_model: model,
          actual_effort: effort,
          route_status: 'synthetic_fixture',
          tools: [...fixture.recipient_contract.tools],
          delegation_disabled: fixture.recipient_contract.delegation_disabled,
          budget_sha256: fixture.recipient_contract.budget_sha256,
          stopping_rule_id: fixture.recipient_contract.stopping_rule_id,
        },
        verifier_binding: structuredClone(fixture.verifier),
        outcome: { status: 'verified', reward: outcome[condition], exclusion_class: null },
        complete_cost: {
          status: 'complete',
          currency: 'USD',
          recipient_provider_usd: recipientCost,
          artifact_generation_provider_usd: artifactCost,
          tool_execution_usd: zeros.tool_execution_usd,
          verification_usd: zeros.verification_usd,
          human_attention_usd: zeros.human_attention_usd,
          information_value_total_usd: informationCost,
          single_use_product_total_usd: informationCost + artifactCost,
          actual_subscription_spend_status: 'unknown',
        },
        repository_commit: fixture.repository_commit,
        archive_replay: {
          status: 'synthetic_fixture',
          archive_ref: archiveRef,
          archive_sha256: sha256(archiveRef),
          replay_sha256: sha256(`${archiveRef}|replay`),
        },
        row_payload_sha256: '',
      };
      row.row_payload_sha256 = payloadHash(row, 'row_payload_sha256');
      rows.push(validateObservationRecord(row));
    }
  }
  return rows.sort((left, right) => left.row_id.localeCompare(right.row_id));
}

function artifactAssignmentIndex(derangements) {
  return new Map(derangements.flatMap(item => item.assignments.map(assignment => [
    `${item.benchmark_id}|${item.phase}|${assignment.target_task_id}`,
    assignment,
  ])));
}

function stableBlockIdentity(row) {
  return canonical({
    phase: row.phase,
    task_binding: row.task_binding,
    recipient_binding: row.recipient_binding,
    verifier_binding: row.verifier_binding,
    repository_commit: row.repository_commit,
  });
}

export function buildArtifactTransferProjection({ protocol, artifacts, observations }) {
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('projection protocol drift');
  const artifactById = new Map();
  const artifactIds = new Set();
  const artifactTaskKeys = new Set();
  for (const artifact of artifacts) {
    validateArtifactRecord(artifact);
    if (artifactIds.has(artifact.artifact_id)) throw new Error(`duplicate artifact: ${artifact.artifact_id}`);
    artifactIds.add(artifact.artifact_id);
    const taskKey = `${artifact.task_binding.benchmark_id}|${artifact.task_binding.phase}|${artifact.task_binding.task_id}`;
    if (artifactTaskKeys.has(taskKey)) throw new Error(`duplicate artifact task: ${taskKey}`);
    artifactTaskKeys.add(taskKey);
    artifactById.set(artifact.artifact_id, artifact);
  }
  const derangements = buildCrossedDerangements(artifacts);
  const crossed = artifactAssignmentIndex(derangements);
  const rowIds = new Set();
  const blocks = new Map();
  for (const row of observations) {
    validateObservationRecord(row);
    if (rowIds.has(row.row_id)) throw new Error(`duplicate observation row: ${row.row_id}`);
    rowIds.add(row.row_id);
    if (!blocks.has(row.block_id)) blocks.set(row.block_id, []);
    blocks.get(row.block_id).push(row);
    const assignment = row.artifact_assignment;
    if (row.condition === 'null') {
      if (assignment.artifact_id !== null || assignment.source_task_id !== null || assignment.content_sha256 !== null) {
        throw new Error('null condition contains an artifact');
      }
    } else {
      const artifact = artifactById.get(assignment.artifact_id);
      if (!artifact || artifact.content_sha256 !== assignment.content_sha256
        || artifact.task_binding.task_id !== assignment.source_task_id) throw new Error('artifact assignment mutation or unknown artifact');
      if (artifact.task_binding.benchmark_id !== row.task_binding.benchmark_id
        || artifact.task_binding.phase !== row.phase) throw new Error('artifact assignment partition drift');
      if (row.condition === 'matched' && assignment.source_task_id !== row.task_binding.task_id) {
        throw new Error('matched condition uses a foreign artifact');
      }
      if (row.condition === 'crossed') {
        if (assignment.source_task_id === row.task_binding.task_id) throw new Error('crossed condition uses own-task artifact');
        const expected = crossed.get(`${row.task_binding.benchmark_id}|${row.phase}|${row.task_binding.task_id}`);
        if (!expected || expected.source_artifact_id !== assignment.artifact_id
          || expected.source_content_sha256 !== assignment.content_sha256) throw new Error('crossed assignment differs from frozen derangement');
      }
    }
  }
  for (const [blockId, rows] of blocks) {
    if (rows.length !== 3 || new Set(rows.map(row => row.condition)).size !== 3
      || CONDITIONS.some(condition => !rows.some(row => row.condition === condition))) {
      throw new Error(`block ${blockId} does not contain exactly three conditions`);
    }
    if (new Set(rows.map(stableBlockIdentity)).size !== 1) throw new Error(`block ${blockId} changes a frozen recipient joint`);
  }
  const sortedArtifacts = [...artifacts].sort((left, right) => left.artifact_id.localeCompare(right.artifact_id));
  const sortedRows = [...observations].sort((left, right) => left.row_id.localeCompare(right.row_id));
  const projection = {
    schema_version: 1,
    kind: 'artifact-transfer-projection-v1',
    experiment_id: protocol.experiment_id,
    evidence_class: sortedRows.every(row => row.record_class === 'synthetic_disconfirmation')
      ? 'synthetic_disconfirmation' : 'canonical_evidence',
    protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    artifact_count: sortedArtifacts.length,
    observation_count: sortedRows.length,
    task_count: new Set(sortedRows.map(row => row.task_binding.task_id)).size,
    recipient_cell_count: new Set(sortedRows.map(row => cellId(
      row.recipient_binding.configured_model, row.recipient_binding.configured_effort,
    ))).size,
    conditions: CONDITIONS,
    artifacts: sortedArtifacts,
    rows: sortedRows,
    derangements,
    solution_text_in_projection: false,
    claim_boundary: protocol.claim_boundary,
    projection_hash: '',
  };
  projection.projection_hash = payloadHash(projection, 'projection_hash');
  return projection;
}

function blocksFromRows(rows) {
  const blocks = new Map();
  for (const row of rows) {
    if (!blocks.has(row.block_id)) blocks.set(row.block_id, {});
    blocks.get(row.block_id)[row.condition] = row;
  }
  return [...blocks.values()];
}

function contrastRecords(blocks, treatment, baseline, costField) {
  return blocks.map(block => ({
    task_id: block[treatment].task_binding.task_id,
    benchmark_id: block[treatment].task_binding.benchmark_id,
    treatment_reward: block[treatment].outcome.reward,
    baseline_reward: block[baseline].outcome.reward,
    treatment_cost: block[treatment].complete_cost[costField],
    baseline_cost: block[baseline].complete_cost[costField],
  }));
}

function contrastBundle(blocks, treatment, baseline, seed, bootstrapReplicates) {
  return {
    information_value: summarizeArtifactContrast(
      contrastRecords(blocks, treatment, baseline, 'information_value_total_usd'),
      { bootstrapReplicates, bootstrapSeed: seed },
    ),
    single_use_product: summarizeArtifactContrast(
      contrastRecords(blocks, treatment, baseline, 'single_use_product_total_usd'),
      { bootstrapReplicates, bootstrapSeed: (seed ^ 0xa5a5a5a5) >>> 0 },
    ),
  };
}

export function analyzeArtifactTransferProjection(projection, protocol, {
  bootstrapReplicates = protocol.analysis_contract.bootstrap.replicates,
} = {}) {
  if (projection.protocol_canonical_sha256 !== ARTIFACT_TRANSFER_PROTOCOL_HASH
    || sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('analysis protocol drift');
  const validRows = projection.rows.filter(row => row.outcome.status === 'verified');
  if (validRows.length !== projection.rows.length) throw new Error('synthetic analysis fixture must have complete verified blocks');
  const phaseCells = new Map();
  for (const row of validRows) {
    const key = `${row.phase}|${cellId(row.recipient_binding.configured_model, row.recipient_binding.configured_effort)}`;
    if (!phaseCells.has(key)) phaseCells.set(key, []);
    phaseCells.get(key).push(row);
  }
  const cellDrafts = [];
  for (const [key, rows] of phaseCells) {
    const [phase, model, effort] = key.split('|');
    const domains = [...new Set(rows.map(row => row.task_binding.benchmark_id))].sort();
    if (domains.length !== 2) throw new Error(`cell ${key} must contain exactly two domains`);
    const pooledBlocks = blocksFromRows(rows);
    const pooledSeed = deriveUint32(protocol.analysis_contract.bootstrap.seed, key, 'pooled');
    const pooled = {
      matched_vs_crossed: contrastBundle(pooledBlocks, 'matched', 'crossed', pooledSeed, bootstrapReplicates),
      matched_vs_null: contrastBundle(pooledBlocks, 'matched', 'null', (pooledSeed ^ 1) >>> 0, bootstrapReplicates),
      crossed_vs_null: contrastBundle(pooledBlocks, 'crossed', 'null', (pooledSeed ^ 2) >>> 0, bootstrapReplicates),
    };
    const domainSummaries = domains.map(domain => {
      const blocks = blocksFromRows(rows.filter(row => row.task_binding.benchmark_id === domain));
      const seed = deriveUint32(protocol.analysis_contract.bootstrap.seed, key, domain);
      return {
        benchmark_id: domain,
        matched_vs_crossed: contrastBundle(blocks, 'matched', 'crossed', seed, bootstrapReplicates),
        matched_vs_null: contrastBundle(blocks, 'matched', 'null', (seed ^ 1) >>> 0, bootstrapReplicates),
        crossed_vs_null: contrastBundle(blocks, 'crossed', 'null', (seed ^ 2) >>> 0, bootstrapReplicates),
      };
    });
    cellDrafts.push({
      phase,
      cell_id: cellId(model, effort),
      model,
      effort,
      pooled,
      domains: domainSummaries,
    });
  }
  const primaryFamily = holmAdjust(cellDrafts.map(cell => ({
    id: `${cell.phase}|${cell.cell_id}`,
    p_value: cell.pooled.matched_vs_crossed.information_value.binary.discordance.exact_two_sided_mcnemar_p,
  })));
  const adjustedById = new Map(primaryFamily.map(row => [row.id, row]));
  const cells = cellDrafts.map(cell => {
    const adjusted = adjustedById.get(`${cell.phase}|${cell.cell_id}`);
    const specificityLabel = classifyTwoDomainSpecificity({
      pooled: cell.pooled.matched_vs_crossed.information_value,
      domains: cell.domains.map(domain => ({
        benchmark_id: domain.benchmark_id,
        summary: domain.matched_vs_crossed.information_value,
      })),
      adjustedPValue: adjusted.adjusted_p_value,
    });
    return {
      ...cell,
      primary_adjusted_p_value: adjusted.adjusted_p_value,
      primary_rejected: adjusted.rejected,
      specificity_label: specificityLabel,
      benefit_label: classifyArtifactBenefit({
        specificityLabel,
        matchedVsNull: cell.pooled.matched_vs_null.information_value,
      }),
    };
  }).sort((left, right) => left.phase.localeCompare(right.phase) || left.cell_id.localeCompare(right.cell_id));
  const substitutions = [];
  const crossovers = [];
  const byPhaseModel = new Map();
  for (const row of validRows) {
    const key = `${row.phase}|${row.recipient_binding.configured_model}`;
    if (!byPhaseModel.has(key)) byPhaseModel.set(key, []);
    byPhaseModel.get(key).push(row);
  }
  for (const [key, rows] of byPhaseModel) {
    const [phase, model] = key.split('|');
    const present = EFFORTS.filter(effort => rows.some(row => row.recipient_binding.configured_effort === effort));
    for (let index = 0; index < present.length - 1; index += 1) {
      const lower = present[index];
      const higher = present[index + 1];
      if (EFFORTS.indexOf(higher) - EFFORTS.indexOf(lower) !== 1) continue;
      const lowerBlocks = new Map(blocksFromRows(rows.filter(row => row.recipient_binding.configured_effort === lower))
        .map(block => [block.matched.task_binding.task_id, block]));
      const higherBlocks = new Map(blocksFromRows(rows.filter(row => row.recipient_binding.configured_effort === higher))
        .map(block => [block.null.task_binding.task_id, block]));
      const tasks = [...lowerBlocks.keys()].filter(task => higherBlocks.has(task)).sort();
      const substitutionRecords = tasks.map(task => {
        const low = lowerBlocks.get(task).matched;
        const high = higherBlocks.get(task).null;
        return {
          task_id: task,
          benchmark_id: low.task_binding.benchmark_id,
          treatment_reward: low.outcome.reward,
          baseline_reward: high.outcome.reward,
          treatment_cost: low.complete_cost.single_use_product_total_usd,
          baseline_cost: high.complete_cost.single_use_product_total_usd,
        };
      });
      const pairId = `${model}|${lower}|${higher}`;
      const substitution = summarizeArtifactContrast(substitutionRecords, {
        bootstrapReplicates,
        bootstrapSeed: deriveUint32(protocol.analysis_contract.bootstrap.seed, phase, pairId, 'substitution'),
      });
      substitutions.push({
        phase,
        adjacent_pair_id: pairId,
        lower_effort: lower,
        higher_effort: higher,
        summary: substitution,
        classification: classifyStrictSubstitution(substitution),
      });
      const interactionRecords = tasks.map(task => {
        const low = lowerBlocks.get(task);
        const high = higherBlocks.get(task);
        return {
          benchmark_id: low.matched.task_binding.benchmark_id,
          difference: (low.matched.outcome.reward - low.crossed.outcome.reward)
            - (high.matched.outcome.reward - high.crossed.outcome.reward),
        };
      });
      const estimate = interactionRecords.reduce((sum, row) => sum + row.difference, 0) / interactionRecords.length;
      const interactionInterval = stratifiedTaskBootstrap(interactionRecords, {
        replicates: bootstrapReplicates,
        seed: deriveUint32(protocol.analysis_contract.bootstrap.seed, phase, pairId, 'crossover'),
        statistic: sampled => sampled.reduce((sum, row) => sum + row.difference, 0) / sampled.length,
      });
      const lowCell = cells.find(cell => cell.phase === phase && cell.cell_id === cellId(model, lower));
      const highCell = cells.find(cell => cell.phase === phase && cell.cell_id === cellId(model, higher));
      const classification = classifyCrossover({ differenceEstimate: estimate, interval: interactionInterval });
      classification.sign_change = Math.sign(lowCell.pooled.matched_vs_crossed.information_value.binary.marginal.risk_difference)
        !== Math.sign(highCell.pooled.matched_vs_crossed.information_value.binary.marginal.risk_difference);
      crossovers.push({
        phase,
        adjacent_pair_id: pairId,
        difference_estimate: estimate,
        interval: interactionInterval,
        ...classification,
      });
    }
  }
  const analysis = {
    schema_version: 1,
    kind: 'artifact-transfer-analysis-v1',
    evidence_class: projection.evidence_class,
    projection_hash: projection.projection_hash,
    task_is_independent_unit: true,
    repeated_observations_are_correlated: true,
    cells,
    primary_holm_family: primaryFamily,
    substitutions,
    crossovers,
    empirical_claim_authorized: false,
    analysis_hash: '',
  };
  analysis.analysis_hash = payloadHash(analysis, 'analysis_hash');
  return analysis;
}

export function buildRouteCensus({ protocol, profileDefinitions, delegationSummary, solReceiptCount }) {
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('route census protocol drift');
  if (!Array.isArray(profileDefinitions) || !delegationSummary?.route_counts) throw new TypeError('route census inputs missing');
  const rows = [];
  for (const model of protocol.candidate_grid.recipient_models) {
    for (const effort of protocol.candidate_grid.effort_values) {
      const profiles = profileDefinitions.filter(profile => profile.model === model && profile.effort === effort)
        .map(profile => ({ name: profile.name, authority: profile.authority })).sort((a, b) => a.name.localeCompare(b.name));
      const workerReceiptCount = Object.entries(delegationSummary.route_counts)
        .filter(([route]) => route.endsWith(`|${model}|${effort}`))
        .reduce((total, [, count]) => total + count, 0);
      const driverConfigured = model === 'gpt-5.6-sol' && effort === 'medium';
      rows.push({
        cell_id: cellId(model, effort),
        model,
        effort,
        omp_syntax_support: true,
        configured_profiles: profiles,
        constitutional_driver_configured: driverConfigured,
        historical_receipt_count: workerReceiptCount + (driverConfigured ? solReceiptCount : 0),
        historical_receipt_scope: workerReceiptCount > 0 || driverConfigured
          ? 'role_specific_bundle_not_common_recipient' : 'none',
        common_recipient_contract_admitted: false,
        live_route_probe_performed: false,
        recipient_status: 'not_admitted_as_common_recipient',
        projected_recipient_cost_status: 'unknown',
      });
    }
  }
  const census = {
    schema_version: 1,
    kind: 'artifact-transfer-route-census-v1',
    protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    row_count: rows.length,
    rows,
    admitted_common_recipient_cells: 0,
    syntax_is_execution_evidence: false,
    configured_profile_is_execution_evidence: false,
    historical_route_is_recipient_admission: false,
    sol_driver_authority_preserved: true,
    model_requests: 0,
    route_probes: 0,
    result_hash: '',
  };
  census.result_hash = payloadHash(census, 'result_hash');
  return census;
}

export function parseBoundProfileDefinition(ref, text, protocol) {
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('profile census protocol drift');
  assertString(ref, 'profile ref');
  assertString(text, 'profile text');
  const name = text.match(/^name:\s*(\S+)\s*$/m)?.[1];
  const model = text.match(/^model:\s*\[openai-codex\/(\S+)\]\s*$/m)?.[1];
  const effort = text.match(/^thinkingLevel:\s*(\S+)\s*$/m)?.[1];
  if (!name || !model || !effort) throw new Error(`profile route is incomplete: ${ref}`);
  const frozenBundle = protocol.route_census_contract.configured_or_attested_bundles
    .find(row => row.profile === name && row.model === model && row.effort === effort);
  return {
    name,
    model,
    effort,
    authority: frozenBundle?.authority ?? 'profile_specific_not_common_recipient',
  };
}

export function verifyFrozenProfileBundles(protocol, profileDefinitions) {
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('profile bundle protocol drift');
  if (!Array.isArray(profileDefinitions)) throw new TypeError('profile definitions must be an array');
  for (const expected of protocol.route_census_contract.configured_or_attested_bundles) {
    if (expected.profile === 'driver') continue;
    const matches = profileDefinitions.filter(profile => profile.name === expected.profile
      && profile.model === expected.model && profile.effort === expected.effort);
    if (matches.length !== 1 || matches[0].authority !== expected.authority) {
      throw new Error(`frozen profile bundle missing or ambiguous: ${expected.profile}|${expected.model}|${expected.effort}`);
    }
  }
}

function distribution(values) {
  if (!Array.isArray(values) || values.length === 0 || values.some(value => !Number.isFinite(value))) {
    throw new TypeError('cost distribution requires finite observations');
  }
  const sorted = [...values].sort((left, right) => left - right);
  return {
    count: sorted.length,
    minimum: sorted[0],
    arithmetic_mean: arithmeticMean(sorted),
    maximum: sorted.at(-1),
    sorted_observations: sorted,
  };
}

function component(record, componentId) {
  const matches = record?.complete_cost_vector?.components
    ?.filter(candidate => candidate.component_id === componentId) ?? [];
  if (matches.length !== 1) throw new Error(`expected one ${componentId} component`);
  return matches[0];
}

function usageFieldsFromProjection(projection) {
  if (projection?.status !== 'complete') throw new Error('normalized provider cost is incomplete');
  const fields = Object.fromEntries(['input', 'output', 'cache_read', 'cache_write']
    .map(key => [key, projection.components[key].tokens]));
  return { ...fields, total: Object.values(fields).reduce((sum, value) => sum + value, 0) };
}

function costObservation({ sourceRef, pairId, taskId, sourceClass, profile, model, effort,
  receiptAttested, evidenceHash, usage, normalizedCostUsd }) {
  return {
    source_evidence_ref: sourceRef,
    pair_id: pairId,
    task_id: taskId,
    source_class: sourceClass,
    route_id: `${profile}|${model}|${effort}`,
    profile,
    model,
    effort,
    receipt_attested: receiptAttested,
    evidence_sha256: evidenceHash,
    usage,
    normalized_provider_cost_usd: normalizedCostUsd,
  };
}

function sourceClass(profile, model, effort) {
  const key = `${profile}|${model}|${effort}`;
  const classes = {
    'native_codex|gpt-5.6-sol|medium': 'sol_medium_native_driver',
    'driver|gpt-5.6-sol|medium': 'sol_medium_orchestrator',
    'phoenix_scout|gpt-5.6-luna|medium': 'luna_medium_scout',
    'phoenix_implementer|gpt-5.6-luna|high': 'luna_high_implementer',
    'phoenix_falsifier|gpt-5.6-terra|high': 'terra_high_falsifier',
  };
  if (!classes[key]) throw new Error(`unadmitted cost proxy route: ${key}`);
  return classes[key];
}

function replayNativeCost({ record, row, policy, sourceRef }) {
  const native = component(record, 'native_inference');
  const evidence = native.source?.evidence;
  const projection = projectNativeCodexUsage(policy, evidence?.model, evidence?.usage);
  if (projection.status !== 'complete'
    || !closeEnough(projection.total_usd, native.monetary?.amount)
    || !closeEnough(projection.total_usd, row.complete_cost_components.provider_driver_usd)) {
    throw new Error(`native usage or normalized cost drift: ${sourceRef}`);
  }
  return costObservation({
    sourceRef,
    pairId: row.pair_id,
    taskId: row.task_id,
    sourceClass: sourceClass('native_codex', evidence.model, row.effort),
    profile: 'native_codex',
    model: evidence.model,
    effort: row.effort,
    receiptAttested: false,
    evidenceHash: evidence.raw_usage_sha256,
    usage: usageFieldsFromProjection(projection),
    normalizedCostUsd: projection.total_usd,
  });
}

function replayReceiptCost({ receipt, policy, sourceRef, pairId, taskId }) {
  if (receipt?.receipt_admitted !== true) throw new Error(`unattested receipt in ${sourceRef}`);
  const projection = projectOmpReceiptUsage(policy, receipt);
  if (projection.status !== 'complete' || !closeEnough(projection.total_usd, receipt.projection?.total_usd)) {
    throw new Error(`receipt usage or normalized cost drift: ${sourceRef}`);
  }
  const profile = receipt.route.profile;
  const model = receipt.route.model;
  const effort = receipt.route.thinking;
  return costObservation({
    sourceRef,
    pairId,
    taskId,
    sourceClass: sourceClass(profile, model, effort),
    profile,
    model,
    effort,
    receiptAttested: true,
    evidenceHash: receipt.raw_events_sha256,
    usage: usageFieldsFromProjection(projection),
    normalizedCostUsd: projection.total_usd,
  });
}

function proxyForCell(model, effort, byClass) {
  const ids = {
    'gpt-5.6-luna|medium': ['luna_medium_scout'],
    'gpt-5.6-luna|high': ['luna_high_implementer'],
    'gpt-5.6-terra|high': ['terra_high_falsifier'],
    'gpt-5.6-sol|medium': ['sol_medium_native_driver', 'sol_medium_orchestrator'],
  }[cellId(model, effort)] ?? [];
  return {
    cell_id: cellId(model, effort),
    model,
    effort,
    status: ids.length ? 'historical_role_specific_proxy_not_recipient_admission' : 'unknown_unobserved_route_or_effort',
    proxy_classes: ids.map(id => ({
      source_class: id,
      normalized_provider_cost_usd: byClass.get(id).normalized_provider_cost_usd,
    })),
    complete_cost_status: 'unknown_for_future_recipient_system',
  };
}

export function buildArtifactTransferCostProjection({ protocol, pilotRows, resultRecords,
  normalizedCostPolicy, simulationSummary }) {
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('cost projection protocol drift');
  if (sha256(canonical(normalizedCostPolicy)) !== NORMALIZED_PROVIDER_COST_POLICY_HASH) {
    throw new Error('normalized provider cost policy drift');
  }
  if (!Array.isArray(pilotRows) || pilotRows.length !== 20 || !(resultRecords instanceof Map)) {
    throw new TypeError('cost projection requires the completed twenty-row pilot and source map');
  }
  const rowsBySource = new Map();
  for (const row of pilotRows) {
    const rows = rowsBySource.get(row.source_evidence_ref) ?? [];
    rows.push(row);
    rowsBySource.set(row.source_evidence_ref, rows);
  }
  if (rowsBySource.size !== 10) throw new Error('cost projection requires ten unique pilot pairs');
  const observations = [];
  let solReceiptCount = 0;
  for (const [sourceRef, rows] of [...rowsBySource.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    if (rows.length !== 2) throw new Error(`pilot source does not contain two arms: ${sourceRef}`);
    const loaded = resultRecords.get(sourceRef);
    if (!loaded?.record || loaded.file_sha256 !== rows[0].source_evidence_file_sha256
      || rows.some(row => row.source_evidence_file_sha256 !== loaded.file_sha256)) {
      throw new Error(`pilot source bytes drift: ${sourceRef}`);
    }
    const nativeRow = rows.find(row => row.arm === 'native_codex');
    const adaptiveRow = rows.find(row => row.arm === 'adaptive_omp');
    if (!nativeRow || !adaptiveRow || nativeRow.pair_id !== adaptiveRow.pair_id) {
      throw new Error(`pilot source arm mismatch: ${sourceRef}`);
    }
    observations.push(replayNativeCost({
      record: loaded.record, row: nativeRow, policy: normalizedCostPolicy, sourceRef,
    }));
    const orchestrator = component(loaded.record, 'adaptive_orchestrator_inference');
    const orchestratorObservation = replayReceiptCost({
      receipt: orchestrator.source?.evidence,
      policy: normalizedCostPolicy,
      sourceRef,
      pairId: adaptiveRow.pair_id,
      taskId: adaptiveRow.task_id,
    });
    if (!closeEnough(orchestratorObservation.normalized_provider_cost_usd, orchestrator.monetary?.amount)
      || !closeEnough(orchestratorObservation.normalized_provider_cost_usd,
        adaptiveRow.complete_cost_components.provider_driver_usd)) {
      throw new Error(`orchestrator component drift: ${sourceRef}`);
    }
    observations.push(orchestratorObservation);
    solReceiptCount += 1;
    const worker = component(loaded.record, 'adaptive_worker_inference');
    const receipts = worker.source?.evidence?.receipts ?? [];
    const workerObservations = receipts.map(receipt => replayReceiptCost({
      receipt,
      policy: normalizedCostPolicy,
      sourceRef,
      pairId: adaptiveRow.pair_id,
      taskId: adaptiveRow.task_id,
    }));
    const bundleHashes = new Set(adaptiveRow.worker_model_bundle.map(item => item.receipt_hash));
    if (workerObservations.length !== bundleHashes.size
      || receipts.some(receipt => !bundleHashes.has(receipt.receipt_hash))
      || !closeEnough(workerObservations.reduce((sum, item) => sum + item.normalized_provider_cost_usd, 0),
        worker.monetary?.amount)
      || !closeEnough(worker.monetary?.amount, adaptiveRow.complete_cost_components.provider_worker_usd)) {
      throw new Error(`worker receipt bundle drift: ${sourceRef}`);
    }
    observations.push(...workerObservations);
  }
  const grouped = new Map();
  for (const observation of observations) {
    const rows = grouped.get(observation.source_class) ?? [];
    rows.push(observation);
    grouped.set(observation.source_class, rows);
  }
  const byClass = new Map([...grouped.entries()].sort(([left], [right]) => left.localeCompare(right))
    .map(([id, rows]) => [id, {
      source_class: id,
      route_ids: [...new Set(rows.map(row => row.route_id))].sort(),
      observation_count: rows.length,
      usage: Object.fromEntries(['input', 'output', 'cache_read', 'cache_write', 'total']
        .map(key => [key, distribution(rows.map(row => row.usage[key]))])),
      normalized_provider_cost_usd: distribution(rows.map(row => row.normalized_provider_cost_usd)),
      source_evidence_refs: [...new Set(rows.map(row => row.source_evidence_ref))].sort(),
    }]));
  const requiredClasses = ['sol_medium_native_driver', 'sol_medium_orchestrator', 'luna_medium_scout',
    'luna_high_implementer', 'terra_high_falsifier'];
  if (requiredClasses.some(id => !byClass.has(id))) throw new Error('one or more frozen proxy classes are absent');
  const sensitivity = [...byClass.entries()].flatMap(([id, summary]) => MODELS.map(model => ({
    source_class: id,
    target_model: model,
    target_effort: 'not_modeled_by_tariff',
    interpretation: 'same recorded usage repriced only; not route, effort, capability, or spend evidence',
    normalized_provider_cost_usd: distribution(grouped.get(id).map(row => {
      const projected = projectNormalizedProviderCost(normalizedCostPolicy, { model, ...row.usage });
      if (projected.status !== 'complete') throw new Error(`tariff sensitivity failed for ${id}`);
      return projected.total_usd;
    })),
    source_observation_count: summary.observation_count,
  })));
  const cellProxies = MODELS.flatMap(model => EFFORTS.map(effort => proxyForCell(model, effort, byClass)));
  const donor = byClass.get('luna_medium_scout').normalized_provider_cost_usd;
  if (!simulationSummary?.design_rows || simulationSummary.design_rows.length !== protocol.simulation_contract.candidate_designs.length) {
    throw new Error('cost projection requires the frozen simulation design rows');
  }
  const designs = simulationSummary.design_rows.map(row => ({
    design_id: row.id,
    recipient_execution_count: row.recipient_execution_count,
    donor_artifact_count: row.donor_artifact_count,
    donor_generation_proxy: {
      source_class: 'luna_medium_scout',
      per_artifact_normalized_provider_cost_usd: donor,
      projected_design_mean_usd: row.donor_artifact_count * donor.arithmetic_mean,
    },
    recipient_provider_cost_status: 'partial_proxy_with_unobserved_routes_and_unknown_confirmation_cell',
    information_value_cost_boundary: 'recipient cost only after artifact exists',
    single_use_product_cost_boundary: 'full donor generation plus recipient cost; no experimental reuse amortization',
    complete_cost_status: 'unknown_for_future_tools_verification_human_attention_quota_and_unobserved_routes',
  }));
  const result = {
    schema_version: 1,
    kind: 'artifact-transfer-cost-projection-v1',
    protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    source_pair_count: rowsBySource.size,
    raw_usage_observation_count: observations.length,
    sol_medium_receipt_count: solReceiptCount,
    raw_usage_observations: observations,
    route_usage_distributions: [...byClass.values()],
    recipient_cell_cost_proxies: cellProxies,
    tariff_only_same_usage_sensitivity: sensitivity,
    candidate_designs: designs,
    known_complete_cost_components: ['recorded provider model usage in historical source records'],
    unknown_complete_cost_components: ['future tools', 'future verification', 'future human attention',
      'future quota consumption', 'unobserved recipient routes and efforts'],
    actual_subscription_spend: 'unknown',
    historical_usage_is_proxy: true,
    experimental_reuse_amortization_is_deployment_claim: false,
    model_requests: 0,
    result_hash: '',
  };
  result.result_hash = payloadHash(result, 'result_hash');
  return result;
}

function xml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function fixed(value, places = 3) {
  return Number.isFinite(value) ? value.toFixed(places) : 'unknown';
}

export function renderArtifactTransferManuscriptTable({ analysis, routeCensus, recommendation }) {
  if (analysis?.evidence_class !== 'synthetic_disconfirmation' || routeCensus?.row_count !== 12) {
    throw new Error('manuscript table requires synthetic analysis and twelve-cell census');
  }
  const lines = [
    '> **SYNTHETIC INSTRUMENT CHECK - NOT EMPIRICAL EVIDENCE**',
    '',
    '| Recipient model | Effort | Matched-crossed risk difference | Holm p | Two-domain label | Information frontier | Single-use frontier |',
    '|---|---:|---:|---:|---|---|---|',
  ];
  for (const cell of analysis.cells) {
    const contrast = cell.pooled.matched_vs_crossed;
    lines.push(`| ${cell.model} | ${cell.effort} | ${fixed(contrast.information_value.binary.marginal.risk_difference)} | ${fixed(cell.primary_adjusted_p_value)} | ${cell.specificity_label} | ${contrast.information_value.frontier.classification} | ${contrast.single_use_product.frontier.classification} |`);
  }
  lines.push('', `Route census: ${routeCensus.admitted_common_recipient_cells}/12 common recipient cells admitted.`,
    `Simulation recommendation: ${recommendation.status}; live execution authorized: ${recommendation.live_execution_authorized}.`,
    '', 'Synthetic rows validate materialization only; they do not measure artifact transfer, capability, policy transfer, or product value.', '');
  return lines.join('\n');
}

export function renderArtifactTransferSyntheticFigure(analysis) {
  if (analysis?.evidence_class !== 'synthetic_disconfirmation' || !Array.isArray(analysis.cells)) {
    throw new Error('synthetic figure requires synthetic analysis');
  }
  const rows = analysis.cells.map((cell, index) => {
    const contrast = cell.pooled.matched_vs_crossed.information_value;
    const lift = contrast.binary.marginal.risk_difference;
    const cost = contrast.complete_cost.log_mean_ratio;
    const y = 230 + index * 150;
    const liftX = 590 + lift * 300;
    return `<g><text x="80" y="${y}" class="label">${xml(cell.model)} / ${xml(cell.effort)}</text><line x1="290" y1="${y - 8}" x2="890" y2="${y - 8}" class="axis"/><line x1="590" y1="${y - 20}" x2="590" y2="${y + 4}" class="zero"/><circle cx="${liftX}" cy="${y - 8}" r="10" class="point"/><text x="920" y="${y - 2}" class="metric">lift ${fixed(lift)} | log cost ${fixed(cost)}</text></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="650" viewBox="0 0 1200 650"><defs><linearGradient id="bg" x1="0" x2="1"><stop offset="0" stop-color="#f3ead7"/><stop offset="1" stop-color="#dbe8df"/></linearGradient><style>.title{font:700 34px Georgia,serif;fill:#17362f}.sub{font:16px Georgia,serif;fill:#36554d}.label{font:600 17px 'Trebuchet MS',sans-serif;fill:#17362f}.metric{font:15px 'Trebuchet MS',sans-serif;fill:#36554d}.axis{stroke:#6f857d;stroke-width:2}.zero{stroke:#17362f;stroke-width:2}.point{fill:#d45b35;stroke:#fff;stroke-width:3}.watermark{font:700 20px 'Trebuchet MS',sans-serif;letter-spacing:1.2px;fill:#8e2d20}</style></defs><rect width="1200" height="650" fill="url(#bg)"/><path d="M0 90 C220 135 390 45 620 92 S980 145 1200 80 V0 H0Z" fill="#17362f" opacity="0.08"/><text x="70" y="75" class="title">Receipt-bound artifact transfer instrument</text><text x="70" y="112" class="sub">Matched versus crossed specificity; task is the independent unit</text><text x="70" y="160" class="watermark">SYNTHETIC INSTRUMENT CHECK - NOT EMPIRICAL EVIDENCE</text><text x="290" y="195" class="sub">-1</text><text x="580" y="195" class="sub">0</text><text x="882" y="195" class="sub">+1 risk difference</text>${rows}<text x="70" y="605" class="sub">Complete donor cost is included only in the single-use product estimand. No capability ordering is inferred.</text></svg>\n`;
}
