import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { auditEarlyStopEvaluation, planBranchAudit } from '../lib/audit-policy.mjs';
import { listSandboxFiles } from '../lib/context-authority.mjs';
import { evaluateWorkerResult, parseStructuredResult } from '../lib/evaluator.mjs';
import { verifyLedger } from '../lib/event-ledger.mjs';
import { verifyExecutionReceipt } from '../lib/execution-receipt.mjs';
import { usageFromRawFrames } from '../lib/execution-runtime.mjs';
import { validateSchema } from '../lib/json-schema.mjs';
import { evaluateValidity, importFixture } from '../lib/relational-foundation.mjs';
import { compareBranches, replayCut, stateHashFromEvaluated, thresholdsFromPreregistration } from '../lib/replay.mjs';
import { baselineRetrievalComplete, compileContextFromReplayCut, measureStaleAtomExposure } from '../lib/slice-orchestrator.mjs';
import { verifyWorkerResult } from './verify-slice-contract.mjs';

const root = process.cwd();
const requested = process.argv[2];
if (!requested) throw new Error('usage: node scripts/audit-governed-run.mjs <run-directory>');
const runRoot = path.resolve(root, requested);
if (path.relative(path.join(root, 'runs'), runRoot).startsWith('..')) throw new Error('run directory must remain under runs/');
const errors = [];
let report = null;
try { report = JSON.parse(await readFile(path.join(runRoot, 'report.json'), 'utf8')); }
catch (error) { errors.push(`final report missing or invalid: ${error.message}`); }
const runId = report?.run_id || path.basename(runRoot);
let preregBytes;
try { preregBytes = await readFile(path.join(runRoot, 'preregistration.json')); }
catch (error) { throw new Error(`run preregistration is required: ${error.message}`); }
const prereg = JSON.parse(preregBytes.toString('utf8'));
const runtimePolicy = JSON.parse(await readFile(path.join(root, 'registry', 'runtime-policy.json'), 'utf8'));
const workerSchema = JSON.parse(await readFile(path.join(root, 'contracts', 'worker-result.schema.json'), 'utf8'));
const contextSchema = JSON.parse(await readFile(path.join(root, 'contracts', 'context-manifest.schema.json'), 'utf8'));
const canonicalFixture = path.join(root, 'fixtures', 'kp-000-closure-integrity');
const contractBytes = await readFile(path.join(canonicalFixture, 'task-contract.json'));
const contractHash = sha256(contractBytes);
const roleHash = sha256(await readFile(path.join(root, runtimePolicy.role_contract)));
const ledger = await verifyLedger(path.join(runRoot, 'events.jsonl'), path.join(runRoot, 'events.jsonl.head.json')).catch(error => { errors.push(`ledger: ${error.message}`); return null; });
if (report) {
  if (report.report_hash !== hashObject(report, ['report_hash'])) errors.push('report hash mismatch');
  if (ledger && (report.ledger.event_count !== ledger.count || report.ledger.tail_hash !== ledger.tail_hash || report.ledger.ledger_sha256 !== ledger.ledger_sha256)) errors.push('report ledger binding mismatch');
  if (report.repository_commit !== prereg.execution_commit && prereg.execution_commit) errors.push('report execution commit differs from preregistration');
  if (report.experiment_id !== prereg.experiment_id) errors.push('report experiment identity differs from preregistration');
  if (report.preregistration_hash && report.preregistration_hash !== sha256(preregBytes)) errors.push('report preregistration hash mismatch');
}

