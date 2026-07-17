import { canonical, hashObject, sha256 } from './canonical.mjs';
import { holmAdjust, stratifiedClusterNormalInterval } from './artifact-transfer-statistics.mjs';
import {
  ARTIFACT_TRANSFER_PROTOCOL_HASH,
  ARTIFACT_TRANSFER_PROTOCOL_REF,
} from './artifact-transfer-projection.mjs';
import { createXoshiro128StarStar } from './lift-tensor-simulation.mjs';
import { exactMcNemarP } from './lift-tensor-statistics.mjs';

function logistic(value) {
  return value >= 0 ? 1 / (1 + Math.exp(-value)) : Math.exp(value) / (1 + Math.exp(value));
}

function mean(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function deriveSeed(seed, ...parts) {
  let hash = 0x811c9dc5;
  for (const character of parts.join('|')) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (seed ^ hash) >>> 0;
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

function cellId(model, effort) {
  return `${model}|${effort}`;
}

function cells(protocol) {
  return protocol.candidate_grid.recipient_models.flatMap(model => protocol.candidate_grid.effort_values
    .map(effort => ({ id: cellId(model, effort), model, effort })));
}

function adjacentPairs(protocol) {
  const efforts = protocol.candidate_grid.effort_values;
  return protocol.candidate_grid.recipient_models.flatMap(model => efforts.slice(0, -1).map((effort, index) => ({
    id: `${model}|${effort}|${efforts[index + 1]}`,
    model,
    lower_effort: effort,
    higher_effort: efforts[index + 1],
    lower_cell_id: cellId(model, effort),
    higher_cell_id: cellId(model, efforts[index + 1]),
  })));
}

function matchingOverride(overrides, domain, model, effort) {
  const match = overrides.find(row => (row.domain === '*' || row.domain === domain)
    && row.model === model && row.effort === effort);
  return match ? match.value : null;
}

function scenarioSpecificity(scenario, domain, cell) {
  return matchingOverride(scenario.specificity_overrides, domain, cell.model, cell.effort)
    ?? scenario.specificity_logit_default;
}

function scenarioBaselineOverride(scenario, domain, cell) {
  return matchingOverride(scenario.baseline_logit_overrides, domain, cell.model, cell.effort) ?? 0;
}

function simulatePhase(rng, protocol, scenario, tasksPerDomain, selectedCells = null) {
  const process = protocol.simulation_contract.data_generating_process;
  const domains = protocol.candidate_grid.benchmark_slots.map(slot => slot.id);
  const phaseCells = selectedCells ?? cells(protocol);
  const result = new Map();
  for (const domain of domains) {
    const taskEffects = Array.from({ length: tasksPerDomain }, () => rng.nextNormal() * process.task_random_intercept_sd);
    for (const cell of phaseCells) {
      const rows = [];
      for (let task = 0; task < tasksPerDomain; task += 1) {
        const nullLogit = process.baseline_logit_center
          + process.domain_logit_offsets[domain]
          + process.synthetic_model_offsets_not_capability_evidence[cell.model]
          + process.synthetic_effort_offsets_not_ordering_evidence[cell.effort]
          + taskEffects[task]
          + scenarioBaselineOverride(scenario, domain, cell);
        const crossedLogit = nullLogit + scenario.crossed_logit_effect;
        const matchedLogit = crossedLogit + scenarioSpecificity(scenario, domain, cell);
        const pNull = logistic(nullLogit);
        const pCrossed = logistic(crossedLogit);
        const pMatched = logistic(matchedLogit);
        rows.push({
          task,
          null: rng.nextFloat() < pNull ? 1 : 0,
          crossed: rng.nextFloat() < pCrossed ? 1 : 0,
          matched: rng.nextFloat() < pMatched ? 1 : 0,
          p_null: pNull,
          p_crossed: pCrossed,
          p_matched: pMatched,
        });
      }
      result.set(`${domain}|${cell.id}`, rows);
    }
  }
  return result;
}

function riskDifference(rows, treatment, baseline) {
  return mean(rows.map(row => row[treatment] - row[baseline]));
}

function discordances(rows, treatment, baseline) {
  let n10 = 0;
  let n01 = 0;
  for (const row of rows) {
    if (row[treatment] === 1 && row[baseline] === 0) n10 += 1;
    if (row[treatment] === 0 && row[baseline] === 1) n01 += 1;
  }
  return { n10, n01, total: n10 + n01 };
}

function selectAdjacentPair(screen, protocol) {
  const domains = protocol.candidate_grid.benchmark_slots.map(slot => slot.id);
  const candidates = [];
  for (const pair of adjacentPairs(protocol)) {
    const specificity = [];
    let totalDiscordances = 0;
    const substitution = [];
    for (const domain of domains) {
      for (const id of [pair.lower_cell_id, pair.higher_cell_id]) {
        const rows = screen.get(`${domain}|${id}`);
        specificity.push(riskDifference(rows, 'matched', 'crossed'));
        totalDiscordances += discordances(rows, 'matched', 'crossed').total;
      }
      const lowerRows = screen.get(`${domain}|${pair.lower_cell_id}`);
      const higherRows = screen.get(`${domain}|${pair.higher_cell_id}`);
      substitution.push(mean(lowerRows.map((row, index) => row.matched - higherRows[index].null)));
    }
    const minimumSpecificity = Math.min(...specificity);
    if (minimumSpecificity <= 0 || totalDiscordances < 4) continue;
    candidates.push({
      ...pair,
      minimum_specificity: minimumSpecificity,
      mean_specificity: mean(specificity),
      mean_substitution: mean(substitution),
      total_discordances: totalDiscordances,
    });
  }
  candidates.sort((left, right) => right.minimum_specificity - left.minimum_specificity
    || right.mean_specificity - left.mean_specificity
    || right.mean_substitution - left.mean_substitution
    || left.id.localeCompare(right.id));
  return candidates[0] ?? null;
}

function detectScreenReversal(screen, protocol, scenario) {
  if (!scenario.true_adjacent_pair_id) return null;
  const pair = adjacentPairs(protocol).find(candidate => candidate.id === scenario.true_adjacent_pair_id);
  if (!pair) throw new Error(`unknown true adjacent pair: ${scenario.true_adjacent_pair_id}`);
  const domains = protocol.candidate_grid.benchmark_slots.map(slot => slot.id);
  return [pair.lower_cell_id, pair.higher_cell_id].some(id => {
    const effects = domains.map(domain => riskDifference(screen.get(`${domain}|${id}`), 'matched', 'crossed'));
    return effects[0] !== 0 && effects[1] !== 0 && Math.sign(effects[0]) !== Math.sign(effects[1]);
  });
}

function analyzeConfirmation(confirmation, selected, protocol) {
  const domains = protocol.candidate_grid.benchmark_slots.map(slot => slot.id);
  const selectedCells = [
    { id: selected.lower_cell_id, model: selected.model, effort: selected.lower_effort },
    { id: selected.higher_cell_id, model: selected.model, effort: selected.higher_effort },
  ];
  const drafts = selectedCells.map(cell => {
    const domainEffects = [];
    let n10 = 0;
    let n01 = 0;
    let matchedNullTotal = 0;
    let taskCount = 0;
    let zeroDomainCount = 0;
    const coverageGroups = [];
    for (const domain of domains) {
      const rows = confirmation.get(`${domain}|${cell.id}`);
      const counts = discordances(rows, 'matched', 'crossed');
      n10 += counts.n10;
      n01 += counts.n01;
      if (counts.total === 0) zeroDomainCount += 1;
      domainEffects.push(riskDifference(rows, 'matched', 'crossed'));
      matchedNullTotal += rows.reduce((sum, row) => sum + row.matched - row.null, 0);
      taskCount += rows.length;
      coverageGroups.push(rows.map(row => ({
        observed_difference: row.matched - row.crossed,
        true_difference: row.p_matched - row.p_crossed,
      })));
    }
    return {
      cell,
      domain_effects: domainEffects,
      pooled_effect: (n10 - n01) / taskCount,
      matched_vs_null_effect: matchedNullTotal / taskCount,
      n10,
      n01,
      p_value: exactMcNemarP(n10, n01),
      zero_domain_count: zeroDomainCount,
      coverage: stratifiedClusterNormalInterval(coverageGroups, {
        criticalValue: protocol.simulation_contract.simulation_interval_coverage.critical_value,
      }),
    };
  });
  const adjusted = holmAdjust(drafts.map(draft => ({ id: draft.cell.id, p_value: draft.p_value })));
  const adjustedById = new Map(adjusted.map(row => [row.id, row]));
  return drafts.map(draft => {
    const holm = adjustedById.get(draft.cell.id);
    const reversal = draft.domain_effects[0] !== 0 && draft.domain_effects[1] !== 0
      && Math.sign(draft.domain_effects[0]) !== Math.sign(draft.domain_effects[1]);
    const label = reversal ? 'two_domain_reversal'
      : holm.adjusted_p_value <= 0.05 && draft.pooled_effect > 0 && draft.domain_effects.every(value => value > 0)
        ? 'two_domain_consistent' : 'domain_heterogeneous_or_inconclusive';
    return { ...draft, adjusted_p_value: holm.adjusted_p_value, label };
  });
}

function plannedCounts(design) {
  return {
    recipient_execution_count: (2 * 3 * 12 * design.screen_tasks_per_domain)
      + (2 * 3 * 2 * design.confirm_tasks_per_domain),
    donor_artifact_count: 2 * (design.screen_tasks_per_domain + design.confirm_tasks_per_domain),
  };
}

function simulateReplicate(rng, protocol, design, scenario, replicate) {
  const screen = simulatePhase(rng, protocol, scenario, design.screen_tasks_per_domain);
  const selected = selectAdjacentPair(screen, protocol);
  const reversalDetected = detectScreenReversal(screen, protocol, scenario);
  let cellResults = [];
  if (selected) {
    const selectedCells = [
      { id: selected.lower_cell_id, model: selected.model, effort: selected.lower_effort },
      { id: selected.higher_cell_id, model: selected.model, effort: selected.higher_effort },
    ];
    const confirmation = simulatePhase(rng, protocol, scenario, design.confirm_tasks_per_domain, selectedCells);
    cellResults = analyzeConfirmation(confirmation, selected, protocol);
  }
  const confirmation = cellResults.some(cell => cell.label === 'two_domain_consistent');
  const correctSelection = scenario.true_adjacent_pair_id === null ? null : selected?.id === scenario.true_adjacent_pair_id;
  const recipientWindowConfirmation = scenario.id === 'recipient_window'
    ? correctSelection === true && confirmation : null;
  const falseConsistency = ['global_null', 'placebo_context', 'domain_reversal'].includes(scenario.id)
    ? confirmation : null;
  const crossedHarm = scenario.id === 'crossed_harm'
    ? cellResults.some(cell => cell.label === 'two_domain_consistent' && cell.matched_vs_null_effect <= 0) : null;
  const coverageValues = cellResults.map(cell => cell.coverage.covered ? 1 : 0);
  const zeroDomains = cellResults.reduce((sum, cell) => sum + cell.zero_domain_count, 0);
  const counts = plannedCounts(design);
  return {
    schema_version: 1,
    kind: 'artifact-transfer-design-simulation-replicate-v1',
    protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    design_id: design.id,
    scenario_id: scenario.id,
    replicate,
    selected_adjacent_pair_id: selected?.id ?? null,
    selection: selected !== null,
    correct_adjacent_pair_selection: correctSelection,
    confirmation,
    recipient_window_confirmation: recipientWindowConfirmation,
    false_two_domain_consistency: falseConsistency,
    domain_reversal_detection: scenario.id === 'domain_reversal' ? reversalDetected : null,
    crossed_harm_label: crossedHarm,
    primary_interval_coverage: coverageValues.length ? mean(coverageValues) : null,
    zero_discordance_rate: cellResults.length ? zeroDomains / (cellResults.length * 2) : null,
    ...counts,
  };
}

function proportionSummary(records, key) {
  const values = records.map(record => record[key]).filter(value => value !== null);
  if (values.length === 0) return { estimate: null, denominator: 0, monte_carlo_standard_error: null };
  const estimate = mean(values.map(value => value === true ? 1 : value === false ? 0 : value));
  return {
    estimate,
    denominator: values.length,
    monte_carlo_standard_error: Math.sqrt(Math.max(0, estimate * (1 - estimate)) / values.length),
  };
}

function aggregateScenario(design, scenario, records) {
  const counts = plannedCounts(design);
  return {
    design_id: design.id,
    scenario_id: scenario.id,
    replicate_count: records.length,
    selection_rate: proportionSummary(records, 'selection'),
    correct_adjacent_pair_selection_rate: proportionSummary(records, 'correct_adjacent_pair_selection'),
    confirmation_rate: proportionSummary(records, 'confirmation'),
    recipient_window_confirmation_rate: proportionSummary(records, 'recipient_window_confirmation'),
    false_two_domain_consistency_rate: proportionSummary(records, 'false_two_domain_consistency'),
    domain_reversal_detection_rate: proportionSummary(records, 'domain_reversal_detection'),
    crossed_harm_label_rate: proportionSummary(records, 'crossed_harm_label'),
    primary_interval_coverage: proportionSummary(records, 'primary_interval_coverage'),
    zero_discordance_rate: proportionSummary(records, 'zero_discordance_rate'),
    ...counts,
  };
}

function scenarioById(rows, id) {
  const row = rows.find(candidate => candidate.scenario_id === id);
  if (!row) throw new Error(`simulation scenario missing: ${id}`);
  return row;
}

function gateDesign(rows, gates) {
  const coverageScenarios = ['weak_consistent', 'broad_consistent', 'recipient_window', 'crossed_harm'];
  const coverageValues = coverageScenarios
    .map(id => scenarioById(rows, id).primary_interval_coverage.estimate);
  const coverage = coverageValues.every(Number.isFinite) ? Math.min(...coverageValues) : null;
  const checks = {
    global_null_maximum_confirmation_rate:
      scenarioById(rows, 'global_null').false_two_domain_consistency_rate.estimate
        <= gates.global_null_maximum_confirmation_rate,
    placebo_context_maximum_confirmation_rate:
      scenarioById(rows, 'placebo_context').false_two_domain_consistency_rate.estimate
        <= gates.placebo_context_maximum_confirmation_rate,
    domain_reversal_maximum_false_consistency_rate:
      scenarioById(rows, 'domain_reversal').false_two_domain_consistency_rate.estimate
        <= gates.domain_reversal_maximum_false_consistency_rate,
    recipient_window_minimum_correct_selection_rate:
      scenarioById(rows, 'recipient_window').correct_adjacent_pair_selection_rate.estimate
        >= gates.recipient_window_minimum_correct_selection_rate,
    recipient_window_minimum_confirmation_rate:
      scenarioById(rows, 'recipient_window').recipient_window_confirmation_rate.estimate
        >= gates.recipient_window_minimum_confirmation_rate,
    broad_consistent_minimum_confirmation_rate:
      scenarioById(rows, 'broad_consistent').confirmation_rate.estimate
        >= gates.broad_consistent_minimum_confirmation_rate,
    minimum_primary_interval_coverage:
      Number.isFinite(coverage) && coverage >= gates.minimum_primary_interval_coverage,
    crossed_harm_minimum_correct_label_rate:
      scenarioById(rows, 'crossed_harm').crossed_harm_label_rate.estimate
        >= gates.crossed_harm_minimum_correct_label_rate,
  };
  return { checks, passes_all_gates: Object.values(checks).every(Boolean), minimum_coverage: coverage };
}

export function runArtifactTransferSimulation(protocol, { replicates = null } = {}) {
  if (sha256(canonical(protocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) throw new Error('simulation protocol drift');
  const contract = protocol.simulation_contract;
  const count = replicates ?? contract.replicates_per_design_scenario;
  if (!Number.isInteger(count) || count < 1) throw new RangeError('simulation replicates must be positive');
  const raw = [];
  const scenarioRows = [];
  const designRows = [];
  for (const design of contract.candidate_designs) {
    const rowsForDesign = [];
    for (const scenario of contract.scenarios) {
      const rng = createXoshiro128StarStar(deriveSeed(contract.seed, design.id, scenario.id));
      const records = [];
      for (let replicate = 1; replicate <= count; replicate += 1) {
        const record = simulateReplicate(rng, protocol, design, scenario, replicate);
        records.push(record);
        raw.push(record);
      }
      const aggregate = aggregateScenario(design, scenario, records);
      rowsForDesign.push(aggregate);
      scenarioRows.push(aggregate);
    }
    const gate = gateDesign(rowsForDesign, contract.adequacy_gates);
    designRows.push({
      ...design,
      ...plannedCounts(design),
      minimum_primary_interval_coverage: gate.minimum_coverage,
      gate_checks: gate.checks,
      adequate_for_frozen_scenarios: gate.passes_all_gates,
    });
  }
  const passing = designRows.filter(row => row.adequate_for_frozen_scenarios)
    .sort((left, right) => left.recipient_execution_count - right.recipient_execution_count
      || left.donor_artifact_count - right.donor_artifact_count || left.id.localeCompare(right.id));
  const recommendation = {
    schema_version: 1,
    kind: 'artifact-transfer-design-recommendation-v1',
    protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    status: passing.length ? 'candidate_selected' : 'no_candidate_meets_frozen_gates',
    selected_design_id: passing[0]?.id ?? null,
    selection_basis: contract.selection_rule,
    live_execution_authorized: false,
    owner_approval_required: true,
    recommendation_hash: '',
  };
  recommendation.recommendation_hash = hashObject(recommendation, ['recommendation_hash']);
  const places = contract.rounding_decimal_places;
  const summary = roundObject({
    schema_version: 1,
    kind: 'artifact-transfer-design-simulation-summary-v1',
    protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
    protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
    seed: contract.seed,
    rng: contract.rng,
    replicate_count_per_design_scenario: count,
    scenario_rows: scenarioRows,
    design_rows: designRows,
    synthetic_offsets_are_capability_evidence: false,
    empirical_artifact_evidence: false,
    summary_hash: '',
  }, places);
  summary.summary_hash = hashObject(summary, ['summary_hash']);
  return {
    raw: raw.map(record => roundObject(record, places)),
    summary,
    recommendation,
  };
}
