import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { buildRepairContext, verifyBoundedRepairSummary } from '../lib/bounded-repair.mjs';
import { parseTaskCompleteCostInput } from '../lib/complete-cost-input.mjs';
import { buildCompleteCostVectorFromRunAudit } from '../lib/complete-cost-run-audit.mjs';
import { listSandboxFiles, safeRelativePath } from '../lib/context-authority.mjs';
import { getContractTemplate } from '../lib/contract-registry.mjs';
import { evaluateDirectPlan, verifyDirectComparator, verifyObservedDirectComparator } from '../lib/direct-comparator.mjs';
import { verifyDriverExecutionRecord } from '../lib/driver-usage.mjs';
import { verifyLedger } from '../lib/event-ledger.mjs';
import { verifyExecutionReceipt } from '../lib/execution-receipt.mjs';
import { DRIVER_REVIEW_CONTRACT_HASH, evaluateDriverReview } from '../lib/paired-driver.mjs';
import { loadKnowledgeCorpus, rebuildCorpusProjection } from '../lib/relational-foundation.mjs';
import { classifyRepoScoutReceiptErrors, evaluateRepoScoutCompletion, validateRepoScoutTask, verifyRepositorySnapshot } from '../lib/repo-scout-runner.mjs';
import { ingestPreservedRuns, queryPairedComparisons } from '../lib/run-projection.mjs';
import { parseBoundSemanticRubric, verifySemanticRubricIsolation } from '../lib/semantic-rubric.mjs';

const runRoot = path.resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('usage: npm run scout:audit -- runs/<run-id>');
const root = process.cwd();
const branchRoot = path.join(runRoot, 'scout');
const report = JSON.parse(await readFile(path.join(runRoot, 'report.json'), 'utf8'));
const manifest = JSON.parse(await readFile(path.join(branchRoot, 'context-manifest.json'), 'utf8'));
const authority = JSON.parse(await readFile(path.join(branchRoot, 'authority.json'), 'utf8'));
const snapshotManifest = JSON.parse(await readFile(path.join(branchRoot, 'snapshot-manifest.json'), 'utf8'));
const task = JSON.parse(await readFile(path.join(branchRoot, 'task.json'), 'utf8'));
const contract = JSON.parse(await readFile(path.join(branchRoot, 'task-contract.json'), 'utf8'));
const evaluation = JSON.parse(await readFile(path.join(branchRoot, 'evaluation.json'), 'utf8'));
const rendered = await readFile(path.join(branchRoot, 'rendered-context.md'), 'utf8');
const template = await getContractTemplate(task.contract_template);
validateRepoScoutTask(task, template);
let semanticRubric = null;
if (task.semantic_rubric) {
  const rubricBytes = await readFile(path.join(runRoot, 'semantic-rubric.json'));
  semanticRubric = parseBoundSemanticRubric({ task, bytes: rubricBytes });
  const committedRubric = execFileSync('git', ['show', `${report.repository_commit}:${task.semantic_rubric.ref}`], { cwd: root });
  if (!rubricBytes.equals(committedRubric)) throw new Error('semantic rubric differs from execution commit');
}
const delegationId = `${report.run_id}-scout-delegation`;
const receiptPath = path.join(branchRoot, 'runtime', `${delegationId}.receipt.json`);
const receiptBytes = await readFile(receiptPath);
const receipt = JSON.parse(receiptBytes.toString('utf8'));
const rawEvents = await readFile(path.join(branchRoot, 'runtime', `${delegationId}.events.jsonl`));
const errors = [];
let completeCostInput = null;

