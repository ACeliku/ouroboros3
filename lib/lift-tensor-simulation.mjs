import { canonical, sha256 } from './canonical.mjs';
import {
  exactMcNemarPower,
  exactZeroDiscordantCellRisk,
} from './lift-tensor-statistics.mjs';

export const LIFT_TENSOR_ANALYSIS_PROTOCOL_REF = 'config/paper-lift-tensor-analysis-v1.json';
export const LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH = '1841b5ac43c7a896e4bf0c0c9f45cbc74c333621cf0dd4a7b0fe90f3792ebd1e';
export const LIFT_TENSOR_ENVIRONMENT_REF = 'config/paper-lift-tensor-environment-lock-v1.json';
export const LIFT_TENSOR_ENVIRONMENT_HASH = '7a26704762c600a30e4f79ed7e64ccde54405b8da17dae94831ea65e03547264';

const UINT32_SCALE = 0x1_0000_0000;

function rotateLeft(value, bits) {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function splitmix32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
    value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
    return (value ^ (value >>> 15)) >>> 0;
  };
}

export function createXoshiro128StarStar(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('seed must be a uint32');
  }
  const expand = splitmix32(seed);
  const state = [expand(), expand(), expand(), expand()];
  if (state.every(value => value === 0)) state[0] = 1;
  let spareNormal = null;
  return {
    nextUint32() {
      const result = Math.imul(rotateLeft(Math.imul(state[1], 5) >>> 0, 7), 9) >>> 0;
      const shifted = (state[1] << 9) >>> 0;
      state[2] = (state[2] ^ state[0]) >>> 0;
      state[3] = (state[3] ^ state[1]) >>> 0;
      state[1] = (state[1] ^ state[2]) >>> 0;
      state[0] = (state[0] ^ state[3]) >>> 0;
      state[2] = (state[2] ^ shifted) >>> 0;
      state[3] = rotateLeft(state[3], 11);
      return result;
    },
    nextFloat() {
      return (this.nextUint32() + 0.5) / UINT32_SCALE;
    },
    nextNormal() {
      if (spareNormal !== null) {
        const value = spareNormal;
        spareNormal = null;
        return value;
      }
      const radius = Math.sqrt(-2 * Math.log(this.nextFloat()));
      const angle = 2 * Math.PI * this.nextFloat();
      spareNormal = radius * Math.sin(angle);
      return radius * Math.cos(angle);
    },
    snapshot() {
      return [...state];
    },
  };
}

function deriveSeed(seed, identifier) {
  let hash = 0x811c9dc5;
  for (const character of identifier) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (seed ^ hash) >>> 0;
}

function logistic(value) {
  return value >= 0 ? 1 / (1 + Math.exp(-value)) : Math.exp(value) / (1 + Math.exp(value));
}

function logit(probability) {
  return Math.log(probability / (1 - probability));
}

function centeredSpan(count, span) {
  if (count === 1) return [0];
  return Array.from({ length: count }, (_, index) => (-span / 2) + ((span * index) / (count - 1)));
}

function rootMeanSquare(values) {
  return Math.sqrt(values.reduce((total, value) => total + (value ** 2), 0) / values.length);
}

