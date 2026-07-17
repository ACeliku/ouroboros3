import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyArtifactBenefit,
  classifyCrossover,
  classifyStrictSubstitution,
  classifyTwoDomainSpecificity,
  holmAdjust,
  stratifiedClusterNormalInterval,
  stratifiedTaskBootstrap,
  summarizeArtifactContrast,
} from '../lib/artifact-transfer-statistics.mjs';

test('Holm adjustment is monotone and preserves input order', () => {
  const rows = holmAdjust([
    { id: 'middle', p_value: 0.03 },
    { id: 'small', p_value: 0.01 },
    { id: 'large', p_value: 0.04 },
  ]);
  assert.deepEqual(rows, [
    { id: 'middle', p_value: 0.03, adjusted_p_value: 0.06, rejected: false },
    { id: 'small', p_value: 0.01, adjusted_p_value: 0.03, rejected: true },
    { id: 'large', p_value: 0.04, adjusted_p_value: 0.06, rejected: false },
  ]);
  assert.throws(() => holmAdjust([{ id: 'x', p_value: 0.1 }, { id: 'x', p_value: 0.2 }]), /duplicate/);
});

test('stratified bootstrap resamples tasks within domains and is deterministic', () => {
  const records = [
    { benchmark_id: 'a', value: 1 },
    { benchmark_id: 'a', value: 1 },
    { benchmark_id: 'b', value: 3 },
    { benchmark_id: 'b', value: 3 },
  ];
  const options = {
    replicates: 64,
    seed: 17,
    statistic: sampled => sampled.reduce((sum, row) => sum + row.value, 0) / sampled.length,
  };
  const first = stratifiedTaskBootstrap(records, options);
  const second = stratifiedTaskBootstrap(records, options);
  assert.deepEqual(first, second);
  assert.equal(first.status, 'finite');
  assert.equal(first.lower, 2);
  assert.equal(first.upper, 2);
  assert.equal(first.finite_replicates, 64);
});

test('artifact contrast preserves exact discordance, zero-cell, cost, and frontier estimands', () => {
  const rows = [
    { task_id: 'a1', benchmark_id: 'a', treatment_reward: 1, baseline_reward: 0, treatment_cost: 2, baseline_cost: 1 },
    { task_id: 'a2', benchmark_id: 'a', treatment_reward: 1, baseline_reward: 1, treatment_cost: 2, baseline_cost: 1 },
    { task_id: 'b1', benchmark_id: 'b', treatment_reward: 1, baseline_reward: 0, treatment_cost: 2, baseline_cost: 1 },
    { task_id: 'b2', benchmark_id: 'b', treatment_reward: 0, baseline_reward: 0, treatment_cost: 2, baseline_cost: 1 },
  ];
  const summary = summarizeArtifactContrast(rows, { bootstrapReplicates: 64, bootstrapSeed: 23 });
  assert.deepEqual(summary.binary.counts, { n11: 1, n10: 2, n01: 0, n00: 1 });
  assert.equal(summary.binary.discordance.exact_two_sided_mcnemar_p, 0.5);
  assert.equal(summary.binary.discordance.log_odds.status, 'zero_cell_boundary');
  assert.equal(summary.complete_cost.mean_ratio, 2);
  assert.equal(summary.frontier.classification, 'tradeoff');
  assert.equal(summary.task_bootstrap.accuracy_risk_difference.status, 'finite');
});

test('two-domain labels, benefit, substitution, and crossover remain distinct', () => {
  const pooled = { binary: { marginal: { risk_difference: 0.25 } } };
  const positiveDomains = [0.2, 0.3].map(value => ({
    summary: { binary: { marginal: { risk_difference: value } } },
  }));
  assert.equal(classifyTwoDomainSpecificity({ pooled, domains: positiveDomains, adjustedPValue: 0.04 }),
    'two_domain_consistent');
  const reversal = [0.2, -0.1].map(value => ({
    summary: { binary: { marginal: { risk_difference: value } } },
  }));
  assert.equal(classifyTwoDomainSpecificity({ pooled, domains: reversal, adjustedPValue: 0.01 }),
    'two_domain_reversal');
  assert.equal(classifyArtifactBenefit({
    specificityLabel: 'two_domain_consistent',
    matchedVsNull: { binary: { marginal: { risk_difference: -0.1 } } },
  }), 'specificity_driven_by_crossed_harm');
  assert.equal(classifyStrictSubstitution({
    task_bootstrap: {
      accuracy_risk_difference: { status: 'finite', lower: 0 },
      log_mean_cost_ratio: { status: 'finite', upper: -0.01 },
    },
  }), 'strict_substitution');
  assert.deepEqual(classifyCrossover({
    differenceEstimate: 0.2,
    interval: { status: 'finite', lower: 0.01, upper: 0.4 },
  }), { sign_change: null, interaction: 'estimated_interaction' });
});

test('cluster-normal interval is analytically checkable and rejects malformed domains', () => {
  const interval = stratifiedClusterNormalInterval([
    [
      { observed_difference: 1, true_difference: 0.5 },
      { observed_difference: 1, true_difference: 0.5 },
    ],
    [
      { observed_difference: 0, true_difference: 0.5 },
      { observed_difference: 0, true_difference: 0.5 },
    ],
  ]);
  assert.equal(interval.estimate, 0.5);
  assert.equal(interval.finite_task_truth, 0.5);
  assert.equal(interval.standard_error, 0);
  assert.equal(interval.covered, true);
  assert.throws(() => stratifiedClusterNormalInterval([[], []]), /at least two tasks/);
});
