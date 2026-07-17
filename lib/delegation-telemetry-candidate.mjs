import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const CANDIDATE_TELEMETRY_SCHEMA_ROOT = path.join(
  root,
  'contracts',
);

export const CANDIDATE_TELEMETRY_TYPES = Object.freeze([
  'task_feature_record',
  'action_set_record',
  'decomposition_record',
  'contract_selection_record',
  'context_selection_record',
  'routing_record',
  'disposition_record',
  'admission_trace',
  'integration_record',
]);

const PRE_SELECTION_TYPES = new Set(CANDIDATE_TELEMETRY_TYPES.slice(0, 6));
const POST_RETURN_TYPES = new Set(CANDIDATE_TELEMETRY_TYPES.slice(6));
const SCHEMA_FILES = Object.freeze({
  task_feature_record: 'task-feature-record.schema.json',
  action_set_record: 'action-set-record.schema.json',
  decomposition_record: 'decomposition-record.schema.json',
  contract_selection_record: 'contract-selection-record.schema.json',
  context_selection_record: 'context-selection-record.schema.json',
  routing_record: 'routing-record.schema.json',
  disposition_record: 'disposition-record.schema.json',
  admission_trace: 'admission-trace.schema.json',
  integration_record: 'integration-record.schema.json',
});

function withoutHash(record) {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'record_sha256'));
}

function assertBoundary(boundary) {
  const keys = Object.keys(boundary || {}).sort();
  const expected = ['recipient_outcome_sequence', 'required_record_types', 'worker_return_sequence'];
  if (canonical(keys) !== canonical(expected)) throw new Error('telemetry boundary keys invalid');
  if (!Number.isInteger(boundary.worker_return_sequence)
    || !Number.isInteger(boundary.recipient_outcome_sequence)
    || boundary.worker_return_sequence < 0
    || boundary.recipient_outcome_sequence <= boundary.worker_return_sequence) {
    throw new Error('telemetry boundary sequence invalid');
  }
  if (!Array.isArray(boundary.required_record_types)
    || new Set(boundary.required_record_types).size !== boundary.required_record_types.length
    || boundary.required_record_types.some(type => !CANDIDATE_TELEMETRY_TYPES.includes(type))) {
    throw new Error('telemetry required record types invalid');
  }
}

export async function loadCandidateTelemetrySchemas(schemaRoot = CANDIDATE_TELEMETRY_SCHEMA_ROOT) {
  const envelope = JSON.parse(await readFile(path.join(schemaRoot, 'candidate-telemetry-envelope.schema.json'), 'utf8'));
  const payloads = {};
  for (const [type, file] of Object.entries(SCHEMA_FILES)) {
    payloads[type] = JSON.parse(await readFile(path.join(schemaRoot, file), 'utf8'));
  }
  return { envelope, payloads };
}

export function sealCandidateTelemetryRecord(record) {
  const sealed = structuredClone(record);
  sealed.payload_sha256 = sha256(canonical(sealed.payload));
  sealed.record_sha256 = '';
  sealed.record_sha256 = sha256(canonical(withoutHash(sealed)));
  return sealed;
}

export function validateCandidateTelemetryRecord(record, schemas) {
  const errors = validateSchema(schemas.envelope, record);
  const payloadSchema = schemas.payloads[record?.record_type];
  if (!payloadSchema) errors.push('record_type has no candidate payload schema');
  else errors.push(...validateSchema(payloadSchema, record.payload).map(error => `payload${error.slice(1)}`));
  if (record?.payload_sha256 !== sha256(canonical(record?.payload))) errors.push('payload hash mismatch');
  if (record?.record_sha256 !== sha256(canonical(withoutHash(record || {})))) errors.push('record hash mismatch');
  return errors;
}

