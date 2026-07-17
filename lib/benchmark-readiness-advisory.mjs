import { createXoshiro128StarStar } from './lift-tensor-simulation.mjs';
import { exactMcNemarP } from './lift-tensor-statistics.mjs';
import { holmAdjust } from './artifact-transfer-statistics.mjs';
import {
  BENCHMARK_READINESS_PROTOCOL_HASH,
  BENCHMARK_READINESS_PROTOCOL_REF,
  assertExactKeys,
  sealRecord,
  validateBenchmarkReadinessProtocol,
} from './benchmark-readiness.mjs';

export const ADVISORY_DISPOSITIONS = Object.freeze(['REJECT', 'INCONCLUSIVE', 'ADVISORY', 'PROMOTION_ELIGIBLE']);

function validateCounts(counts, label) {
  assertExactKeys(counts, ['n11', 'n10', 'n01', 'n00'], label);
  for (const value of Object.values(counts)) if (!Number.isInteger(value) || value < 0) throw new TypeError(`${label} counts must be non-negative integers`);
}

function validateProbabilities(probabilities, label) {
  assertExactKeys(probabilities, ['n11', 'n10', 'n01', 'n00'], label);
  for (const value of Object.values(probabilities)) {
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new TypeError(`${label} values must be probabilities`);
  }
}

export function summarizeAdvisoryCounts(counts) {
  validateCounts(counts, 'advisory counts');
  const n = Object.values(counts).reduce((sum, value) => sum + value, 0);
  if (n < 1) throw new Error('advisory counts are empty');
  const discordances = counts.n10 + counts.n01;
  return {
    task_count: n,
    counts: structuredClone(counts),
    accuracy_delta: (counts.n10 - counts.n01) / n,
    discordances,
    exact_two_sided_mcnemar_p: exactMcNemarP(counts.n10, counts.n01),
    discordance_odds_ratio: discordances === 0
      ? { status: 'uninformative_no_discordance', estimate: null }
      : counts.n10 === 0 || counts.n01 === 0
        ? { status: 'zero_cell_boundary', estimate: null }
        : { status: 'finite', estimate: counts.n10 / counts.n01 },
  };
}

export function classifyAdvisoryEvidence({ calibration, confirmation, economics, gates, thresholds }) {
  const calibrationSummary = summarizeAdvisoryCounts(calibration);
  assertExactKeys(gates, ['integrity_pass', 'critical_regressions', 'fresh_confirmation', 'multiplicity_adjusted'], 'advisory gates');
  assertExactKeys(thresholds, ['alpha', 'accuracy_floor_delta', 'advisory_min_confirmation_tasks', 'promotion_min_confirmation_tasks', 'critical_regression_limit', 'simulation_replicates'], 'advisory thresholds');
  if (!gates.integrity_pass || gates.critical_regressions > thresholds.critical_regression_limit) {
    return { disposition: 'REJECT', reason: 'integrity_or_critical_regression', calibration: calibrationSummary, confirmation: null };
  }
  if (!confirmation || !gates.fresh_confirmation) {
    return { disposition: 'INCONCLUSIVE', reason: 'fresh_confirmation_absent', calibration: calibrationSummary, confirmation: null };
  }
  const confirmationSummary = summarizeAdvisoryCounts(confirmation);
  if (confirmationSummary.counts.n01 > confirmationSummary.counts.n10
    && confirmationSummary.exact_two_sided_mcnemar_p <= thresholds.alpha) {
    return { disposition: 'REJECT', reason: 'confirmation_harm_gate', calibration: calibrationSummary, confirmation: confirmationSummary };
  }
  if (confirmationSummary.accuracy_delta < thresholds.accuracy_floor_delta) {
    return { disposition: 'REJECT', reason: 'accuracy_floor_failed', calibration: calibrationSummary, confirmation: confirmationSummary };
  }
  if (economics?.complete_cost_status !== 'complete' || !Number.isFinite(economics.mean_cost_ratio) || economics.mean_cost_ratio <= 0) {
    return { disposition: 'INCONCLUSIVE', reason: 'complete_cost_unknown', calibration: calibrationSummary, confirmation: confirmationSummary };
  }
  if (confirmationSummary.task_count < thresholds.advisory_min_confirmation_tasks) {
    return { disposition: 'INCONCLUSIVE', reason: 'confirmation_too_small_for_advisory', calibration: calibrationSummary, confirmation: confirmationSummary };
  }
  const promotionReady = confirmationSummary.task_count >= thresholds.promotion_min_confirmation_tasks
    && gates.multiplicity_adjusted
    && Number.isFinite(economics.accuracy_interval_lower)
    && economics.accuracy_interval_lower >= thresholds.accuracy_floor_delta
    && Number.isFinite(economics.log_cost_interval_upper)
    && economics.log_cost_interval_upper < 0;
  if (promotionReady) {
    return { disposition: 'PROMOTION_ELIGIBLE', reason: 'frozen_confirmation_bounds_pass', calibration: calibrationSummary, confirmation: confirmationSummary };
  }
  if (economics.mean_cost_ratio < 1) {
    return { disposition: 'ADVISORY', reason: 'cost_saving_with_floor_safe_point_estimate', calibration: calibrationSummary, confirmation: confirmationSummary };
  }
  return { disposition: 'INCONCLUSIVE', reason: 'no_advisory_frontier_gain', calibration: calibrationSummary, confirmation: confirmationSummary };
}

