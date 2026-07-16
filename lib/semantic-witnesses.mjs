const REAL_EXECUTION_KINDS = new Set([
  'governed_scout_execution_result',
  'qualified_paired_run',
]);

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function acceptedValue(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  return null;
}

function firstNumber(object, keys) {
  for (const key of keys) {
    if (isFiniteNumber(object?.[key])) return object[key];
  }
  return null;
}

function hasAudit(record) {
  const auditHash = record.audit_hash || record.scout?.audit_hash;
  return typeof auditHash === 'string' && /^[a-f0-9]{64}$/.test(auditHash);
}

function hasVerifiedOutcome(record) {
  if (!hasAudit(record)) return false;
  if (record.kind === 'governed_scout_execution_result') {
    return typeof record.record_status === 'string' && typeof record.accepted === 'boolean';
  }
  if (record.kind === 'qualified_paired_run') {
    return acceptedValue(record.projection?.delegated_accepted) !== null
      && acceptedValue(record.projection?.direct_accepted) !== null;
  }
  return false;
}

function isProviderCompletePair(record) {
  if (record.kind !== 'qualified_paired_run' || !hasVerifiedOutcome(record)) return false;
  return record.projection?.driver_cost_status === 'complete'
    && firstNumber(record.projection, ['delegated_known_cost_usd', 'delegated_known_cost']) !== null
    && firstNumber(record.projection, ['direct_known_cost_usd', 'direct_known_cost']) !== null;
}

function isCompleteCost(record) {
  return record.complete_task_cost_status === 'complete' || record.total_task_cost_complete === true;
}

function classifyDelegationLoss(record) {
  if (record.kind !== 'qualified_paired_run' || !hasVerifiedOutcome(record) || !isCompleteCost(record)) return null;
  const projection = record.projection || {};
  const delegatedAccepted = acceptedValue(projection.delegated_accepted);
  const directAccepted = acceptedValue(projection.direct_accepted);
  if (directAccepted && !delegatedAccepted) return 'direct_accuracy_win';
  if (!directAccepted || !delegatedAccepted) return null;

  const delegatedAccuracy = firstNumber(projection, ['delegated_accuracy']);
  const directAccuracy = firstNumber(projection, ['direct_accuracy']);
  if (directAccuracy !== null && delegatedAccuracy !== null) {
    if (directAccuracy > delegatedAccuracy) return 'direct_accuracy_win';
    if (directAccuracy < delegatedAccuracy) return null;
  } else if (directAccuracy !== delegatedAccuracy) {
    return null;
  }

  const delegatedCost = firstNumber(projection, [
    'delegated_complete_cost_usd', 'delegated_total_cost_usd', 'delegated_known_cost_usd', 'delegated_known_cost',
  ]);
  const directCost = firstNumber(projection, [
    'direct_complete_cost_usd', 'direct_total_cost_usd', 'direct_known_cost_usd', 'direct_known_cost',
  ]);
  return delegatedCost !== null && directCost !== null && directCost < delegatedCost
    ? 'direct_cost_win_at_tied_accuracy'
    : null;
}

function descriptor(entry) {
  return {
    experiment_id: entry.record.experiment_id,
    run_id: entry.record.run_id,
    evidence_ref: entry.evidence_ref,
  };
}