function validateDecomposition(record, errors) {
  const nodes = record?.payload?.nodes || [];
  const ids = new Set(nodes.map(node => node.node_id));
  if (ids.size !== nodes.length) errors.push('decomposition node IDs are not unique');
  for (const node of nodes) {
    if ((node.depends_on || []).includes(node.node_id)) errors.push(`decomposition self dependency: ${node.node_id}`);
    for (const dependency of node.depends_on || []) {
      if (!ids.has(dependency)) errors.push(`decomposition dependency absent: ${dependency}`);
    }
  }
  const visiting = new Set();
  const visited = new Set();
  const byId = new Map(nodes.map(node => [node.node_id, node]));
  function visit(id) {
    if (visiting.has(id)) { errors.push(`decomposition cycle: ${id}`); return; }
    if (visited.has(id) || !byId.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id).depends_on || []) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of ids) visit(id);
}

function validateArtifactChain(byType, errors) {
  const chain = ['disposition_record', 'admission_trace', 'integration_record']
    .map(type => byType.get(type))
    .filter(Boolean);
  if (chain.length < 2) return;
  const first = chain[0].payload;
  for (const record of chain.slice(1)) {
    if (record.payload.artifact_id !== first.artifact_id
      || record.payload.artifact_sha256 !== first.artifact_sha256) {
      errors.push('artifact identity drift across post-return records');
    }
  }
  const disposition = byType.get('disposition_record')?.payload;
  const admission = byType.get('admission_trace')?.payload;
  const integration = byType.get('integration_record')?.payload;
  if (admission?.status === 'admitted'
    && (admission.schema_check !== 'pass' || admission.provenance_check !== 'pass')) {
    errors.push('admission cannot pass failed schema or provenance checks');
  }
  if (disposition && admission
    && disposition.content_admitted !== (admission.status === 'admitted')) {
    errors.push('disposition and admission status disagree');
  }
  if (admission?.status === 'rejected'
    && ['use', 'partial_use', 'repair'].includes(integration?.disposition)) {
    errors.push('rejected artifact cannot be integrated');
  }
}

export function validateCandidateTelemetryRecordSet(records, boundary, schemas) {
  const errors = [];
  try { assertBoundary(boundary); } catch (error) { errors.push(error.message); return errors; }
  if (!Array.isArray(records) || records.length === 0) return ['telemetry records absent'];
  const ids = new Set();
  const sequences = new Set();
  const byType = new Map();
  const identity = ['experiment_id', 'run_id', 'task_id', 'benchmark_id', 'policy_version_id', 'repository_commit'];
  const first = records[0];
  for (const record of records) {
    errors.push(...validateCandidateTelemetryRecord(record, schemas).map(error => `${record?.record_id || 'unknown'}: ${error}`));
    if (ids.has(record.record_id)) errors.push(`duplicate record ID: ${record.record_id}`);
    ids.add(record.record_id);
    if (sequences.has(record.timing?.sequence_index)) errors.push(`duplicate sequence: ${record.timing?.sequence_index}`);
    sequences.add(record.timing?.sequence_index);
    if (byType.has(record.record_type)) errors.push(`duplicate record type: ${record.record_type}`);
    byType.set(record.record_type, record);
    for (const field of identity) if (record[field] !== first[field]) errors.push(`record identity drift: ${field}`);
    const sequence = record.timing?.sequence_index;
    if (sequence >= boundary.recipient_outcome_sequence) errors.push(`${record.record_type} was recorded after outcome observation`);
    if (PRE_SELECTION_TYPES.has(record.record_type)) {
      if (record.timing?.phase !== 'pre_selection') errors.push(`${record.record_type} phase invalid`);
      if (sequence >= boundary.worker_return_sequence) errors.push(`${record.record_type} was not recorded before worker return`);
    }
    if (POST_RETURN_TYPES.has(record.record_type)) {
      if (record.timing?.phase !== 'post_return_pre_outcome') errors.push(`${record.record_type} phase invalid`);
      if (sequence <= boundary.worker_return_sequence) errors.push(`${record.record_type} was not recorded after worker return`);
    }
  }
  for (const type of boundary.required_record_types) if (!byType.has(type)) errors.push(`required record absent: ${type}`);

  const actionSet = byType.get('action_set_record');
  const routing = byType.get('routing_record');
  if (routing) {
    if (!actionSet
      || routing.payload.action_set_record_id !== actionSet.record_id
      || routing.payload.action_set_payload_sha256 !== actionSet.payload_sha256) {
      errors.push('routing action set binding invalid');
    }
    const actions = actionSet?.payload?.actions || [];
    if (!actions.some(action => action.action_id === routing.payload.selected_action_id)) {
      errors.push('routing selected action is not admitted');
    }
    if (!Number.isFinite(routing.payload.selection_propensity)
      || routing.payload.selection_propensity <= 0
      || routing.payload.selection_propensity > 1) {
      errors.push('routing propensity must be greater than zero and at most one');
    }
  }
  const contract = byType.get('contract_selection_record');
  if (contract && !contract.payload.candidate_contract_ids.includes(contract.payload.selected_contract_id)) {
    errors.push('selected contract is absent from candidate set');
  }
  const decomposition = byType.get('decomposition_record');
  if (decomposition) validateDecomposition(decomposition, errors);
  validateArtifactChain(byType, errors);
  return [...new Set(errors)].sort();
}