function sampleCounts(rng, taskCount, probabilities) {
  const counts = { n11: 0, n10: 0, n01: 0, n00: 0 };
  const cut1 = probabilities.n11;
  const cut2 = cut1 + probabilities.n10;
  const cut3 = cut2 + probabilities.n01;
  for (let index = 0; index < taskCount; index += 1) {
    const draw = rng.nextFloat();
    if (draw < cut1) counts.n11 += 1;
    else if (draw < cut2) counts.n10 += 1;
    else if (draw < cut3) counts.n01 += 1;
    else counts.n00 += 1;
  }
  return counts;
}

function validateScenario(scenario) {
  assertExactKeys(scenario, ['id', 'calibration_tasks', 'confirmation_tasks', 'probabilities', 'mean_cost_ratio', 'critical_regression_probability'], 'advisory scenario');
  validateProbabilities(scenario.probabilities, 'scenario probabilities');
  const probabilityTotal = Object.values(scenario.probabilities).reduce((sum, value) => sum + value, 0);
  if (Math.abs(probabilityTotal - 1) > 1e-12) throw new Error(`scenario probabilities do not sum to one: ${scenario.id}`);
  if (!Number.isInteger(scenario.calibration_tasks) || !Number.isInteger(scenario.confirmation_tasks)
    || scenario.calibration_tasks < 1 || scenario.confirmation_tasks < 1) throw new Error('scenario task count invalid');
  if (!Number.isFinite(scenario.mean_cost_ratio) || scenario.mean_cost_ratio <= 0) throw new Error('scenario cost ratio invalid');
  if (!Number.isFinite(scenario.critical_regression_probability)
    || scenario.critical_regression_probability < 0
    || scenario.critical_regression_probability > 1) throw new Error('scenario critical-regression probability invalid');
}

export function simulateAdvisoryDesign({ protocol, seed, replicates, thresholds, scenarios }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`advisory simulation protocol rejected: ${errors.join('; ')}`);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new Error('simulation seed must be uint32');
  if (!Number.isInteger(replicates) || replicates < 1) throw new Error('simulation replicates must be positive');
  if (!Array.isArray(scenarios) || scenarios.length === 0) throw new Error('simulation scenarios absent');
  const rng = createXoshiro128StarStar(seed);
  const results = [];
  for (const scenario of scenarios) {
    validateScenario(scenario);
    const dispositions = Object.fromEntries(ADVISORY_DISPOSITIONS.map(id => [id, 0]));
    let zeroDiscordance = 0;
    for (let replicate = 0; replicate < replicates; replicate += 1) {
      const calibration = sampleCounts(rng, scenario.calibration_tasks, scenario.probabilities);
      const confirmation = sampleCounts(rng, scenario.confirmation_tasks, scenario.probabilities);
      if (confirmation.n10 + confirmation.n01 === 0) zeroDiscordance += 1;
      const delta = (confirmation.n10 - confirmation.n01) / scenario.confirmation_tasks;
      const se = Math.sqrt((confirmation.n10 + confirmation.n01) / (scenario.confirmation_tasks ** 2));
      const logCostSe = 0.2 / Math.sqrt(scenario.confirmation_tasks);
      const classified = classifyAdvisoryEvidence({
        calibration,
        confirmation,
        economics: {
          complete_cost_status: 'complete',
          mean_cost_ratio: scenario.mean_cost_ratio,
          accuracy_interval_lower: delta - (1.959963984540054 * se),
          log_cost_interval_upper: Math.log(scenario.mean_cost_ratio) + (1.959963984540054 * logCostSe),
        },
        gates: {
          integrity_pass: true,
          critical_regressions: rng.nextFloat() < scenario.critical_regression_probability ? 1 : 0,
          fresh_confirmation: true,
          multiplicity_adjusted: true,
        },
        thresholds,
      });
      dispositions[classified.disposition] += 1;
    }
    const holm = holmAdjust([
      { id: `${scenario.id}-primary`, p_value: 0.025 },
      { id: `${scenario.id}-secondary`, p_value: 0.04 },
    ]);
    results.push({
      scenario_id: scenario.id,
      independent_calibration_tasks: scenario.calibration_tasks,
      independent_confirmation_tasks: scenario.confirmation_tasks,
      execution_count_for_two_policies_shared_control: scenario.confirmation_tasks * 3,
      execution_count_is_sample_size: false,
      dispositions,
      rates: Object.fromEntries(Object.entries(dispositions).map(([key, value]) => [key, value / replicates])),
      zero_discordance_rate: zeroDiscordance / replicates,
      holm_example: holm,
    });
  }
  return sealRecord({
    schema_version: 1,
    kind: 'advisory-design-simulation-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    seed,
    replicates,
    thresholds,
    design: {
      task_is_independent_unit: true,
      shared_control: true,
      balanced_blocks: true,
      calibration_for_plumbing_only: true,
      outcome_selected_cells_require_fresh_confirmation: true,
      native_and_standardized_estimands_separate: true,
      two_domain_claim_limit: 'consistency_or_reversal_only',
    },
    scenarios: results,
    model_requests: 0,
    benchmark_runs: 0,
    simulation_hash: '',
  }, 'simulation_hash');
}

