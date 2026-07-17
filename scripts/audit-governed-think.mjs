import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { DatabaseSync } from 'node:sqlite';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { listSandboxFiles } from '../lib/context-authority.mjs';
import { getContractTemplate } from '../lib/contract-registry.mjs';
import { verifyLedger } from '../lib/event-ledger.mjs';
import { verifyExecutionReceipt } from '../lib/execution-receipt.mjs';
import { loadKnowledgeCorpus, rebuildCorpusProjection } from '../lib/relational-foundation.mjs';
import {
  createRepoScoutHostTools, evaluateRepoScoutCompletion, validateRepoScoutTask,
  verifyRepositorySnapshot,
} from '../lib/repo-scout-runner.mjs';
import { ingestPreservedRuns } from '../lib/run-projection.mjs';
import { parseBoundSemanticRubric, verifySemanticRubricIsolation } from '../lib/semantic-rubric.mjs';
import { buildOmpRuntimeConfig, buildSystemPrompt, toolsHash } from '../lib/slice-orchestrator.mjs';
import {
  buildThinkEventPlan, buildThinkStageArtifact, buildThinkStageContext,
  buildThinkStageContract, parseBoundThinkProtocol,
} from '../lib/think-pipeline.mjs';

const runRoot = path.resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('usage: npm run think:audit -- runs/<run-id>');
const root = process.cwd();
const report = JSON.parse(await readFile(path.join(runRoot, 'report.json'), 'utf8'));
const protocolBytes = await readFile(path.join(runRoot, 'protocol.json'));
const taskBytes = await readFile(path.join(runRoot, 'task.json'));
const rubricBytes = await readFile(path.join(runRoot, 'semantic-rubric.json'));
const snapshotManifest = JSON.parse(await readFile(path.join(runRoot, 'snapshot-manifest.json'), 'utf8'));
const baseTaskContract = JSON.parse(await readFile(path.join(runRoot, 'base-task-contract.json'), 'utf8'));
const committedBytes = (commit, relative) => execFileSync('git', ['show', `${commit}:${relative}`], { cwd: root });
const baselineEvidenceBytes = committedBytes(report.execution_commit, JSON.parse(protocolBytes).baseline.evidence_ref);
const protocol = parseBoundThinkProtocol({ protocolBytes, taskBytes, rubricBytes, baselineEvidenceBytes });
const task = JSON.parse(taskBytes.toString('utf8'));
const workerTask = structuredClone(task);
delete workerTask.semantic_rubric;
const semanticRubric = parseBoundSemanticRubric({ task, bytes: rubricBytes });
const template = await getContractTemplate(task.contract_template);
validateRepoScoutTask(task, template);
const errors = [];

if (!protocolBytes.equals(committedBytes(report.execution_commit, report.protocol_ref))) errors.push('protocol differs from execution commit');
if (!taskBytes.equals(committedBytes(report.snapshot_repository_commit, protocol.task_ref))) errors.push('task differs from snapshot commit');
if (!rubricBytes.equals(committedBytes(report.snapshot_repository_commit, protocol.semantic_rubric_ref))) errors.push('rubric differs from snapshot commit');
if (canonical(baseTaskContract) !== canonical(template.definition) || report.base_contract_hash !== template.contract_hash) errors.push('base evidence contract binding mismatch');
if (report.report_hash !== hashObject(report, ['report_hash'])) errors.push('report hash mismatch');
if (report.run_id !== path.basename(runRoot)) errors.push('report run id mismatch');
if (report.protocol_hash !== sha256(protocolBytes)) errors.push('report protocol hash mismatch');
if (report.task_hash !== protocol.task_hash || report.snapshot_hash !== protocol.snapshot_hash
  || report.semantic_rubric_hash !== protocol.semantic_rubric_hash) errors.push('report task, snapshot, or rubric binding mismatch');

const snapshotRoot = path.join(runRoot, 'snapshot');
const snapshot = await verifyRepositorySnapshot({ snapshotRoot, manifest: snapshotManifest });
errors.push(...snapshot.errors);
if (snapshotManifest.repository_commit !== protocol.snapshot_repository_commit || snapshotManifest.snapshot_hash !== protocol.snapshot_hash) errors.push('snapshot preregistration mismatch');
for (const entry of snapshotManifest.files) {
  try {
    if (sha256(committedBytes(protocol.snapshot_repository_commit, entry.path)) !== entry.sha256) errors.push(`${entry.path}: snapshot differs from source commit`);
  } catch (error) {
    errors.push(`${entry.path}: source commit verification failed (${error.message})`);
  }
}
const isolation = await verifySemanticRubricIsolation({ task, rubric: semanticRubric, snapshotManifest, snapshotRoot });
errors.push(...isolation.errors);

