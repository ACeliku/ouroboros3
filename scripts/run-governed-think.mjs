import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { createExecutionSandbox, listSandboxFiles, safeRelativePath } from '../lib/context-authority.mjs';
import { getContractTemplate } from '../lib/contract-registry.mjs';
import { EventLedger, preflightEventSequence, verifyLedger } from '../lib/event-ledger.mjs';
import { buildOmpRpcLaunch, ExecutionRuntime } from '../lib/execution-runtime.mjs';
import { parseOmpCapacity } from '../lib/omp-capacity.mjs';
import {
  createRepoScoutHostTools, createRepositorySnapshot, evaluateRepoScoutCompletion,
  validateRepoScoutTask,
} from '../lib/repo-scout-runner.mjs';
import { parseBoundSemanticRubric, verifySemanticRubricIsolation } from '../lib/semantic-rubric.mjs';
import { buildAuthorityManifest, buildOmpRuntimeConfig, buildSystemPrompt, metricsFromBranch, toolsHash } from '../lib/slice-orchestrator.mjs';
import {
  buildThinkEventPlan, buildThinkStageArtifact, buildThinkStageContext,
  buildThinkStageContract, parseBoundThinkProtocol,
} from '../lib/think-pipeline.mjs';

if (!process.argv.includes('--live')) {
  process.stdout.write(`${JSON.stringify({ status: 'not-run', reason: 'pass --live to execute the governed THINK protocol' })}\n`);
  process.exit(0);
}

const protocolArg = process.argv.indexOf('--protocol');
if (protocolArg < 0 || !process.argv[protocolArg + 1]) {
  throw new Error('--protocol requires an explicit repository-relative file');
}
const protocolRef = safeRelativePath(process.argv[protocolArg + 1]);
throw new Error('SIGNED_MEASUREMENT_LANE_REQUIRED: governed THINK execution remains unavailable before S7');

const root = process.cwd();
const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
if (status.trim()) throw new Error('live THINK execution requires a clean, committed worktree');
const executionCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const ompBin = process.env.OMP_BIN || path.join(process.env.LOCALAPPDATA || '', 'omp', 'omp.exe');
const observedVersion = execFileSync(ompBin, ['--version'], { encoding: 'utf8' }).trim();
if (!/(?:^|[/v])16\.4\.6$/.test(observedVersion)) throw new Error(`expected OMP 16.4.6, observed ${observedVersion}`);
const capacity = parseOmpCapacity(execFileSync(ompBin, ['usage'], { encoding: 'utf8' }));
if (!capacity.available) throw new Error(`OMP_CAPACITY_UNAVAILABLE: ${capacity.reason || capacity.status}`);

