import { canonical, hashObject } from './canonical.mjs';
import { assertSchema } from './json-schema.mjs';
import {
  BENCHMARK_READINESS_PROTOCOL_HASH,
  BENCHMARK_READINESS_PROTOCOL_REF,
  assertExactKeys,
  assertString,
  sealRecord,
  validateBenchmarkReadinessProtocol,
} from './benchmark-readiness.mjs';

export const POLICY_JOINT_IDS = Object.freeze([
  'D1_context',
  'D2_instructions',
  'D3_model_routing',
  'D4_effort_routing',
  'D5_tools',
  'D6_budgets',
  'D7_topology_and_delegation',
  'D8_disposition_verification_repair',
  'D9_session_and_cache',
]);

const PRIORITY = ['D1_context', 'D7_topology_and_delegation', 'D4_effort_routing', 'D8_disposition_verification_repair'];
const JOINT_FIELDS = [
  'joint_id', 'stable_treatment_id', 'decision_gate', 'null', 'treatment', 'frozen_factors',
  'eligible_features', 'authority', 'required_telemetry', 'complete_cost_components', 'falsifier',
  'claim_scope', 'pi_representation', 'implementation_version', 'current_status',
];
const COSTS = ['driver_inference', 'worker_inference', 'context_transfer', 'tools', 'verification', 'repair', 'retry', 'latency', 'quota', 'human_attention'];

function row(joint_id, values) {
  return {
    joint_id,
    stable_treatment_id: `phoenix-policy/${joint_id}/v1`,
    implementation_version: 'policy-joint-registry-v1',
    current_status: 'proposed',
    ...values,
  };
}