const ledger = await verifyLedger(path.join(runRoot, 'events.jsonl'), path.join(runRoot, 'events.jsonl.head.json'));
if (report.ledger.event_count !== ledger.count || report.ledger.tail_hash !== ledger.tail_hash || report.ledger.ledger_sha256 !== ledger.ledger_sha256) errors.push('report ledger binding mismatch');
const expectedPlan = buildThinkEventPlan(protocol);
if (ledger.count !== expectedPlan.length) errors.push('THINK ledger event count mismatch');
for (const [index, [eventKind, gateType]] of expectedPlan.entries()) {
  if (ledger.events[index]?.event_kind !== eventKind || ledger.events[index]?.gate_type !== gateType) errors.push(`THINK ledger plan mismatch at ${index}`);
}

const hostTools = createRepoScoutHostTools(snapshotRoot, snapshotManifest, { maxBytes: 65536 });
const toolHash = toolsHash(hostTools);
const runtimeConfig = buildOmpRuntimeConfig();
const runtimeConfigHash = sha256(runtimeConfig);
const controllerExtensionHash = sha256(committedBytes(report.execution_commit, '.omp/extensions/runtime-tool-wall.ts'));
const agentsBytes = committedBytes(report.execution_commit, 'AGENTS.md');
const stageArtifacts = new Map();
const stageAudits = [];
let providerCostComplete = true;
let providerCostTotal = 0;