const committedBytes = (commit, relative) => execFileSync('git', ['show', `${commit}:${relative}`], { cwd: root });
execFileSync('git', ['ls-files', '--error-unmatch', protocolRef], { cwd: root, stdio: 'ignore' });
const protocolBytes = committedBytes(executionCommit, protocolRef);
const protocolJson = JSON.parse(protocolBytes.toString('utf8'));
const taskBytes = committedBytes(protocolJson.snapshot_repository_commit, protocolJson.task_ref);
const rubricBytes = committedBytes(protocolJson.snapshot_repository_commit, protocolJson.semantic_rubric_ref);
const baselineEvidenceBytes = committedBytes(executionCommit, protocolJson.baseline.evidence_ref);
const protocol = parseBoundThinkProtocol({ protocolBytes, taskBytes, rubricBytes, baselineEvidenceBytes });
const protocolHash = sha256(protocolBytes);
const task = JSON.parse(taskBytes.toString('utf8'));
const workerTask = structuredClone(task);
delete workerTask.semantic_rubric;
const template = await getContractTemplate(task.contract_template);
validateRepoScoutTask(task, template);
const semanticRubric = parseBoundSemanticRubric({ task, bytes: rubricBytes });
const runtimeConfig = buildOmpRuntimeConfig();
const runtimeConfigHash = sha256(runtimeConfig);
const controllerExtensionFile = path.join(root, '.omp', 'extensions', 'runtime-tool-wall.ts');
const controllerExtensionHash = sha256(committedBytes(executionCommit, '.omp/extensions/runtime-tool-wall.ts'));
const agentsBytes = committedBytes(executionCommit, 'AGENTS.md');
const runId = `${protocol.experiment_id}-${randomUUID()}`;
const runRoot = path.join(root, 'runs', runId);
const snapshotRoot = path.join(runRoot, 'snapshot');
await mkdir(runRoot, { recursive: true });
const snapshotManifest = await createRepositorySnapshot({
  repositoryRoot: root,
  snapshotRoot,
  repositoryCommit: protocol.snapshot_repository_commit,
  paths: task.snapshot_paths,
  readSource: relative => committedBytes(protocol.snapshot_repository_commit, relative),
});
if (snapshotManifest.snapshot_hash !== protocol.snapshot_hash) throw new Error('THINK snapshot hash differs from preregistration');
const semanticIsolation = await verifySemanticRubricIsolation({ task, rubric: semanticRubric, snapshotManifest, snapshotRoot });
if (!semanticIsolation.pass) throw new Error(`THINK_SEMANTIC_EXPOSURE: ${semanticIsolation.errors.join('; ')}`);
await atomicWrite(path.join(runRoot, 'protocol.json'), protocolBytes);
await atomicWrite(path.join(runRoot, 'task.json'), taskBytes);
await atomicWrite(path.join(runRoot, 'semantic-rubric.json'), rubricBytes);
await atomicWrite(path.join(runRoot, 'snapshot-manifest.json'), `${JSON.stringify(snapshotManifest, null, 2)}\n`);
await atomicWrite(path.join(runRoot, 'base-task-contract.json'), `${JSON.stringify(template.definition, null, 2)}\n`);

const plannedEvents = buildThinkEventPlan(protocol);
preflightEventSequence(plannedEvents.map(([event_kind, gate_type], index) => ({
  event_id: `${runId}-preflight-${String(index + 1).padStart(3, '0')}`,
  event_kind,
  run_id: runId,
  gate_type,
  payload: {},
})), { repositoryCommit: executionCommit, policyVersion: protocol.protocol_id });
const ledger = new EventLedger(path.join(runRoot, 'events.jsonl'), { repositoryCommit: executionCommit, policyVersion: protocol.protocol_id });
let sequence = 0;
let plannedCursor = 0;
let lastEvent = null;
const eventId = () => `${runId}-event-${String(++sequence).padStart(3, '0')}`;
async function record(eventKind, gateType, payload, explicitId = eventId()) {
  const planned = plannedEvents[plannedCursor++];
  if (!planned || planned[0] !== eventKind || planned[1] !== gateType) {
    throw new Error(`THINK ledger diverged from preflight at offset ${plannedCursor - 1}`);
  }
  const event = await ledger.append({
    event_id: explicitId,
    event_kind: eventKind,
    run_id: runId,
    gate_type: gateType,
    timestamp: new Date().toISOString(),
    parent_event_id: lastEvent?.event_id || null,
    payload,
  });
  lastEvent = event;
  return event;
}

await record('gate_opened', 'problem_representation', {
  experiment_id: protocol.experiment_id,
  protocol_hash: protocolHash,
  task_hash: protocol.task_hash,
  snapshot_hash: protocol.snapshot_hash,
  snapshot_repository_commit: protocol.snapshot_repository_commit,
  semantic_rubric_hash: protocol.semantic_rubric_hash,
  base_contract_hash: template.contract_hash,
  baseline_audit_hash: protocol.baseline.audit_hash,
});
await record('decision_recorded', 'decomposition', {
  candidates: ['single-pass-direct', 'single-pass-scout', 'fixed-governed-think'],
  selected_action: 'fixed-governed-think',
  selected_reason: 'E1-011 preserved zero semantic accuracy for both single-pass branches; complementary roles test whether fixed context disclosure changes coverage',
  stage_order: protocol.stages.map(stage => stage.stage_id),
  adaptive_fan_out: false,
  repair_round_limit: 0,
  human_correction: null,
});

