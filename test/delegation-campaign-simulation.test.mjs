import assert from 'node:assert/strict';
import test from 'node:test';
import { simulateSequentialJointCampaign } from '../lib/delegation-campaign-simulation.mjs';

const design = {
  calibration_tasks: 4,
  confirmation_tasks: 6,
  sentinel_tasks: 4,
  sentinel_interval: 2,
  calibration_accuracy_floor: 0,
  confirmation_accuracy_floor: 0,
  maximum_cost_ratio: 1,
};

const policy = (id, successProbability, meanCompleteCost) => ({
  id,
  success_probability: successProbability,
  mean_complete_cost: meanCompleteCost,
});

test('sequential simulation is deterministic and schedules a sentinel after two freezes', () => {
  const input = {
    seed: 0x64006400,
    replicates: 1,
    design,
    scenarios: [{
      id: 'three-safe-freezes',
      baseline: policy('baseline', 1, 1),
      candidates: [policy('candidate-1', 1, 0.9), policy('candidate-2', 1, 0.8), policy('candidate-3', 1, 0.7)],
      sentinel_overrides: [],
    }],
  };
  const first = simulateSequentialJointCampaign(input);
  const second = simulateSequentialJointCampaign(input);
  assert.deepEqual(second, first);
  assert.equal(first.scenarios[0].mean_provisional_freezes, 3);
  assert.equal(first.scenarios[0].mean_interaction_sentinels, 1);
  assert.equal(first.scenarios[0].persistent_baseline_anchor_coverage, 1);
  assert.equal(first.scenarios[0].execution_count_is_sample_size, false);
  assert.equal(first.model_requests, 0);
});

test('confirmation is sparse and a sentinel detects a composite regression', () => {
  const result = simulateSequentialJointCampaign({
    seed: 123,
    replicates: 1,
    design,
    scenarios: [
      {
        id: 'sparse-confirmation',
        baseline: policy('baseline', 1, 1),
        candidates: [policy('harmful', 0, 0.5), policy('safe', 1, 0.9)],
        sentinel_overrides: [],
      },
      {
        id: 'interaction-collapse',
        baseline: policy('baseline', 1, 1),
        candidates: [policy('candidate-1', 1, 0.9), policy('candidate-2', 1, 0.8), policy('candidate-3', 1, 0.7)],
        sentinel_overrides: [{ after_accepted_count: 2, success_probability: 0 }],
      },
    ],
  });
  const sparse = result.scenarios[0];
  assert.equal(sparse.mean_confirmation_blocks, 1);
  assert.equal(sparse.candidate_rates.harmful.confirmation_selection_rate, 0);
  assert.equal(sparse.candidate_rates.safe.provisional_acceptance_rate, 1);
  const collapse = result.scenarios[1];
  assert.equal(collapse.mean_interaction_sentinels, 1);
  assert.equal(collapse.interaction_sentinel_failure_rate, 1);
  assert.equal(collapse.halted_replicate_rate, 1);
  assert.equal(collapse.candidate_rates['candidate-3'].screen_rate, 0);
});

test('sequential simulation rejects malformed design and scenarios', () => {
  const scenario = {
    id: 'valid',
    baseline: policy('baseline', 1, 1),
    candidates: [policy('candidate', 1, 0.9)],
    sentinel_overrides: [],
  };
  assert.throws(() => simulateSequentialJointCampaign({
    seed: 1,
    replicates: 1,
    design: { ...design, sentinel_interval: 0 },
    scenarios: [scenario],
  }), /sentinel_interval/);
  assert.throws(() => simulateSequentialJointCampaign({
    seed: 1,
    replicates: 1,
    design,
    scenarios: [{ ...scenario, sentinel_overrides: [{ after_accepted_count: 2, success_probability: 2 }] }],
  }), /probability/);
});