export function defaultPolicyJoints() {
  return [
    row('D1_context', {
      decision_gate: 'context_compilation', null: 'No specialist artifact is admitted.', treatment: 'Admit one task-matched, receipt-bound specialist artifact.',
      frozen_factors: ['task', 'recipient', 'effort', 'tools', 'budget', 'verifier', 'stopping_rule'],
      eligible_features: ['artifact_available', 'artifact_schema_valid', 'estimated_context_tokens', 'task_risk', 'verifier_available'],
      authority: 'Driver admits immutable context; recipient cannot alter provenance.', required_telemetry: ['artifact_hash', 'context_manifest_hash', 'input_tokens', 'reward', 'receipt', 'replay'],
      complete_cost_components: COSTS, falsifier: 'Matched context does not outperform crossed genuine context or causes unacceptable harm/cost.',
      claim_scope: 'Artifact specificity and recipient utilization within fixed cells, not policy transfer.', pi_representation: 'context_admission decision rule', current_status: 'ready_after_owner_gates',
    }),
    row('D2_instructions', {
      decision_gate: 'contract_compilation', null: 'Use one frozen role instruction.', treatment: 'Use one prospectively specified instruction variant.',
      frozen_factors: ['task', 'context', 'model', 'effort', 'tools', 'budget', 'verifier'], eligible_features: ['task_risk', 'output_schema', 'verifier_available'],
      authority: 'Driver selects only registered instruction contracts.', required_telemetry: ['contract_hash', 'prompt_hash', 'receipt', 'reward', 'replay'], complete_cost_components: COSTS,
      falsifier: 'Instruction variant fails exact schema or degrades verified outcomes/cost.', claim_scope: 'Contract effect, not model capability.', pi_representation: 'contract selection table',
    }),
    row('D3_model_routing', {
      decision_gate: 'worker_selection', null: 'Use one frozen model route.', treatment: 'Select among admitted models using a frozen feature rule.',
      frozen_factors: ['task', 'context', 'effort', 'contract', 'tools', 'budget', 'verifier'], eligible_features: ['task_risk', 'estimated_context_tokens', 'tool_need', 'verifier_available'],
      authority: 'Driver owns routing; substitutions fail closed.', required_telemetry: ['configured_route', 'actual_route', 'model_config_hash', 'receipt', 'reward'], complete_cost_components: COSTS,
      falsifier: 'Actual route differs, selection adds cost without floor-safe accuracy, or a bundle is misread as a pure model effect.', claim_scope: 'Routing-policy effect across admitted categorical routes.', pi_representation: 'model route decision table',
    }),
    row('D4_effort_routing', {
      decision_gate: 'reasoning_budget_selection', null: 'Use one frozen effort.', treatment: 'Select effort using a frozen feature rule.',
      frozen_factors: ['task', 'context', 'model', 'contract', 'tools', 'verifier'], eligible_features: ['task_risk', 'estimated_context_tokens', 'prior_verifier_failure', 'deadline_class'],
      authority: 'Driver selects only receipt-verifiable admitted efforts.', required_telemetry: ['configured_effort', 'actual_effort', 'usage', 'receipt', 'reward'], complete_cost_components: COSTS,
      falsifier: 'Effort coercion occurs or added reasoning cost fails the accuracy floor.', claim_scope: 'Effort-policy effect; effort labels are not capability ranks.', pi_representation: 'effort decision table',
    }),
    row('D5_tools', {
      decision_gate: 'tool_authority', null: 'Expose the frozen minimal tool set.', treatment: 'Expose one additional admitted tool or tool bundle.',
      frozen_factors: ['task', 'context', 'model', 'effort', 'contract', 'budget', 'verifier'], eligible_features: ['task_requires_edit', 'task_requires_shell', 'task_requires_web', 'failure_criticality'],
      authority: 'Controller owns least-privilege tool registration.', required_telemetry: ['tool_schema_hash', 'tool_calls', 'tool_outputs', 'rejected_outputs', 'receipt'], complete_cost_components: COSTS,
      falsifier: 'Tool authority leaks protected state, drifts, or adds no verified value after cost.', claim_scope: 'Tool-policy effect under one authority boundary.', pi_representation: 'tool allowlist rule',
    }),
    row('D6_budgets', {
      decision_gate: 'budget_allocation', null: 'Use one frozen request/tool/time budget.', treatment: 'Select a bounded budget using frozen features.',
      frozen_factors: ['task', 'context', 'model', 'effort', 'contract', 'tools', 'verifier'], eligible_features: ['task_risk', 'estimated_context_tokens', 'deadline_class', 'failure_criticality'],
      authority: 'Driver allocates budgets; workers cannot expand them.', required_telemetry: ['budget', 'usage', 'timeout', 'stopping_reason', 'receipt'], complete_cost_components: COSTS,
      falsifier: 'Budget expansion raises complete cost without floor-safe accuracy or hides truncation.', claim_scope: 'Budget-policy effect.', pi_representation: 'budget decision table',
    }),
    row('D7_topology_and_delegation', {
      decision_gate: 'execution_topology', null: 'Run governed Driver with no worker-launch authority.', treatment: 'Permit one bounded admitted delegation under the same runtime and task authority.',
      frozen_factors: ['task', 'context', 'driver_model', 'driver_effort', 'tools', 'budget', 'verifier'], eligible_features: ['task_risk', 'specialist_information_need', 'estimated_worker_cost', 'verifier_available'],
      authority: 'Driver alone decides launch and integration.', required_telemetry: ['delegation_decision', 'worker_receipt', 'worker_result_disposition', 'integration', 'reward'], complete_cost_components: COSTS,
      falsifier: 'Delegation loses accuracy, violates authority, or fails to repay generation and integration cost.', claim_scope: 'Single-joint delegation availability, not native-vs-OMP product bundles.', pi_representation: 'delegation threshold rule', current_status: 'ready_after_owner_gates',
    }),
    row('D8_disposition_verification_repair', {
      decision_gate: 'accept_verify_repair_escalate', null: 'Use one frozen verifier and no repair.', treatment: 'Apply one bounded verification, repair, or escalation rule.',
      frozen_factors: ['task', 'context', 'model', 'effort', 'contract', 'tools', 'initial_budget'], eligible_features: ['verifier_available', 'verifier_result', 'failure_criticality', 'remaining_budget'],
      authority: 'Controller owns verifier and final disposition.', required_telemetry: ['verifier_hash', 'initial_result', 'repair_receipt', 'final_disposition', 'reward'], complete_cost_components: COSTS,
      falsifier: 'Rule weakens verification, hides the initial failure, or spends more without floor-safe benefit.', claim_scope: 'Disposition-policy effect with preserved attempts.', pi_representation: 'verification and repair decision table', current_status: 'ready_after_owner_gates',
    }),
    row('D9_session_and_cache', {
      decision_gate: 'state_reuse', null: 'Use a fresh ephemeral session and cold context.', treatment: 'Reuse only an admitted compatible session/cache state.',
      frozen_factors: ['task', 'context', 'model', 'effort', 'contract', 'tools', 'budget', 'verifier'], eligible_features: ['compatibility_hash', 'cache_available', 'privacy_class', 'estimated_context_tokens'],
      authority: 'Controller verifies compatibility; transient memory is never canonical.', required_telemetry: ['session_id', 'compatibility_hash', 'cache_read', 'cache_write', 'receipt'], complete_cost_components: COSTS,
      falsifier: 'Reuse crosses task/privacy boundaries, changes outcomes adversely, or lacks measured cache benefit.', claim_scope: 'Compatible state-reuse policy, not assumed cache savings.', pi_representation: 'session/cache compatibility rule',
    }),
  ];
}