const auditedBranches = {};
const receiptClean = {};
let requestCount = 0;
const branchPlan = planBranchAudit(report);
errors.push(...branchPlan.errors);
for (const mode of branchPlan.requiredModes) {
  const branchRoot = path.join(runRoot, mode);
  const delegationId = `${runId}-${mode}-delegation`;
  const receiptFile = path.join(branchRoot, 'runtime', `${delegationId}.receipt.json`);
  const eventsFile = path.join(branchRoot, 'runtime', `${delegationId}.events.jsonl`);
  let receipt;
  try { receipt = JSON.parse(await readFile(receiptFile, 'utf8')); }
  catch { errors.push(`${mode}: branch receipt missing`); continue; }
  const rawBytes = await readFile(eventsFile);
  const rawRows = rawBytes.toString('utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  if (receipt.raw_events.sha256 !== sha256(rawBytes)) errors.push(`${mode}: raw event hash mismatch`);
  if (receipt.raw_events.count !== rawRows.length) errors.push(`${mode}: raw event count mismatch`);
  const normalizedUsage = usageFromRawFrames(rawRows);
  requestCount += normalizedUsage.raw_event_count || 0;
  if (canonical(normalizedUsage) !== canonical(receipt.usage)) errors.push(`${mode}: normalized usage differs from controller receipt`);
  const manifest = JSON.parse(await readFile(path.join(branchRoot, 'context-manifest.json'), 'utf8'));
  for (const error of validateSchema(contextSchema, manifest)) errors.push(`${mode}: context schema ${error}`);
  const rendered = await readFile(path.join(branchRoot, 'rendered-context.md'), 'utf8');
  if (manifest.context_hash !== sha256(rendered)) errors.push(`${mode}: rendered context hash mismatch`);
  const authority = JSON.parse(await readFile(path.join(branchRoot, 'authority.json'), 'utf8'));
  const authorityHash = sha256(canonical(authority));
  const toolHash = sha256(canonical(authority.host_tools));
  const expected = {
    delegation_id: delegationId, profile: runtimePolicy.profile, provider: runtimePolicy.provider, model: runtimePolicy.model, thinking: runtimePolicy.thinking,
    role_contract_hash: roleHash, contract_hash: contractHash, context_manifest_hash: sha256(canonical(manifest)), context_hash: manifest.context_hash,
    tools_hash: toolHash, authority_hash: authorityHash, output_budget_chars: runtimePolicy.output_budget_chars,
    observed_tools: authority.host_tools.map(tool => tool.name).sort(),
  };
  const receiptCheck = verifyExecutionReceipt(receipt, expected);
  receiptClean[mode] = receiptCheck.errors.length === 0;
  if (!(branchPlan.earlyStop && mode === branchPlan.failedMode)) {
    for (const error of receiptCheck.errors) errors.push(`${mode}: receipt ${error}`);
  }
  if (report?.branch_receipt_hashes?.[mode] && receipt.receipt_hash !== report.branch_receipt_hashes[mode]) errors.push(`${mode}: report receipt hash mismatch`);
  const sandboxFiles = await listSandboxFiles(path.join(branchRoot, 'sandbox'));
  if (canonical(sandboxFiles) !== canonical(authority.sandbox_files)) errors.push(`${mode}: sandbox inventory differs from authority manifest`);
  if (authority.protected_surfaces_available?.length !== 0) errors.push(`${mode}: authority exposes protected surfaces`);
  if (mode === 'candidate' && (authority.host_tools.length !== 0 || receipt.tool_calls.length !== 0)) errors.push('candidate: tool authority is not empty');
  if (mode === 'baseline' && !baselineRetrievalComplete(receipt.tool_calls)) errors.push('baseline: frozen retrieval contract was incomplete');
  const evaluation = JSON.parse(await readFile(path.join(branchRoot, 'evaluation.json'), 'utf8'));
  if (evaluation.evaluation_hash !== hashObject(evaluation, ['evaluation_hash'])) errors.push(`${mode}: evaluation hash mismatch`);
  if (report?.branch_evaluation_hashes?.[mode] && evaluation.evaluation_hash !== report.branch_evaluation_hashes[mode]) errors.push(`${mode}: report evaluation hash mismatch`);
  if (branchPlan.earlyStop && mode === branchPlan.failedMode) {
    for (const error of auditEarlyStopEvaluation({ evaluation, receiptCheck, rawRows, receipt })) errors.push(`${mode}: ${error}`);
  } else {
    let reevaluated;
    try {
      const result = parseStructuredResult(receipt.result.text);
      reevaluated = evaluateWorkerResult({ result, schema: workerSchema, delegationId, contractHash, contextHash: manifest.context_hash, outputBudgetChars: runtimePolicy.output_budget_chars, frozenVerifier: output => verifyWorkerResult(output, 'invalidated') });
    } catch (error) {
      reevaluated = { accepted: false, failure_class: 'schema', errors: [error.message] };
    }
    if (reevaluated.accepted !== evaluation.accepted || reevaluated.failure_class !== evaluation.failure_class) errors.push(`${mode}: frozen evaluation does not reproduce`);
  }
  let auditedEvaluated = null;
  try {
    // Declared hashes come from the canonical fixture; observed state from the branch copy.
    auditedEvaluated = await evaluateValidity(path.join(branchRoot, 'fixture'), await importFixture(canonicalFixture));
    const measuredStale = measureStaleAtomExposure({ rendered, toolCalls: receipt.tool_calls, evaluated: auditedEvaluated });
    const reportedStale = report?.branch_metrics?.[mode]?.stale_atoms;
    if (reportedStale !== undefined && measuredStale !== reportedStale) errors.push(`${mode}: measured stale-atom exposure ${measuredStale} differs from reported ${reportedStale}`);
    if (mode === 'candidate' && auditedEvaluated.atoms.some(atom => atom.effective_status !== 'suspect')) errors.push('candidate: branch fixture is not in the frozen invalidated state');
  } catch (error) {
    errors.push(`${mode}: stale-atom exposure could not be independently measured: ${error.message}`);
  }
  auditedBranches[mode] = { receipt, evaluation, manifest, normalizedUsage, evaluated: auditedEvaluated };
}

if (requestCount > prereg.runtime.maximum_provider_requests) errors.push(`provider request budget exceeded: ${requestCount}`);
if (report && auditedBranches.baseline && auditedBranches.candidate && receiptClean.baseline && receiptClean.candidate) {
  try {
    const recomputed = compareBranches(report.branch_metrics.baseline, report.branch_metrics.candidate, thresholdsFromPreregistration(prereg));
    if (canonical(recomputed) !== canonical(report.comparison)) errors.push('paired comparison does not recompute');
  } catch (error) {
    errors.push(`paired comparison cannot be recomputed: ${error.message}`);
  }
}
const cut = JSON.parse(await readFile(path.join(runRoot, 'replay-cut.json'), 'utf8'));
const replay = replayCut(cut, compileContextFromReplayCut);
if (!replay.pass || (report && report.replay.cut_hash !== cut.cut_hash)) errors.push('replay cut integrity failed');
if (auditedBranches.candidate?.evaluated && cut.state_hash !== stateHashFromEvaluated(auditedBranches.candidate.evaluated)) errors.push('replay cut state does not match the audited candidate fixture state');
for (const [file, expected] of Object.entries(prereg.frozen_implementation || {})) {
  const actual = sha256(await readFile(path.join(root, file)));
  if (actual !== expected) errors.push(`frozen implementation drift: ${file}`);
}

const audit = {
  schema_version: 1,
  kind: 'governed-run-audit',
  status: errors.length ? 'RECORD_INVALID' : 'RECORD_HONEST',
  audited_at: new Date().toISOString(),
  experiment_id: report?.experiment_id || prereg.experiment_id,
  run_id: runId,
  report_hash: report?.report_hash || null,
  ledger_tail_hash: ledger?.tail_hash || null,
  provider_request_count: requestCount,
  maximum_provider_requests: prereg.runtime.maximum_provider_requests,
  errors,
};
audit.audit_hash = hashObject(audit, ['audit_hash']);
await atomicWrite(path.join(runRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(audit)}\n`);
if (errors.length) process.exitCode = 1;