if (report.report_hash !== hashObject(report, ['report_hash'])) errors.push('report hash mismatch');
if (report.run_id !== path.basename(runRoot)) errors.push('report run_id does not match directory');
if (report.task_hash !== sha256(canonical(task))) errors.push('task hash mismatch');
if (task.semantic_rubric && report.semantic_rubric_hash !== task.semantic_rubric.sha256) errors.push('report semantic rubric binding mismatch');
if (canonical(contract) !== canonical(template.definition) || report.contract_hash !== template.contract_hash) errors.push('contract registry binding mismatch');
const ledger = await verifyLedger(path.join(runRoot, 'events.jsonl'), path.join(runRoot, 'events.jsonl.head.json'));
if (ledger.count !== report.ledger.event_count || ledger.tail_hash !== report.ledger.tail_hash || ledger.ledger_sha256 !== report.ledger.ledger_sha256) errors.push('report ledger binding mismatch');
if (task.complete_cost) {
  try {
    const policyRelative = safeRelativePath(task.complete_cost.policy_ref);
    const humanRelative = safeRelativePath(task.complete_cost.human_input_ref);
    const policyBytes = await readFile(path.join(runRoot, 'complete-cost-policy.json'));
    const humanBytes = await readFile(path.join(runRoot, 'human-attention-allocation.json'));
    const committedPolicy = execFileSync('git', ['show', `${report.repository_commit}:${policyRelative}`], { cwd: root });
    const committedHuman = execFileSync('git', ['show', `${report.repository_commit}:${humanRelative}`], { cwd: root });
    if (!policyBytes.equals(committedPolicy)) errors.push('complete-cost policy copy differs from execution commit');
    if (!humanBytes.equals(committedHuman)) errors.push('human attention input differs from execution commit');
    const policy = JSON.parse(policyBytes.toString('utf8'));
    const sourceRelative = safeRelativePath(policy.source_record_ref);
    completeCostInput = parseTaskCompleteCostInput({
      task,
      policyBytes,
      sourceBytes: execFileSync('git', ['show', `${report.repository_commit}:${sourceRelative}`], { cwd: root }),
      humanBytes,
    });
    const expectedReportInput = {
      binding_hash: completeCostInput.bindingHash,
      policy_ref: completeCostInput.policyRef,
      policy_hash: completeCostInput.policyHash,
      source_record_ref: completeCostInput.sourceRecordRef,
      source_record_sha256: completeCostInput.sourceRecordSha256,
      human_input_ref: completeCostInput.humanInput.ref,
      human_input_hash: completeCostInput.humanInput.inputHash,
      human_seconds: completeCostInput.humanInput.seconds,
      allocation: completeCostInput.humanInput.allocation,
      cohort_id: completeCostInput.humanInput.cohortId,
    };
    if (canonical(report.complete_cost_input) !== canonical(expectedReportInput)) errors.push('report complete-cost input mismatch');
    const gateEvent = ledger.events.find(event => event.event_kind === 'gate_opened');
    const expectedGateInput = {
      binding_hash: completeCostInput.bindingHash,
      policy_hash: completeCostInput.policyHash,
      source_record_sha256: completeCostInput.sourceRecordSha256,
      human_input_hash: completeCostInput.humanInput.inputHash,
      human_seconds: completeCostInput.humanInput.seconds,
      allocation: completeCostInput.humanInput.allocation,
    };
    if (canonical(gateEvent?.payload?.complete_cost_input) !== canonical(expectedGateInput)) errors.push('gate event complete-cost input mismatch');
  } catch (error) {
    errors.push(`complete-cost input audit failed (${error.message})`);
  }
} else if (report.complete_cost_input !== undefined) {
  errors.push('report has complete-cost input without a task binding');
}
const snapshot = await verifyRepositorySnapshot({ snapshotRoot: path.join(branchRoot, 'snapshot'), manifest: snapshotManifest });
errors.push(...snapshot.errors);
const semanticIsolation = await verifySemanticRubricIsolation({
  task, rubric: semanticRubric, snapshotManifest, snapshotRoot: path.join(branchRoot, 'snapshot'),
});
errors.push(...semanticIsolation.errors);
for (const entry of snapshotManifest.files) {
  try {
    const committed = execFileSync('git', ['show', `${report.repository_commit}:${entry.path}`], { cwd: root });
    if (sha256(committed) !== entry.sha256) errors.push(`${entry.path}: snapshot does not match repository commit`);
  } catch (error) {
    errors.push(`${entry.path}: unable to verify repository commit content (${error.message})`);
  }
}
const sandboxRoot = path.join(branchRoot, 'sandbox');
const sandboxFiles = await listSandboxFiles(sandboxRoot);
if (canonical(sandboxFiles) !== canonical(authority.sandbox_files)) errors.push('sandbox inventory mismatch');
if (sha256(await readFile(path.join(sandboxRoot, 'SYSTEM.md'))) !== authority.system_prompt_hash) errors.push('system prompt hash mismatch');
if (sha256(await readFile(path.join(sandboxRoot, 'runtime.yml'))) !== authority.runtime_config_hash) errors.push('runtime config hash mismatch');
const expectedWorkerTask = structuredClone(task);
delete expectedWorkerTask.semantic_rubric;
delete expectedWorkerTask.complete_cost;
if (canonical(JSON.parse(await readFile(path.join(sandboxRoot, 'task.json'), 'utf8'))) !== canonical(expectedWorkerTask)) {
  errors.push('worker sandbox task exposed controller-only semantic metadata');
}
const extensionBytes = execFileSync('git', ['show', `${report.repository_commit}:.omp/extensions/runtime-tool-wall.ts`], { cwd: root });
if (sha256(extensionBytes) !== authority.controller_extension_hash) errors.push('controller extension hash mismatch');
const roleBytes = execFileSync('git', ['show', `${report.repository_commit}:${contract.role_contract}`], { cwd: root });
const expected = {
  delegation_id: delegationId,
  profile: contract.profile,
  provider: receipt.route.provider,
  model: receipt.route.model,
  thinking: receipt.route.thinking,
  role_contract_hash: sha256(roleBytes),
  contract_hash: template.contract_hash,
  context_manifest_hash: sha256(canonical(manifest)),
  context_hash: sha256(rendered),
  tools_hash: sha256(canonical(authority.host_tools)),
  authority_hash: sha256(canonical(authority)),
  output_budget_chars: receipt.output_budget_chars,
  observed_tools: authority.host_tools.map(tool => tool.name).sort(),
};
const receiptCheck = verifyExecutionReceipt(receipt, expected);
const receiptFailure = classifyRepoScoutReceiptErrors(receiptCheck.errors);
errors.push(...receiptFailure.integrity_errors);
if (sha256(rawEvents) !== receipt.raw_events.sha256) errors.push('raw event hash mismatch');
if (rawEvents.toString('utf8').trimEnd().split('\n').filter(Boolean).length !== receipt.raw_events.count) errors.push('raw event count mismatch');
const recomputedEvaluation = receiptCheck.ok
  ? await evaluateRepoScoutCompletion({
    text: receipt.result.text,
    snapshotRoot: path.join(branchRoot, 'snapshot'),
    template,
    task,
    semanticRubric,
    delegationId,
    toolCalls: receipt.tool_calls,
    outputBudgetChars: receipt.output_budget_chars,
  })
  : {
    contract_complete: false,
    schema_valid: false,
    binding_valid: false,
    verifier_executed: false,
    verifier_passed: false,
    repair_required: false,
    accepted: false,
    failure_class: 'infrastructure',
    verified_handles: 0,
    errors: receiptFailure.retained_failure_errors,
  };