export function replayCandidateTelemetry(records, boundary, schemas) {
  const errors = validateCandidateTelemetryRecordSet(records, boundary, schemas);
  if (errors.length) throw new Error(`candidate telemetry rejected:\n${errors.join('\n')}`);
  const ordered = [...records].sort((left, right) => left.timing.sequence_index - right.timing.sequence_index
    || left.record_id.localeCompare(right.record_id));
  const replay = {
    schema_version: 1,
    kind: 'delegation-telemetry-candidate-replay-v1',
    experiment_id: ordered[0].experiment_id,
    run_id: ordered[0].run_id,
    task_id: ordered[0].task_id,
    benchmark_id: ordered[0].benchmark_id,
    boundary: structuredClone(boundary),
    record_count: ordered.length,
    ordered_record_ids: ordered.map(record => record.record_id),
    ordered_record_hashes: ordered.map(record => record.record_sha256),
    ordered_records_sha256: sha256(canonical(ordered)),
    model_requests: 0,
    replay_sha256: '',
  };
  replay.replay_sha256 = hashObject(replay, ['replay_sha256']);
  return replay;
}

export function buildSyntheticCandidateTelemetry(repositoryCommit) {
  if (!/^[a-f0-9]{40}$/.test(repositoryCommit)) throw new Error('synthetic repository commit invalid');
  const shared = {
    schema_version: 1,
    kind: 'delegation-telemetry-candidate-v1',
    experiment_id: 'e1-064-candidate-synthetic',
    run_id: 'e1-064-candidate-synthetic-run-001',
    task_id: 'synthetic-task-001',
    benchmark_id: 'synthetic-benchmark',
    policy_version_id: 'delegation-candidate-policy-v1',
    repository_commit: repositoryCommit,
  };
  const hashA = 'a'.repeat(64);
  const hashB = 'b'.repeat(64);
  const hashC = 'c'.repeat(64);
  const hashD = 'd'.repeat(64);
  const make = (recordType, recordId, sequenceIndex, phase, payload) => sealCandidateTelemetryRecord({
    ...shared,
    record_id: recordId,
    record_type: recordType,
    recorded_at: new Date(Date.UTC(2026, 6, 15, 20, 0, sequenceIndex)).toISOString(),
    timing: { phase, sequence_index: sequenceIndex, outcome_observed: false },
    payload,
    payload_sha256: '',
    record_sha256: '',
  });
  const records = [];
  records.push(make('task_feature_record', 'synthetic-task-features-001', 1, 'pre_selection', {
    gate_state_sha256: hashA,
    task_risk: 'medium',
    specialist_information_need: 'likely',
    estimated_worker_cost: { status: 'unknown', value_usd: null, basis_ref: null },
    verifier_available: true,
    decomposability: 'high',
    sequential_dependence: 'medium',
    tool_need: ['read', 'grep'],
    feature_source_refs: ['synthetic/task.json'],
  }));
  records.push(make('action_set_record', 'synthetic-action-set-001', 2, 'pre_selection', {
    actions: [
      {
        action_id: 'direct-sol-medium',
        stable_treatment_policy_id: 'direct-policy-v1',
        execution_mode: 'direct',
        profile: null,
        model: null,
        effort: null,
        topology: 'direct',
        authority_sha256: hashB,
        admitted: true,
      },
      {
        action_id: 'scout-luna-medium',
        stable_treatment_policy_id: 'scout-policy-v1',
        execution_mode: 'governed_worker',
        profile: 'phoenix_scout',
        model: 'gpt-5.6-luna',
        effort: 'medium',
        topology: 'single_worker',
        authority_sha256: hashC,
        admitted: true,
      },
    ],
  }));
  records.push(make('decomposition_record', 'synthetic-decomposition-001', 3, 'pre_selection', {
    nodes: [
      { node_id: 'gather-evidence', objective: 'Gather bounded task evidence.', depends_on: [] },
      { node_id: 'integrate-evidence', objective: 'Integrate admitted evidence.', depends_on: ['gather-evidence'] },
    ],
    unresolved_uncertainty: ['Whether specialist information changes the verified outcome.'],
  }));
  records.push(make('contract_selection_record', 'synthetic-contract-selection-001', 4, 'pre_selection', {
    candidate_contract_ids: ['repo-scout-evidence-v1'],
    selected_contract_id: 'repo-scout-evidence-v1',
    selected_contract_sha256: hashA,
    fixed_information_base_sha256: hashB,
  }));
  records.push(make('context_selection_record', 'synthetic-context-selection-001', 5, 'pre_selection', {
    eligible_context_ids: ['task-statement', 'repository-tree'],
    selected_manifest_id: 'synthetic-context-manifest-001',
    selected_manifest_sha256: hashC,
    excluded_context_ids: ['protected-verifier'],
    selected_token_count: 512,
  }));
  const actionSet = records.find(record => record.record_type === 'action_set_record');
  records.push(make('routing_record', 'synthetic-routing-001', 6, 'pre_selection', {
    action_set_record_id: actionSet.record_id,
    action_set_payload_sha256: actionSet.payload_sha256,
    selected_action_id: 'scout-luna-medium',
    predicted_cost: { status: 'estimated', value_usd: 0.03, basis_ref: 'normalized-provider-cost-v1' },
    predicted_value: { status: 'unknown', value: null, basis_ref: null },
    uncertainty: { status: 'estimated', value: 0.8, basis_ref: 'synthetic-calibration' },
    selection_propensity: 1,
  }));
  records.push(make('disposition_record', 'synthetic-disposition-001', 8, 'post_return_pre_outcome', {
    artifact_id: 'synthetic-artifact-001',
    artifact_sha256: hashD,
    content_admitted: true,
    reason: 'Schema-valid task-specific evidence.',
    review_duration_ms: 125,
    reviewer: { kind: 'model', route: 'gpt-5.6-sol:medium', human_ref: null },
    artifact_edited: false,
    protected_verifier_observed: false,
  }));
  records.push(make('admission_trace', 'synthetic-admission-001', 9, 'post_return_pre_outcome', {
    artifact_id: 'synthetic-artifact-001',
    artifact_sha256: hashD,
    schema_check: 'pass',
    provenance_check: 'pass',
    status: 'admitted',
    reason: 'Receipt and content hashes agree.',
  }));
  records.push(make('integration_record', 'synthetic-integration-001', 10, 'post_return_pre_outcome', {
    artifact_id: 'synthetic-artifact-001',
    artifact_sha256: hashD,
    disposition: 'use',
    direct_cost: { status: 'known', value_usd: 0, source_ref: 'synthetic-zero-cost-controller-step' },
    attributable_downstream_cost: { status: 'unknown', value_usd: null, source_ref: null },
    human_correction_ref: null,
    local_outcome_join: 'append_only_event_later',
    eventual_task_utility_join: 'append_only_event_later',
  }));
  return {
    records,
    boundary: {
      worker_return_sequence: 7,
      recipient_outcome_sequence: 11,
      required_record_types: [...CANDIDATE_TELEMETRY_TYPES],
    },
  };
}
