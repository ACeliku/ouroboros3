import { canonical, hashObject } from './canonical.mjs';
import { createXoshiro128StarStar } from './lift-tensor-simulation.mjs';
import { summarizeAdvisoryCounts } from './benchmark-readiness-advisory.mjs';

const DESIGN_KEYS = Object.freeze([
  'calibration_tasks',
  'confirmation_tasks',
  'sentinel_tasks',
  'sentinel_interval',
  'calibration_accuracy_floor',
  'confirmation_accuracy_floor',
  'maximum_cost_ratio',
]);

function assertExactKeys(value, expected, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || canonical(Object.keys(value).sort()) !== canonical([...expected].sort())) {
    throw new Error(`${label} keys invalid`);
  }
}

function assertProbability(value, label) {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${label} must be a probability`);
}

function validateDesign(design) {
  assertExactKeys(design, DESIGN_KEYS, 'sequential design');
  for (const key of ['calibration_tasks', 'confirmation_tasks', 'sentinel_tasks', 'sentinel_interval']) {
    if (!Number.isInteger(design[key]) || design[key] < 1) throw new Error(`${key} must be a positive integer`);
  }
  for (const key of ['calibration_accuracy_floor', 'confirmation_accuracy_floor']) {
    if (!Number.isFinite(design[key]) || design[key] < -1 || design[key] > 1) throw new Error(`${key} invalid`);
  }
  if (!Number.isFinite(design.maximum_cost_ratio) || design.maximum_cost_ratio <= 0) {
    throw new Error('maximum_cost_ratio must be positive');
  }
}

function validatePolicy(policy, label) {
  assertExactKeys(policy, ['id', 'mean_complete_cost', 'success_probability'], label);
  if (typeof policy.id !== 'string' || policy.id.length < 2) throw new Error(`${label} ID invalid`);
  assertProbability(policy.success_probability, `${label} success_probability`);
  if (!Number.isFinite(policy.mean_complete_cost) || policy.mean_complete_cost <= 0) {
    throw new Error(`${label} mean_complete_cost must be positive`);
  }
}

function validateScenario(scenario) {
  assertExactKeys(scenario, ['baseline', 'candidates', 'id', 'sentinel_overrides'], 'sequential scenario');
  if (typeof scenario.id !== 'string' || scenario.id.length < 2) throw new Error('scenario ID invalid');
  validatePolicy(scenario.baseline, 'baseline');
  if (!Array.isArray(scenario.candidates) || scenario.candidates.length === 0) throw new Error('scenario candidates absent');
  const candidateIds = new Set();
  for (const candidate of scenario.candidates) {
    validatePolicy(candidate, 'candidate');
    if (candidateIds.has(candidate.id) || candidate.id === scenario.baseline.id) throw new Error('candidate ID duplicate');
    candidateIds.add(candidate.id);
  }
  if (!Array.isArray(scenario.sentinel_overrides)) throw new Error('sentinel overrides invalid');
  const counts = new Set();
  for (const override of scenario.sentinel_overrides) {
    assertExactKeys(override, ['after_accepted_count', 'success_probability'], 'sentinel override');
    if (!Number.isInteger(override.after_accepted_count) || override.after_accepted_count < 1
      || counts.has(override.after_accepted_count)) throw new Error('sentinel override count invalid');
    assertProbability(override.success_probability, 'sentinel override success_probability');
    counts.add(override.after_accepted_count);
  }
}

function pairedCounts(treatment, control) {
  const counts = { n11: 0, n10: 0, n01: 0, n00: 0 };
  for (let index = 0; index < treatment.length; index += 1) {
    counts[`n${treatment[index]}${control[index]}`] += 1;
  }
  return counts;
}

function sampleOutcomes(rng, tasks, probability) {
  return Array.from({ length: tasks }, () => rng.nextFloat() < probability ? 1 : 0);
}

function compareBlock(rng, tasks, baseline, incumbent, candidate = null) {
  const baselineOutcome = sampleOutcomes(rng, tasks, baseline.success_probability);
  const incumbentOutcome = incumbent.id === baseline.id
    ? baselineOutcome
    : sampleOutcomes(rng, tasks, incumbent.success_probability);
  const candidateOutcome = candidate
    ? sampleOutcomes(rng, tasks, candidate.success_probability)
    : null;
  const arms = candidate
    ? new Set([baseline.id, incumbent.id, candidate.id]).size
    : new Set([baseline.id, incumbent.id]).size;
  return {
    treatment_counts: candidate ? pairedCounts(candidateOutcome, incumbentOutcome) : pairedCounts(incumbentOutcome, baselineOutcome),
    task_units: tasks,
    executions: tasks * arms,
    anchor_executions: tasks,
  };
}

function mean(total, denominator) {
  return denominator ? total / denominator : 0;
}

function summarizeScenario(rng, scenario, design, replicates) {
  const candidateTotals = Object.fromEntries(scenario.candidates.map(candidate => [candidate.id, {
    screened: 0,
    selected_for_confirmation: 0,
    accepted: 0,
  }]));
  let totalAccepted = 0;
  let totalConfirmationBlocks = 0;
  let totalSentinelBlocks = 0;
  let totalSentinelFailures = 0;
  let totalTaskUnits = 0;
  let totalExecutions = 0;
  let totalAnchorExecutions = 0;
  let haltedReplicates = 0;

  for (let replicate = 0; replicate < replicates; replicate += 1) {
    let incumbent = scenario.baseline;
    let acceptedCount = 0;
    let halted = false;
    for (const candidate of scenario.candidates) {
      const metrics = candidateTotals[candidate.id];
      metrics.screened += 1;
      const calibration = compareBlock(rng, design.calibration_tasks, scenario.baseline, incumbent, candidate);
      totalTaskUnits += calibration.task_units;
      totalExecutions += calibration.executions;
      totalAnchorExecutions += calibration.anchor_executions;
      const calibrationSummary = summarizeAdvisoryCounts(calibration.treatment_counts);
      const calibrationCostRatio = candidate.mean_complete_cost / incumbent.mean_complete_cost;
      const selected = calibrationSummary.accuracy_delta >= design.calibration_accuracy_floor
        && calibrationCostRatio <= design.maximum_cost_ratio;
      if (!selected) continue;

      metrics.selected_for_confirmation += 1;
      totalConfirmationBlocks += 1;
      const confirmation = compareBlock(rng, design.confirmation_tasks, scenario.baseline, incumbent, candidate);
      totalTaskUnits += confirmation.task_units;
      totalExecutions += confirmation.executions;
      totalAnchorExecutions += confirmation.anchor_executions;
      const confirmationSummary = summarizeAdvisoryCounts(confirmation.treatment_counts);
      const accepted = confirmationSummary.accuracy_delta >= design.confirmation_accuracy_floor
        && calibrationCostRatio <= design.maximum_cost_ratio;
      if (!accepted) continue;

      metrics.accepted += 1;
      acceptedCount += 1;
      totalAccepted += 1;
      incumbent = candidate;
      if (acceptedCount % design.sentinel_interval !== 0) continue;

      totalSentinelBlocks += 1;
      const override = scenario.sentinel_overrides
        .find(item => item.after_accepted_count === acceptedCount);
      const sentinelIncumbent = {
        ...incumbent,
        success_probability: override?.success_probability ?? incumbent.success_probability,
      };
      const sentinel = compareBlock(rng, design.sentinel_tasks, scenario.baseline, sentinelIncumbent);
      totalTaskUnits += sentinel.task_units;
      totalExecutions += sentinel.executions;
      totalAnchorExecutions += sentinel.anchor_executions;
      const sentinelSummary = summarizeAdvisoryCounts(sentinel.treatment_counts);
      const sentinelPass = sentinelSummary.accuracy_delta >= design.confirmation_accuracy_floor
        && incumbent.mean_complete_cost / scenario.baseline.mean_complete_cost <= design.maximum_cost_ratio;
      if (!sentinelPass) {
        totalSentinelFailures += 1;
        halted = true;
        break;
      }
    }
    if (halted) haltedReplicates += 1;
  }

  const candidateRates = Object.fromEntries(Object.entries(candidateTotals).map(([id, totals]) => [id, {
    screen_rate: totals.screened / replicates,
    confirmation_selection_rate: totals.selected_for_confirmation / replicates,
    provisional_acceptance_rate: totals.accepted / replicates,
  }]));
  return {
    scenario_id: scenario.id,
    candidate_rates: candidateRates,
    mean_provisional_freezes: mean(totalAccepted, replicates),
    mean_confirmation_blocks: mean(totalConfirmationBlocks, replicates),
    mean_interaction_sentinels: mean(totalSentinelBlocks, replicates),
    interaction_sentinel_failure_rate: mean(totalSentinelFailures, Math.max(totalSentinelBlocks, 1)),
    halted_replicate_rate: haltedReplicates / replicates,
    mean_task_units: mean(totalTaskUnits, replicates),
    mean_executions: mean(totalExecutions, replicates),
    mean_baseline_anchor_executions: mean(totalAnchorExecutions, replicates),
    execution_count_is_sample_size: false,
    persistent_baseline_anchor_coverage: totalTaskUnits === 0 ? 0 : totalAnchorExecutions / totalTaskUnits,
  };
}

export function simulateSequentialJointCampaign({ seed, replicates, design, scenarios }) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new Error('simulation seed must be uint32');
  if (!Number.isInteger(replicates) || replicates < 1) throw new Error('simulation replicates must be positive');
  validateDesign(design);
  if (!Array.isArray(scenarios) || scenarios.length === 0) throw new Error('simulation scenarios absent');
  for (const scenario of scenarios) validateScenario(scenario);
  const rng = createXoshiro128StarStar(seed);
  const result = {
    schema_version: 1,
    kind: 'delegation-sequential-campaign-simulation-v1',
    seed,
    replicates,
    design: {
      ...structuredClone(design),
      sequential_incumbent_vs_candidate: true,
      persistent_baseline_anchor: true,
      fresh_sparse_confirmation: true,
      interaction_sentinel_after_accepted_freezes: design.sentinel_interval,
      task_is_independent_unit: true,
      execution_count_is_sample_size: false,
      empirical_power_claim: false,
    },
    scenarios: scenarios.map(scenario => summarizeScenario(rng, scenario, design, replicates)),
    model_requests: 0,
    benchmark_runs: 0,
    simulation_sha256: '',
  };
  result.simulation_sha256 = hashObject(result, ['simulation_sha256']);
  return result;
}