const hostTools = createRepoScoutHostTools(snapshotRoot, snapshotManifest, { maxBytes: 65536 });
const toolHash = toolsHash(hostTools);
const childEnv = { ...process.env };
delete childEnv.OPENAI_API_KEY;
const stageArtifacts = new Map();
const stageResults = [];
const branchMetrics = {};

for (const stage of protocol.stages) {
  const stageRoot = path.join(runRoot, stage.stage_id);
  const frozen = await verifyLedger(ledger.file, ledger.headFile);
  const stateRef = { ledger_offset: frozen.count - 1, event_hash: frozen.tail_hash };
  const contextEventId = eventId();
  const stageContract = buildThinkStageContract({ protocolHash, taskHash: protocol.task_hash, baseContractHash: template.contract_hash, stage });
  const stageContractHash = sha256(canonical(stageContract));
  const context = buildThinkStageContext({
    runId,
    gateEventId: contextEventId,
    stage,
    protocol,
    task,
    stageContractHash,
    snapshotManifest,
    predecessorArtifacts: stageArtifacts,
    stateRef,
    createdAt: new Date().toISOString(),
  });
  const roleBytes = committedBytes(executionCommit, stage.role_contract);
  const roleContractHash = sha256(roleBytes);
  const systemPrompt = buildSystemPrompt(`${roleBytes.toString('utf8')}\n\nPROJECT AUTHORITY:\n${agentsBytes.toString('utf8')}`);
  const systemPromptHash = sha256(systemPrompt);
  const sandbox = await createExecutionSandbox(path.join(stageRoot, 'sandbox'), {
    'SYSTEM.md': systemPrompt,
    'context.md': context.rendered,
    'task.json': `${JSON.stringify(workerTask, null, 2)}\n`,
    'stage.json': `${JSON.stringify({ stage_id: stage.stage_id, objective: stage.objective, receives: stage.receives }, null, 2)}\n`,
    'contract.json': `${JSON.stringify(stageContract, null, 2)}\n`,
    'runtime.yml': runtimeConfig,
  });
  const authority = buildAuthorityManifest({
    mode: `think-${stage.stage_id}`,
    sandboxFiles: await listSandboxFiles(sandbox),
    hostTools,
    runtimePolicy: { policy_version: protocol.protocol_id },
    systemPromptHash,
    runtimeConfigHash,
    controllerExtensionHash,
  });
  await atomicWrite(path.join(stageRoot, 'authority.json'), `${JSON.stringify(authority.authority, null, 2)}\n`);
  await atomicWrite(path.join(stageRoot, 'context-manifest.json'), `${JSON.stringify(context.manifest, null, 2)}\n`);
  await atomicWrite(path.join(stageRoot, 'rendered-context.md'), context.rendered);
  await atomicWrite(path.join(stageRoot, 'task-contract.json'), `${JSON.stringify(stageContract, null, 2)}\n`);
  const predecessorHashes = Object.fromEntries(stage.receives.map(stageId => [stageId, sha256(canonical(stageArtifacts.get(stageId)))]));
  await record('context_compiled', 'context_compilation', {
    stage: stage.stage_id,
    profile: stage.profile,
    frozen_state_ref: stateRef,
    context_manifest_hash: context.manifestHash,
    context_hash: context.contextHash,
    stage_contract_hash: stageContractHash,
    snapshot_hash: snapshotManifest.snapshot_hash,
    predecessor_artifact_hashes: predecessorHashes,
    disclosed_stages: [...stage.receives],
    authority_hash: authority.authorityHash,
    tools_hash: toolHash,
  }, contextEventId);
  const delegationId = `${runId}-${stage.stage_id}`;
  const expected = {
    delegation_id: delegationId,
    profile: stage.profile,
    provider: stage.provider,
    model: stage.model,
    thinking: stage.thinking,
    role_contract_hash: roleContractHash,
    contract_hash: stageContractHash,
    context_manifest_hash: context.manifestHash,
    context_hash: context.contextHash,
    tools_hash: toolHash,
    authority_hash: authority.authorityHash,
    output_budget_chars: stage.output_budget_chars,
  };
  await record('delegation_started', 'execution', {
    stage: stage.stage_id,
    delegation_id: delegationId,
    profile: stage.profile,
    contract_hash: stageContractHash,
    context_hash: context.contextHash,
    expected_route: `${stage.provider}/${stage.model}:${stage.thinking}`,
    adaptive_fan_out: false,
  });
  const launch = buildOmpRpcLaunch({
    ompBin,
    cwd: sandbox,
    model: `${stage.provider}/${stage.model}`,
    thinking: stage.thinking,
    systemPromptFile: path.join(sandbox, 'SYSTEM.md'),
    configFile: path.join(sandbox, 'runtime.yml'),
    extensionFile: controllerExtensionFile,
    env: childEnv,
  });
  const runtime = new ExecutionRuntime({ launch, runtimeName: 'omp', runtimeVersion: '16.4.6', timeoutMs: 180000 });
  const started = Date.now();
  const outcome = await runtime.execute({ ...expected, prompt: context.rendered, runtimeRoot: path.join(stageRoot, 'runtime'), hostTools });
  await record('model_usage_recorded', 'execution', {
    stage: stage.stage_id,
    delegation_id: delegationId,
    receipt_hash: outcome.receipt.receipt_hash,
    usage: outcome.receipt.usage,
    tool_calls: outcome.receipt.tool_calls.length,
    runtime_status: outcome.status,
  });
  const verificationStarted = Date.now();
  const evaluation = outcome.status === 'completed'
    ? await evaluateRepoScoutCompletion({
      text: outcome.receipt.result.text,
      snapshotRoot,
      template,
      task,
      semanticRubric: stage.semantic_final ? semanticRubric : null,
      delegationId,
      toolCalls: outcome.receipt.tool_calls,
      outputBudgetChars: stage.output_budget_chars,
    })
    : failureEvaluation(delegationId, outcome.error || 'THINK stage receipt was not admitted');
  const finished = Date.now();
  evaluation.controller_metrics = {
    branch_latency_ms: finished - started,
    runtime_latency_ms: Date.parse(outcome.receipt.lifecycle.finished_at) - Date.parse(outcome.receipt.lifecycle.started_at),
    verification_latency_ms: finished - verificationStarted,
    repair_count: 0,
    retry_count: 0,
    escalation_count: evaluation.accepted ? 0 : 1,
    human_correction: null,
  };
  evaluation.evaluation_hash = hashObject(evaluation, ['evaluation_hash']);
  await atomicWrite(path.join(stageRoot, 'evaluation.json'), `${JSON.stringify(evaluation, null, 2)}\n`);
  await record('delegation_finished', 'acceptance_escalation', {
    stage: stage.stage_id,
    delegation_id: delegationId,
    runtime_status: outcome.status,
    result_hash: outcome.receipt.result.hash,
    output_chars: outcome.receipt.result.chars,
    within_budget: outcome.receipt.result.within_budget,
  });
  await record('evaluation_recorded', 'verification', {
    stage: stage.stage_id,
    delegation_id: delegationId,
    evaluation_hash: evaluation.evaluation_hash,
    schema_valid: evaluation.schema_valid,
    verifier_passed: evaluation.verifier_passed,
    verified_handles: evaluation.verified_handles,
    accepted: evaluation.accepted,
    accuracy_score: evaluation.accuracy_score ?? (evaluation.accepted ? 1 : 0),
    failure_class: evaluation.failure_class,
    final_semantic: stage.semantic_final,
  });
  const artifact = buildThinkStageArtifact({
    stageId: stage.stage_id,
    receipt: outcome.receipt,
    evaluation,
    maxChars: protocol.context_policy.max_predecessor_artifact_chars,
  });
  const artifactHash = sha256(canonical(artifact));
  await atomicWrite(path.join(stageRoot, 'stage-artifact.json'), `${JSON.stringify(artifact, null, 2)}\n`);
  stageArtifacts.set(stage.stage_id, artifact);
  branchMetrics[stage.stage_id] = metricsFromBranch({ receipt: outcome.receipt, evaluation, manifest: context.manifest, staleAtoms: 0, controllerMetrics: evaluation.controller_metrics });
  stageResults.push({
    stage_id: stage.stage_id,
    actor_kind: stage.actor_kind,
    profile: stage.profile,
    delegation_id: delegationId,
    receipt_hash: outcome.receipt.receipt_hash,
    evaluation_hash: evaluation.evaluation_hash,
    stage_artifact_hash: artifactHash,
    context_manifest_hash: context.manifestHash,
    context_hash: context.contextHash,
    stage_contract_hash: stageContractHash,
    runtime_status: outcome.status,
    accepted: evaluation.accepted,
    accuracy: evaluation.accuracy_score ?? (evaluation.accepted ? 1 : 0),
    verified_handles: evaluation.verified_handles,
    usage: structuredClone(outcome.receipt.usage),
  });
}

