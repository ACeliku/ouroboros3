import { canonical, hashObject, sha256 } from './canonical.mjs';
import {
  ARTIFACT_TRANSFER_PROTOCOL_HASH,
  ARTIFACT_TRANSFER_PROTOCOL_REF,
  buildCrossedDerangements,
  validateArtifactRecord,
} from './artifact-transfer-projection.mjs';

export const ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF = 'config/e1-artifact-transfer-throughput-bridge-053.json';
export const ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH = 'd19737ae13b2adbdb8130755e0730ac4848a2be1e2a9e9a1007b2a838cc412dc';
export const ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256 = 'b9e242b6b307446c38b2c57849f5f6c491f211232398444420230216f707785a';
export const ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_BYTES = 9424;

export const PRE_SPEND_CHECK_IDS = Object.freeze([
  'repository_protocol_bindings',
  'task_image_verifier_viability',
  'local_container_resources',
  'dns_provider_readiness',
  'quota_capacity',
  'route_effort_identity',
  'tool_schema_lifecycle_fixtures',
  'complete_cost_readiness',
]);

export const ARTIFACT_TRANSFER_CONDITIONS = Object.freeze(['matched', 'crossed', 'null']);
export const ARTIFACT_TRANSFER_EXECUTION_HOOKS = Object.freeze([
  'receipt_seal',
  'primary_verifier',
  'local_replay',
  'archive_seal',
  'independent_archive_replay',
  'complete_cost_projection',
]);

