function requireProbability(value, label) {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${label} must be between zero and one`);
  }
}

function requireCount(value, label) {
  if (!Number.isInteger(value) || value < 0) throw new RangeError(`${label} must be a non-negative integer`);
}

function requireBinary(value, label) {
  if (value !== 0 && value !== 1) throw new TypeError(`${label} must be binary`);
}

function finiteLogit(probability) {
  return Math.log(probability / (1 - probability));
}

function mean(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function binomialPmf(n, probability) {
  requireCount(n, 'n');
  requireProbability(probability, 'probability');
  if (probability === 0) return [1, ...Array(n).fill(0)];
  if (probability === 1) return [...Array(n).fill(0), 1];
  const values = Array(n + 1).fill(0);
  values[0] = (1 - probability) ** n;
  const odds = probability / (1 - probability);
  for (let k = 1; k <= n; k += 1) {
    values[k] = values[k - 1] * ((n - k + 1) / k) * odds;
  }
  return values;
}

export function exactMcNemarP(n10, n01) {
  requireCount(n10, 'n10');
  requireCount(n01, 'n01');
  const discordances = n10 + n01;
  if (discordances === 0) return 1;
  const smaller = Math.min(n10, n01);
  const probabilities = binomialPmf(discordances, 0.5);
  const smallerTail = probabilities.slice(0, smaller + 1).reduce((total, value) => total + value, 0);
  return Math.min(1, 2 * smallerTail);
}

export function exactMcNemarPower({
  pairs,
  discordanceProbability,
  treatmentWinProbabilityGivenDiscordance,
  alpha = 0.05,
}) {
  requireCount(pairs, 'pairs');
  requireProbability(discordanceProbability, 'discordanceProbability');
  requireProbability(treatmentWinProbabilityGivenDiscordance, 'treatmentWinProbabilityGivenDiscordance');
  requireProbability(alpha, 'alpha');
  const discordancePmf = binomialPmf(pairs, discordanceProbability);
  let power = 0;
  for (let discordances = 0; discordances <= pairs; discordances += 1) {
    const winsPmf = binomialPmf(discordances, treatmentWinProbabilityGivenDiscordance);
    for (let n10 = 0; n10 <= discordances; n10 += 1) {
      const n01 = discordances - n10;
      if (exactMcNemarP(n10, n01) <= alpha + Number.EPSILON) {
        power += discordancePmf[discordances] * winsPmf[n10];
      }
    }
  }
  return power;
}

export function exactZeroDiscordantCellRisk({
  pairs,
  discordanceProbability,
  treatmentWinProbabilityGivenDiscordance,
}) {
  requireCount(pairs, 'pairs');
  requireProbability(discordanceProbability, 'discordanceProbability');
  requireProbability(treatmentWinProbabilityGivenDiscordance, 'treatmentWinProbabilityGivenDiscordance');
  const p10 = discordanceProbability * treatmentWinProbabilityGivenDiscordance;
  const p01 = discordanceProbability * (1 - treatmentWinProbabilityGivenDiscordance);
  const neither = 1 - discordanceProbability;
  return ((1 - p10) ** pairs) + ((1 - p01) ** pairs) - (neither ** pairs);
}

export function summarizePairedBinary(observations, {
  treatmentKey = 'treatment_reward',
  baselineKey = 'baseline_reward',
  continuityCorrection = 0.5,
} = {}) {
  if (!Array.isArray(observations) || observations.length === 0) {
    throw new TypeError('at least one paired observation is required');
  }
  if (!Number.isFinite(continuityCorrection) || continuityCorrection <= 0) {
    throw new RangeError('continuityCorrection must be positive');
  }
  const counts = { n11: 0, n10: 0, n01: 0, n00: 0 };
  for (const [index, observation] of observations.entries()) {
    const treatment = observation?.[treatmentKey];
    const baseline = observation?.[baselineKey];
    requireBinary(treatment, `observation ${index + 1} treatment`);
    requireBinary(baseline, `observation ${index + 1} baseline`);
    counts[`n${treatment}${baseline}`] += 1;
  }
  const n = observations.length;
  const treatmentSuccesses = counts.n11 + counts.n10;
  const baselineSuccesses = counts.n11 + counts.n01;
  const treatmentProbability = treatmentSuccesses / n;
  const baselineProbability = baselineSuccesses / n;
  const marginalFinite = treatmentProbability > 0 && treatmentProbability < 1
    && baselineProbability > 0 && baselineProbability < 1;
  const jeffreysTreatment = (treatmentSuccesses + 0.5) / (n + 1);
  const jeffreysBaseline = (baselineSuccesses + 0.5) / (n + 1);
  const discordances = counts.n10 + counts.n01;
  const rawDiscordanceFinite = counts.n10 > 0 && counts.n01 > 0;
  const correctedN10 = rawDiscordanceFinite ? counts.n10 : counts.n10 + continuityCorrection;
  const correctedN01 = rawDiscordanceFinite ? counts.n01 : counts.n01 + continuityCorrection;
  const headroom = baselineProbability === 1
    ? { status: 'undefined_baseline_at_ceiling', estimate: null }
    : { status: 'finite', estimate: (treatmentProbability - baselineProbability) / (1 - baselineProbability) };
  return {
    pair_count: n,
    counts,
    marginal: {
      treatment_successes: treatmentSuccesses,
      baseline_successes: baselineSuccesses,
      treatment_probability: treatmentProbability,
      baseline_probability: baselineProbability,
      risk_difference: treatmentProbability - baselineProbability,
      logit_lift: {
        status: marginalFinite ? 'finite' : 'non_finite_boundary',
        estimate: marginalFinite ? finiteLogit(treatmentProbability) - finiteLogit(baselineProbability) : null,
        jeffreys_sensitivity_estimate: finiteLogit(jeffreysTreatment) - finiteLogit(jeffreysBaseline),
        jeffreys_sensitivity_display_only: true,
      },
    },
    discordance: {
      discordant_pairs: discordances,
      informative: discordances > 0,
      exact_two_sided_mcnemar_p: exactMcNemarP(counts.n10, counts.n01),
      log_odds: {
        status: discordances === 0
          ? 'uninformative_no_discordance'
          : rawDiscordanceFinite ? 'finite' : 'zero_cell_boundary',
        raw_estimate: rawDiscordanceFinite ? Math.log(counts.n10 / counts.n01) : null,
        finite_display_estimate: Math.log(correctedN10 / correctedN01),
        continuity_correction: rawDiscordanceFinite ? 0 : continuityCorrection,
        display_only: !rawDiscordanceFinite,
      },
    },
    headroom_normalized_lift: headroom,
    scale_fragility: {
      marginal_logit_boundary: !marginalFinite,
      headroom_boundary: headroom.status !== 'finite',
      discordance_boundary: !rawDiscordanceFinite,
      finite_direction_agreement: marginalFinite && headroom.status === 'finite'
        ? Math.sign(finiteLogit(treatmentProbability) - finiteLogit(baselineProbability)) === Math.sign(headroom.estimate)
        : null,
    },
  };
}

function componentValue(arm, component) {
  const value = arm?.[component];
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function summarizeCostContrasts(observations, { components = ['complete_cost'] } = {}) {
  if (!Array.isArray(observations) || observations.length === 0) {
    throw new TypeError('at least one cost observation is required');
  }
  if (!Array.isArray(components) || components.length === 0 || new Set(components).size !== components.length) {
    throw new TypeError('components must be a non-empty unique array');
  }
  const summaries = {};
  for (const component of components) {
    const treatment = [];
    const baseline = [];
    const missing = [];
    for (const [index, observation] of observations.entries()) {
      const treatmentValue = componentValue(observation?.treatment_cost, component);
      const baselineValue = componentValue(observation?.baseline_cost, component);
      if (treatmentValue === null || baselineValue === null) {
        missing.push(observation?.pair_id || String(index + 1));
      } else {
        treatment.push(treatmentValue);
        baseline.push(baselineValue);
      }
    }
    if (missing.length > 0) {
      summaries[component] = {
        status: 'unknown_missing_component',
        pair_count: observations.length,
        missing_pair_ids: missing,
        treatment_mean: null,
        baseline_mean: null,
        mean_ratio: null,
        log_mean_ratio: null,
      };
      continue;
    }
    const treatmentMean = mean(treatment);
    const baselineMean = mean(baseline);
    const ratioFinite = treatmentMean > 0 && baselineMean > 0;
    summaries[component] = {
      status: ratioFinite ? 'complete' : 'undefined_zero_mean',
      pair_count: observations.length,
      missing_pair_ids: [],
      treatment_mean: treatmentMean,
      baseline_mean: baselineMean,
      mean_ratio: ratioFinite ? treatmentMean / baselineMean : null,
      log_mean_ratio: ratioFinite ? Math.log(treatmentMean / baselineMean) : null,
    };
  }
  return summaries;
}

export function costAccuracyFrontier({ accuracy, cost }) {
  const accuracyDifference = accuracy?.marginal?.risk_difference;
  if (!Number.isFinite(accuracyDifference)) throw new TypeError('a finite marginal accuracy difference is required');
  if (cost?.status !== 'complete' || !Number.isFinite(cost.log_mean_ratio)) {
    return {
      status: 'unknown_cost',
      accuracy_difference: accuracyDifference,
      log_mean_cost_ratio: null,
      classification: 'unknown',
      scalarized: false,
    };
  }
  const costDifference = cost.log_mean_ratio;
  let classification = 'tradeoff';
  if (accuracyDifference === 0 && costDifference === 0) classification = 'equivalent';
  else if (accuracyDifference >= 0 && costDifference <= 0) classification = 'treatment_dominates';
  else if (accuracyDifference <= 0 && costDifference >= 0) classification = 'baseline_dominates';
  return {
    status: 'complete',
    accuracy_difference: accuracyDifference,
    log_mean_cost_ratio: costDifference,
    classification,
    scalarized: false,
  };
}