const runAccepted = stageResults.every(stage => stage.runtime_status === 'completed' && stage.accepted === true)
  && stageResults.at(-1).accuracy >= protocol.minimum_semantic_accuracy;
const providerCostComplete = stageResults.every(stage => stage.usage.monetary_status === 'complete' && Number.isFinite(stage.usage.monetary_total));
const providerCostTotal = providerCostComplete ? stageResults.reduce((sum, stage) => sum + stage.usage.monetary_total, 0) : null;
await record('run_finished', 'trajectory_review', {
  experiment_id: protocol.experiment_id,
  accepted: runAccepted,
  final_semantic_accuracy: stageResults.at(-1).accuracy,
  minimum_semantic_accuracy: protocol.minimum_semantic_accuracy,
  provider_cost_complete: providerCostComplete,
  repair_count: 0,
  retry_count: 0,
  phase_2_gate_passed: false,
});
if (plannedCursor !== plannedEvents.length) throw new Error('THINK ledger sequence ended before the preflight plan');
const closedLedger = await verifyLedger(ledger.file, ledger.headFile);
const report = {
  schema_version: 1,
  kind: 'governed-think-report',
  experiment_id: protocol.experiment_id,
  protocol_ref: protocolRef,
  protocol_hash: protocolHash,
  run_id: runId,
  execution_commit: executionCommit,
  snapshot_repository_commit: protocol.snapshot_repository_commit,
  runtime: observedVersion,
  capacity_preflight: capacity,
  task_id: task.task_id,
  task_hash: protocol.task_hash,
  snapshot_hash: snapshotManifest.snapshot_hash,
  semantic_rubric_hash: protocol.semantic_rubric_hash,
  base_contract_hash: template.contract_hash,
  context_policy_version: protocol.context_policy.policy_version,
  stage_results: stageResults,
  branch_metrics: branchMetrics,
  final_stage: 'synthesis',
  final_delegation_id: stageResults.at(-1).delegation_id,
  final_semantic_accuracy: stageResults.at(-1).accuracy,
  minimum_semantic_accuracy: protocol.minimum_semantic_accuracy,
  provider_cost_status: providerCostComplete ? 'complete' : 'unknown',
  provider_cost_total_usd: providerCostTotal,
  human_cost_treatment: protocol.human_cost_treatment,
  baseline: protocol.baseline,
  repair_count: 0,
  retry_count: 0,
  accepted: runAccepted,
  phase_2_gate_passed: false,
  ledger: { event_count: closedLedger.count, tail_hash: closedLedger.tail_hash, ledger_sha256: closedLedger.ledger_sha256 },
  raw_runtime_root: runRoot,
};
report.report_hash = hashObject(report, ['report_hash']);
await atomicWrite(path.join(runRoot, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
if (!runAccepted) process.exitCode = 2;

function failureEvaluation(delegationId, error) {
  const value = {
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
    errors: [error],
  };
  value.evaluation_hash = hashObject(value, ['evaluation_hash']);
  return value;
}