function mean(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function meanAbsoluteError(left, right) {
  return mean(left.map((value, index) => Math.abs(value - right[index])));
}

function ranks(values) {
  const order = values.map((value, index) => ({ value, index }))
    .sort((left, right) => left.value - right.value || left.index - right.index);
  const result = Array(values.length);
  for (let start = 0; start < order.length;) {
    let end = start + 1;
    while (end < order.length && order[end].value === order[start].value) end += 1;
    const rank = ((start + 1) + end) / 2;
    for (let index = start; index < end; index += 1) result[order[index].index] = rank;
    start = end;
  }
  return result;
}

function pearson(left, right) {
  const leftMean = mean(left);
  const rightMean = mean(right);
  let numerator = 0;
  let leftSquares = 0;
  let rightSquares = 0;
  for (let index = 0; index < left.length; index += 1) {
    const leftDelta = left[index] - leftMean;
    const rightDelta = right[index] - rightMean;
    numerator += leftDelta * rightDelta;
    leftSquares += leftDelta ** 2;
    rightSquares += rightDelta ** 2;
  }
  const denominator = Math.sqrt(leftSquares * rightSquares);
  return denominator === 0 ? 0 : numerator / denominator;
}

function spearman(left, right) {
  return pearson(ranks(left), ranks(right));
}

function quantile(sorted, probability) {
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const fraction = position - lower;
  return sorted[lower] + ((sorted[upper] - sorted[lower]) * fraction);
}

function metricSummary(values) {
  const average = mean(values);
  const variance = values.length > 1
    ? values.reduce((total, value) => total + ((value - average) ** 2), 0) / (values.length - 1)
    : 0;
  const standardDeviation = Math.sqrt(variance);
  const sorted = [...values].sort((left, right) => left - right);
  return {
    mean: average,
    standard_deviation: standardDeviation,
    monte_carlo_standard_error: standardDeviation / Math.sqrt(values.length),
    p05: quantile(sorted, 0.05),
    median: quantile(sorted, 0.5),
    p95: quantile(sorted, 0.95),
  };
}

function round(value, places) {
  if (!Number.isFinite(value)) throw new TypeError('simulation output must be finite');
  const scale = 10 ** places;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

function roundObject(value, places) {
  if (typeof value === 'number') return round(value, places);
  if (Array.isArray(value)) return value.map(item => roundObject(item, places));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, roundObject(item, places)]));
  }
  return value;
}

function sampleJointPair(rng, baselineProbability, treatmentProbability, pairingFraction) {
  const independentP11 = baselineProbability * treatmentProbability;
  const maximumP11 = Math.min(baselineProbability, treatmentProbability);
  const p11 = independentP11 + (pairingFraction * (maximumP11 - independentP11));
  const p10 = treatmentProbability - p11;
  const p01 = baselineProbability - p11;
  const draw = rng.nextFloat();
  if (draw < p11) return [1, 1];
  if (draw < p11 + p10) return [1, 0];
  if (draw < p11 + p10 + p01) return [0, 1];
  return [0, 0];
}

