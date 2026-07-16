import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayCut, replayCut, compareBranches, resealReplayCut, stateHashFromEvaluated, thresholdsFromPreregistration } from '../lib/replay.mjs';

const thresholds = { maximum_context_ratio: 0.75, minimum_accuracy_delta: 0, minimum_candidate_accuracy: 1, maximum_candidate_stale_atoms: 0 };

function cut() {
  return createReplayCut({
    replay_id: 'replay-1',
    repository_commit: 'ebeadf558328b62a0e8d655edae86069cd617d97',
    mode: 'candidate',
    run_id: 'run-1',
    gate_event_id: 'run-1-event-003',
    ledger_offset: 4,
    ledger_event_hash: 'a'.repeat(64),
    state_ref: { ledger_offset: 4, event_hash: 'a'.repeat(64) },
    contract_hash: 'b'.repeat(64),
    policy_version: 'valid-active-v1',
    evaluated_state: {
      artifacts: [{ artifact_id: 'ART-900-003', declared_sha256: 'c'.repeat(64), observed_sha256: 'd'.repeat(64), integrity_status: 'changed' }],
      atoms: [{ atom_id: 'CLAIM-900-001', content_hash: 'd'.repeat(64), effective_status: 'suspect' }],
    },
    context_manifest: { items: [{ atom_id: 'CLAIM-900-001', content_hash: 'd'.repeat(64) }], exclusions: [] },
    rendered_context: 'CONTEXT\n',
    runtime: { name: 'omp', version: '16.4.6', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium' },
    runtime_policy: { policy_version: 'omp-rpc-bounded-v1', context_budget_tokens: 8000 },
    tools_hash: 'e'.repeat(64),
    verifier_hash: 'f'.repeat(64),
    environment_hash: '1'.repeat(64),
    created_at: '2026-07-12T17:00:00.000Z',
  });
}

test('same replay cut deterministically regenerates incumbent context', () => {
  const original = cut();
  const replayed = replayCut(original, input => ({ manifest: input.context_manifest, rendered: input.rendered_context }));
  assert.equal(replayed.pass, true);
  assert.equal(replayed.context_hash, original.context_hash);
});

test('replay cut tampering is rejected even if the outer hash is recomputed', () => {
  const changed = structuredClone(cut());
  changed.state_hash = '9'.repeat(64);
  resealReplayCut(changed);
  const replayed = replayCut(changed, input => ({ manifest: input.context_manifest, rendered: `${input.rendered_context}CHANGED` }));
  assert.equal(replayed.pass, false);
});

test('paired comparison enforces accuracy, context, stale-state, and telemetry gates', () => {
  const passing = compareBranches(
    { accuracy: 1, context_tokens: 100, stale_atoms: 1, telemetry_complete: true, total_task_cost_complete: true, total_cost: 10 },
    { accuracy: 1, context_tokens: 70, stale_atoms: 0, telemetry_complete: true, total_task_cost_complete: true, total_cost: 8 },
    thresholds,
  );
  assert.equal(passing.disposition, 'QUALIFIED');
  assert.equal(passing.provider_cost_claim_admissible, true);
  assert.equal(passing.objective_claim_admissible, true);
  const partial = compareBranches(
    { accuracy: 1, context_tokens: 100, stale_atoms: 0, telemetry_complete: false, total_cost: null },
    { accuracy: 1, context_tokens: 70, stale_atoms: 0, telemetry_complete: true, total_cost: 8 },
    thresholds,
  );
  assert.equal(partial.disposition, 'INCONCLUSIVE');
  assert.equal(partial.objective_claim_admissible, false);
  const driverUnknown = compareBranches(
    { accuracy: 1, context_tokens: 100, stale_atoms: 0, telemetry_complete: true, total_task_cost_complete: false, total_cost: 10 },
    { accuracy: 1, context_tokens: 70, stale_atoms: 0, telemetry_complete: true, total_task_cost_complete: false, total_cost: 8 },
    thresholds,
  );
  assert.equal(driverUnknown.disposition, 'QUALIFIED');
  assert.equal(driverUnknown.provider_cost_claim_admissible, true);
  assert.equal(driverUnknown.objective_claim_admissible, false);
  const zeroUsage = compareBranches(
    { accuracy: 0, context_tokens: 0, stale_atoms: 0, telemetry_complete: false, total_task_cost_complete: false, total_cost: 0 },
    { accuracy: 0, context_tokens: 0, stale_atoms: 0, telemetry_complete: false, total_task_cost_complete: false, total_cost: 0 },
    thresholds,
  );
  assert.equal(zeroUsage.disposition, 'FAILED');
  assert.equal(zeroUsage.metrics.context_ratio, null);
  assert.equal(zeroUsage.provider_accuracy_per_cost_delta, null);
  const zeroAccuracy = compareBranches(
    { accuracy: 0, context_tokens: 100, stale_atoms: 1, telemetry_complete: true, total_task_cost_complete: false, total_cost: 10 },
    { accuracy: 0, context_tokens: 70, stale_atoms: 0, telemetry_complete: true, total_task_cost_complete: false, total_cost: 8 },
    thresholds,
  );
  assert.equal(zeroAccuracy.disposition, 'FAILED');
  assert.ok(zeroAccuracy.failures.includes('candidate accuracy floor failed'));
});

test('thresholds derive from the preregistration and fail closed when absent', () => {
  const derived = thresholdsFromPreregistration({
    thresholds: { maximum_candidate_context_ratio: 0.75, minimum_accuracy_delta: 0, minimum_candidate_accuracy: 1, maximum_candidate_stale_atoms: 0 },
  });
  assert.deepEqual(derived, thresholds);
  assert.throws(() => thresholdsFromPreregistration({ thresholds: { minimum_accuracy_delta: 0 } }), /maximum_context_ratio/);
  assert.throws(
    () => compareBranches({ accuracy: 1, context_tokens: 100, stale_atoms: 0 }, { accuracy: 1, context_tokens: 70, stale_atoms: 0 }, { maximum_context_ratio: 0.75 }),
    /threshold is missing/,
  );
});

test('tampered evaluated state is rejected even when the cut is resealed', () => {
  const changed = structuredClone(cut());
  changed.evaluated_state.atoms[0].effective_status = 'active';
  resealReplayCut(changed);
  const replayed = replayCut(changed, input => ({ manifest: input.context_manifest, rendered: input.rendered_context }));
  assert.equal(replayed.pass, false);
  assert.ok(replayed.errors.includes('recorded state hash mismatch'));
});

test('non-finite candidate stale count fails the comparison closed', () => {
  const result = compareBranches(
    { accuracy: 1, context_tokens: 100, stale_atoms: 0, telemetry_complete: true, total_task_cost_complete: true, total_cost: 10 },
    { accuracy: 1, context_tokens: 70, stale_atoms: null, telemetry_complete: true, total_task_cost_complete: true, total_cost: 8 },
    thresholds,
  );
  assert.equal(result.disposition, 'FAILED');
  assert.ok(result.failures.includes('candidate contains stale atoms'));
});

test('state hash is a pure function of the evaluated projection', () => {
  const evaluated = cut().evaluated_state;
  assert.equal(stateHashFromEvaluated(evaluated), stateHashFromEvaluated(structuredClone(evaluated)));
});
