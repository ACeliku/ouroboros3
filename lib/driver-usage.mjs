import { canonical, sha256 } from './canonical.mjs';
import { safeRelativePath } from './context-authority.mjs';
import { verifyExecutionReceipt } from './execution-receipt.mjs';
import { usageFromRawFrames } from './execution-runtime.mjs';

const stages = new Map([
  ['direct', new Set(['task_execution'])],
  ['delegated', new Set(['routing_context_contract', 'verification_integration'])],
]);

function validateAttribution(pairedBranch, stage) {
  if (!stages.has(pairedBranch)) throw new Error(`invalid Driver paired branch: ${pairedBranch}`);
  if (!stages.get(pairedBranch).has(stage)) throw new Error(`invalid Driver stage for ${pairedBranch}: ${stage}`);
}

function rawRows(rawEventBytes) {
  const text = Buffer.from(rawEventBytes).toString('utf8').trimEnd();
  if (!text) return [];
  return text.split('\n').filter(Boolean).map((line, index) => {
    try { return JSON.parse(line); }
    catch { throw new Error(`raw Driver event ${index + 1} is not valid JSON`); }
  });
}

export function buildDriverExecutionRecord({
  executionId, pairedBranch, stage, usageEventId, receipt,
  receiptArtifactRef, rawEventsArtifactRef, taskHash, snapshotHash,
  pairedContractHash, evaluatorKind, evaluatorVersion,
}) {
  validateAttribution(pairedBranch, stage);
  if (!executionId || !usageEventId) throw new Error('Driver execution and usage event IDs are required');
  for (const [name, value] of Object.entries({ taskHash, snapshotHash, pairedContractHash })) {
    if (!/^[a-f0-9]{64}$/.test(value || '')) throw new Error(`Driver ${name} binding must be a SHA-256 hash`);
  }
  if (!evaluatorKind || !evaluatorVersion) throw new Error('Driver evaluator binding is required');
  return {
    schema_version: 1,
    kind: 'paired-driver-execution-v1',
    execution_id: executionId,
    paired_branch: pairedBranch,
    stage,
    usage_event_id: usageEventId,
    receipt_artifact_ref: safeRelativePath(receiptArtifactRef),
    raw_events_artifact_ref: safeRelativePath(rawEventsArtifactRef),
    bindings: {
      task_hash: taskHash,
      snapshot_hash: snapshotHash,
      paired_contract_hash: pairedContractHash,
      evaluator_kind: evaluatorKind,
      evaluator_version: evaluatorVersion,
    },
    execution_contract_hash: receipt.contract_hash,
    receipt_hash: receipt.receipt_hash,
    raw_events_hash: receipt.raw_events.sha256,
    route: structuredClone(receipt.route),
    result_hash: receipt.result.hash,
    lifecycle: structuredClone(receipt.lifecycle),
    usage: structuredClone(receipt.usage),
  };
}

export function verifyDriverExecutionRecord({ record, receipt, rawEventBytes, expectedReceipt, usageEvent }) {
  const errors = [];
  try { validateAttribution(record?.paired_branch, record?.stage); }
  catch (error) { errors.push(error.message); }

  const receiptCheck = verifyExecutionReceipt(receipt, expectedReceipt);
  errors.push(...receiptCheck.errors.map(error => `Driver receipt ${error}`));
  let rebuilt = null;
  try {
    rebuilt = buildDriverExecutionRecord({
      executionId: record.execution_id,
      pairedBranch: record.paired_branch,
      stage: record.stage,
      usageEventId: record.usage_event_id,
      receipt,
      receiptArtifactRef: record.receipt_artifact_ref,
      rawEventsArtifactRef: record.raw_events_artifact_ref,
      taskHash: record.bindings?.task_hash,
      snapshotHash: record.bindings?.snapshot_hash,
      pairedContractHash: record.bindings?.paired_contract_hash,
      evaluatorKind: record.bindings?.evaluator_kind,
      evaluatorVersion: record.bindings?.evaluator_version,
    });
    if (canonical(record) !== canonical(rebuilt)) errors.push('Driver execution record differs from receipt');
  } catch (error) {
    errors.push(`Driver execution record cannot be rebuilt: ${error.message}`);
  }

  const bytes = Buffer.from(rawEventBytes);
  if (sha256(bytes) !== receipt?.raw_events?.sha256 || record?.raw_events_hash !== receipt?.raw_events?.sha256) {
    errors.push('raw event hash mismatch');
  }
  let rows = [];
  try {
    rows = rawRows(bytes);
    if (rows.length !== receipt?.raw_events?.count) errors.push('raw event count mismatch');
    const normalized = usageFromRawFrames(rows);
    if (canonical(normalized) !== canonical(receipt?.usage)) errors.push('normalized usage differs from receipt');
  } catch (error) {
    errors.push(error.message);
  }

  if (usageEvent?.event_id !== record?.usage_event_id || usageEvent?.event_kind !== 'model_usage_recorded'
    || usageEvent?.payload?.mode !== 'driver') errors.push('Driver usage event mismatch');
  if (usageEvent?.payload?.paired_branch !== record?.paired_branch) errors.push('usage event branch mismatch');
  if (usageEvent?.payload?.stage !== record?.stage) errors.push('usage event stage mismatch');
  if (usageEvent?.payload?.receipt_hash !== receipt?.receipt_hash) errors.push('usage event receipt mismatch');

  return { errors: [...new Set(errors)], receipt_admitted: receiptCheck.ok, normalized_event_count: rows.length, rebuilt };
}