const SHARED_OUTCOME_KEYS = Object.freeze(['000', '001', '010', '011', '100', '101', '110', '111']);
const SHARED_POLICY_IDS = Object.freeze(['candidate_a', 'candidate_b']);

function validateSharedScenario(scenario) {
  assertExactKeys(scenario, [
    'id', 'calibration_tasks', 'confirmation_tasks', 'joint_outcome_probabilities',
    'policy_costs', 'critical_regression_probability',
  ], 'shared-control advisory scenario');
  assertExactKeys(scenario.joint_outcome_probabilities, SHARED_OUTCOME_KEYS, 'shared-control joint outcomes');
  let total = 0;
  for (const probability of Object.values(scenario.joint_outcome_probabilities)) {
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new Error('shared-control outcome probability invalid');
    total += probability;
  }
  if (Math.abs(total - 1) > 1e-12) throw new Error(`shared-control probabilities do not sum to one: ${scenario.id}`);
  assertExactKeys(scenario.policy_costs, SHARED_POLICY_IDS, 'shared-control policy costs');
  for (const policy of Object.values(scenario.policy_costs)) {
    assertExactKeys(policy, ['mean_cost_ratio', 'log_cost_sd'], 'shared-control policy cost');
    if (!Number.isFinite(policy.mean_cost_ratio) || policy.mean_cost_ratio <= 0
      || !Number.isFinite(policy.log_cost_sd) || policy.log_cost_sd < 0) throw new Error('shared-control policy cost invalid');
  }
  if (!Number.isInteger(scenario.calibration_tasks) || !Number.isInteger(scenario.confirmation_tasks)
    || scenario.calibration_tasks < 1 || scenario.confirmation_tasks < 1) throw new Error('shared-control task count invalid');
  if (!Number.isFinite(scenario.critical_regression_probability)
    || scenario.critical_regression_probability < 0
    || scenario.critical_regression_probability > 1) throw new Error('shared-control critical-regression probability invalid');
}

function sampleSharedBlock(rng, taskCount, probabilities) {
  const ordered = SHARED_OUTCOME_KEYS.map(key => [key, probabilities[key]]);
  const counts = Object.fromEntries(SHARED_POLICY_IDS.map(id => [id, { n11: 0, n10: 0, n01: 0, n00: 0 }]));
  for (let task = 0; task < taskCount; task += 1) {
    const draw = rng.nextFloat();
    let cumulative = 0;
    let outcome = ordered.at(-1)[0];
    for (const [key, probability] of ordered) {
      cumulative += probability;
      if (draw < cumulative) { outcome = key; break; }
    }
    const nullReward = Number(outcome[0]);
    for (const [index, policyId] of SHARED_POLICY_IDS.entries()) {
      const treatmentReward = Number(outcome[index + 1]);
      counts[policyId][`n${treatmentReward}${nullReward}`] += 1;
    }
  }
  return counts;
}

function standardNormal(rng) {
  const first = Math.max(rng.nextFloat(), Number.EPSILON);
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * rng.nextFloat());
}