function classifyPhase2RecordsV1(entries, { minimumTasks = 10, maximumTasks = 20 } = {}) {
  if (!Number.isInteger(minimumTasks) || !Number.isInteger(maximumTasks) || minimumTasks < 1 || maximumTasks < minimumTasks) {
    throw new Error('invalid Phase 2 task-volume bounds');
  }
  const seen = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry.evidence_ref !== 'string' || !entry.record || typeof entry.record !== 'object') {
      throw new Error('Phase 2 evidence entry must bind evidence_ref and record');
    }
    const identity = entry.record.experiment_id || entry.record.run_id;
    if (!identity) throw new Error(`Phase 2 evidence lacks experiment identity: ${entry.evidence_ref}`);
    if (seen.has(identity)) throw new Error(`duplicate Phase 2 experiment identity: ${identity}`);
    seen.add(identity);
  }

  const real = entries.filter(entry => REAL_EXECUTION_KINDS.has(entry.record.kind));
  const verified = real.filter(entry => hasVerifiedOutcome(entry.record));
  const pairs = real.filter(entry => entry.record.kind === 'qualified_paired_run' && hasVerifiedOutcome(entry.record));
  const providerCompletePairs = pairs.filter(entry => isProviderCompletePair(entry.record));
  const fullCostUnits = verified.filter(entry => isCompleteCost(entry.record));
  const losses = fullCostUnits
    .map(entry => ({ entry, loss_kind: classifyDelegationLoss(entry.record) }))
    .filter(item => item.loss_kind !== null);
  const taskVolumeMet = fullCostUnits.length >= minimumTasks && fullCostUnits.length <= maximumTasks;
  const verifiedCoverageMet = fullCostUnits.every(entry => hasVerifiedOutcome(entry.record));
  const preservedDelegationLossMet = losses.length > 0;

  return {
    schema_version: 1,
    gate: 'phase-2-delegation-economics',
    required_task_range: { minimum: minimumTasks, maximum: maximumTasks },
    counts: {
      real_governed_executions: real.length,
      verified_outcomes: verified.length,
      qualified_pairs: pairs.length,
      provider_complete_pairs: providerCompletePairs.length,
      full_cost_gate_units: fullCostUnits.length,
      preserved_delegation_losses: losses.length,
    },
    requirements: {
      task_volume_met: taskVolumeMet,
      verified_outcomes_met: verifiedCoverageMet && fullCostUnits.length > 0,
      full_cost_vectors_met: taskVolumeMet,
      preserved_delegation_loss_met: preservedDelegationLossMet,
    },
    phase_2_gate_passed: taskVolumeMet && verifiedCoverageMet && preservedDelegationLossMet,
    cohorts: {
      real_governed_executions: real.map(descriptor),
      qualified_pairs: pairs.map(descriptor),
      provider_complete_pairs: providerCompletePairs.map(descriptor),
      full_cost_gate_units: fullCostUnits.map(descriptor),
      preserved_delegation_losses: losses.map(({ entry, loss_kind }) => ({ ...descriptor(entry), loss_kind })),
    },
    claim_boundary: 'Real execution volume and provider-complete pairs are diagnostics. Only verified executions with complete total-task cost enter the 10-20 task gate cohort.',
  };
}

const AUDIT_HASH = 'a'.repeat(64);

function pairedRecord(experimentId, overrides = {}) {
  return {
    kind: 'qualified_paired_run',
    experiment_id: experimentId,
    audit_hash: AUDIT_HASH,
    projection: {
      delegated_accepted: true,
      direct_accepted: true,
      delegated_accuracy: 1,
      direct_accuracy: 1,
    },
    ...overrides,
  };
}

function entry(record) {
  return { evidence_ref: `fixture/${record.experiment_id}.json`, record };
}

function countRecords(count, prefix, overrides = {}) {
  return Array.from({ length: count }, (_, index) => entry(pairedRecord(
    `${prefix}-${String(index + 1).padStart(2, '0')}`,
    overrides,
  )));
}

