import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  classifyAdvisoryEvidence,
  simulateAdvisoryDesign,
  simulateSharedControlAdvisoryDesign,
  summarizeAdvisoryCounts,
} from '../lib/benchmark-readiness-advisory.mjs';

const protocol = JSON.parse(readFileSync('config/e1-benchmark-readiness-zero-request-055.json', 'utf8'));
const lock = JSON.parse(readFileSync('registry/benchmark-readiness-environment-lock-v1.json', 'utf8'));
const thresholds = lock.advisory_thresholds;
const gates = { integrity_pass: true, critical_regressions: 0, fresh_confirmation: true, multiplicity_adjusted: true };
const economics = { complete_cost_status: 'complete', mean_cost_ratio: 0.8, accuracy_interval_lower: -0.02, log_cost_interval_upper: -0.05 };

test('advisory counts handle zero discordance without a fabricated odds ratio', () => {
  const summary = summarizeAdvisoryCounts({ n11: 8, n10: 0, n01: 0, n00: 2 });
  assert.equal(summary.discordance_odds_ratio.status, 'uninformative_no_discordance');
  assert.equal(summary.discordance_odds_ratio.estimate, null);
  assert.equal(summary.exact_two_sided_mcnemar_p, 1);
});

test('frozen gates distinguish reject, inconclusive, advisory, and promotion eligibility', () => {
  const calibration = { n11: 4, n10: 2, n01: 1, n00: 1 };
  const confirmation = { n11: 5, n10: 2, n01: 1, n00: 2 };
  assert.equal(classifyAdvisoryEvidence({ calibration, confirmation: null, economics, gates: { ...gates, fresh_confirmation: false }, thresholds }).disposition, 'INCONCLUSIVE');
  assert.equal(classifyAdvisoryEvidence({ calibration, confirmation, economics, gates: { ...gates, integrity_pass: false }, thresholds }).disposition, 'REJECT');
  assert.equal(classifyAdvisoryEvidence({ calibration, confirmation, economics, gates, thresholds }).disposition, 'ADVISORY');
  const promoted = classifyAdvisoryEvidence({
    calibration,
    confirmation: { n11: 30, n10: 8, n01: 2, n00: 10 },
    economics,
    gates,
    thresholds,
  });
  assert.equal(promoted.disposition, 'PROMOTION_ELIGIBLE');
  assert.equal(classifyAdvisoryEvidence({ calibration, confirmation, economics: { ...economics, complete_cost_status: 'unknown' }, gates, thresholds }).disposition, 'INCONCLUSIVE');
});

test('calibration is plumbing-only and significant confirmation harm rejects', () => {
  const calibrationOnly = classifyAdvisoryEvidence({
    calibration: { n11: 1, n10: 0, n01: 8, n00: 1 },
    confirmation: null,
    economics,
    gates: { ...gates, fresh_confirmation: false },
    thresholds,
  });
  assert.equal(calibrationOnly.disposition, 'INCONCLUSIVE');
  assert.equal(calibrationOnly.reason, 'fresh_confirmation_absent');
  const result = classifyAdvisoryEvidence({
    calibration: { n11: 4, n10: 1, n01: 1, n00: 2 },
    confirmation: { n11: 1, n10: 0, n01: 8, n00: 1 },
    economics,
    gates,
    thresholds,
  });
  assert.equal(result.disposition, 'REJECT');
  assert.equal(result.reason, 'confirmation_harm_gate');
});

test('advisory simulation is deterministic and keeps tasks distinct from executions', () => {
  const input = {
    protocol,
    seed: 0x51a7c0de,
    replicates: 128,
    thresholds,
    scenarios: [
      { id: 'cost-safe', calibration_tasks: 8, confirmation_tasks: 16, probabilities: { n11: 0.5, n10: 0.15, n01: 0.1, n00: 0.25 }, mean_cost_ratio: 0.8, critical_regression_probability: 0 },
      { id: 'zero-discordance', calibration_tasks: 8, confirmation_tasks: 16, probabilities: { n11: 0.7, n10: 0, n01: 0, n00: 0.3 }, mean_cost_ratio: 0.9, critical_regression_probability: 0 },
    ],
  };
  const first = simulateAdvisoryDesign(input);
  const second = simulateAdvisoryDesign(input);
  assert.equal(first.simulation_hash, second.simulation_hash);
  assert.equal(first.scenarios[0].execution_count_for_two_policies_shared_control, 48);
  assert.equal(first.scenarios[0].independent_confirmation_tasks, 16);
  assert.equal(first.scenarios[0].execution_count_is_sample_size, false);
  assert.equal(first.scenarios[1].zero_discordance_rate, 1);
});

test('shared-control simulation models three correlated arms and Holm adjustment', () => {
  const joint = {};
  for (const n of [0, 1]) for (const a of [0, 1]) for (const b of [0, 1]) {
    joint[`${n}${a}${b}`] = (n ? 0.5 : 0.5) * (a ? 0.6 : 0.4) * (b ? 0.55 : 0.45);
  }
  const input = {
    protocol,
    seed: 12345,
    replicates: 64,
    thresholds,
    scenarios: [{
      id: 'shared-null', calibration_tasks: 8, confirmation_tasks: 16,
      joint_outcome_probabilities: joint,
      policy_costs: {
        candidate_a: { mean_cost_ratio: 0.8, log_cost_sd: 0.2 },
        candidate_b: { mean_cost_ratio: 0.9, log_cost_sd: 0.2 },
      },
      critical_regression_probability: 0,
    }],
  };
  const first = simulateSharedControlAdvisoryDesign(input);
  const second = simulateSharedControlAdvisoryDesign(input);
  assert.equal(first.simulation_hash, second.simulation_hash);
  assert.equal(first.design.tri_arm_shared_null, true);
  assert.equal(first.scenarios[0].independent_confirmation_tasks, 16);
  assert.equal(first.scenarios[0].correlated_executions_per_confirmation_block, 48);
  assert.equal(first.scenarios[0].execution_count_is_sample_size, false);
  assert.ok(first.scenarios[0].holm_any_rejection_rate >= 0);
});