export function buildPolicyJointRegistry({ protocol, schema, joints }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`joint registry protocol rejected: ${errors.join('; ')}`);
  if (!Array.isArray(joints) || canonical(joints.map(item => item.joint_id)) !== canonical(POLICY_JOINT_IDS)) throw new Error('policy joint set or order drift');
  for (const joint of joints) {
    assertExactKeys(joint, JOINT_FIELDS, 'policy joint');
    for (const key of ['joint_id', 'stable_treatment_id', 'decision_gate', 'null', 'treatment', 'authority', 'falsifier', 'claim_scope', 'pi_representation', 'implementation_version']) assertString(joint[key], `policy joint ${key}`);
    for (const key of ['frozen_factors', 'eligible_features', 'required_telemetry', 'complete_cost_components']) {
      if (!Array.isArray(joint[key]) || joint[key].length === 0 || new Set(joint[key]).size !== joint[key].length) throw new Error(`policy joint ${key} invalid: ${joint.joint_id}`);
    }
    if (joint.stable_treatment_id.includes(joint.implementation_version)) throw new Error('stable treatment id mixes implementation identity');
    if (/hidden chain|chain.of.thought/i.test(canonical(joint))) throw new Error('policy joint depends on hidden chain of thought');
  }
  const registry = sealRecord({
    schema_version: 1,
    kind: 'policy-joint-registry-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    implementation_version: 'policy-joint-registry-v1',
    joints,
    priority: PRIORITY,
    driver_owned_decomposition: true,
    model_effort_factor_rule: 'Model and effort values are categorical factors unless an explicit routing rule is the treatment.',
    registry_hash: '',
  }, 'registry_hash');
  assertSchema(schema, registry, 'policy joint registry');
  return registry;
}

const PROHIBITED_POLICY_FEATURES = ['benchmark_id', 'benchmark_category', 'task_id', 'dataset_label', 'hidden_chain_of_thought', 'chain_of_thought', 'model_output'];

