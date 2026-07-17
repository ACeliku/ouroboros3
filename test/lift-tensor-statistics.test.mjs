import assert from 'node:assert/strict';
import test from 'node:test';
import {
  costAccuracyFrontier,
  exactMcNemarP,
  exactMcNemarPower,
  exactZeroDiscordantCellRisk,
  summarizeCostContrasts,
  summarizePairedBinary,
} from '../lib/lift-tensor-statistics.mjs';

test('exact McNemar inference reproduces analytical boundary cases', () => {
  assert.equal(exactMcNemarP(2, 1), 1);
  assert.equal(exactMcNemarP(5, 0), 0.0625);
  assert.equal(exactMcNemarP(6, 0), 0.03125);
  assert.equal(exactMcNemarP(0, 0), 1);
  assert.equal(exactMcNemarPower({
    pairs: 5,
    discordanceProbability: 1,
    treatmentWinProbabilityGivenDiscordance: 1,
  }), 0);
  assert.equal(exactMcNemarPower({
    pairs: 6,
    discordanceProbability: 1,
    treatmentWinProbabilityGivenDiscordance: 1,
  }), 1);
});

test('closed-form zero-cell risk matches exhaustive multinomial enumeration', () => {
  const pairs = 3;
  const discordanceProbability = 0.4;
  const treatmentWinProbabilityGivenDiscordance = 0.7;
  const probabilities = [
    discordanceProbability * treatmentWinProbabilityGivenDiscordance,
    discordanceProbability * (1 - treatmentWinProbabilityGivenDiscordance),
    1 - discordanceProbability,
  ];
  let exhaustive = 0;
  function visit(depth, n10, n01, probability) {
    if (depth === pairs) {
      if (n10 === 0 || n01 === 0) exhaustive += probability;
      return;
    }
    visit(depth + 1, n10 + 1, n01, probability * probabilities[0]);
    visit(depth + 1, n10, n01 + 1, probability * probabilities[1]);
    visit(depth + 1, n10, n01, probability * probabilities[2]);
  }
  visit(0, 0, 0, 1);
  const closed = exactZeroDiscordantCellRisk({
    pairs, discordanceProbability, treatmentWinProbabilityGivenDiscordance,
  });
  assert.ok(Math.abs(closed - exhaustive) < 1e-15);
});

test('paired summary keeps marginal and discordance estimands separate', () => {
  const observations = [
    ...Array.from({ length: 4 }, () => ({ treatment_reward: 1, baseline_reward: 1 })),
    ...Array.from({ length: 2 }, () => ({ treatment_reward: 1, baseline_reward: 0 })),
    { treatment_reward: 0, baseline_reward: 1 },
  ];
  const summary = summarizePairedBinary(observations);
  assert.deepEqual(summary.counts, { n11: 4, n10: 2, n01: 1, n00: 0 });
  assert.equal(summary.marginal.treatment_probability, 6 / 7);
  assert.equal(summary.marginal.baseline_probability, 5 / 7);
  assert.ok(Math.abs(summary.marginal.logit_lift.estimate - Math.log(12 / 5)) < 1e-15);
  assert.ok(Math.abs(summary.discordance.log_odds.raw_estimate - Math.log(2)) < 1e-15);
  assert.equal(summary.discordance.exact_two_sided_mcnemar_p, 1);
  assert.ok(Math.abs(summary.headroom_normalized_lift.estimate - 0.5) < 1e-15);
});

test('zero discordant cells affect display only and no discordances stay uninformative', () => {
  const oneSided = summarizePairedBinary([
    { treatment_reward: 1, baseline_reward: 0 },
    { treatment_reward: 1, baseline_reward: 0 },
    { treatment_reward: 1, baseline_reward: 1 },
  ]);
  assert.equal(oneSided.discordance.log_odds.raw_estimate, null);
  assert.equal(oneSided.discordance.log_odds.continuity_correction, 0.5);
  assert.ok(Math.abs(oneSided.discordance.log_odds.finite_display_estimate - Math.log(5)) < 1e-15);
  assert.equal(oneSided.discordance.exact_two_sided_mcnemar_p, 0.5);

  const none = summarizePairedBinary([
    { treatment_reward: 1, baseline_reward: 1 },
    { treatment_reward: 0, baseline_reward: 0 },
  ]);
  assert.equal(none.discordance.informative, false);
  assert.equal(none.discordance.exact_two_sided_mcnemar_p, 1);
  assert.equal(none.discordance.log_odds.status, 'uninformative_no_discordance');
  assert.equal(none.discordance.log_odds.finite_display_estimate, 0);
});

test('headroom and marginal logits expose boundary behavior', () => {
  const ceiling = summarizePairedBinary([
    { treatment_reward: 1, baseline_reward: 1 },
    { treatment_reward: 1, baseline_reward: 1 },
  ]);
  assert.equal(ceiling.marginal.logit_lift.status, 'non_finite_boundary');
  assert.equal(ceiling.marginal.logit_lift.estimate, null);
  assert.equal(ceiling.headroom_normalized_lift.status, 'undefined_baseline_at_ceiling');
  assert.equal(ceiling.scale_fragility.headroom_boundary, true);
});

test('cost contrast uses ratios of arm means and missing components remain unknown', () => {
  const costs = summarizeCostContrasts([
    {
      pair_id: 'p1',
      treatment_cost: { complete_cost: 2, provider: 1 },
      baseline_cost: { complete_cost: 4, provider: 2 },
    },
    {
      pair_id: 'p2',
      treatment_cost: { complete_cost: 4, provider: null },
      baseline_cost: { complete_cost: 2, provider: 1 },
    },
  ], { components: ['complete_cost', 'provider'] });
  assert.equal(costs.complete_cost.treatment_mean, 3);
  assert.equal(costs.complete_cost.baseline_mean, 3);
  assert.equal(costs.complete_cost.mean_ratio, 1);
  assert.equal(costs.complete_cost.log_mean_ratio, 0);
  assert.equal(costs.provider.status, 'unknown_missing_component');
  assert.deepEqual(costs.provider.missing_pair_ids, ['p2']);
});

test('frontier displacement is two-dimensional and does not scalarize tradeoffs', () => {
  const accuracy = summarizePairedBinary([
    { treatment_reward: 1, baseline_reward: 0 },
    { treatment_reward: 1, baseline_reward: 1 },
  ]);
  const lowerCost = summarizeCostContrasts([
    { treatment_cost: { complete_cost: 1 }, baseline_cost: { complete_cost: 2 } },
    { treatment_cost: { complete_cost: 2 }, baseline_cost: { complete_cost: 3 } },
  ]).complete_cost;
  const frontier = costAccuracyFrontier({ accuracy, cost: lowerCost });
  assert.equal(frontier.classification, 'treatment_dominates');
  assert.equal(frontier.scalarized, false);

  const missing = costAccuracyFrontier({
    accuracy,
    cost: { status: 'unknown_missing_component', log_mean_ratio: null },
  });
  assert.equal(missing.status, 'unknown_cost');
  assert.equal(missing.classification, 'unknown');
});

test('invalid probabilities, counts, and rewards fail closed', () => {
  assert.throws(() => exactMcNemarP(-1, 0), /non-negative integer/);
  assert.throws(() => exactMcNemarPower({
    pairs: 10,
    discordanceProbability: 1.1,
    treatmentWinProbabilityGivenDiscordance: 0.7,
  }), /between zero and one/);
  assert.throws(() => summarizePairedBinary([
    { treatment_reward: 2, baseline_reward: 0 },
  ]), /binary/);
});
