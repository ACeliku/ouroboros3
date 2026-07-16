import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { evaluateRepoScoutCompletion } from './repo-scout-runner.mjs';
import { createRepoExcerpt, excerptText } from './repo-scout-verifier.mjs';

export async function evaluateDirectPlan({ directPlan, task, snapshotRoot, template, semanticRubric = null, outputBudgetChars, delegationId }) {
  if (directPlan.task_id !== task.task_id) throw new Error('direct plan task id mismatch');
  const references = new Map();
  const evidenceIds = [];
  const toolCalls = [];
  for (const evidence of directPlan.evidence || []) {
    if (!task.snapshot_paths.includes(evidence.path)) throw new Error(`direct evidence path outside task snapshot: ${evidence.path}`);
    if (references.has(evidence.key)) throw new Error(`duplicate direct evidence key: ${evidence.key}`);
    const handle = await createRepoExcerpt(snapshotRoot, evidence.path, evidence.line_start, evidence.line_end);
    const evidenceId = `E-${sha256(canonical(handle)).slice(0, 16)}`;
    references.set(evidence.key, evidenceId);
    evidenceIds.push(evidenceId);
    const source = await readFile(path.join(snapshotRoot, evidence.path), 'utf8');
    toolCalls.push({
      name: 'repo_excerpt', status: 'completed',
      result: { content: [{ text: JSON.stringify({ evidence_id: evidenceId, handle, excerpt: excerptText(source, evidence.line_start, evidence.line_end) }) }] },
    });
  }
  const output = {
    ...directPlan.result,
    findings: directPlan.result.findings.map(finding => ({
      ...finding,
      evidence: finding.evidence.map(key => {
        if (!references.has(key)) throw new Error(`direct result references unknown evidence key: ${key}`);
        return references.get(key);
      }),
    })),
  };
  const evaluation = await evaluateRepoScoutCompletion({
    text: JSON.stringify(output), snapshotRoot, template, task, semanticRubric, delegationId, toolCalls, outputBudgetChars,
  });
  return {
    direct_plan_hash: sha256(canonical(directPlan)),
    evidence_ids: evidenceIds,
    tool_calls: toolCalls,
    output,
    evaluation,
  };
}

export function buildObservedDirectComparator({
  runId, task, evaluation, receipt, repositoryCommit, taskHash, snapshotHash, contractHash,
  evaluationEventId, usageEventId, pairedBranch, driverExecutions, driverReviewEvaluation,
}) {
  return {
    comparator_id: `${runId}-direct`,
    paired_branch: pairedBranch,
    task_id: task.task_atom_id,
    task_hash: taskHash,
    repository_commit: repositoryCommit,
    snapshot_hash: snapshotHash,
    contract_hash: contractHash,
    evaluator_kind: evaluation.kind,
    evaluator_version: evaluation.evaluator_version,
    delegation_id: evaluation.delegation_id,
    evaluation_hash: evaluation.evaluation_hash,
    evaluation_event_id: evaluationEventId,
    usage_event_id: usageEventId,
    direct_result_source: 'governed-driver-receipt-v1',
    direct_receipt_hash: receipt.receipt_hash,
    evaluation: {
      contract_complete: evaluation.contract_complete,
      schema_valid: evaluation.schema_valid,
      verifier_passed: evaluation.verifier_passed,
      repair_required: evaluation.repair_required,
      accepted: evaluation.accepted,
      accuracy_score: evaluation.accuracy_score ?? (evaluation.accepted ? 1 : 0),
    },
    usage: {
      input_tokens: null, cached_input_tokens: null, output_tokens: null, reasoning_tokens: null,
      monetary_estimate: null, currency: null, human_seconds: null,
    },
    driver_executions: structuredClone(driverExecutions),
    driver_review: {
      evaluation_hash: driverReviewEvaluation.evaluation_hash,
      verifier_passed: driverReviewEvaluation.verifier_passed,
      accepted: driverReviewEvaluation.accepted,
    },
  };
}