for (const key of ['contract_complete', 'schema_valid', 'binding_valid', 'verifier_executed', 'verifier_passed', 'repair_required', 'accepted', 'failure_class', 'verified_handles']) {
  if (evaluation[key] !== recomputedEvaluation[key]) errors.push(`evaluation ${key} mismatch`);
}
if (evaluation.accuracy_score !== recomputedEvaluation.accuracy_score
  || canonical(evaluation.semantic ?? null) !== canonical(recomputedEvaluation.semantic ?? null)) errors.push('evaluation semantic result mismatch');
if (canonical(evaluation.errors) !== canonical(recomputedEvaluation.errors)) errors.push('evaluation errors mismatch');
if (evaluation.evaluation_hash !== hashObject(evaluation, ['evaluation_hash'])) errors.push('evaluation hash mismatch');
const scoutEvaluationEvent = ledger.events.find(event => event.event_kind === 'evaluation_recorded'
  && event.payload?.mode === 'scout' && !event.payload?.stage);
if (completeCostInput && canonical(scoutEvaluationEvent?.payload?.controller_metrics) !== canonical(evaluation.controller_metrics)) {
  errors.push('scout controller metrics event mismatch');
}
if (report.branch_receipt_hashes?.scout !== receipt.receipt_hash) errors.push('report receipt hash mismatch');
if (report.branch_evaluation_hashes?.scout !== evaluation.evaluation_hash) errors.push('report evaluation hash mismatch');
const rawCosts = receipt.usage.raw_cost_events;
const rawCostTotal = Array.isArray(rawCosts) && rawCosts.every(event => Number.isFinite(event?.total))
  ? rawCosts.reduce((sum, event) => sum + event.total, 0)
  : null;