for (const [index, stage] of protocol.stages.entries()) {
  const stageRoot = path.join(runRoot, stage.stage_id);
  const storedContract = JSON.parse(await readFile(path.join(stageRoot, 'task-contract.json'), 'utf8'));
  const storedManifest = JSON.parse(await readFile(path.join(stageRoot, 'context-manifest.json'), 'utf8'));
  const storedRendered = await readFile(path.join(stageRoot, 'rendered-context.md'), 'utf8');
  const storedAuthority = JSON.parse(await readFile(path.join(stageRoot, 'authority.json'), 'utf8'));
  const storedEvaluation = JSON.parse(await readFile(path.join(stageRoot, 'evaluation.json'), 'utf8'));
  const storedArtifact = JSON.parse(await readFile(path.join(stageRoot, 'stage-artifact.json'), 'utf8'));
  const delegationId = `${report.run_id}-${stage.stage_id}`;
  const receipt = JSON.parse(await readFile(path.join(stageRoot, 'runtime', `${delegationId}.receipt.json`), 'utf8'));
  const rawEvents = await readFile(path.join(stageRoot, 'runtime', `${delegationId}.events.jsonl`));
  const expectedContract = buildThinkStageContract({
    protocolHash: report.protocol_hash,
    taskHash: protocol.task_hash,
    baseContractHash: template.contract_hash,
    stage,
  });
  const stageContractHash = sha256(canonical(expectedContract));
  if (canonical(storedContract) !== canonical(expectedContract)) errors.push(`${stage.stage_id}: stage contract mismatch`);
  const contextEvent = ledger.events.find(event => event.event_id === storedManifest.gate_event_id);
  const expectedContext = buildThinkStageContext({
    runId: report.run_id,
    gateEventId: storedManifest.gate_event_id,
    stage,
    protocol,
    task,
    stageContractHash,
    snapshotManifest,
    predecessorArtifacts: stageArtifacts,
    stateRef: storedManifest.state_ref,
    createdAt: storedManifest.created_at,
  });
  if (canonical(storedManifest) !== canonical(expectedContext.manifest) || storedRendered !== expectedContext.rendered) errors.push(`${stage.stage_id}: context reconstruction mismatch`);
  const predecessorHashes = Object.fromEntries(stage.receives.map(stageId => [stageId, sha256(canonical(stageArtifacts.get(stageId)))]));
  if (!contextEvent || contextEvent.payload?.stage !== stage.stage_id
    || contextEvent.payload?.context_manifest_hash !== expectedContext.manifestHash
    || canonical(contextEvent.payload?.predecessor_artifact_hashes || {}) !== canonical(predecessorHashes)
    || canonical(contextEvent.payload?.disclosed_stages || []) !== canonical(stage.receives)) errors.push(`${stage.stage_id}: context ledger binding mismatch`);

  const roleBytes = committedBytes(report.execution_commit, stage.role_contract);
  const systemPrompt = buildSystemPrompt(`${roleBytes.toString('utf8')}\n\nPROJECT AUTHORITY:\n${agentsBytes.toString('utf8')}`);
  const sandbox = path.join(stageRoot, 'sandbox');
  if (canonical(await listSandboxFiles(sandbox)) !== canonical(storedAuthority.sandbox_files)) errors.push(`${stage.stage_id}: sandbox inventory mismatch`);
  if (sha256(await readFile(path.join(sandbox, 'SYSTEM.md'))) !== storedAuthority.system_prompt_hash || sha256(systemPrompt) !== storedAuthority.system_prompt_hash) errors.push(`${stage.stage_id}: system prompt mismatch`);
  if (sha256(await readFile(path.join(sandbox, 'runtime.yml'))) !== runtimeConfigHash) errors.push(`${stage.stage_id}: runtime config mismatch`);
  if (canonical(JSON.parse(await readFile(path.join(sandbox, 'task.json'), 'utf8'))) !== canonical(workerTask)) errors.push(`${stage.stage_id}: worker task disclosure mismatch`);
  if (canonical(JSON.parse(await readFile(path.join(sandbox, 'contract.json'), 'utf8'))) !== canonical(expectedContract)) errors.push(`${stage.stage_id}: sandbox contract mismatch`);
  if (storedAuthority.controller_extension_hash !== controllerExtensionHash || canonical(storedAuthority.host_tools) !== canonical(hostTools.map(({ execute: ignored, ...definition }) => definition))) errors.push(`${stage.stage_id}: authority mismatch`);

  const receiptExpected = {
    delegation_id: delegationId,
    profile: stage.profile,
    provider: stage.provider,
    model: stage.model,
    thinking: stage.thinking,
    role_contract_hash: sha256(roleBytes),
    contract_hash: stageContractHash,
    context_manifest_hash: expectedContext.manifestHash,
    context_hash: expectedContext.contextHash,
    tools_hash: toolHash,
    authority_hash: sha256(canonical(storedAuthority)),
    output_budget_chars: stage.output_budget_chars,
    observed_tools: storedAuthority.host_tools.map(tool => tool.name).sort(),
  };
  const receiptCheck = verifyExecutionReceipt(receipt, receiptExpected);
  errors.push(...receiptCheck.errors.map(error => `${stage.stage_id}: ${error}`));
  if (sha256(rawEvents) !== receipt.raw_events.sha256 || rawEvents.toString('utf8').trimEnd().split('\n').filter(Boolean).length !== receipt.raw_events.count) errors.push(`${stage.stage_id}: raw event binding mismatch`);
  const recomputedEvaluation = receiptCheck.ok
    ? await evaluateRepoScoutCompletion({
      text: receipt.result.text,
      snapshotRoot,
      template,
      task,
      semanticRubric: stage.semantic_final ? semanticRubric : null,
      delegationId,
      toolCalls: receipt.tool_calls,
      outputBudgetChars: stage.output_budget_chars,
    })
    : failureEvaluation(delegationId, receiptCheck.errors);
  for (const key of ['contract_complete', 'schema_valid', 'binding_valid', 'verifier_executed', 'verifier_passed', 'repair_required', 'accepted', 'failure_class', 'verified_handles', 'accuracy_score']) {
    if (storedEvaluation[key] !== recomputedEvaluation[key]) errors.push(`${stage.stage_id}: evaluation ${key} mismatch`);
  }
  if (canonical(storedEvaluation.errors) !== canonical(recomputedEvaluation.errors)
    || canonical(storedEvaluation.semantic ?? null) !== canonical(recomputedEvaluation.semantic ?? null)) errors.push(`${stage.stage_id}: evaluation result mismatch`);
  if (storedEvaluation.evaluation_hash !== hashObject(storedEvaluation, ['evaluation_hash'])) errors.push(`${stage.stage_id}: stored evaluation hash mismatch`);
  const expectedArtifact = buildThinkStageArtifact({
    stageId: stage.stage_id,
    receipt,
    evaluation: storedEvaluation,
    maxChars: protocol.context_policy.max_predecessor_artifact_chars,
  });
  if (canonical(storedArtifact) !== canonical(expectedArtifact)) errors.push(`${stage.stage_id}: predecessor artifact mismatch`);
  stageArtifacts.set(stage.stage_id, expectedArtifact);

  const reportStage = report.stage_results[index];
  if (!reportStage || reportStage.stage_id !== stage.stage_id
    || reportStage.receipt_hash !== receipt.receipt_hash
    || reportStage.evaluation_hash !== storedEvaluation.evaluation_hash
    || reportStage.stage_artifact_hash !== sha256(canonical(expectedArtifact))
    || reportStage.context_manifest_hash !== expectedContext.manifestHash
    || reportStage.stage_contract_hash !== stageContractHash
    || reportStage.accepted !== storedEvaluation.accepted
    || reportStage.accuracy !== (storedEvaluation.accuracy_score ?? (storedEvaluation.accepted ? 1 : 0))
    || canonical(reportStage.usage) !== canonical(receipt.usage)) errors.push(`${stage.stage_id}: report stage binding mismatch`);
  const lifecycleEvents = ['delegation_started', 'model_usage_recorded', 'delegation_finished', 'evaluation_recorded']
    .map(kind => ledger.events.find(event => event.event_kind === kind && event.payload?.delegation_id === delegationId));
  if (lifecycleEvents.some(event => !event) || lifecycleEvents[1]?.payload?.receipt_hash !== receipt.receipt_hash
    || lifecycleEvents[3]?.payload?.evaluation_hash !== storedEvaluation.evaluation_hash) errors.push(`${stage.stage_id}: ledger lifecycle mismatch`);
  if (receipt.usage.monetary_status !== 'complete' || !Number.isFinite(receipt.usage.monetary_total)) providerCostComplete = false;
  else providerCostTotal += receipt.usage.monetary_total;
  stageAudits.push({
    stage_id: stage.stage_id,
    profile: stage.profile,
    receipt_admitted: receiptCheck.ok,
    accepted: recomputedEvaluation.accepted,
    accuracy: recomputedEvaluation.accuracy_score ?? (recomputedEvaluation.accepted ? 1 : 0),
    verified_handles: recomputedEvaluation.verified_handles,
    predecessor_artifact_hash: sha256(canonical(expectedArtifact)),
    errors: receiptCheck.errors,
  });
}