const MODELS = ['gpt-5.6-luna', 'gpt-5.6-terra', 'gpt-5.6-sol'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh'];
const CHECK_STATUSES = ['pass', 'blocked', 'unknown', 'not_run'];
const EVIDENCE_SCOPES = ['current', 'historical', 'synthetic', 'none'];
const CONDITION_PERMUTATIONS = [
  ['matched', 'crossed', 'null'],
  ['matched', 'null', 'crossed'],
  ['crossed', 'matched', 'null'],
  ['crossed', 'null', 'matched'],
  ['null', 'matched', 'crossed'],
  ['null', 'crossed', 'matched'],
];

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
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
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${label} must be a non-empty string`);
}

function assertHash(value, label) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw new TypeError(`${label} must be SHA-256`);
}

function assertCommit(value, label) {
  if (typeof value !== 'string' || !/^[a-f0-9]{40}$/.test(value)) throw new TypeError(`${label} must be a commit hash`);
}

function exactArray(left, right) {
  return canonical(left) === canonical(right);
}

function payloadHash(value, key) {
  return hashObject(value, [key]);
}

export function validateArtifactTransferThroughputProtocol(protocol) {
  const errors = [];
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH
    || protocol?.experiment_id !== 'e1-053-artifact-transfer-throughput-bridge'
    || protocol?.baseline_commit !== '80357c560adf60d634e64589f06d019fe92f7348') {
    errors.push('throughput protocol identity mismatch');
  }
  if (protocol?.source_bindings?.scientific_protocol?.ref !== ARTIFACT_TRANSFER_PROTOCOL_REF
    || protocol?.source_bindings?.scientific_protocol?.canonical_sha256 !== ARTIFACT_TRANSFER_PROTOCOL_HASH) {
    errors.push('scientific protocol binding mismatch');
  }
  if (!exactArray(protocol?.pre_spend_contract?.required_check_ids, PRE_SPEND_CHECK_IDS)
    || !exactArray(protocol?.pre_spend_contract?.statuses, CHECK_STATUSES)
    || !exactArray(protocol?.pre_spend_contract?.evidence_scopes, EVIDENCE_SCOPES)) {
    errors.push('pre-spend contract mismatch');
  }
  if (!exactArray(protocol?.treatment_identity?.conditions, ARTIFACT_TRANSFER_CONDITIONS)
    || protocol?.treatment_identity?.scientific_protocol_ref !== ARTIFACT_TRANSFER_PROTOCOL_REF
    || protocol?.treatment_identity?.implementation_protocol_ref !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF
    || protocol?.treatment_identity?.policy_transfer_claim !== false) {
    errors.push('treatment identity mismatch');
  }
  if (protocol?.run_plan_contract?.task_concurrency !== 1
    || protocol?.run_plan_contract?.container_concurrency !== 1
    || protocol?.run_plan_contract?.recipient_delegation_disabled !== true
    || !exactArray(protocol?.run_plan_contract?.required_execution_hooks, ARTIFACT_TRANSFER_EXECUTION_HOOKS)
    || protocol?.run_plan_contract?.live_flag_behavior !== 'reject_before_network_model_docker_or_output') {
    errors.push('run plan contract mismatch');
  }
  return [...new Set(errors)];
}

export function classifyInfrastructureExclusion(error) {
  const text = String(error || '');
  if (/usage mismatch/i.test(text)) return 'usage_transport';
  if (/duplicate-identity/i.test(text)) return 'record_identity';
  if (/structured output/i.test(text)) return 'result_schema';
  if (/process authority/i.test(text)) return 'runtime_capability';
  if (/agent_end/i.test(text)) return 'lifecycle_timeout';
  if (/CAPACITY_UNAVAILABLE/i.test(text)) return 'quota_capacity';
  if (/clean stop|result is empty/i.test(text)) return 'lifecycle_empty_result';
  if (/tool output count mismatch/i.test(text)) return 'tool_output_accounting';
  if (/response-headers\.json/i.test(text)) return 'provider_transport_completion';
  return 'unclassified';
}

function normalizeFileRows(rows, label) {
  if (!Array.isArray(rows)) throw new TypeError(`${label} must be an array`);
  const normalized = rows.map(row => {
    assertExactKeys(row, ['ref', 'lines', 'bytes'], `${label} row`);
    assertString(row.ref, `${label} ref`);
    if (!Number.isInteger(row.lines) || row.lines < 1 || !Number.isInteger(row.bytes) || row.bytes < 1) {
      throw new TypeError(`${label} counts must be positive integers`);
    }
    return { ...row };
  }).sort((left, right) => left.ref.localeCompare(right.ref));
  if (new Set(normalized.map(row => row.ref)).size !== normalized.length) throw new Error(`${label} contains duplicate refs`);
  return normalized;
}

export function buildThroughputCensus({
  protocol,
  runFiles,
  successorFiles,
  successorReferenceFiles,
  packageScriptNames,
  exclusionRows,
}) {
  const protocolErrors = validateArtifactTransferThroughputProtocol(protocol);
  if (protocolErrors.length) throw new Error(`throughput census protocol rejected: ${protocolErrors.join('; ')}`);
  const runners = normalizeFileRows(runFiles, 'runner files');
  const successors = normalizeFileRows(successorFiles, 'successor files');
  if (!Array.isArray(successorReferenceFiles) || successorReferenceFiles.some(ref => typeof ref !== 'string' || !ref)) {
    throw new TypeError('successor reference files must be strings');
  }
  if (!Array.isArray(packageScriptNames) || packageScriptNames.some(name => typeof name !== 'string' || !name)) {
    throw new TypeError('package script names must be strings');
  }
  if (!Array.isArray(exclusionRows)) throw new TypeError('exclusion rows must be an array');
  const infrastructure = exclusionRows.filter(row => row?.disposition === 'infra_excluded').map(row => ({
    experiment_id: row.experiment_id,
    task_id: row.task_id,
    class: classifyInfrastructureExclusion(row.error),
    error: row.error,
  }));
  if (infrastructure.some(row => row.class === 'unclassified')) throw new Error('infrastructure exclusion is unclassified');
  const largest = [...runners].sort((left, right) => right.lines - left.lines || left.ref.localeCompare(right.ref)).slice(0, 5);
  const result = {
    schema_version: 1,
    kind: 'artifact-transfer-throughput-census-v1',
    protocol_ref: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
    baseline_commit: protocol.baseline_commit,
    runner_files: runners,
    runner_count: runners.length,
    runner_lines: runners.reduce((total, row) => total + row.lines, 0),
    largest_live_runner_count: largest.length,
    largest_live_runner_lines: largest.reduce((total, row) => total + row.lines, 0),
    successor_files: successors,
    successor_count: successors.length,
    successor_lines: successors.reduce((total, row) => total + row.lines, 0),
    successor_reference_files: [...new Set(successorReferenceFiles)].sort(),
    successor_reference_file_count: new Set(successorReferenceFiles).size,
    npm_script_names: [...new Set(packageScriptNames)].sort(),
    npm_script_count: new Set(packageScriptNames).size,
    exclusion_projection_row_count: exclusionRows.length,
    infrastructure_exclusion_count: infrastructure.length,
    infrastructure_exclusions: infrastructure,
    historical_implementations_preserved: true,
    census_hash: '',
  };
  const frozen = protocol.observed_problem;
  const observedClasses = [...new Set(infrastructure.map(row => row.class))].sort();
  const expectedClasses = [...frozen.preserved_product_cohort_exclusions.classes].sort();
  if (result.runner_count !== frozen.runner_census.run_script_count
    || result.runner_lines !== frozen.runner_census.run_script_lines
    || result.largest_live_runner_count !== frozen.runner_census.largest_live_runner_count
    || result.largest_live_runner_lines !== frozen.runner_census.largest_live_runner_lines
    || result.successor_count !== frozen.runner_census.successor_module_count
    || result.successor_lines !== frozen.runner_census.successor_module_lines
    || result.successor_reference_file_count !== frozen.runner_census.files_referencing_successor
    || result.npm_script_count !== frozen.runner_census.npm_script_count
    || result.exclusion_projection_row_count !== frozen.preserved_product_cohort_exclusions.total_projection_rows
    || result.infrastructure_exclusion_count !== frozen.preserved_product_cohort_exclusions.infrastructure_exclusions
    || !exactArray(observedClasses, expectedClasses)) {
    throw new Error('throughput census differs from frozen localization');
  }
  result.census_hash = payloadHash(result, 'census_hash');
  return result;
}

export function buildPreSpendBattery({ protocol, repositoryCommit, checks }) {
  const protocolErrors = validateArtifactTransferThroughputProtocol(protocol);
  if (protocolErrors.length) throw new Error(`pre-spend protocol rejected: ${protocolErrors.join('; ')}`);
  assertCommit(repositoryCommit, 'pre-spend repository commit');
  if (!Array.isArray(checks)) throw new TypeError('pre-spend checks must be an array');
  const seen = new Set();
  const byId = new Map();
  for (const check of checks) {
    assertExactKeys(check, ['check_id', 'status', 'evidence_scope', 'evidence_refs', 'detail'], 'pre-spend check');
    if (!PRE_SPEND_CHECK_IDS.includes(check.check_id)) throw new Error(`unknown pre-spend check: ${check.check_id}`);
    if (seen.has(check.check_id)) throw new Error(`duplicate pre-spend check: ${check.check_id}`);
    seen.add(check.check_id);
    if (!CHECK_STATUSES.includes(check.status)) throw new Error(`invalid pre-spend status: ${check.status}`);
    if (!EVIDENCE_SCOPES.includes(check.evidence_scope)) throw new Error(`invalid evidence scope: ${check.evidence_scope}`);
    if (!Array.isArray(check.evidence_refs) || check.evidence_refs.some(ref => typeof ref !== 'string' || !ref)) {
      throw new TypeError('pre-spend evidence refs must be strings');
    }
    assertString(check.detail, 'pre-spend detail');
    byId.set(check.check_id, { ...check, evidence_refs: [...new Set(check.evidence_refs)].sort() });
  }
  if (seen.size !== PRE_SPEND_CHECK_IDS.length || PRE_SPEND_CHECK_IDS.some(id => !seen.has(id))) {
    throw new Error('pre-spend check set is incomplete');
  }
  const ordered = PRE_SPEND_CHECK_IDS.map(id => byId.get(id));
  const blocking = ordered.filter(check => check.status !== 'pass' || check.evidence_scope !== 'current')
    .map(check => check.check_id);
  const result = {
    schema_version: 1,
    kind: 'artifact-transfer-pre-spend-battery-v1',
    protocol_ref: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
    repository_commit: repositoryCommit,
    checks: ordered,
    required_check_count: PRE_SPEND_CHECK_IDS.length,
    current_pass_count: ordered.length - blocking.length,
    blocking_checks: blocking,
    readiness_status: blocking.length === 0 ? 'ready_for_spend' : 'not_ready_for_spend',
    ready_for_spend: blocking.length === 0,
    live_execution_authorized: false,
    model_requests: 0,
    route_probes: 0,
    benchmark_runs: 0,
    docker_runs: 0,
    result_hash: '',
  };
  result.result_hash = payloadHash(result, 'result_hash');
  return result;
}

function cellId(cell) {
  return `${cell.model}|${cell.effort}`;
}

function deterministicConditionOrder(task, cell) {
  const seed = sha256([
    ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
    task.task_id,
    task.task_checkpoint_sha256,
    cellId(cell),
  ].join('|'));
  return {
    seed_sha256: seed,
    conditions: CONDITION_PERMUTATIONS[Number.parseInt(seed.slice(0, 8), 16) % CONDITION_PERMUTATIONS.length],
  };
}

function assignmentFor(condition, task, ownArtifact, crossedByTask, artifactById) {
  if (condition === 'null') return { artifact_id: null, source_task_id: null, content_sha256: null };
  if (condition === 'matched') return {
    artifact_id: ownArtifact.artifact_id,
    source_task_id: task.task_id,
    content_sha256: ownArtifact.content_sha256,
  };
  const crossed = crossedByTask.get(task.task_id);
  const artifact = artifactById.get(crossed?.source_artifact_id);
  if (!artifact) throw new Error(`crossed artifact is absent for ${task.task_id}`);
  return {
    artifact_id: artifact.artifact_id,
    source_task_id: artifact.task_binding.task_id,
    content_sha256: artifact.content_sha256,
  };
}

export function buildSyntheticArtifactTransferExecutionPlan({ protocol, scientificProtocol, fixture, artifacts }) {
  const protocolErrors = validateArtifactTransferThroughputProtocol(protocol);
  if (protocolErrors.length) throw new Error(`execution plan protocol rejected: ${protocolErrors.join('; ')}`);
  if (sha256(canonical(scientificProtocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) {
    throw new Error('execution plan scientific protocol drift');
  }
  assertObject(fixture, 'synthetic fixture');
  if (fixture.record_class !== 'synthetic_disconfirmation') throw new Error('execution plan accepts synthetic fixture only');
  assertCommit(fixture.repository_commit, 'synthetic fixture repository commit');
  if (!Array.isArray(fixture.tasks) || fixture.tasks.length < 2) throw new Error('execution plan requires at least two tasks');
  if (!Array.isArray(fixture.recipient_cells) || fixture.recipient_cells.length < 1) {
    throw new Error('execution plan requires recipient cells');
  }
  artifacts.forEach(validateArtifactRecord);
  const artifactByTask = new Map(artifacts.map(artifact => [artifact.task_binding.task_id, artifact]));
  const artifactById = new Map(artifacts.map(artifact => [artifact.artifact_id, artifact]));
  if (artifactByTask.size !== fixture.tasks.length || artifacts.length !== fixture.tasks.length) {
    throw new Error('execution plan artifact bank is not one-per-task');
  }
  const tasks = [...fixture.tasks].sort((left, right) => left.benchmark_id.localeCompare(right.benchmark_id)
    || left.phase.localeCompare(right.phase) || left.task_id.localeCompare(right.task_id));
  const cells = fixture.recipient_cells.map(cell => {
    assertExactKeys(cell, ['model', 'effort'], 'recipient cell');
    if (!MODELS.includes(cell.model) || !EFFORTS.includes(cell.effort)) throw new Error(`recipient cell is unsupported: ${cellId(cell)}`);
    return { ...cell, cell_id: cellId(cell) };
  }).sort((left, right) => left.cell_id.localeCompare(right.cell_id));
  if (new Set(cells.map(cell => cell.cell_id)).size !== cells.length) throw new Error('duplicate recipient cell');
  const derangements = buildCrossedDerangements(artifacts);
  const crossedByTask = new Map(derangements.flatMap(partition => partition.assignments)
    .map(assignment => [assignment.target_task_id, assignment]));
  const donor_schedule = tasks.map((task, index) => {
    const artifact = artifactByTask.get(task.task_id);
    if (!artifact) throw new Error(`artifact is absent for ${task.task_id}`);
    return {
      ordinal: index + 1,
      step_id: `donor-${String(index + 1).padStart(4, '0')}`,
      task_id: task.task_id,
      benchmark_id: task.benchmark_id,
      phase: task.phase,
      artifact_id: artifact.artifact_id,
      artifact_payload_sha256: artifact.artifact_payload_sha256,
      generation_count_for_task: 1,
    };
  });
  const recipient_schedule = [];
  for (const task of tasks) {
    const ownArtifact = artifactByTask.get(task.task_id);
    for (const cell of cells) {
      const order = deterministicConditionOrder(task, cell);
      const blockId = `${task.benchmark_id}/${task.phase}/${task.task_id}/${cell.cell_id}`;
      for (const condition of order.conditions) {
        const ordinal = recipient_schedule.length + 1;
        recipient_schedule.push({
          ordinal,
          execution_id: `recipient-${String(ordinal).padStart(5, '0')}`,
          block_id: blockId,
          task_id: task.task_id,
          benchmark_id: task.benchmark_id,
          phase: task.phase,
          task_checkpoint_sha256: task.task_checkpoint_sha256,
          cell_id: cell.cell_id,
          configured_model: cell.model,
          configured_effort: cell.effort,
          route_status: 'synthetic_fixture',
          condition,
          condition_order_seed_sha256: order.seed_sha256,
          artifact_assignment: assignmentFor(condition, task, ownArtifact, crossedByTask, artifactById),
          delegation_disabled: true,
          task_concurrency: 1,
          container_concurrency: 1,
          required_hooks: [...ARTIFACT_TRANSFER_EXECUTION_HOOKS],
          execution_disposition: 'not_executed_synthetic_plan',
        });
      }
    }
  }
  const result = {
    schema_version: 1,
    kind: 'artifact-transfer-synthetic-execution-plan-v1',
    record_class: 'synthetic_disconfirmation',
    status: 'valid_synthetic_no_live_plan',
    protocol_ref: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
    scientific_protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
    scientific_protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    stable_treatment_policy_id: protocol.treatment_identity.stable_treatment_policy_id,
    changed_joint: protocol.treatment_identity.changed_joint,
    repository_commit: fixture.repository_commit,
    independent_task_count: tasks.length,
    recipient_cell_count: cells.length,
    donor_step_count: donor_schedule.length,
    recipient_execution_count: recipient_schedule.length,
    execution_count_is_sample_size: false,
    task_concurrency: 1,
    container_concurrency: 1,
    donor_schedule,
    crossed_derangements: derangements,
    recipient_schedule,
    reward_fields_read: false,
    empirical_evidence: false,
    ready_for_spend: false,
    live_execution_authorized: false,
    model_requests: 0,
    route_probes: 0,
    benchmark_runs: 0,
    docker_runs: 0,
    claim_boundary: 'Synthetic run-spine disconfirmation only; no recipient route, task cohort, benchmark, model outcome, or live execution is admitted.',
    plan_hash: '',
  };
  result.plan_hash = payloadHash(result, 'plan_hash');
  validateSyntheticArtifactTransferExecutionPlan(result, { protocol, artifacts });
  return result;
}

export function validateSyntheticArtifactTransferExecutionPlan(plan, { protocol, artifacts }) {
  const errors = [];
  artifacts.forEach(validateArtifactRecord);
  const expectedHash = payloadHash(plan, 'plan_hash');
  if (plan?.plan_hash !== expectedHash) errors.push('execution plan hash drift');
  if (plan?.record_class !== 'synthetic_disconfirmation'
    || plan?.live_execution_authorized !== false
    || plan?.empirical_evidence !== false
    || plan?.ready_for_spend !== false
    || plan?.model_requests !== 0
    || plan?.route_probes !== 0
    || plan?.benchmark_runs !== 0
    || plan?.docker_runs !== 0) errors.push('execution plan no-live boundary drift');
  if (plan?.protocol_ref !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF
    || plan?.protocol_canonical_sha256 !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH
    || plan?.scientific_protocol_ref !== ARTIFACT_TRANSFER_PROTOCOL_REF
    || plan?.scientific_protocol_canonical_sha256 !== ARTIFACT_TRANSFER_PROTOCOL_HASH
    || plan?.stable_treatment_policy_id !== protocol?.treatment_identity?.stable_treatment_policy_id) {
    errors.push('execution plan protocol binding drift');
  }
  if (plan?.task_concurrency !== 1 || plan?.container_concurrency !== 1
    || plan?.execution_count_is_sample_size !== false || plan?.reward_fields_read !== false) {
    errors.push('execution plan scheduling boundary drift');
  }
  if (!Array.isArray(plan?.donor_schedule) || !Array.isArray(plan?.recipient_schedule)
    || !Array.isArray(plan?.crossed_derangements)) {
    errors.push('execution plan schedules are absent');
    if (errors.length) throw new Error(`execution plan rejected: ${errors.join('; ')}`);
  }
  const artifactByTask = new Map(artifacts.map(artifact => [artifact.task_binding.task_id, artifact]));
  const artifactById = new Map(artifacts.map(artifact => [artifact.artifact_id, artifact]));
  if (plan.donor_schedule.length !== plan.independent_task_count
    || new Set(plan.donor_schedule.map(step => step.task_id)).size !== plan.independent_task_count
    || plan.donor_schedule.some((step, index) => step.ordinal !== index + 1
      || step.generation_count_for_task !== 1
      || artifactByTask.get(step.task_id)?.artifact_id !== step.artifact_id)) {
    errors.push('donor schedule is not one immutable artifact per task');
  }
  if (plan.recipient_schedule.length !== plan.recipient_execution_count
    || plan.recipient_execution_count !== plan.independent_task_count * plan.recipient_cell_count * 3
    || plan.recipient_schedule.some((step, index) => step.ordinal !== index + 1)) {
    errors.push('recipient schedule count or serial ordinal drift');
  }
  const expectedDerangements = buildCrossedDerangements(artifacts);
  if (!exactArray(plan.crossed_derangements, expectedDerangements)) {
    errors.push('crossed derangement drift');
  }
  const crossedByTask = new Map(expectedDerangements.flatMap(partition => partition.assignments || [])
    .map(assignment => [assignment.target_task_id, assignment]));
  const blocks = new Map();
  for (const step of plan.recipient_schedule) {
    if (!blocks.has(step.block_id)) blocks.set(step.block_id, []);
    blocks.get(step.block_id).push(step);
    if (step.delegation_disabled !== true || step.task_concurrency !== 1 || step.container_concurrency !== 1) {
      errors.push(`recipient authority or concurrency drift: ${step.execution_id}`);
    }
    if (step.route_status !== 'synthetic_fixture' || !MODELS.includes(step.configured_model)
      || !EFFORTS.includes(step.configured_effort)) errors.push(`recipient route drift: ${step.execution_id}`);
    if (!exactArray(step.required_hooks, ARTIFACT_TRANSFER_EXECUTION_HOOKS)) {
      errors.push(`execution hooks drift: ${step.execution_id}`);
    }
    const own = artifactByTask.get(step.task_id);
    const assignment = step.artifact_assignment;
    if (step.condition === 'null') {
      if (assignment.artifact_id !== null || assignment.source_task_id !== null || assignment.content_sha256 !== null) {
        errors.push(`null assignment drift: ${step.execution_id}`);
      }
    } else if (step.condition === 'matched') {
      if (assignment.artifact_id !== own?.artifact_id || assignment.source_task_id !== step.task_id
        || assignment.content_sha256 !== own?.content_sha256) errors.push(`matched assignment drift: ${step.execution_id}`);
    } else if (step.condition === 'crossed') {
      const expected = crossedByTask.get(step.task_id);
      const artifact = artifactById.get(expected?.source_artifact_id);
      if (!artifact || assignment.artifact_id !== artifact.artifact_id
        || assignment.source_task_id !== artifact.task_binding.task_id
        || assignment.source_task_id === step.task_id
        || assignment.content_sha256 !== artifact.content_sha256) errors.push(`crossed assignment drift: ${step.execution_id}`);
    } else errors.push(`unknown condition: ${step.execution_id}`);
  }
  if (blocks.size !== plan.independent_task_count * plan.recipient_cell_count) {
    errors.push('recipient block count drift');
  }
  for (const [blockId, steps] of blocks) {
    if (steps.length !== 3 || !exactArray([...steps.map(step => step.condition)].sort(), [...ARTIFACT_TRANSFER_CONDITIONS].sort())) {
      errors.push(`condition completeness drift: ${blockId}`);
      continue;
    }
    const task = { task_id: steps[0].task_id, task_checkpoint_sha256: steps[0].task_checkpoint_sha256 };
    const cell = { model: steps[0].configured_model, effort: steps[0].configured_effort };
    const expectedOrder = deterministicConditionOrder(task, cell);
    if (!exactArray(steps.map(step => step.condition), expectedOrder.conditions)
      || steps.some(step => step.condition_order_seed_sha256 !== expectedOrder.seed_sha256)) {
      errors.push(`condition order drift: ${blockId}`);
    }
  }
  if (errors.length) throw new Error(`execution plan rejected: ${[...new Set(errors)].join('; ')}`);
  return { status: 'valid', plan_hash: plan.plan_hash };
}

export function buildThroughputManifest({ protocol, repositoryCommit, sources, artifacts, census, battery, plan }) {
  const protocolErrors = validateArtifactTransferThroughputProtocol(protocol);
  if (protocolErrors.length) throw new Error(`throughput manifest protocol rejected: ${protocolErrors.join('; ')}`);
  assertCommit(repositoryCommit, 'throughput manifest repository commit');
  if (!Array.isArray(sources) || sources.some(source => !source?.ref || !source?.sha256 || !Number.isInteger(source?.bytes))) {
    throw new TypeError('throughput manifest sources are invalid');
  }
  if (!Array.isArray(artifacts) || artifacts.some(artifact => !artifact?.ref || !artifact?.sha256 || !Number.isInteger(artifact?.bytes))) {
    throw new TypeError('throughput manifest artifacts are invalid');
  }
  const result = {
    schema_version: 1,
    kind: 'artifact-transfer-throughput-bridge-manifest-v1',
    protocol_ref: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
    repository_commit: repositoryCommit,
    sources: [...sources].sort((left, right) => left.ref.localeCompare(right.ref)),
    artifacts: [...artifacts].sort((left, right) => left.ref.localeCompare(right.ref)),
    census_hash: census.census_hash,
    pre_spend_result_hash: battery.result_hash,
    synthetic_plan_hash: plan.plan_hash,
    ready_for_spend: battery.ready_for_spend,
    empirical_artifact_evidence: false,
    live_execution_authorized: false,
    model_requests: 0,
    route_probes: 0,
    benchmark_runs: 0,
    docker_runs: 0,
    historical_runners_mutated: false,
    successor_registry_implemented: false,
    claim_boundary: 'Zero-request throughput instrumentation only; no empirical artifact transfer, recipient admission, benchmark transfer, or policy transfer is established.',
    manifest_hash: '',
  };
  result.manifest_hash = payloadHash(result, 'manifest_hash');
  return result;
}