export function simulateSharedControlAdvisoryDesign({ protocol, seed, replicates, thresholds, scenarios }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`shared-control simulation protocol rejected: ${errors.join('; ')}`);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new Error('shared-control seed must be uint32');
  if (!Number.isInteger(replicates) || replicates < 1) throw new Error('shared-control replicates must be positive');
  if (!Array.isArray(scenarios) || scenarios.length === 0) throw new Error('shared-control scenarios absent');
  const rng = createXoshiro128StarStar(seed);
  const results = [];
  for (const scenario of scenarios) {
    validateSharedScenario(scenario);
    const dispositions = Object.fromEntries(SHARED_POLICY_IDS.map(id => [id, Object.fromEntries(ADVISORY_DISPOSITIONS.map(disposition => [disposition, 0]))]));
    const zeroDiscordance = Object.fromEntries(SHARED_POLICY_IDS.map(id => [id, 0]));
    let holmAnyRejected = 0;
    let futility = 0;
    for (let replicate = 0; replicate < replicates; replicate += 1) {
      const calibration = sampleSharedBlock(rng, scenario.calibration_tasks, scenario.joint_outcome_probabilities);
      const confirmation = sampleSharedBlock(rng, scenario.confirmation_tasks, scenario.joint_outcome_probabilities);
      const adjusted = holmAdjust(SHARED_POLICY_IDS.map(id => ({
        id,
        p_value: summarizeAdvisoryCounts(confirmation[id]).exact_two_sided_mcnemar_p,
      })), { alpha: thresholds.alpha });
      if (adjusted.some(row => row.rejected)) holmAnyRejected += 1;
      let allFutile = true;
      for (const policyId of SHARED_POLICY_IDS) {
        const summary = summarizeAdvisoryCounts(confirmation[policyId]);
        if (summary.discordances === 0) zeroDiscordance[policyId] += 1;
        const cost = scenario.policy_costs[policyId];
        const logSe = cost.log_cost_sd / Math.sqrt(scenario.confirmation_tasks);
        const observedLogRatio = Math.log(cost.mean_cost_ratio) + (standardNormal(rng) * logSe);
        const classified = classifyAdvisoryEvidence({
          calibration: calibration[policyId],
          confirmation: confirmation[policyId],
          economics: {
            complete_cost_status: 'complete',
            mean_cost_ratio: Math.exp(observedLogRatio),
            accuracy_interval_lower: summary.accuracy_delta - (1.959963984540054 * Math.sqrt(summary.discordances) / scenario.confirmation_tasks),
            log_cost_interval_upper: observedLogRatio + (1.959963984540054 * logSe),
          },
          gates: {
            integrity_pass: true,
            critical_regressions: rng.nextFloat() < scenario.critical_regression_probability ? 1 : 0,
            fresh_confirmation: true,
            multiplicity_adjusted: true,
          },
          thresholds,
        });
        dispositions[policyId][classified.disposition] += 1;
        if (summary.accuracy_delta > 0 || Math.exp(observedLogRatio) < 1) allFutile = false;
      }
      if (allFutile) futility += 1;
    }
    results.push({
      scenario_id: scenario.id,
      independent_calibration_tasks: scenario.calibration_tasks,
      independent_confirmation_tasks: scenario.confirmation_tasks,
      correlated_executions_per_confirmation_block: scenario.confirmation_tasks * 3,
      execution_count_is_sample_size: false,
      shared_null_executed_once_per_task: true,
      dispositions,
      disposition_rates: Object.fromEntries(SHARED_POLICY_IDS.map(id => [id, Object.fromEntries(Object.entries(dispositions[id]).map(([key, value]) => [key, value / replicates]))])),
      zero_discordance_rates: Object.fromEntries(SHARED_POLICY_IDS.map(id => [id, zeroDiscordance[id] / replicates])),
      holm_any_rejection_rate: holmAnyRejected / replicates,
      frozen_futility_rate: futility / replicates,
    });
  }
  return sealRecord({
    schema_version: 1,
    kind: 'shared-control-advisory-design-simulation-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    seed,
    replicates,
    thresholds,
    design: {
      task_is_independent_unit: true,
      tri_arm_shared_null: true,
      balanced_task_blocks: true,
      multinomial_joint_outcomes_preserve_within_task_dependence: true,
      calibration_for_plumbing_only: true,
      outcome_selected_cells_require_fresh_confirmation: true,
      exact_mcnemar_per_policy: true,
      holm_familywise_adjustment: true,
      log_cost_sampling_and_intervals: true,
      native_and_standardized_estimands_separate: true,
      two_domain_claim_limit: 'consistency_or_reversal_only',
    },
    scenarios: results,
    model_requests: 0,
    benchmark_runs: 0,
    simulation_hash: '',
  }, 'simulation_hash');
}