const finalAudit = stageAudits.at(-1);
const recomputedAccepted = stageAudits.every(stage => stage.receipt_admitted && stage.accepted)
  && finalAudit.accuracy >= protocol.minimum_semantic_accuracy;
if (report.final_stage !== 'synthesis' || report.final_delegation_id !== `${report.run_id}-synthesis`
  || report.final_semantic_accuracy !== finalAudit.accuracy || report.accepted !== recomputedAccepted) errors.push('final THINK disposition mismatch');
if (report.provider_cost_status !== (providerCostComplete ? 'complete' : 'unknown')
  || report.provider_cost_total_usd !== (providerCostComplete ? providerCostTotal : null)) errors.push('THINK provider cost mismatch');
if (report.repair_count !== 0 || report.retry_count !== 0) errors.push('THINK report contains repair or retry');

let projection = null;
const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-think-audit-'));
try {
  const runsRoot = path.join(temp, 'runs');
  await mkdir(runsRoot);
  await cp(runRoot, path.join(runsRoot, report.run_id), { recursive: true });
  const dbPath = path.join(temp, 'projection.sqlite');
  const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
  await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
  await ingestPreservedRuns(dbPath, runsRoot);
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const run = { ...db.prepare('SELECT final_accuracy, final_acceptance, total_monetary_cost FROM run WHERE run_id = ?').get(report.run_id) };
    const usage = db.prepare('SELECT component_type, monetary_estimate FROM resource_usage WHERE run_id = ? ORDER BY component_type, resource_usage_id').all(report.run_id).map(row => ({ ...row }));
    projection = { run, usage };
    if (run.final_accuracy !== finalAudit.accuracy || run.final_acceptance !== Number(recomputedAccepted)
      || usage.length !== protocol.stages.length
      || Math.abs(usage.reduce((sum, row) => sum + row.monetary_estimate, 0) - providerCostTotal) > 1e-12) errors.push('THINK SQL projection mismatch');
  } finally {
    db.close();
  }
} catch (error) {
  errors.push(`THINK projection audit failed (${error.message})`);
} finally {
  await rm(temp, { recursive: true, force: true });
}

const audit = {
  schema_version: 1,
  kind: 'governed-think-audit',
  run_id: report.run_id,
  status: errors.length ? 'invalid' : 'valid',
  protocol_hash: report.protocol_hash,
  snapshot_hash: report.snapshot_hash,
  context_policy_version: protocol.context_policy.policy_version,
  stage_audits: stageAudits,
  final_semantic_accuracy: finalAudit.accuracy,
  minimum_semantic_accuracy: protocol.minimum_semantic_accuracy,
  accepted: recomputedAccepted,
  provider_cost_status: providerCostComplete ? 'complete' : 'unknown',
  provider_cost_total_usd: providerCostComplete ? providerCostTotal : null,
  repair_count: 0,
  retry_count: 0,
  projection,
  errors: [...new Set(errors)],
};
audit.audit_hash = hashObject(audit, ['audit_hash']);
await atomicWrite(path.join(runRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(audit)}\n`);
if (audit.status !== 'valid') process.exitCode = 2;

function failureEvaluation(delegationId, receiptErrors) {
  return {
    schema_version: 1,
    kind: 'controller-evaluation',
    evaluator_version: 'think-stage-infrastructure-v1',
    delegation_id: delegationId,
    contract_complete: false,
    schema_valid: false,
    binding_valid: false,
    verifier_executed: false,
    verifier_passed: false,
    repair_required: false,
    accepted: false,
    failure_class: 'infrastructure',
    verified_handles: 0,
    errors: receiptErrors,
  };
}