export async function verifyObservedDirectComparator({
  comparator, receipt, task, snapshotRoot, template, outputBudgetChars, repositoryCommit,
  taskHash, snapshotHash, evaluationEvent, usageEvent, semanticRubric = null,
}) {
  const errors = [];
  const evaluation = await evaluateRepoScoutCompletion({
    text: receipt.result.text,
    snapshotRoot,
    template,
    task, semanticRubric,
    delegationId: comparator.delegation_id,
    toolCalls: receipt.tool_calls,
    outputBudgetChars,
  });
  if (evaluationEvent?.payload?.controller_metrics) {
    evaluation.controller_metrics = structuredClone(evaluationEvent.payload.controller_metrics);
    evaluation.evaluation_hash = hashObject(evaluation, ['evaluation_hash']);
  }
  if (comparator.direct_result_source !== 'governed-driver-receipt-v1' || comparator.direct_receipt_hash !== receipt.receipt_hash) errors.push('direct Driver receipt binding mismatch');
  if (comparator.repository_commit !== repositoryCommit) errors.push('direct repository commit mismatch');
  if (comparator.task_id !== task.task_atom_id || comparator.task_hash !== taskHash) errors.push('direct task binding mismatch');
  if (comparator.snapshot_hash !== snapshotHash) errors.push('direct snapshot binding mismatch');
  if (comparator.contract_hash !== template.contract_hash || receipt.contract_hash !== template.contract_hash) errors.push('direct contract binding mismatch');
  if (comparator.evaluator_kind !== evaluation.kind || comparator.evaluator_version !== evaluation.evaluator_version) errors.push('direct evaluator binding mismatch');
  if (comparator.evaluation_hash !== evaluation.evaluation_hash) errors.push('direct evaluation hash mismatch');
  const expectedEvaluation = {
    contract_complete: evaluation.contract_complete,
    schema_valid: evaluation.schema_valid,
    verifier_passed: evaluation.verifier_passed,
    repair_required: evaluation.repair_required,
    accepted: evaluation.accepted,
    accuracy_score: evaluation.accuracy_score ?? (evaluation.accepted ? 1 : 0),
  };
  if (canonical(comparator.evaluation) !== canonical(expectedEvaluation)) errors.push('direct evaluation summary mismatch');
  if (evaluationEvent?.event_id !== comparator.evaluation_event_id || evaluationEvent?.event_kind !== 'evaluation_recorded'
    || evaluationEvent?.payload?.mode !== 'direct' || evaluationEvent?.payload?.evaluation_hash !== evaluation.evaluation_hash
    || evaluationEvent?.payload?.accepted !== evaluation.accepted || evaluationEvent?.payload?.verifier_passed !== evaluation.verifier_passed) errors.push('direct evaluation event mismatch');
  if (usageEvent?.event_id !== comparator.usage_event_id || usageEvent?.event_kind !== 'model_usage_recorded'
    || usageEvent?.payload?.mode !== 'driver' || usageEvent?.payload?.paired_branch !== 'direct'
    || usageEvent?.payload?.stage !== 'task_execution' || usageEvent?.payload?.receipt_hash !== receipt.receipt_hash) errors.push('direct usage event mismatch');
  return { errors, evaluation };
}