function simulateRecoveryReplicate(rng, design, process) {
  const modelEffects = centeredSpan(design.models, process.model_logit_span);
  const benchmarkEffects = centeredSpan(design.benchmarks, process.benchmark_logit_span);
  const trueLifts = [];
  const estimatedLifts = [];
  const byPolicyTrue = Array.from({ length: design.policies }, () => []);
  const byPolicyEstimated = Array.from({ length: design.policies }, () => []);
  let zeroBoundaryCells = 0;
  for (let policy = 0; policy < design.policies; policy += 1) {
    const policyEffect = rng.nextNormal() * process.policy_main_sd;
    const policyModelEffects = Array.from(
      { length: design.models }, () => rng.nextNormal() * process.policy_model_sd,
    );
    const policyBenchmarkEffects = Array.from(
      { length: design.benchmarks }, () => rng.nextNormal() * process.policy_benchmark_sd,
    );
    for (let model = 0; model < design.models; model += 1) {
      for (let benchmark = 0; benchmark < design.benchmarks; benchmark += 1) {
        const trueLift = policyEffect + policyModelEffects[model] + policyBenchmarkEffects[benchmark]
          + (rng.nextNormal() * process.cell_residual_sd);
        const baselineProbability = logistic(
          process.baseline_logit_center + modelEffects[model] + benchmarkEffects[benchmark],
        );
        const treatmentProbability = logistic(logit(baselineProbability) + trueLift);
        let treatmentSuccesses = 0;
        let baselineSuccesses = 0;
        let n10 = 0;
        let n01 = 0;
        for (let pair = 0; pair < design.pairs_per_cell; pair += 1) {
          const [treatment, baseline] = sampleJointPair(
            rng, baselineProbability, treatmentProbability, process.positive_pairing_fraction,
          );
          treatmentSuccesses += treatment;
          baselineSuccesses += baseline;
          if (treatment === 1 && baseline === 0) n10 += 1;
          if (treatment === 0 && baseline === 1) n01 += 1;
        }
        if (treatmentSuccesses === 0 || treatmentSuccesses === design.pairs_per_cell
          || baselineSuccesses === 0 || baselineSuccesses === design.pairs_per_cell
          || n10 === 0 || n01 === 0) zeroBoundaryCells += 1;
        const treatmentEstimate = (treatmentSuccesses + 0.5) / (design.pairs_per_cell + 1);
        const baselineEstimate = (baselineSuccesses + 0.5) / (design.pairs_per_cell + 1);
        const estimatedLift = logit(treatmentEstimate) - logit(baselineEstimate);
        trueLifts.push(trueLift);
        estimatedLifts.push(estimatedLift);
        byPolicyTrue[policy].push(trueLift);
        byPolicyEstimated[policy].push(estimatedLift);
      }
    }
  }
  const truePolicyMeans = byPolicyTrue.map(mean);
  const estimatedPolicyMeans = byPolicyEstimated.map(mean);
  const trueSpikiness = byPolicyTrue.map((values, index) => rootMeanSquare(
    values.map(value => value - truePolicyMeans[index]),
  ));
  const estimatedSpikiness = byPolicyEstimated.map((values, index) => rootMeanSquare(
    values.map(value => value - estimatedPolicyMeans[index]),
  ));
  return {
    cell_lift_rmse: rootMeanSquare(trueLifts.map((value, index) => estimatedLifts[index] - value)),
    policy_mean_lift_rmse: rootMeanSquare(
      truePolicyMeans.map((value, index) => estimatedPolicyMeans[index] - value),
    ),
    policy_spikiness_mae: meanAbsoluteError(trueSpikiness, estimatedSpikiness),
    policy_rank_spearman: spearman(truePolicyMeans, estimatedPolicyMeans),
    spikiness_rank_spearman: spearman(trueSpikiness, estimatedSpikiness),
    zero_boundary_cell_rate: zeroBoundaryCells / trueLifts.length,
  };
}

export function validateLiftTensorAnalysisProtocol(protocol, environment) {
  const errors = [];
  if (sha256(canonical(protocol)) !== LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH
    || protocol?.experiment_id !== 'paper-lift-tensor-methods-reproduction-v1'
    || protocol?.protocol_revision !== 4 || protocol?.classification !== 'EXPERIMENT') {
    errors.push('lift-tensor analysis protocol identity mismatch');
  }
  if (sha256(canonical(environment)) !== LIFT_TENSOR_ENVIRONMENT_HASH
    || protocol?.environment_lock?.ref !== LIFT_TENSOR_ENVIRONMENT_REF
    || protocol?.environment_lock?.canonical_sha256 !== LIFT_TENSOR_ENVIRONMENT_HASH) {
    errors.push('lift-tensor environment lock mismatch');
  }
  if (protocol?.appendix_tables?.A3?.rng !== 'xoshiro128starstar with splitmix32 state expansion'
    || protocol?.appendix_tables?.A3?.replicates !== 4096
    || protocol?.appendix_tables?.A3?.seed !== 1592639710) {
    errors.push('lift-tensor simulation identity mismatch');
  }
  return [...new Set(errors)];
}

export function exactAppendixTables(protocol) {
  const power = protocol.appendix_tables.A1;
  const rows = [];
  for (const pairs of power.sample_sizes) {
    const row = { pairs };
    for (const scenario of power.scenarios) {
      row[scenario.id] = exactMcNemarPower({
        pairs,
        discordanceProbability: scenario.discordance_probability,
        treatmentWinProbabilityGivenDiscordance: scenario.treatment_win_probability_given_discordance,
        alpha: power.alpha,
      });
    }
    rows.push(row);
  }
  const zeroRows = [];
  for (const pairs of power.sample_sizes) {
    const row = { pairs };
    for (const scenario of power.scenarios) {
      row[scenario.id] = exactZeroDiscordantCellRisk({
        pairs,
        discordanceProbability: scenario.discordance_probability,
        treatmentWinProbabilityGivenDiscordance: scenario.treatment_win_probability_given_discordance,
      });
    }
    zeroRows.push(row);
  }
  return { power: rows, zero_cell_risk: zeroRows };
}