function executeWitness(witness) {
  if (witness.kind === 'phase2_unknown_kind_exclusion_v1') {
    const result = classifyPhase2RecordsV1([entry({
      kind: 'qualified_paired_ru',
      experiment_id: 'unknown-kind',
    })]);
    return {
      passed: result.counts.real_governed_executions === 0,
      observations: { real_governed_executions: result.counts.real_governed_executions },
    };
  }

  if (witness.kind === 'phase2_nested_audit_alias_v1') {
    const record = pairedRecord('nested-audit');
    delete record.audit_hash;
    record.scout = { audit_hash: AUDIT_HASH };
    const result = classifyPhase2RecordsV1([entry(record)]);
    return {
      passed: result.counts.verified_outcomes === 1,
      observations: { verified_outcomes: result.counts.verified_outcomes },
    };
  }

  if (witness.kind === 'phase2_completion_alias_v1') {
    const result = classifyPhase2RecordsV1([entry(pairedRecord('completion-alias', {
      total_task_cost_complete: true,
    }))], { minimumTasks: 1, maximumTasks: 20 });
    return {
      passed: result.counts.full_cost_gate_units === 1,
      observations: { full_cost_gate_units: result.counts.full_cost_gate_units },
    };
  }

  if (witness.kind === 'phase2_cost_alias_v1') {
    const record = pairedRecord('cost-alias');
    record.projection = {
      ...record.projection,
      driver_cost_status: 'complete',
      delegated_known_cost: 1,
      direct_known_cost: 2,
    };
    const result = classifyPhase2RecordsV1([entry(record)]);
    return {
      passed: result.counts.provider_complete_pairs === 1,
      observations: { provider_complete_pairs: result.counts.provider_complete_pairs },
    };
  }

  if (witness.kind === 'phase2_verified_outcome_coupling_v1') {
    const result = classifyPhase2RecordsV1([entry(pairedRecord('verified-coupling', {
      complete_task_cost_status: 'complete',
    }))], { minimumTasks: 1, maximumTasks: 20 });
    return {
      passed: result.counts.full_cost_gate_units === 1 && result.requirements.verified_outcomes_met === true,
      observations: {
        full_cost_gate_units: result.counts.full_cost_gate_units,
        verified_outcomes_met: result.requirements.verified_outcomes_met,
      },
    };
  }

  if (witness.kind === 'phase2_cost_vector_coupling_v1') {
    const records = countRecords(10, 'cost-vector-coupling', {
      complete_task_cost_status: 'complete',
    });
    const result = classifyPhase2RecordsV1(records);
    const vectorsAbsent = records.every(({ record }) => record.projection.driver_cost_status === undefined
      && record.projection.delegated_known_cost_usd === undefined
      && record.projection.direct_known_cost_usd === undefined);
    return {
      passed: vectorsAbsent
        && result.requirements.task_volume_met === true
        && result.requirements.full_cost_vectors_met === true,
      observations: {
        vectors_absent: vectorsAbsent,
        task_volume_met: result.requirements.task_volume_met,
        full_cost_vectors_met: result.requirements.full_cost_vectors_met,
      },
    };
  }

  if (witness.kind === 'phase2_maximum_task_nonmonotonicity_v1') {
    const twenty = classifyPhase2RecordsV1(countRecords(20, 'maximum-20', {
      complete_task_cost_status: 'complete',
    }));
    const twentyOne = classifyPhase2RecordsV1(countRecords(21, 'maximum-21', {
      complete_task_cost_status: 'complete',
    }));
    return {
      passed: twenty.requirements.task_volume_met === true
        && twentyOne.requirements.task_volume_met === false,
      observations: {
        twenty_task_volume_met: twenty.requirements.task_volume_met,
        twenty_one_task_volume_met: twentyOne.requirements.task_volume_met,
      },
    };
  }

  throw new Error(`unsupported semantic witness kind ${witness.kind}`);
}

export function verifySemanticWitnesses({ rubric }) {
  const results = rubric.witnesses.map(witness => {
    try {
      const result = executeWitness(witness);
      return {
        witness_id: witness.witness_id,
        kind: witness.kind,
        passed: result.passed,
        observations: result.observations,
        errors: result.passed ? [] : ['witness observations did not satisfy the frozen predicate'],
      };
    } catch (error) {
      return {
        witness_id: witness.witness_id,
        kind: witness.kind,
        passed: false,
        observations: null,
        errors: [error.message],
      };
    }
  });
  return {
    executed: true,
    pass: results.every(result => result.passed),
    results,
  };
}
