import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { assertSchema } from './json-schema.mjs';

const contextSchema = JSON.parse(await readFile(
  new URL('../contracts/context-manifest.schema.json', import.meta.url),
  'utf8',
));

const INITIAL_SCOUT_EVENTS = [
  ['context_compiled', 'context_compilation'],
  ['delegation_started', 'execution'],
  ['model_usage_recorded', 'execution'],
  ['delegation_finished', 'acceptance_escalation'],
  ['evaluation_recorded', 'verification'],
];

const REPAIR_EVENTS = [
  ['context_compiled', 'context_compilation'],
  ['delegation_started', 'execution'],
  ['model_usage_recorded', 'execution'],
  ['delegation_finished', 'acceptance_escalation'],
  ['evaluation_recorded', 'verification'],
];

const DRIVER_REVIEW_EVENTS = [
  ['context_compiled', 'context_compilation'],
  ['model_usage_recorded', 'execution'],
  ['evaluation_recorded', 'verification'],
];

export function decideBoundedRepair({ evaluation, repairRoundLimit, priorRepairCount = 0 }) {
  if (!evaluation || !Number.isInteger(repairRoundLimit) || repairRoundLimit < 0) {
    throw new Error('bounded repair requires an evaluation and non-negative integer limit');
  }
  if (!Number.isInteger(priorRepairCount) || priorRepairCount < 0) {
    throw new Error('prior repair count must be a non-negative integer');
  }
  if (repairRoundLimit > 1) throw new Error('V1 bounded repair limit cannot exceed one');
  if (evaluation.accepted === true) return { action: 'accept', reason: 'evaluation_accepted' };

  const eligible = evaluation.failure_class === 'candidate'
    && evaluation.repair_required === true
    && evaluation.contract_complete === true
    && evaluation.schema_valid === true
    && evaluation.binding_valid === true
    && evaluation.verifier_executed === true
    && evaluation.verifier_passed === false;
  if (!eligible) return { action: 'escalate', reason: 'failure_not_repairable' };
  if (priorRepairCount >= repairRoundLimit) return { action: 'escalate', reason: 'repair_limit_exhausted' };
  return { action: 'repair', reason: 'candidate_verifier_failure' };
}

export function buildScoutEventPlans({ hasDirectPlan = false, measureDriver = false, allowRepair = false }) {
  const prefix = [
    ['gate_opened', 'problem_representation'],
    ['decision_recorded', 'scouting_decision'],
    ...(hasDirectPlan ? [
      ['model_usage_recorded', 'execution'],
      ['evaluation_recorded', 'verification'],
    ] : []),
    ...(measureDriver ? DRIVER_REVIEW_EVENTS : []),
    ...INITIAL_SCOUT_EVENTS,
  ];
  const suffix = [
    ...(measureDriver ? DRIVER_REVIEW_EVENTS : []),
    ['run_finished', 'trajectory_review'],
  ];
  const noRepair = [...prefix, ...suffix];
  return {
    no_repair: noRepair,
    repair: allowRepair ? [...prefix, ...REPAIR_EVENTS, ...suffix] : null,
    shared_prefix_length: prefix.length,
  };
}

export function buildRepairContext({
  initialContext, runId, gateEventId, stateRef, initialReceipt, initialEvaluation, createdAt,
}) {
  if (!initialContext?.manifest || typeof initialContext.rendered !== 'string') {
    throw new Error('initial scout context is required');
  }
  const feedback = {
    repair_round: 1,
    prior_result_hash: initialReceipt?.result?.hash,
    trigger_evaluation_hash: initialEvaluation?.evaluation_hash,
    failure_class: initialEvaluation?.failure_class,
    verifier_errors: initialEvaluation?.errors,
  };
  const rendered = [
    initialContext.rendered.trimEnd(),
    '',
    'CONTROLLER REPAIR ROUND: 1 OF 1',
    'The prior result failed deterministic evidence verification. Correct only the cited verifier failures.',
    'All evidence IDs in the repaired result must come from new repo_excerpt calls in this repair request.',
    canonical(feedback),
    '',
  ].join('\n');
  const manifest = {
    ...initialContext.manifest,
    context_manifest_id: `${runId}-scout-repair-1-context-v1`,
    gate_event_id: gateEventId,
    state_ref: stateRef,
    policy_version: 'repo-scout-bounded-repair-v1',
    token_count: Math.ceil(rendered.length / 4),
    rendered_artifact_id: `${runId}-scout-repair-1-rendered-context`,
    context_hash: sha256(rendered),
    created_at: createdAt,
  };
  if (manifest.token_count > manifest.token_budget) throw new Error('CONTEXT_BUDGET_EXCEEDED');
  assertSchema(contextSchema, manifest, 'repo scout repair context manifest');
  return { manifest, rendered, manifestHash: sha256(canonical(manifest)), contextHash: manifest.context_hash };
}

