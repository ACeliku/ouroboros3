import { canonical, sha256 } from './canonical.mjs';
import { buildAuditedCompleteCostVector, sumToolCallLatency } from './complete-cost-vector.mjs';

function receiptToolMeasurement(source) {
  return {
    receipt_hash: source.receipt.receipt_hash,
    tool_calls_hash: sha256(canonical(source.receipt.tool_calls)),
    tool_call_count: source.receipt.tool_calls.length,
  };
}

export function buildCompleteCostVectorFromRunAudit({
  report,
  task,
  auditHash,
  ledgerEvents,
  completeCostInput,
  scoutSource,
  driverSources = new Map(),
}) {
  const directSource = driverSources.get('direct:task_execution');
  const reviewSource = driverSources.get('delegated:verification_integration');
  const paired = report.direct_comparator?.driver_execution_count > 0;
  if (paired && (!directSource || !reviewSource)) throw new Error('paired Driver cost sources are incomplete');
  if (!paired && report.direct_comparator) throw new Error('complete-cost V1 does not admit a non-receipt direct comparator');
  const providerComponents = {
    delegated_worker_inference: {
      receipt: scoutSource.receipt,
      ref: scoutSource.receiptRef,
      artifact_sha256: sha256(scoutSource.receiptBytes),
      admitted: scoutSource.admitted,
    },
  };
  const controllerComponents = {
    delegated_controller_tools: {
      ref: `${scoutSource.receiptRef}#tool_calls`,
      latency_ms: sumToolCallLatency(scoutSource.receipt.tool_calls),
      measurement: receiptToolMeasurement(scoutSource),
    },
    delegated_verification: {
      ref: paired
        ? 'scout/evaluation.json+driver-executions/delegated-review/evaluation.json'
        : 'scout/evaluation.json',
      latency_ms: scoutSource.evaluation.controller_metrics.verification_latency_ms
        + (paired ? reviewSource.evaluation.controller_metrics.verification_latency_ms : 0),
      measurement: {
        evaluation_hashes: [
          scoutSource.evaluation.evaluation_hash,
          ...(paired ? [reviewSource.evaluation.evaluation_hash] : []),
        ],
        event_hashes: [
          scoutSource.evaluationEvent.event_hash,
          ...(paired ? [reviewSource.evaluation_event.event_hash] : []),
        ],
      },
    },
  };
  if (paired) {
    providerComponents.direct_driver_inference = {
      receipt: directSource.receipt,
      ref: directSource.record.receipt_artifact_ref,
      artifact_sha256: sha256(directSource.receipt_bytes),
      admitted: true,
    };
    providerComponents.delegated_driver_integration = {
      receipt: reviewSource.receipt,
      ref: reviewSource.record.receipt_artifact_ref,
      artifact_sha256: sha256(reviewSource.receipt_bytes),
      admitted: true,
    };
    controllerComponents.direct_controller_tools = {
      ref: `${directSource.record.receipt_artifact_ref}#tool_calls`,
      latency_ms: sumToolCallLatency(directSource.receipt.tool_calls),
      measurement: receiptToolMeasurement(directSource),
    };
    controllerComponents.direct_verification = {
      ref: 'driver-executions/direct/evaluation.json',
      latency_ms: directSource.evaluation.controller_metrics.verification_latency_ms,
      measurement: {
        evaluation_hash: directSource.evaluation.evaluation_hash,
        event_hash: directSource.evaluation_event.event_hash,
      },
    };
  }
  return buildAuditedCompleteCostVector({
    topology: paired ? 'paired' : 'single_delegated',
    runId: report.run_id,
    taskId: task.task_id,
    taskHash: report.task_hash,
    repositoryCommit: report.repository_commit,
    runAuditHash: auditHash,
    policy: completeCostInput.policy,
    boundary: {
      startEvent: ledgerEvents.find(event => event.event_kind === 'gate_opened'),
      endEvent: ledgerEvents.find(event => event.event_kind === 'run_finished'),
    },
    providerComponents,
    controllerComponents,
    humanInput: completeCostInput.humanInput,
  });
}
