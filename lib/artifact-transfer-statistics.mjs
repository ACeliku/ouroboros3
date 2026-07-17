import { createXoshiro128StarStar } from './lift-tensor-simulation.mjs';
import {
  costAccuracyFrontier,
  summarizeCostContrasts,
  summarizePairedBinary,
} from './lift-tensor-statistics.mjs';

function requireProbability(value, label) {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${label} must be between zero and one`);
  }
}

function requireFinite(value, label) {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite`);
}

function mean(values) {
  if (!Array.isArray(values) || values.length === 0) throw new TypeError('mean requires values');
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function sampleVariance(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return values.reduce((total, value) => total + ((value - average) ** 2), 0) / (values.length - 1);
}

function quantile(sorted, probability) {
  requireProbability(probability, 'quantile probability');
  if (!Array.isArray(sorted) || sorted.length === 0) throw new TypeError('quantile requires values');
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const fraction = position - lower;
  return sorted[lower] + ((sorted[upper] - sorted[lower]) * fraction);
}

function interval(values, confidence = 0.95) {
  requireProbability(confidence, 'confidence');
  const sorted = [...values].sort((left, right) => left - right);
  const tail = (1 - confidence) / 2;
  return {
    confidence,
    lower: quantile(sorted, tail),
    upper: quantile(sorted, 1 - tail),
    replicate_count: values.length,
  };
}

export function holmAdjust(entries, { alpha = 0.05 } = {}) {
  requireProbability(alpha, 'alpha');
  if (!Array.isArray(entries) || entries.length === 0) throw new TypeError('Holm adjustment requires entries');
  const ids = new Set();
  const ordered = entries.map((entry, index) => {
    if (!entry || typeof entry.id !== 'string' || !entry.id) throw new TypeError(`entry ${index + 1} requires an id`);
    if (ids.has(entry.id)) throw new Error(`duplicate Holm id: ${entry.id}`);
    ids.add(entry.id);
    requireProbability(entry.p_value, `${entry.id} p_value`);
    return { ...entry, index };
  }).sort((left, right) => left.p_value - right.p_value || left.id.localeCompare(right.id));
  let running = 0;
  const adjusted = Array(entries.length);
  for (let index = 0; index < ordered.length; index += 1) {
    running = Math.max(running, Math.min(1, ordered[index].p_value * (ordered.length - index)));
    adjusted[ordered[index].index] = {
      id: ordered[index].id,
      p_value: ordered[index].p_value,
      adjusted_p_value: running,
      rejected: running <= alpha,
    };
  }
  return adjusted;
}

export function stratifiedTaskBootstrap(records, {
  statistic,
  replicates = 8192,
  seed = 2751943517,
  stratumKey = 'benchmark_id',
  confidence = 0.95,
} = {}) {
  if (!Array.isArray(records) || records.length === 0) throw new TypeError('bootstrap requires task records');
  if (typeof statistic !== 'function') throw new TypeError('bootstrap requires a statistic function');
  if (!Number.isInteger(replicates) || replicates < 1) throw new RangeError('bootstrap replicates must be positive');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new RangeError('bootstrap seed must be uint32');
  const groups = new Map();
  for (const record of records) {
    const stratum = record?.[stratumKey];
    if (typeof stratum !== 'string' || !stratum) throw new TypeError(`bootstrap record lacks ${stratumKey}`);
    if (!groups.has(stratum)) groups.set(stratum, []);
    groups.get(stratum).push(record);
  }
  const rng = createXoshiro128StarStar(seed);
  const values = [];
  for (let replicate = 0; replicate < replicates; replicate += 1) {
    const sampled = [];
    for (const group of groups.values()) {
      for (let index = 0; index < group.length; index += 1) {
        sampled.push(group[Math.floor(rng.nextFloat() * group.length)]);
      }
    }
    const value = statistic(sampled);
    if (Number.isFinite(value)) values.push(value);
  }
  if (values.length !== replicates) {
    return {
      status: 'unknown_non_finite_replicate',
      confidence,
      lower: null,
      upper: null,
      replicate_count: replicates,
      finite_replicates: values.length,
    };
  }
  return { status: 'finite', ...interval(values, confidence), finite_replicates: values.length };
}

function contrastCosts(observations) {
  return observations.map(observation => ({
    pair_id: observation.task_id,
    treatment_cost: { complete_cost: observation.treatment_cost },
    baseline_cost: { complete_cost: observation.baseline_cost },
  }));
}

export function summarizeArtifactContrast(observations, {
  bootstrapReplicates = 8192,
  bootstrapSeed = 2751943517,
} = {}) {
  if (!Array.isArray(observations) || observations.length === 0) {
    throw new TypeError('artifact contrast requires observations');
  }
  const taskIds = new Set();
  for (const observation of observations) {
    if (typeof observation?.task_id !== 'string' || !observation.task_id) throw new TypeError('contrast task_id is required');
    if (taskIds.has(observation.task_id)) throw new Error(`duplicate contrast task: ${observation.task_id}`);
    taskIds.add(observation.task_id);
    if (typeof observation.benchmark_id !== 'string' || !observation.benchmark_id) {
      throw new TypeError(`contrast benchmark_id is required for ${observation.task_id}`);
    }
  }
  const binary = summarizePairedBinary(observations);
  const cost = summarizeCostContrasts(contrastCosts(observations)).complete_cost;
  const accuracyInterval = stratifiedTaskBootstrap(observations, {
    replicates: bootstrapReplicates,
    seed: bootstrapSeed,
    statistic: sampled => mean(sampled.map(row => row.treatment_reward - row.baseline_reward)),
  });
  const logCostInterval = observations.every(row => Number.isFinite(row.treatment_cost)
    && row.treatment_cost >= 0 && Number.isFinite(row.baseline_cost) && row.baseline_cost >= 0)
    ? stratifiedTaskBootstrap(observations, {
      replicates: bootstrapReplicates,
      seed: (bootstrapSeed ^ 0x9e3779b9) >>> 0,
      statistic: sampled => {
        const treatmentMean = mean(sampled.map(row => row.treatment_cost));
        const baselineMean = mean(sampled.map(row => row.baseline_cost));
        return treatmentMean > 0 && baselineMean > 0 ? Math.log(treatmentMean / baselineMean) : Number.NaN;
      },
    })
    : {
      status: 'unknown_missing_component',
      confidence: 0.95,
      lower: null,
      upper: null,
      replicate_count: bootstrapReplicates,
      finite_replicates: 0,
    };
  return {
    task_count: observations.length,
    binary,
    complete_cost: cost,
    task_bootstrap: {
      accuracy_risk_difference: accuracyInterval,
      log_mean_cost_ratio: logCostInterval,
    },
    frontier: costAccuracyFrontier({ accuracy: binary, cost }),
  };
}

export function classifyTwoDomainSpecificity({ pooled, domains, adjustedPValue, alpha = 0.05 }) {
  requireProbability(adjustedPValue, 'adjustedPValue');
  requireProbability(alpha, 'alpha');
  if (!pooled?.binary?.marginal || !Array.isArray(domains) || domains.length !== 2) {
    throw new TypeError('classification requires pooled and exactly two domain summaries');
  }
  const domainEffects = domains.map(domain => domain.summary.binary.marginal.risk_difference);
  const reversal = domainEffects[0] !== 0 && domainEffects[1] !== 0
    && Math.sign(domainEffects[0]) !== Math.sign(domainEffects[1]);
  if (reversal) return 'two_domain_reversal';
  if (adjustedPValue <= alpha
    && pooled.binary.marginal.risk_difference > 0
    && domainEffects.every(value => value > 0)) {
    return 'two_domain_consistent';
  }
  return 'domain_heterogeneous_or_inconclusive';
}

export function classifyArtifactBenefit({ specificityLabel, matchedVsNull }) {
  if (specificityLabel !== 'two_domain_consistent') return 'specificity_not_confirmed';
  const effect = matchedVsNull?.binary?.marginal?.risk_difference;
  if (!Number.isFinite(effect)) return 'unknown_total_context_effect';
  if (effect > 0) return 'specificity_with_positive_total_context_effect';
  if (effect === 0) return 'specificity_only_no_total_context_lift';
  return 'specificity_driven_by_crossed_harm';
}

export function classifyStrictSubstitution(summary) {
  const accuracy = summary?.task_bootstrap?.accuracy_risk_difference;
  const cost = summary?.task_bootstrap?.log_mean_cost_ratio;
  if (accuracy?.status !== 'finite' || cost?.status !== 'finite') return 'unknown';
  return accuracy.lower >= 0 && cost.upper < 0 ? 'strict_substitution' : 'not_established';
}

export function classifyCrossover({ differenceEstimate, interval: valueInterval }) {
  requireFinite(differenceEstimate, 'differenceEstimate');
  if (valueInterval?.status !== 'finite') return { sign_change: null, interaction: 'unknown' };
  return {
    sign_change: null,
    interaction: valueInterval.lower > 0 || valueInterval.upper < 0 ? 'estimated_interaction' : 'not_established',
  };
}

export function stratifiedClusterNormalInterval(groups, {
  criticalValue = 1.959963984540054,
} = {}) {
  requireFinite(criticalValue, 'criticalValue');
  if (!Array.isArray(groups) || groups.length !== 2) throw new TypeError('exactly two domain groups are required');
  const total = groups.reduce((sum, group) => sum + group.length, 0);
  if (total < 2 || groups.some(group => !Array.isArray(group) || group.length < 2)) {
    throw new TypeError('each domain group requires at least two tasks');
  }
  let estimate = 0;
  let truth = 0;
  let variance = 0;
  for (const group of groups) {
    const weight = group.length / total;
    const observed = group.map(row => row.observed_difference);
    const expected = group.map(row => row.true_difference);
    observed.forEach((value, index) => {
      requireFinite(value, `observed_difference ${index + 1}`);
      requireFinite(expected[index], `true_difference ${index + 1}`);
    });
    estimate += weight * mean(observed);
    truth += weight * mean(expected);
    variance += (weight ** 2) * sampleVariance(observed) / group.length;
  }
  const standardError = Math.sqrt(variance);
  const lower = estimate - (criticalValue * standardError);
  const upper = estimate + (criticalValue * standardError);
  return {
    estimate,
    finite_task_truth: truth,
    standard_error: standardError,
    lower,
    upper,
    covered: lower <= truth && truth <= upper,
  };
}