export function buildPiPolicyExample({ protocol, schema, registry }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`Pi policy protocol rejected: ${errors.join('; ')}`);
  const policy = {
    schema_version: 1,
    kind: 'pi-policy-artifact-v1',
    policy_id: 'pi-shadow-advisory-d1-d7-d4-d8-v1',
    deployment_status: 'shadow_only',
    source_protocols: [
      { ref: BENCHMARK_READINESS_PROTOCOL_REF, sha256: BENCHMARK_READINESS_PROTOCOL_HASH },
      { ref: 'policy-joint-registry.json', sha256: registry.registry_hash },
    ],
    feature_extractor: {
      version: 'pi-task-features-v1',
      allowed_inputs: ['task_risk', 'estimated_context_tokens', 'verifier_available', 'failure_criticality', 'deadline_class', 'specialist_information_need'],
      unknown_policy: 'preserve_unknown_and_choose_safe_default',
    },
    decision_table: [
      {
        rule_id: 'critical-without-verifier',
        when: [{ feature: 'failure_criticality', op: 'eq', value: 'critical' }, { feature: 'verifier_available', op: 'eq', value: false }],
        action: { context: 'minimal_verified', delegation: 'disabled', effort: 'medium', disposition: 'owner_escalation' },
      },
      {
        rule_id: 'bounded-specialist-candidate',
        when: [{ feature: 'specialist_information_need', op: 'eq', value: true }, { feature: 'verifier_available', op: 'eq', value: true }],
        action: { context: 'receipt_bound_artifact_if_admitted', delegation: 'one_bounded_candidate', effort: 'medium', disposition: 'verify_then_accept_or_reject' },
      },
      {
        rule_id: 'safe-default',
        when: [{ feature: 'task_risk', op: 'in', value: ['unknown', 'low', 'medium', 'high'] }],
        action: { context: 'minimal_verified', delegation: 'disabled', effort: 'medium', disposition: 'verify_then_owner_review' },
      },
    ],
    routes: [
      { route_id: 'driver-sol-medium', provider: 'openai-codex', model: 'gpt-5.6-sol', effort: 'medium', profile: 'driver', binding_ref: 'registry/driver-runtime-policy.json', binding_sha256: '3412bbfbd18d43e3205dda402aa852aa6a9b55d4855e86a61edf34426fa9c365' },
      { route_id: 'scout-luna-medium', provider: 'openai-codex', model: 'gpt-5.6-luna', effort: 'medium', profile: 'phoenix_scout', binding_ref: '.omp/agents/phoenix_scout.md', binding_sha256: '0f4a2b4affc5dfc1900da14f47dd920166a328ff87963a7e53c85f5c31b3b544' },
      { route_id: 'implementer-luna-high', provider: 'openai-codex', model: 'gpt-5.6-luna', effort: 'high', profile: 'phoenix_implementer', binding_ref: '.omp/agents/phoenix_implementer.md', binding_sha256: 'ea53265ed90f5e5d0417a7ef58225dcbf40b93051f2ec94539318b6e3450c64d' },
    ],
    contracts: [
      { id: 'paired-driver', ref: 'registry/paired-driver-role.md', sha256: '3d3e0cb776627e13ae7dbfb7217a9c4e37ff0f3c4df2cb28531434a77106f929' },
      { id: 'scout', ref: '.omp/agents/phoenix_scout.md', sha256: '0f4a2b4affc5dfc1900da14f47dd920166a328ff87963a7e53c85f5c31b3b544' },
    ],
    tools: { driver: ['task', 'ask'], worker: 'contract_bound_least_privilege', dynamic_discovery: false },
    budgets: { source: 'policy_rule_and_task_contract', unknown: 'fail_closed', worker_fanout_max: 1 },
    fallback: { model_substitution: false, retry: false, on_route_mismatch: 'stop_and_preserve' },
    stopping: { on_integrity_failure: 'stop', on_critical_regression: 'stop', on_quota_unknown: 'stop', on_verifier_unknown: 'owner_review' },
    verifier_scope: { required_for_claim: true, protected_from_workers: true, independent_replay: true },
    uncertainty: { dispositions: ['REJECT', 'INCONCLUSIVE', 'ADVISORY', 'PROMOTION_ELIGIBLE'], default: 'INCONCLUSIVE', missing_cost: 'unknown' },
    overrides: { authority: 'owner_only', recorded: true, silent_override: false },
    rollback: { target_policy_id: 'manual-driver-baseline-v1', trigger: 'integrity_failure_or_critical_regression', evidence_preserved: true },
    implementation_version: 'pi-policy-artifact-v1',
    claim_boundary: 'Illustrative shadow artifact only; no benchmark result, promotion, or daily-driver superiority is claimed.',
    artifact_hash: '',
  };
  policy.artifact_hash = hashObject(policy, ['artifact_hash']);
  const validationErrors = validatePiPolicyArtifact(schema, policy);
  if (validationErrors.length) throw new Error(`Pi policy artifact rejected: ${validationErrors.join('; ')}`);
  return policy;
}

export function validatePiPolicyArtifact(schema, policy) {
  assertSchema(schema, policy, 'Pi policy artifact');
  const errors = [];
  if (policy.artifact_hash !== hashObject(policy, ['artifact_hash'])) errors.push('Pi policy hash mismatch');
  if (policy.deployment_status !== 'shadow_only') errors.push('Pi policy is not shadow only');
  const serialized = canonical(policy);
  for (const feature of PROHIBITED_POLICY_FEATURES) if (serialized.includes(feature)) errors.push(`Pi policy uses prohibited feature: ${feature}`);
  if (policy.fallback?.model_substitution !== false || policy.fallback?.retry !== false) errors.push('Pi policy fallback boundary mismatch');
  if (policy.rollback?.evidence_preserved !== true || policy.overrides?.authority !== 'owner_only') errors.push('Pi policy rollback or override mismatch');
  if (!policy.verifier_scope?.required_for_claim || !policy.verifier_scope?.independent_replay) errors.push('Pi verifier boundary mismatch');
  return [...new Set(errors)];
}