export function buildDirectComparator({
  runId, task, directPlan, evaluated, repositoryCommit, taskHash, snapshotHash, contractHash,
  evaluationEventId, usageEventId, pairedBranch, directPlanSource = null, driverExecutions = [],
}) {
  const evaluation = evaluated.evaluation;
  return {
    comparator_id: `${runId}-direct`,
    paired_branch: pairedBranch,
    task_id: task.task_atom_id,
    task_hash: taskHash,
    repository_commit: repositoryCommit,
    snapshot_hash: snapshotHash,
    contract_hash: contractHash,
    evaluator_kind: evaluation.kind,
    evaluator_version: evaluation.evaluator_version,
    delegation_id: evaluation.delegation_id,
    evaluation_hash: evaluation.evaluation_hash,
    evaluation_event_id: evaluationEventId,
    usage_event_id: usageEventId,
    direct_plan_hash: sha256(canonical(directPlan)),
    direct_plan_source: directPlanSource,
    evidence_ids: evaluated.evidence_ids,
    evaluation: {
      contract_complete: evaluation.contract_complete,
      schema_valid: evaluation.schema_valid,
      verifier_passed: evaluation.verifier_passed,
      repair_required: evaluation.repair_required,
      accepted: evaluation.accepted,
      accuracy_score: evaluation.accuracy_score ?? (evaluation.accepted ? 1 : 0),
    },
    usage: {
      input_tokens: null, cached_input_tokens: null, output_tokens: null, reasoning_tokens: null,
      monetary_estimate: null, currency: null, human_seconds: null,
    },
    driver_executions: structuredClone(driverExecutions),
  };
}

export async function verifyDirectComparator({
  directPlan, comparator, task, snapshotRoot, template, outputBudgetChars, repositoryCommit,
  taskHash, snapshotHash, evaluationEvent, usageEvent, semanticRubric = null,
}) {
  const errors = [];
  let evaluated = null;
  try {
    evaluated = await evaluateDirectPlan({
      directPlan, task, snapshotRoot, template, outputBudgetChars,
      delegationId: comparator.delegation_id, semanticRubric,
    });
  } catch (error) {
    errors.push(`direct plan reconstruction failed: ${error.message}`);
    return { errors, evaluated };
  }
  if (comparator.direct_plan_hash !== evaluated.direct_plan_hash) errors.push('direct plan hash mismatch');
  if (canonical(comparator.evidence_ids) !== canonical(evaluated.evidence_ids)) errors.push('direct evidence IDs mismatch');
  if (comparator.repository_commit !== repositoryCommit) errors.push('direct repository commit mismatch');
  if (comparator.task_id !== task.task_atom_id || comparator.task_hash !== taskHash) errors.push('direct task binding mismatch');
  if (comparator.snapshot_hash !== snapshotHash) errors.push('direct snapshot binding mismatch');
  if (comparator.contract_hash !== template.contract_hash) errors.push('direct contract binding mismatch');
  if (comparator.evaluator_kind !== evaluated.evaluation.kind || comparator.evaluator_version !== evaluated.evaluation.evaluator_version) errors.push('direct evaluator binding mismatch');
  if (comparator.evaluation_hash !== evaluated.evaluation.evaluation_hash) errors.push('direct evaluation hash mismatch');
  const expectedEvaluation = {
    contract_complete: evaluated.evaluation.contract_complete,
    schema_valid: evaluated.evaluation.schema_valid,
    verifier_passed: evaluated.evaluation.verifier_passed,
    repair_required: evaluated.evaluation.repair_required,
    accepted: evaluated.evaluation.accepted,
    accuracy_score: evaluated.evaluation.accuracy_score ?? (evaluated.evaluation.accepted ? 1 : 0),
  };
  if (canonical(comparator.evaluation) !== canonical(expectedEvaluation)) errors.push('direct evaluation summary mismatch');
  if (evaluationEvent?.event_id !== comparator.evaluation_event_id || evaluationEvent?.event_kind !== 'evaluation_recorded'
    || evaluationEvent?.payload?.mode !== 'direct' || evaluationEvent?.payload?.evaluation_hash !== evaluated.evaluation.evaluation_hash
    || evaluationEvent?.payload?.accepted !== evaluated.evaluation.accepted
    || evaluationEvent?.payload?.verifier_passed !== evaluated.evaluation.verifier_passed) errors.push('direct evaluation event mismatch');
  if (usageEvent?.event_id !== comparator.usage_event_id || usageEvent?.event_kind !== 'model_usage_recorded'
    || usageEvent?.payload?.mode !== 'direct' || usageEvent?.payload?.telemetry_status !== 'unknown') errors.push('direct usage event mismatch');
  return { errors, evaluated };
}
