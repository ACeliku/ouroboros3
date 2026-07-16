import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBoundedRepairSummary, buildRepairPrompt, buildScoutEventPlans, decideBoundedRepair,
} from '../lib/bounded-repair.mjs';

const candidateFailure = {
  evaluation_hash: '1'.repeat(64),
  accepted: false,
  contract_complete: true,
  schema_valid: true,
  binding_valid: true,
  verifier_executed: true,
  verifier_passed: false,
  repair_required: true,
  failure_class: 'candidate',
  errors: ['evidence mismatch'],
};

test('repair is eligible only for an attested candidate verifier failure', () => {
  assert.deepEqual(decideBoundedRepair({ evaluation: candidateFailure, repairRoundLimit: 1 }), {
    action: 'repair', reason: 'candidate_verifier_failure',
  });
  for (const failureClass of ['schema', 'contract', 'binding', 'infrastructure']) {
    const evaluation = { ...candidateFailure, failure_class: failureClass };
    assert.equal(decideBoundedRepair({ evaluation, repairRoundLimit: 1 }).action, 'escalate');
  }
  assert.equal(decideBoundedRepair({ evaluation: { ...candidateFailure, accepted: true }, repairRoundLimit: 1 }).action, 'accept');
});

test('one failed repair escalates and cannot authorize a second request', () => {
  const repairedFailure = { ...candidateFailure, evaluation_hash: '2'.repeat(64) };
  const summary = buildBoundedRepairSummary({
    enabled: true,
    repairRoundLimit: 1,
    initialDelegationId: 'initial',
    initialEvaluation: candidateFailure,
    attempt: { round: 1, delegation_id: 'repair-1', receipt_hash: '3'.repeat(64), evaluation: repairedFailure },
  });
  assert.equal(summary.repair_count, 1);
  assert.equal(summary.terminal_action, 'escalate');
  assert.equal(summary.escalation_count, 1);
  assert.equal(summary.accepted, false);
  assert.equal(decideBoundedRepair({ evaluation: repairedFailure, repairRoundLimit: 1, priorRepairCount: 1 }).action, 'escalate');
});

test('accepted and ineligible outcomes never add repair events', () => {
  const plans = buildScoutEventPlans({ measureDriver: true, allowRepair: true });
  assert.equal(plans.repair.length, plans.no_repair.length + 5);
  assert.deepEqual(plans.repair.slice(0, plans.shared_prefix_length), plans.no_repair.slice(0, plans.shared_prefix_length));
  assert.deepEqual(plans.repair.slice(plans.shared_prefix_length, plans.shared_prefix_length + 5), [
    ['context_compiled', 'context_compilation'],
    ['delegation_started', 'execution'],
    ['model_usage_recorded', 'execution'],
    ['delegation_finished', 'acceptance_escalation'],
    ['evaluation_recorded', 'verification'],
  ]);

  const accepted = { ...candidateFailure, accepted: true, evaluation_hash: '4'.repeat(64) };
  assert.equal(buildBoundedRepairSummary({
    enabled: true, repairRoundLimit: 1, initialDelegationId: 'initial', initialEvaluation: accepted,
  }).repair_count, 0);
  assert.throws(() => buildBoundedRepairSummary({
    enabled: true,
    repairRoundLimit: 1,
    initialDelegationId: 'initial',
    initialEvaluation: { ...candidateFailure, failure_class: 'schema' },
    attempt: { round: 1, delegation_id: 'repair-1', receipt_hash: '3'.repeat(64), evaluation: candidateFailure },
  }), /ineligible/);
});

test('semantic repair feedback excludes protected criterion diagnostics', () => {
  const evaluation = {
    ...candidateFailure,
    errors: ['semantic accuracy 0 is below 0.75'],
    semantic: {
      criteria: [{
        criterion_id: 'C003',
        errors: ['claim misses term group verified_outcomes_met'],
      }],
    },
  };
  const prompt = buildRepairPrompt({
    basePrompt: 'Audit the bounded snapshot.',
    initialReceipt: { result: { text: '{"task_status":"completed","findings":[]}' } },
    initialEvaluation: evaluation,
  });
  assert.match(prompt, /semantic accuracy 0 is below 0\.75/);
  assert.doesNotMatch(prompt, /C003|verified_outcomes_met/);
});