export function simulateTensorRecovery(protocol, { replicates = null } = {}) {
  const table = protocol.appendix_tables.A3;
  const count = replicates ?? table.replicates;
  if (!Number.isInteger(count) || count < 1) throw new RangeError('replicates must be positive');
  const raw = [];
  const rows = [];
  const gates = table.adequacy_gates;
  for (const design of table.designs) {
    const designSeed = deriveSeed(table.seed, design.id);
    const rng = createXoshiro128StarStar(designSeed);
    const metrics = [];
    for (let replicate = 1; replicate <= count; replicate += 1) {
      const values = simulateRecoveryReplicate(rng, design, table.data_generating_process);
      const record = { design_id: design.id, replicate, ...values };
      metrics.push(values);
      raw.push(record);
    }
    const aggregate = Object.fromEntries(table.reported_metrics.map(metric => [
      metric === 'mean_policy_rank_spearman'
        ? metric : metric === 'mean_spikiness_rank_spearman' ? metric : metric,
      metricSummary(metrics.map(record => {
        if (metric === 'mean_policy_rank_spearman') return record.policy_rank_spearman;
        if (metric === 'mean_spikiness_rank_spearman') return record.spikiness_rank_spearman;
        return record[metric];
      })),
    ]));
    const gateChecks = {
      minimum_policy_count: design.policies >= gates.minimum_policy_count,
      maximum_cell_lift_rmse: aggregate.cell_lift_rmse.mean <= gates.maximum_cell_lift_rmse,
      maximum_policy_mean_lift_rmse: aggregate.policy_mean_lift_rmse.mean <= gates.maximum_policy_mean_lift_rmse,
      maximum_policy_spikiness_mae: aggregate.policy_spikiness_mae.mean <= gates.maximum_policy_spikiness_mae,
      minimum_mean_policy_rank_spearman:
        aggregate.mean_policy_rank_spearman.mean >= gates.minimum_mean_policy_rank_spearman,
      minimum_mean_spikiness_rank_spearman:
        aggregate.mean_spikiness_rank_spearman.mean >= gates.minimum_mean_spikiness_rank_spearman,
      maximum_zero_boundary_cell_rate:
        aggregate.zero_boundary_cell_rate.mean <= gates.maximum_zero_boundary_cell_rate,
      materialization_only: !(design.policies === 2 && design.models === 2 && design.benchmarks === 2),
    };
    rows.push({
      ...design,
      design_seed: designSeed,
      replicate_count: count,
      metrics: aggregate,
      gate_checks: gateChecks,
      adequate_for_scenario_screening: Object.values(gateChecks).every(Boolean),
    });
  }
  return { raw, rows };
}

function markdownNumber(value) {
  return value.toFixed(4);
}