export function buildRepairPrompt({ basePrompt, initialReceipt, initialEvaluation }) {
  if (typeof basePrompt !== 'string' || typeof initialReceipt?.result?.text !== 'string') {
    throw new Error('repair prompt requires the initial prompt and result');
  }
  return [
    basePrompt.trimEnd(),
    '',
    'REPAIR ROUND: 1 OF 1',
    'The controller rejected the prior candidate only for the deterministic verifier errors below.',
    'Re-check the snapshot. Call repo_excerpt again for every final citation and use only evidence IDs returned in this request.',
    `VERIFIER ERRORS: ${canonical(initialEvaluation.errors || [])}`,
    `PRIOR RESULT: ${initialReceipt.result.text}`,
    'Return one complete replacement JSON object. Do not explain the repair.',
    '',
  ].join('\n');
}

export function buildBoundedRepairSummary({
  enabled, repairRoundLimit, initialDelegationId, initialEvaluation, attempt = null,
}) {
  if (typeof initialDelegationId !== 'string' || !/^[a-f0-9]{64}$/.test(initialEvaluation?.evaluation_hash || '')) {
    throw new Error('bounded repair summary requires initial delegation and evaluation hashes');
  }
  const initialDecision = enabled
    ? decideBoundedRepair({ evaluation: initialEvaluation, repairRoundLimit, priorRepairCount: 0 })
    : { action: initialEvaluation.accepted ? 'accept' : 'stop', reason: 'repair_protocol_disabled' };
  if (initialDecision.action === 'repair' && !attempt) throw new Error('eligible repair attempt is missing');
  if (initialDecision.action !== 'repair' && attempt) throw new Error('repair attempt exists after an ineligible evaluation');

  let terminalDecision = initialDecision;
  if (attempt) {
    if (attempt.round !== 1 || typeof attempt.delegation_id !== 'string'
      || !/^[a-f0-9]{64}$/.test(attempt.receipt_hash || '')
      || !/^[a-f0-9]{64}$/.test(attempt.evaluation?.evaluation_hash || '')) {
      throw new Error('invalid bounded repair attempt');
    }
    terminalDecision = decideBoundedRepair({
      evaluation: attempt.evaluation,
      repairRoundLimit,
      priorRepairCount: 1,
    });
    if (terminalDecision.action === 'repair') throw new Error('second repair is forbidden');
  }
  const finalEvaluation = attempt?.evaluation || initialEvaluation;
  const value = {
    schema_version: 1,
    kind: 'bounded-repair-summary',
    enabled: Boolean(enabled),
    repair_round_limit: repairRoundLimit,
    initial_delegation_id: initialDelegationId,
    initial_evaluation_hash: initialEvaluation.evaluation_hash,
    initial_action: initialDecision.action,
    repair_count: attempt ? 1 : 0,
    attempt: attempt ? {
      round: 1,
      delegation_id: attempt.delegation_id,
      receipt_hash: attempt.receipt_hash,
      evaluation_hash: attempt.evaluation.evaluation_hash,
    } : null,
    terminal_action: terminalDecision.action,
    terminal_reason: terminalDecision.reason,
    final_delegation_id: attempt?.delegation_id || initialDelegationId,
    final_evaluation_hash: finalEvaluation.evaluation_hash,
    escalation_count: terminalDecision.action === 'escalate' ? 1 : 0,
    accepted: terminalDecision.action === 'accept' && finalEvaluation.accepted === true,
  };
  value.summary_hash = hashObject(value, ['summary_hash']);
  return value;
}

export function verifyBoundedRepairSummary({ summary, repairRoundLimit, initialDelegationId, initialEvaluation, attempt = null }) {
  const errors = [];
  let expected;
  try {
    expected = buildBoundedRepairSummary({
      enabled: summary?.enabled,
      repairRoundLimit,
      initialDelegationId,
      initialEvaluation,
      attempt,
    });
  } catch (error) {
    return { valid: false, errors: [error.message] };
  }
  if (canonical(summary) !== canonical(expected)) errors.push('bounded repair summary mismatch');
  return { valid: errors.length === 0, errors };
}
