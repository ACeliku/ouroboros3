const MODES = ['baseline', 'candidate'];
const EARLY_STOP_FAILURE = 'paired execution stopped after infrastructure failure';
const EXPECTED_EARLY_STOP_RECEIPT_ERRORS = new Set([
  'lifecycle is incomplete or interrupted',
  'runtime did not finish with a clean stop',
  'runtime exit code is not successful',
  'result is empty',
  'usage is incomplete',
  'usage does not prove a completed provider response',
]);

export function planBranchAudit(report) {
  const errors = [];
  const order = report?.order;
  if (!Array.isArray(order) || order.length !== 2 || [...order].sort().join(',') !== MODES.join(',')) {
    errors.push('report branch order is invalid');
  }
  const earlyStop = report?.comparison?.disposition === 'INCONCLUSIVE'
    && report.comparison.failures?.includes(EARLY_STOP_FAILURE);
  const requiredModes = earlyStop && order?.length === 2 ? [order[0]] : MODES;
  const required = [...requiredModes].sort().join(',');
  for (const field of ['branch_metrics', 'branch_receipt_hashes', 'branch_evaluation_hashes']) {
    const observed = Object.keys(report?.[field] || {}).sort().join(',');
    if (observed !== required) errors.push(`${field} does not match the executed branch set`);
  }
  if (earlyStop && requiredModes.length !== 1) errors.push('early-stop report does not identify exactly one executed branch');
  return {
    earlyStop,
    failedMode: earlyStop ? requiredModes[0] : null,
    requiredModes,
    errors,
  };
}

export function deriveInfrastructureFailure(rawRows, receipt) {
  for (const row of rawRows || []) {
    const frame = row?.direction === 'in' ? row.frame : null;
    if (frame?.type !== 'response' || frame.command !== 'get_state' || frame.success !== true) continue;
    const tools = (frame.data?.dumpTools || []).map(tool => tool?.name).filter(Boolean).sort();
    if (tools.length) return `ambient OMP tools are present before controller registration: ${tools.join(', ')}`;
  }
  if (receipt?.lifecycle?.runtime_error) return `OMP runtime error: ${receipt.lifecycle.runtime_error}`;
  if (receipt?.lifecycle?.interrupted) return 'runtime receipt was interrupted before admissible completion';
  return null;
}

export function auditEarlyStopEvaluation({ evaluation, receiptCheck, rawRows, receipt }) {
  const errors = [];
  if (receiptCheck?.ok) errors.push('early-stop branch has an admissible receipt');
  for (const error of receiptCheck?.errors || []) {
    if (!EXPECTED_EARLY_STOP_RECEIPT_ERRORS.has(error)) errors.push(`receipt ${error}`);
  }
  if (evaluation?.failure_class !== 'infrastructure') errors.push('early-stop evaluation is not infrastructure failure');
  if (evaluation?.accepted !== false || evaluation?.verifier_executed !== false) errors.push('early-stop evaluation was admitted or verified');
  const derived = deriveInfrastructureFailure(rawRows, receipt);
  if (!derived) errors.push('early-stop infrastructure cause cannot be independently derived');
  else if (!evaluation?.errors?.includes(derived)) errors.push('early-stop evaluation does not match the independently derived cause');
  return errors;
}