export function renderAppendixMarkdown(tables, protocol) {
  const scenarios = protocol.appendix_tables.A1.scenarios;
  const scenarioHeader = scenarios.map(scenario => scenario.id).join(' | ');
  const divider = scenarios.map(() => '---:').join(' | ');
  const renderExactRows = rows => rows.map(row => `| ${row.pairs} | ${
    scenarios.map(scenario => markdownNumber(row[scenario.id])).join(' | ')
  } |`).join('\n');
  const recoveryRows = tables.A3.rows.map(row => `| ${row.id} | ${row.policies} | ${row.models} | ${
    row.benchmarks} | ${row.pairs_per_cell} | ${markdownNumber(row.metrics.cell_lift_rmse.mean)} | ${
    markdownNumber(row.metrics.policy_mean_lift_rmse.mean)} | ${
    markdownNumber(row.metrics.policy_spikiness_mae.mean)} | ${
    markdownNumber(row.metrics.mean_policy_rank_spearman.mean)} | ${
    markdownNumber(row.metrics.mean_spikiness_rank_spearman.mean)} | ${
    markdownNumber(row.metrics.zero_boundary_cell_rate.mean)} | ${
    row.adequate_for_scenario_screening ? 'yes' : 'no'} |`).join('\n');
  const scenarioLines = scenarios.map(scenario => `- \`${scenario.id}\`: discordance probability ${
    scenario.discordance_probability}, treatment-win probability given discordance ${
    scenario.treatment_win_probability_given_discordance}.`).join('\n');
  const adequate = tables.A3.rows.filter(row => row.adequate_for_scenario_screening).map(row => `\`${row.id}\``);
  return `# Appendix A: Reproduced Statistical Design Tables

Protocol SHA-256: \`${LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH}\`.

These are prospective scenario diagnostics, not empirical Phoenix transfer results. The exact tables use no Monte Carlo. Table A3 uses ${protocol.appendix_tables.A3.replicates.toLocaleString('en-US')} locked replicates and retains per-replicate metrics.

Scenario definitions:

${scenarioLines}

## Table A1. Exact two-sided McNemar power

| Pairs | ${scenarioHeader} |
| ---: | ${divider} |
${renderExactRows(tables.A1.rows)}

## Table A2. Exact risk of at least one zero discordant cell

| Pairs | ${scenarioHeader} |
| ---: | ${divider} |
${renderExactRows(tables.A2.rows)}

## Table A3. Policy-signature recovery

| Design | Policies | Models | Benchmarks | Pairs/cell | Cell RMSE | Policy-mean RMSE | Spikiness MAE | Mean policy rank rho | Mean spikiness rank rho | Zero-boundary rate | Passes all gates |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
${recoveryRows}

Under the frozen scenario, designs passing every screening gate: ${adequate.length ? adequate.join(', ') : 'none'}.

A passing row is only a scenario-matched screening result. A \`2x2x2\` design is materialization-only by protocol, and no row establishes a measured transfer signature or a universal minimum design.
`;
}

export function runLiftTensorSimulation(protocol, { replicates = null } = {}) {
  const places = protocol.raw_outputs.rounding_decimal_places;
  const exact = exactAppendixTables(protocol);
  const recovery = simulateTensorRecovery(protocol, { replicates });
  const tables = roundObject({
    schema_version: 1,
    kind: 'lift-tensor-appendix-tables-v1',
    experiment_id: protocol.experiment_id,
    protocol_ref: LIFT_TENSOR_ANALYSIS_PROTOCOL_REF,
    protocol_canonical_sha256: LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH,
    A1: {
      title: protocol.appendix_tables.A1.title,
      method: protocol.appendix_tables.A1.method,
      alpha: protocol.appendix_tables.A1.alpha,
      scenarios: protocol.appendix_tables.A1.scenarios,
      rows: exact.power,
    },
    A2: {
      title: protocol.appendix_tables.A2.title,
      method: protocol.appendix_tables.A2.method,
      scenarios: protocol.appendix_tables.A1.scenarios,
      rows: exact.zero_cell_risk,
    },
    A3: {
      title: protocol.appendix_tables.A3.title,
      method: protocol.appendix_tables.A3.method,
      seed: protocol.appendix_tables.A3.seed,
      rng: protocol.appendix_tables.A3.rng,
      replicates: replicates ?? protocol.appendix_tables.A3.replicates,
      data_generating_process: protocol.appendix_tables.A3.data_generating_process,
      adequacy_gates: protocol.appendix_tables.A3.adequacy_gates,
      rows: recovery.rows,
    },
    claim_boundary: protocol.claim_boundary,
  }, places);
  tables.result_hash = sha256(canonical(tables));
  const raw = recovery.raw.map(record => roundObject({
    schema_version: 1,
    kind: 'lift-tensor-simulation-replicate-v1',
    experiment_id: protocol.experiment_id,
    seed: protocol.appendix_tables.A3.seed,
    ...record,
  }, places));
  return {
    tables,
    raw,
    markdown: renderAppendixMarkdown(tables, protocol),
  };
}