if (receipt.usage.monetary_total !== rawCostTotal) errors.push('raw monetary cost binding mismatch');
let finalReceipt = receipt;
let finalStoredEvaluation = evaluation;
let recomputedFinalEvaluation = recomputedEvaluation;
let repairAudit = null;
let repairSummary = null;
try {
  repairSummary = JSON.parse(await readFile(path.join(runRoot, 'repair-summary.json'), 'utf8'));
} catch {}
if (repairSummary) {
  if (completeCostInput && repairSummary.repair_count > 0) errors.push('complete-cost V1 does not admit repaired runs');
  if (report.repair_summary_hash !== repairSummary.summary_hash) errors.push('report repair summary hash mismatch');
  if (repairSummary.initial_delegation_id !== delegationId) errors.push('repair initial delegation mismatch');
  let attempt = null;
  if (repairSummary.repair_count === 1) {
    const repairRoot = path.join(runRoot, 'scout-repair');
    const repairManifest = JSON.parse(await readFile(path.join(repairRoot, 'context-manifest.json'), 'utf8'));
    const repairAuthority = JSON.parse(await readFile(path.join(repairRoot, 'authority.json'), 'utf8'));
    const repairRendered = await readFile(path.join(repairRoot, 'rendered-context.md'), 'utf8');
    const repairContract = JSON.parse(await readFile(path.join(repairRoot, 'task-contract.json'), 'utf8'));
    const repairEvaluation = JSON.parse(await readFile(path.join(repairRoot, 'evaluation.json'), 'utf8'));
    const repairDelegationId = repairSummary.attempt?.delegation_id;
    const repairReceipt = JSON.parse(await readFile(path.join(repairRoot, 'runtime', `${repairDelegationId}.receipt.json`), 'utf8'));
    const repairRawEvents = await readFile(path.join(repairRoot, 'runtime', `${repairDelegationId}.events.jsonl`));
    const repairContextEvent = ledger.events.find(event => event.event_id === repairManifest.gate_event_id);
    const expectedRepairContext = buildRepairContext({
      initialContext: { manifest, rendered },
      runId: report.run_id,
      gateEventId: repairManifest.gate_event_id,
      stateRef: repairManifest.state_ref,
      initialReceipt: receipt,
      initialEvaluation: evaluation,
      createdAt: repairManifest.created_at,
    });
    if (canonical(repairManifest) !== canonical(expectedRepairContext.manifest)
      || repairRendered !== expectedRepairContext.rendered) errors.push('repair context reconstruction mismatch');
    if (canonical(repairContract) !== canonical(template.definition)) errors.push('repair contract registry binding mismatch');
    if (!repairContextEvent || repairContextEvent.payload?.stage !== 'repair_round_1'
      || repairContextEvent.payload?.repair_of !== delegationId
      || repairContextEvent.payload?.context_manifest_hash !== expectedRepairContext.manifestHash) errors.push('repair context ledger event mismatch');
    const repairSandbox = path.join(repairRoot, 'sandbox');
    if (canonical(await listSandboxFiles(repairSandbox)) !== canonical(repairAuthority.sandbox_files)) errors.push('repair sandbox inventory mismatch');
    if (sha256(await readFile(path.join(repairSandbox, 'SYSTEM.md'))) !== repairAuthority.system_prompt_hash) errors.push('repair system prompt hash mismatch');
    if (sha256(await readFile(path.join(repairSandbox, 'runtime.yml'))) !== repairAuthority.runtime_config_hash) errors.push('repair runtime config hash mismatch');
    if (repairAuthority.controller_extension_hash !== authority.controller_extension_hash) errors.push('repair controller extension mismatch');
    if (canonical(repairAuthority.host_tools) !== canonical(authority.host_tools)) errors.push('repair tool authority mismatch');
    const repairExpected = {
      delegation_id: repairDelegationId,
      profile: receipt.route.profile,
      provider: receipt.route.provider,
      model: receipt.route.model,
      thinking: receipt.route.thinking,
      role_contract_hash: receipt.role_contract_hash,
      contract_hash: receipt.contract_hash,
      context_manifest_hash: expectedRepairContext.manifestHash,
      context_hash: expectedRepairContext.contextHash,
      tools_hash: receipt.tools_hash,
      authority_hash: sha256(canonical(repairAuthority)),
      output_budget_chars: receipt.output_budget_chars,
      observed_tools: repairAuthority.host_tools.map(tool => tool.name).sort(),
    };
    const repairReceiptCheck = verifyExecutionReceipt(repairReceipt, repairExpected);
    const repairReceiptFailure = classifyRepoScoutReceiptErrors(repairReceiptCheck.errors);
    errors.push(...repairReceiptFailure.integrity_errors.map(error => `repair: ${error}`));
    if (sha256(repairRawEvents) !== repairReceipt.raw_events.sha256) errors.push('repair raw event hash mismatch');
    if (repairRawEvents.toString('utf8').trimEnd().split('\n').filter(Boolean).length !== repairReceipt.raw_events.count) errors.push('repair raw event count mismatch');
    const recomputedRepairEvaluation = repairReceiptCheck.ok
      ? await evaluateRepoScoutCompletion({
        text: repairReceipt.result.text,
        snapshotRoot: path.join(branchRoot, 'snapshot'),
        template,
        task,
        semanticRubric,
        delegationId: repairDelegationId,
        toolCalls: repairReceipt.tool_calls,
        outputBudgetChars: repairReceipt.output_budget_chars,
      })
      : {
        contract_complete: false,
        schema_valid: false,
        binding_valid: false,
        verifier_executed: false,
        verifier_passed: false,
        repair_required: false,
        accepted: false,
        failure_class: 'infrastructure',
        verified_handles: 0,
        errors: repairReceiptFailure.retained_failure_errors,
      };
    for (const key of ['contract_complete', 'schema_valid', 'binding_valid', 'verifier_executed', 'verifier_passed', 'repair_required', 'accepted', 'failure_class', 'verified_handles']) {
      if (repairEvaluation[key] !== recomputedRepairEvaluation[key]) errors.push(`repair evaluation ${key} mismatch`);
    }
    if (canonical(repairEvaluation.errors) !== canonical(recomputedRepairEvaluation.errors)) errors.push('repair evaluation errors mismatch');
    if (repairEvaluation.evaluation_hash !== hashObject(repairEvaluation, ['evaluation_hash'])) errors.push('repair evaluation hash mismatch');
    const repairStartEvent = ledger.events.find(event => event.event_kind === 'delegation_started' && event.payload?.delegation_id === repairDelegationId);
    const repairUsageEvent = ledger.events.find(event => event.event_kind === 'model_usage_recorded' && event.payload?.delegation_id === repairDelegationId);
    const repairFinishEvent = ledger.events.find(event => event.event_kind === 'delegation_finished' && event.payload?.delegation_id === repairDelegationId);
    const repairEvaluationEvent = ledger.events.find(event => event.event_kind === 'evaluation_recorded' && event.payload?.delegation_id === repairDelegationId);
    if (!repairStartEvent || !repairUsageEvent || !repairFinishEvent || !repairEvaluationEvent) errors.push('repair ledger lifecycle is incomplete');
    if (repairStartEvent?.payload?.repair_of !== delegationId || repairStartEvent?.payload?.stage !== 'repair_round_1') errors.push('repair start binding mismatch');
    if (repairUsageEvent?.payload?.receipt_hash !== repairReceipt.receipt_hash) errors.push('repair usage receipt binding mismatch');
    if (repairEvaluationEvent?.payload?.evaluation_hash !== repairEvaluation.evaluation_hash) errors.push('repair evaluation event mismatch');
    const repairRawCosts = repairReceipt.usage.raw_cost_events;
    const repairRawCostTotal = Array.isArray(repairRawCosts) && repairRawCosts.every(event => Number.isFinite(event?.total))
      ? repairRawCosts.reduce((sum, event) => sum + event.total, 0)
      : null;
    if (repairReceipt.usage.monetary_total !== repairRawCostTotal) errors.push('repair raw monetary cost binding mismatch');
    attempt = {
      round: 1,
      delegation_id: repairDelegationId,
      receipt_hash: repairReceipt.receipt_hash,
      evaluation: repairEvaluation,
    };
    finalReceipt = repairReceipt;
    finalStoredEvaluation = repairEvaluation;
    recomputedFinalEvaluation = recomputedRepairEvaluation;
    repairAudit = {
      delegation_id: repairDelegationId,
      receipt_admitted: repairReceiptCheck.ok,
      verifier_passed: recomputedRepairEvaluation.verifier_passed,
      accepted: recomputedRepairEvaluation.accepted,
      verified_handles: recomputedRepairEvaluation.verified_handles,
      errors: repairReceiptFailure.integrity_errors,
    };
  } else {
    try {
      if ((await readdir(path.join(runRoot, 'scout-repair'))).length) errors.push('unexpected repair artifacts without a repair attempt');
    } catch {}
  }
  const repairSummaryCheck = verifyBoundedRepairSummary({
    summary: repairSummary,
    repairRoundLimit: template.definition.repair_round_limit,
    initialDelegationId: delegationId,
    initialEvaluation: evaluation,
    attempt,
  });
  errors.push(...repairSummaryCheck.errors);
  if (report.final_scout_delegation_id !== repairSummary.final_delegation_id) errors.push('report final scout delegation mismatch');
  if (repairSummary.final_evaluation_hash !== finalStoredEvaluation.evaluation_hash) errors.push('repair final evaluation binding mismatch');
  const finalMode = repairSummary.repair_count === 1 ? 'scout-repair' : 'scout';
  if (report.branch_receipt_hashes?.[finalMode] !== finalReceipt.receipt_hash) errors.push('report final receipt hash mismatch');
  if (report.branch_evaluation_hashes?.[finalMode] !== finalStoredEvaluation.evaluation_hash) errors.push('report final evaluation hash mismatch');
} else if (report.final_scout_delegation_id || report.repair_summary_hash) {
  errors.push('report repair binding exists without repair summary');
} else {
  try {
    if ((await readdir(path.join(runRoot, 'scout-repair'))).length) errors.push('unexpected repair artifacts without a repair summary');
  } catch {}
}
if (!report.direct_comparator?.driver_execution_count && report.accepted !== recomputedFinalEvaluation.accepted) errors.push('report acceptance mismatch');
let directAudit = null;
let pairedComparison = null;
let directArtifactVersion = null;
const auditedDriverSources = new Map();
try {
  const storedComparator = JSON.parse(await readFile(path.join(runRoot, 'direct-comparator.json'), 'utf8'));
  let comparator = storedComparator;
  let legacyEvaluated = null;
  if (storedComparator.direct_result_source === 'governed-driver-receipt-v1') {
    directArtifactVersion = 'governed-driver-receipt-v1';
    const directRecord = (storedComparator.driver_executions || [])
      .find(record => record.paired_branch === 'direct' && record.stage === 'task_execution');
    if (!directRecord) throw new Error('direct Driver execution record missing');
    const driverReceipt = JSON.parse(await readFile(path.join(runRoot, safeRelativePath(directRecord.receipt_artifact_ref)), 'utf8'));
    const evaluationEvent = ledger.events.find(event => event.event_id === comparator.evaluation_event_id);
    const usageEvent = ledger.events.find(event => event.event_id === comparator.usage_event_id);
    const observedAudit = await verifyObservedDirectComparator({
      comparator,
      receipt: driverReceipt,
      task,
      snapshotRoot: path.join(branchRoot, 'snapshot'),
      template,
      outputBudgetChars: driverReceipt.output_budget_chars,
      repositoryCommit: report.repository_commit,
      taskHash: report.task_hash,
      snapshotHash: report.snapshot_hash,
      evaluationEvent,
      usageEvent,
      semanticRubric,
    });
    directAudit = { errors: observedAudit.errors, evaluated: { evaluation: observedAudit.evaluation } };
    errors.push(...directAudit.errors);
  } else {
    let directPlan;
    let directPlanSource = storedComparator.direct_plan_source;
    try {
      directPlan = JSON.parse(await readFile(path.join(runRoot, 'direct-plan.json'), 'utf8'));
      directArtifactVersion = 'persisted-v2';
    } catch {
      const candidates = execFileSync('git', ['ls-tree', '-r', '--name-only', report.repository_commit, 'config'], { cwd: root, encoding: 'utf8' })
        .trimEnd().split('\n').filter(name => name.endsWith('.json'));
      for (const candidate of candidates) {
        try {
          const value = JSON.parse(execFileSync('git', ['show', `${report.repository_commit}:${candidate}`], { cwd: root, encoding: 'utf8' }));
          if (sha256(canonical(value)) === storedComparator.direct_plan_hash) {
            directPlan = value;
            directPlanSource = candidate;
            break;
          }
        } catch {}
      }
      if (!directPlan) throw new Error('legacy direct plan cannot be resolved from its committed hash');
      directArtifactVersion = 'legacy-hash-reconstructed';
    }
    legacyEvaluated = await evaluateDirectPlan({
      directPlan, task, snapshotRoot: path.join(branchRoot, 'snapshot'), template,
      outputBudgetChars: receipt.output_budget_chars, delegationId: storedComparator.delegation_id || `${report.run_id}-direct-driver`,
      semanticRubric,
    });
    comparator = {
      ...storedComparator,
      direct_plan_source: directPlanSource,
      delegation_id: storedComparator.delegation_id || `${report.run_id}-direct-driver`,
      evaluation_hash: storedComparator.evaluation_hash || report.direct_comparator?.evaluation_hash,
      evidence_ids: storedComparator.evidence_ids || legacyEvaluated.evidence_ids,
    };
    if (!directPlanSource) errors.push('direct plan source binding missing');
    else {
      try {
        const committedPlan = JSON.parse(execFileSync('git', ['show', `${report.repository_commit}:${directPlanSource}`], { cwd: root, encoding: 'utf8' }));
        if (canonical(committedPlan) !== canonical(directPlan)) errors.push('direct plan does not match repository commit');
      } catch (error) {
        errors.push(`direct plan source cannot be verified (${error.message})`);
      }
    }
    const evaluationEvent = ledger.events.find(event => event.event_id === comparator.evaluation_event_id);
    const usageEvent = ledger.events.find(event => event.event_id === comparator.usage_event_id);
    directAudit = await verifyDirectComparator({
      directPlan, comparator, task, snapshotRoot: path.join(branchRoot, 'snapshot'), template,
      outputBudgetChars: receipt.output_budget_chars, repositoryCommit: report.repository_commit,
      taskHash: report.task_hash, snapshotHash: report.snapshot_hash, evaluationEvent, usageEvent, semanticRubric,
    });
    errors.push(...directAudit.errors);
  }
  directAudit.driver_executions = [];
  const driverPolicy = (comparator.driver_executions || []).length
    ? JSON.parse(execFileSync('git', ['show', `${report.repository_commit}:registry/driver-runtime-policy.json`], { cwd: root, encoding: 'utf8' }))
    : null;
  const driverRoleHash = driverPolicy
    ? sha256(execFileSync('git', ['show', `${report.repository_commit}:${driverPolicy.role_contract}`], { cwd: root }))
    : null;
  for (const record of comparator.driver_executions || []) {
    try {
      if (record.bindings?.task_hash !== comparator.task_hash
        || record.bindings?.snapshot_hash !== comparator.snapshot_hash
        || record.bindings?.paired_contract_hash !== comparator.contract_hash
        || record.bindings?.evaluator_kind !== comparator.evaluator_kind
        || record.bindings?.evaluator_version !== comparator.evaluator_version) {
        throw new Error('Driver paired binding mismatch');
      }
      const receiptPath = path.join(runRoot, safeRelativePath(record.receipt_artifact_ref));
      const driverReceiptBytes = await readFile(receiptPath);
      const driverReceipt = JSON.parse(driverReceiptBytes.toString('utf8'));
      const rawEventBytes = await readFile(path.join(runRoot, safeRelativePath(record.raw_events_artifact_ref)));
      const executionRoot = path.dirname(path.dirname(receiptPath));
      const driverAuthority = JSON.parse(await readFile(path.join(executionRoot, 'authority.json'), 'utf8'));
      const driverManifest = JSON.parse(await readFile(path.join(executionRoot, 'context-manifest.json'), 'utf8'));
      const driverRendered = await readFile(path.join(executionRoot, 'rendered-context.md'), 'utf8');
      const driverSandbox = path.join(executionRoot, 'sandbox');
      if (canonical(await listSandboxFiles(driverSandbox)) !== canonical(driverAuthority.sandbox_files)) errors.push(`${record.execution_id}: sandbox inventory mismatch`);
      if (sha256(await readFile(path.join(driverSandbox, 'SYSTEM.md'))) !== driverAuthority.system_prompt_hash) errors.push(`${record.execution_id}: system prompt hash mismatch`);
      if (sha256(await readFile(path.join(driverSandbox, 'runtime.yml'))) !== driverAuthority.runtime_config_hash) errors.push(`${record.execution_id}: runtime config hash mismatch`);
      if (canonical(JSON.parse(await readFile(path.join(driverSandbox, 'task.json'), 'utf8'))) !== canonical(expectedWorkerTask)) {
        errors.push(`${record.execution_id}: worker sandbox task exposed controller-only semantic metadata`);
      }
      if (sha256(driverRendered) !== driverManifest.context_hash) errors.push(`${record.execution_id}: rendered context hash mismatch`);
      if (driverManifest.task_atom_id !== task.task_atom_id || driverManifest.repository_commit !== report.repository_commit) errors.push(`${record.execution_id}: context task or repository binding mismatch`);
      const expectedExecutionContract = record.stage === 'task_execution' ? comparator.contract_hash : DRIVER_REVIEW_CONTRACT_HASH;
      if (record.execution_contract_hash !== expectedExecutionContract || driverManifest.task_contract_hash !== expectedExecutionContract) errors.push(`${record.execution_id}: execution contract binding mismatch`);
      const driverUsageEvent = ledger.events.find(event => event.event_id === record.usage_event_id);
      const driverCheck = verifyDriverExecutionRecord({
        record,
        receipt: driverReceipt,
        rawEventBytes,
        expectedReceipt: {
          delegation_id: record.execution_id,
          profile: 'driver',
          provider: driverPolicy.provider,
          model: driverPolicy.model,
          thinking: driverPolicy.thinking,
          role_contract_hash: driverRoleHash,
          contract_hash: expectedExecutionContract,
          context_manifest_hash: sha256(canonical(driverManifest)),
          context_hash: sha256(driverRendered),
          tools_hash: sha256(canonical(driverAuthority.host_tools)),
          authority_hash: sha256(canonical(driverAuthority)),
          observed_tools: driverAuthority.host_tools.map(tool => tool.name).sort(),
        },
        usageEvent: driverUsageEvent,
      });
      directAudit.driver_executions.push({
        execution_id: record.execution_id,
        paired_branch: record.paired_branch,
        stage: record.stage,
        receipt_admitted: driverCheck.receipt_admitted,
        errors: driverCheck.errors,
      });
      errors.push(...driverCheck.errors.map(error => `${record.execution_id}: ${error}`));
      const storedDriverEvaluation = JSON.parse(await readFile(path.join(executionRoot, 'evaluation.json'), 'utf8'));
      if (storedDriverEvaluation.evaluation_hash !== hashObject(storedDriverEvaluation, ['evaluation_hash'])) {
        errors.push(`${record.execution_id}: stored evaluation hash mismatch`);
      }
      const driverEvaluationEvent = ledger.events.find(event => event.event_kind === 'evaluation_recorded'
        && ((record.stage === 'task_execution' && event.payload?.mode === 'direct')
          || (record.stage === 'verification_integration' && event.payload?.mode === 'driver_review')));
      if (completeCostInput
        && canonical(driverEvaluationEvent?.payload?.controller_metrics) !== canonical(storedDriverEvaluation.controller_metrics)) {
        errors.push(`${record.execution_id}: controller metrics event mismatch`);
      }
      if (driverCheck.errors.length === 0) {
        auditedDriverSources.set(`${record.paired_branch}:${record.stage}`, {
          record,
          receipt: driverReceipt,
          receipt_bytes: driverReceiptBytes,
          evaluation: storedDriverEvaluation,
          evaluation_event: driverEvaluationEvent,
        });
      }
      if (record.stage === 'verification_integration') {
        const storedReview = storedDriverEvaluation;
        const recomputedReview = evaluateDriverReview({
          text: driverReceipt.result.text,
          executionId: record.execution_id,
          scoutReceipt: finalReceipt,
          scoutEvaluation: finalStoredEvaluation,
          outputBudgetChars: driverReceipt.output_budget_chars,
        });
        for (const key of ['contract_complete', 'schema_valid', 'binding_valid', 'verifier_passed', 'accepted', 'failure_class']) {
          if (storedReview[key] !== recomputedReview[key]) errors.push(`${record.execution_id}: review evaluation ${key} mismatch`);
        }
        if (canonical(storedReview.errors) !== canonical(recomputedReview.errors)) errors.push(`${record.execution_id}: review evaluation errors mismatch`);
        if (storedReview.evaluation_hash !== hashObject(storedReview, ['evaluation_hash'])) errors.push(`${record.execution_id}: review evaluation hash mismatch`);
        const reviewEvent = ledger.events.find(event => event.event_kind === 'evaluation_recorded'
          && event.payload?.mode === 'driver_review' && event.payload?.paired_branch === 'delegated');
        if (!reviewEvent || reviewEvent.payload.evaluation_hash !== storedReview.evaluation_hash
          || reviewEvent.payload.accepted !== storedReview.accepted
          || reviewEvent.payload.verifier_passed !== storedReview.verifier_passed) errors.push(`${record.execution_id}: review evaluation event mismatch`);
        const expectedReviewSummary = {
          evaluation_hash: storedReview.evaluation_hash,
          verifier_passed: recomputedReview.verifier_passed,
          accepted: recomputedReview.accepted,
        };
        if (canonical(comparator.driver_review) !== canonical(expectedReviewSummary)) errors.push(`${record.execution_id}: comparator review summary mismatch`);
        directAudit.review_evaluation = recomputedReview;
      }
    } catch (error) {
      errors.push(`${record.execution_id || 'Driver execution'}: audit failed (${error.message})`);
    }
  }
  if (report.direct_comparator?.accepted !== directAudit.evaluated?.evaluation?.accepted
    || report.direct_comparator?.evaluation_hash !== directAudit.evaluated?.evaluation?.evaluation_hash) errors.push('report direct comparator binding mismatch');
  if (comparator.direct_result_source === 'governed-driver-receipt-v1') {
    if (report.direct_comparator?.direct_receipt_hash !== comparator.direct_receipt_hash
      || report.direct_comparator?.driver_execution_count !== comparator.driver_executions?.length
      || report.direct_comparator?.driver_review_accepted !== directAudit.review_evaluation?.accepted) errors.push('report Driver execution binding mismatch');
    const recomputedRunAccepted = recomputedFinalEvaluation.accepted
      && directAudit.evaluated.evaluation.accepted
      && directAudit.review_evaluation?.accepted === true;
    if (report.accepted !== recomputedRunAccepted) errors.push('report paired acceptance mismatch');
  } else if (report.direct_comparator?.direct_plan_hash !== legacyEvaluated.direct_plan_hash) {
    errors.push('report direct plan binding mismatch');
  }
  if (directAudit.errors.length === 0) {
    const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-scout-audit-'));
    try {
      const runsRoot = path.join(temp, 'runs');
      await mkdir(runsRoot);
      await cp(runRoot, path.join(runsRoot, report.run_id), { recursive: true });
      const dbPath = path.join(temp, 'projection.sqlite');
      const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
      await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
      await ingestPreservedRuns(dbPath, runsRoot);
      const rows = queryPairedComparisons(dbPath);
      const driverRecords = comparator.driver_executions || [];
      const knownDriverCost = branch => {
        const costs = driverRecords.filter(record => record.paired_branch === branch).map(record => record.usage?.monetary_total).filter(Number.isFinite);
        return costs.length ? costs.reduce((sum, cost) => sum + cost, 0) : null;
      };
      const delegatedDriverCost = knownDriverCost('delegated');
      const directDriverCost = knownDriverCost('direct');
      const driverBranches = new Set(driverRecords.map(record => record.paired_branch));
      const driverCostStatus = driverBranches.has('direct') && driverBranches.has('delegated')
        && driverRecords.every(record => record.usage?.monetary_status === 'complete' && Number.isFinite(record.usage?.monetary_total))
        ? 'complete'
        : driverRecords.length ? 'partial' : 'unknown';
      const delegatedCosts = [receipt.usage.monetary_total, repairAudit ? finalReceipt.usage.monetary_total : null, delegatedDriverCost].filter(Number.isFinite);
      const finalMode = repairAudit ? 'scout-repair' : 'scout';
      const expectedRow = {
        run_id: report.run_id,
        delegated_accepted: Number(recomputedFinalEvaluation.accepted),
        direct_accepted: Number(directAudit.evaluated.evaluation.accepted),
        delegated_accuracy: report.branch_metrics?.[finalMode]?.accuracy ?? null,
        direct_accuracy: directAudit.evaluated.evaluation.accuracy_score
          ?? (directAudit.evaluated.evaluation.accepted ? 1 : 0),
        delegated_known_cost: delegatedCosts.length ? delegatedCosts.reduce((sum, cost) => sum + cost, 0) : null,
        direct_known_cost: directDriverCost,
        direct_human_seconds: null,
        delegated_driver_known_cost: delegatedDriverCost,
        direct_driver_known_cost: directDriverCost,
        driver_cost_status: driverCostStatus,
      };
      if (rows.length !== 1 || canonical(rows[0]) !== canonical(expectedRow)) errors.push('projected paired comparison mismatch');
      else pairedComparison = rows[0];
    } catch (error) {
      errors.push(`paired projection audit failed (${error.message})`);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
} catch (error) {
  if (report.direct_comparator) errors.push(`direct comparator audit failed (${error.message})`);
}
const audit = {
  schema_version: 1,
  kind: 'governed-repo-scout-audit',
  run_id: report.run_id,
  status: errors.length ? 'invalid' : 'valid',
  receipt_admitted: receiptCheck.ok,
  retained_failure: receiptFailure.retained_failure,
  retained_failure_errors: receiptFailure.retained_failure_errors,
  verifier_passed: recomputedFinalEvaluation.verifier_passed,
  accepted: report.direct_comparator?.driver_execution_count
    ? Boolean(recomputedFinalEvaluation.accepted && directAudit?.evaluated?.evaluation?.accepted && directAudit?.review_evaluation?.accepted)
    : recomputedFinalEvaluation.accepted,
  verified_handles: recomputedFinalEvaluation.verified_handles,
  ...(semanticRubric ? { semantic_accuracy: recomputedFinalEvaluation.accuracy_score } : {}),
  ...(repairSummary ? {
    initial_verifier_passed: recomputedEvaluation.verifier_passed,
    initial_accepted: recomputedEvaluation.accepted,
    repair_audit: repairAudit,
  } : {}),
  direct_verifier_passed: directAudit?.evaluated?.evaluation?.verifier_passed ?? null,
  direct_accepted: directAudit?.evaluated?.evaluation?.accepted ?? null,
  direct_verified_handles: directAudit?.evaluated?.evaluation?.verified_handles ?? null,
  ...(semanticRubric ? { direct_semantic_accuracy: directAudit?.evaluated?.evaluation?.accuracy_score ?? null } : {}),
  direct_artifact_version: directArtifactVersion,
  driver_execution_audits: directAudit?.driver_executions || [],
  paired_comparison: pairedComparison,
  snapshot_hash: snapshotManifest.snapshot_hash,
  errors: [...new Set(errors)],
};
audit.audit_hash = hashObject(audit, ['audit_hash']);
let completeCostVector = null;
if (audit.status === 'valid' && completeCostInput) {
  try {
    completeCostVector = buildCompleteCostVectorFromRunAudit({
      report,
      task,
      auditHash: audit.audit_hash,
      ledgerEvents: ledger.events,
      completeCostInput,
      scoutSource: {
        receipt: finalReceipt,
        receiptBytes,
        receiptRef: path.relative(runRoot, receiptPath).replaceAll('\\', '/'),
        admitted: receiptCheck.ok,
        evaluation: finalStoredEvaluation,
        evaluationEvent: scoutEvaluationEvent,
      },
      driverSources: auditedDriverSources,
    });
  } catch (error) {
    audit.status = 'invalid';
    audit.errors = [...new Set([...audit.errors, `complete-cost vector construction failed (${error.message})`])];
    audit.audit_hash = hashObject(audit, ['audit_hash']);
  }
}
await atomicWrite(path.join(runRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
if (completeCostVector) {
  await atomicWrite(path.join(runRoot, 'complete-cost-vector.json'), `${JSON.stringify(completeCostVector, null, 2)}\n`);
}
process.stdout.write(`${JSON.stringify(audit)}\n`);
if (audit.status !== 'valid') process.exitCode = 2;
