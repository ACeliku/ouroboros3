import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  buildBoundedRepairSummary, buildRepairContext, buildRepairPrompt,
  buildScoutEventPlans, decideBoundedRepair,
} from '../lib/bounded-repair.mjs';
import { createExecutionSandbox, listSandboxFiles, safeRelativePath } from '../lib/context-authority.mjs';
import { getContractTemplate } from '../lib/contract-registry.mjs';
import { parseTaskCompleteCostInput } from '../lib/complete-cost-input.mjs';
import { buildDirectComparator, buildObservedDirectComparator, evaluateDirectPlan } from '../lib/direct-comparator.mjs';
import { buildDriverExecutionRecord } from '../lib/driver-usage.mjs';
import { EventLedger, preflightEventSequence, verifyLedger } from '../lib/event-ledger.mjs';
import { buildOmpRpcLaunch, ExecutionRuntime } from '../lib/execution-runtime.mjs';
import { parseOmpCapacity } from '../lib/omp-capacity.mjs';
import {
  buildDriverReviewContext, buildDriverReviewPrompt, DRIVER_REVIEW_CONTRACT,
  DRIVER_REVIEW_CONTRACT_HASH, evaluateDriverReview,
} from '../lib/paired-driver.mjs';
import {
  buildRepoScoutContext, buildRepoScoutPrompt, createRepositorySnapshot,
  createRepoScoutHostTools, evaluateRepoScoutCompletion, validateRepoScoutTask,
} from '../lib/repo-scout-runner.mjs';
import { parseBoundSemanticRubric, verifySemanticRubricIsolation } from '../lib/semantic-rubric.mjs';
import { buildAuthorityManifest, buildOmpRuntimeConfig, buildSystemPrompt, metricsFromBranch, toolsHash } from '../lib/slice-orchestrator.mjs';

if (!process.argv.includes('--live')) {
  process.stdout.write(`${JSON.stringify({ status: 'not-run', reason: 'pass --live to spend one governed E1 scout task' })}\n`);
  process.exit(0);
}

const taskArg = process.argv.indexOf('--task');
const taskInput = taskArg >= 0 ? process.argv[taskArg + 1] : null;
if (!taskInput) throw new Error('--task requires an explicit repository-relative task file');
throw new Error('SIGNED_MEASUREMENT_LANE_REQUIRED: governed scout execution remains unavailable before S7');

const root = process.cwd();
const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
if (status.trim()) throw new Error('live scout requires a clean, committed worktree');
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const ompBin = process.env.OMP_BIN || path.join(process.env.LOCALAPPDATA || '', 'omp', 'omp.exe');
const observedVersion = execFileSync(ompBin, ['--version'], { encoding: 'utf8' }).trim();
if (!/(?:^|[/v])16\.4\.6$/.test(observedVersion)) throw new Error(`expected OMP 16.4.6, observed ${observedVersion}`);
const capacity = parseOmpCapacity(execFileSync(ompBin, ['usage'], { encoding: 'utf8' }));
if (!capacity.available) throw new Error(`OMP_CAPACITY_UNAVAILABLE: ${capacity.reason || capacity.status}`);

const runtimePolicy = JSON.parse(await readFile(path.join(root, 'registry', 'runtime-policy.json'), 'utf8'));
const measureDriver = process.argv.includes('--measure-driver');
const allowRepair = process.argv.includes('--allow-repair');
const driverPolicy = measureDriver
  ? JSON.parse(await readFile(path.join(root, 'registry', 'driver-runtime-policy.json'), 'utf8'))
  : null;
const costPolicy = JSON.parse(await readFile(path.join(root, 'registry', 'cost-policy.json'), 'utf8'));
const taskRelative = safeRelativePath(taskInput);
const directArg = process.argv.indexOf('--direct');
if (directArg >= 0 && !process.argv[directArg + 1]) throw new Error('--direct requires a repository-relative Driver result plan');
const directRelative = directArg >= 0 ? safeRelativePath(process.argv[directArg + 1]) : null;
if (measureDriver && directRelative) throw new Error('--measure-driver and --direct are mutually exclusive');
const taskPath = path.join(root, taskRelative);
execFileSync('git', ['ls-files', '--error-unmatch', taskRelative], { cwd: root, stdio: 'ignore' });
const taskBytes = await readFile(taskPath);
const task = JSON.parse(taskBytes.toString('utf8'));
const workerTask = structuredClone(task);
delete workerTask.semantic_rubric;
delete workerTask.complete_cost;
const directPlan = directRelative ? JSON.parse((await readFile(path.join(root, directRelative), 'utf8'))) : null;
if (directRelative) execFileSync('git', ['ls-files', '--error-unmatch', directRelative], { cwd: root, stdio: 'ignore' });
const template = await getContractTemplate(task.contract_template);
validateRepoScoutTask(task, template);
if (template.definition.profile !== runtimePolicy.profile) throw new Error('contract profile does not match runtime policy');
for (const relative of task.snapshot_paths) execFileSync('git', ['ls-files', '--error-unmatch', relative], { cwd: root, stdio: 'ignore' });

const committedBytes = relative => execFileSync('git', ['show', `${repositoryCommit}:${relative}`], { cwd: root });
let completeCostInput = null;
let completeCostPolicyBytes = null;
let humanInputBytes = null;
if (task.complete_cost) {
  if (allowRepair) throw new Error('complete-cost V1 does not admit repair-enabled runs');
  const policyRelative = safeRelativePath(task.complete_cost.policy_ref);
  const humanRelative = safeRelativePath(task.complete_cost.human_input_ref);
  for (const relative of [policyRelative, humanRelative]) {
    execFileSync('git', ['ls-files', '--error-unmatch', relative], { cwd: root, stdio: 'ignore' });
  }
  completeCostPolicyBytes = committedBytes(policyRelative);
  const completeCostPolicy = JSON.parse(completeCostPolicyBytes.toString('utf8'));
  if (completeCostPolicy.source_record_ref !== 'knowledge-packets/kp-002-delegation-economics/evidence/phase2-human-rate-sources.json') {
    throw new Error('complete-cost policy source reference differs from the admitted archive binding');
  }
  const sourceRelative = 'fixtures/s4b-complete-cost/phase2-human-rate-sources.json';
  execFileSync('git', ['ls-files', '--error-unmatch', sourceRelative], { cwd: root, stdio: 'ignore' });
  humanInputBytes = committedBytes(humanRelative);
  completeCostInput = parseTaskCompleteCostInput({
    task,
    policyBytes: completeCostPolicyBytes,
    sourceBytes: committedBytes(sourceRelative),
    humanBytes: humanInputBytes,
  });
}
let semanticRubric = null;
let semanticRubricBytes = null;
if (task.semantic_rubric) {
  execFileSync('git', ['ls-files', '--error-unmatch', task.semantic_rubric.ref], { cwd: root, stdio: 'ignore' });
  semanticRubricBytes = committedBytes(task.semantic_rubric.ref);
  semanticRubric = parseBoundSemanticRubric({ task, bytes: semanticRubricBytes });
}
const roleBytes = committedBytes(template.definition.role_contract);
const agentsBytes = committedBytes('AGENTS.md');
const roleContractHash = sha256(roleBytes);
const controllerExtensionFile = path.join(root, runtimePolicy.controller_extension);
const controllerExtensionHash = sha256(await readFile(controllerExtensionFile));
const systemPrompt = buildSystemPrompt(`${roleBytes.toString('utf8')}\n\nPROJECT AUTHORITY:\n${agentsBytes.toString('utf8')}`);
const systemPromptHash = sha256(systemPrompt);
const runtimeConfig = buildOmpRuntimeConfig();
const runtimeConfigHash = sha256(runtimeConfig);
const driverRoleBytes = measureDriver ? committedBytes(driverPolicy.role_contract) : null;
const driverRoleContractHash = driverRoleBytes ? sha256(driverRoleBytes) : null;
const driverSystemPrompt = driverRoleBytes
  ? buildSystemPrompt(`${driverRoleBytes.toString('utf8')}\n\nPROJECT AUTHORITY:\n${agentsBytes.toString('utf8')}`)
  : null;
const driverSystemPromptHash = driverSystemPrompt ? sha256(driverSystemPrompt) : null;
const runId = `${task.task_id}-${randomUUID()}`;
const runRoot = path.join(root, 'runs', runId);
const branchRoot = path.join(runRoot, 'scout');
const eventPlans = buildScoutEventPlans({ hasDirectPlan: Boolean(directPlan), measureDriver, allowRepair });
for (const plan of [eventPlans.no_repair, eventPlans.repair].filter(Boolean)) {
  preflightEventSequence(plan.map(([event_kind, gate_type], index) => ({
    event_id: `${runId}-preflight-${String(index + 1).padStart(3, '0')}`,
    event_kind, run_id: runId, gate_type, payload: {},
  })), { repositoryCommit, policyVersion: runtimePolicy.policy_version });
}
let plannedEvents = eventPlans.no_repair;
await mkdir(branchRoot, { recursive: true });
if (completeCostInput) {
  await atomicWrite(path.join(runRoot, 'complete-cost-policy.json'), completeCostPolicyBytes);
  await atomicWrite(path.join(runRoot, 'human-attention-allocation.json'), humanInputBytes);
}

const snapshotRoot = path.join(branchRoot, 'snapshot');
const snapshotManifest = await createRepositorySnapshot({
  repositoryRoot: root,
  snapshotRoot,
  repositoryCommit,
  paths: task.snapshot_paths,
  readSource: committedBytes,
});
const semanticIsolation = await verifySemanticRubricIsolation({ task, rubric: semanticRubric, snapshotManifest, snapshotRoot });
if (!semanticIsolation.pass) throw new Error(`SEMANTIC_RUBRIC_EXPOSURE: ${semanticIsolation.errors.join('; ')}`);
await atomicWrite(path.join(branchRoot, 'snapshot-manifest.json'), `${JSON.stringify(snapshotManifest, null, 2)}\n`);
await atomicWrite(path.join(branchRoot, 'task-contract.json'), `${JSON.stringify(template.definition, null, 2)}\n`);
await atomicWrite(path.join(branchRoot, 'task.json'), `${JSON.stringify(task, null, 2)}\n`);
if (semanticRubricBytes) await atomicWrite(path.join(runRoot, 'semantic-rubric.json'), semanticRubricBytes);

const ledger = new EventLedger(path.join(runRoot, 'events.jsonl'), { repositoryCommit, policyVersion: runtimePolicy.policy_version });
let sequence = 0;
let plannedCursor = 0;
let lastEvent = null;
const eventId = () => `${runId}-event-${String(++sequence).padStart(3, '0')}`;
async function record(eventKind, gateType, payload, explicitId = eventId()) {
  const planned = plannedEvents[plannedCursor++];
  if (!planned || planned[0] !== eventKind || planned[1] !== gateType) {
    throw new Error(`ledger event diverged from preflight at offset ${plannedCursor - 1}`);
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
  task_id: task.task_id,
  objective: task.objective,
  task_hash: sha256(canonical(task)),
  contract_template: template.definition.template_id,
  contract_hash: template.contract_hash,
  snapshot_hash: snapshotManifest.snapshot_hash,
  repository_commit: repositoryCommit,
  cost_policy: costPolicy.policy_version,
  semantic_rubric_hash: task.semantic_rubric?.sha256 ?? null,
  ...(completeCostInput ? { complete_cost_input: {
    binding_hash: completeCostInput.bindingHash,
    policy_hash: completeCostInput.policyHash,
    source_record_sha256: completeCostInput.sourceRecordSha256,
    human_input_hash: completeCostInput.humanInput.inputHash,
    human_seconds: completeCostInput.humanInput.seconds,
    allocation: completeCostInput.humanInput.allocation,
  } } : {}),
});
await record('decision_recorded', 'scouting_decision', {
  candidates: ['direct-localization', 'governed-phoenix-scout'],
  selected_action: 'governed-phoenix-scout',
  selected_reason: 'the uncertainty spans launcher, auditor, projection, documentation, and tests; a bounded scout can expose missed coupling before E1 evidence is accepted',
  expected_value_test: 'the result changes the integration plan if any single-branch blocker is found',
  human_correction: null,
});
const frozen = await verifyLedger(ledger.file, ledger.headFile);
const stateRef = { ledger_offset: frozen.count - 1, event_hash: frozen.tail_hash };
const hostTools = createRepoScoutHostTools(snapshotRoot, snapshotManifest, { maxBytes: runtimePolicy.tool_read_max_bytes });
let directEvaluation = null;
let directComparator = null;
let directOutcome = null;
let directUsageEvent = null;
let directEvaluationEvent = null;
let reviewEvaluation = null;
let repairOutcome = null;
let repairEvaluation = null;
let repairMetrics = null;
const driverExecutions = [];
const childEnv = { ...process.env };
delete childEnv.OPENAI_API_KEY;
if (directPlan) {
  const evaluated = await evaluateDirectPlan({
    directPlan, task, snapshotRoot, template, delegationId: `${runId}-direct-driver`,
    outputBudgetChars: runtimePolicy.output_budget_chars, semanticRubric,
  });
  directEvaluation = evaluated.evaluation;
  const directUsageEvent = await record('model_usage_recorded', 'execution', { mode: 'direct', telemetry_status: 'unknown' });
  const directEvaluationEvent = await record('evaluation_recorded', 'verification', {
    mode: 'direct', evaluation_hash: directEvaluation.evaluation_hash, accepted: directEvaluation.accepted,
    verifier_passed: directEvaluation.verifier_passed,
  });
  directComparator = buildDirectComparator({
    runId, task, directPlan, evaluated, repositoryCommit, taskHash: sha256(canonical(task)),
    snapshotHash: snapshotManifest.snapshot_hash, contractHash: template.contract_hash,
    evaluationEventId: directEvaluationEvent.event_id, usageEventId: directUsageEvent.event_id,
    pairedBranch: 'scout', directPlanSource: directRelative,
  });
  await atomicWrite(path.join(runRoot, 'direct-plan.json'), `${JSON.stringify(directPlan, null, 2)}\n`);
  await atomicWrite(path.join(runRoot, 'direct-comparator.json'), `${JSON.stringify(directComparator, null, 2)}\n`);
}
if (measureDriver) {
  const directExecutionId = `${runId}-driver-direct`;
  const directRoot = path.join(runRoot, 'driver-executions', 'direct');
  const directContextEventId = eventId();
  const directContext = buildRepoScoutContext({
    runId,
    gateEventId: directContextEventId,
    task,
    template,
    snapshotManifest,
    repositoryCommit,
    stateRef,
    runtimePolicy: driverPolicy,
    createdAt: new Date().toISOString(),
  });
  const directSandbox = await createExecutionSandbox(path.join(directRoot, 'sandbox'), {
    'SYSTEM.md': driverSystemPrompt,
    'context.md': directContext.rendered,
    'task.json': `${JSON.stringify(workerTask, null, 2)}\n`,
    'contract.json': `${JSON.stringify(template.definition, null, 2)}\n`,
    'runtime.yml': runtimeConfig,
  });
  const directToolsHash = toolsHash(hostTools);
  const directAuthority = buildAuthorityManifest({
    mode: 'driver-direct',
    sandboxFiles: await listSandboxFiles(directSandbox),
    hostTools,
    runtimePolicy: driverPolicy,
    systemPromptHash: driverSystemPromptHash,
    runtimeConfigHash,
    controllerExtensionHash,
  });
  await atomicWrite(path.join(directRoot, 'authority.json'), `${JSON.stringify(directAuthority.authority, null, 2)}\n`);
  await atomicWrite(path.join(directRoot, 'context-manifest.json'), `${JSON.stringify(directContext.manifest, null, 2)}\n`);
  await atomicWrite(path.join(directRoot, 'rendered-context.md'), directContext.rendered);
  await record('context_compiled', 'context_compilation', {
    mode: 'driver', paired_branch: 'direct', stage: 'task_execution',
    frozen_state_ref: stateRef,
    context_manifest_hash: directContext.manifestHash,
    context_hash: directContext.contextHash,
    snapshot_hash: snapshotManifest.snapshot_hash,
    authority_hash: directAuthority.authorityHash,
    tools_hash: directToolsHash,
  }, directContextEventId);
  const directLaunch = buildOmpRpcLaunch({
    ompBin,
    cwd: directSandbox,
    model: `${driverPolicy.provider}/${driverPolicy.model}`,
    thinking: driverPolicy.thinking,
    systemPromptFile: path.join(directSandbox, 'SYSTEM.md'),
    configFile: path.join(directSandbox, 'runtime.yml'),
    extensionFile: controllerExtensionFile,
    env: childEnv,
  });
  const driverRuntime = new ExecutionRuntime({
    launch: directLaunch,
    runtimeName: driverPolicy.runtime,
    runtimeVersion: driverPolicy.runtime_version,
    timeoutMs: 180000,
  });
  const directStarted = Date.now();
  directOutcome = await driverRuntime.execute({
    delegation_id: directExecutionId,
    profile: driverPolicy.profile,
    provider: driverPolicy.provider,
    model: driverPolicy.model,
    thinking: driverPolicy.thinking,
    role_contract_hash: driverRoleContractHash,
    contract_hash: template.contract_hash,
    context_manifest_hash: directContext.manifestHash,
    context_hash: directContext.contextHash,
    tools_hash: directToolsHash,
    authority_hash: directAuthority.authorityHash,
    output_budget_chars: driverPolicy.direct_output_budget_chars,
    prompt: buildRepoScoutPrompt({ task, template, snapshotManifest, outputBudgetChars: driverPolicy.direct_output_budget_chars }),
    runtimeRoot: path.join(directRoot, 'runtime'),
    hostTools,
  });
  directUsageEvent = await record('model_usage_recorded', 'execution', {
    mode: 'driver', paired_branch: 'direct', stage: 'task_execution',
    receipt_hash: directOutcome.receipt.receipt_hash,
    usage: directOutcome.receipt.usage,
    tool_calls: directOutcome.receipt.tool_calls.length,
    runtime_status: directOutcome.status,
  });
  const directVerificationStarted = Date.now();
  directEvaluation = directOutcome.status === 'completed'
    ? await evaluateRepoScoutCompletion({
      text: directOutcome.receipt.result.text,
      snapshotRoot,
      template,
      task,
      semanticRubric,
      delegationId: directExecutionId,
      toolCalls: directOutcome.receipt.tool_calls,
      outputBudgetChars: driverPolicy.direct_output_budget_chars,
    })
    : failureEvaluation(directExecutionId, 'infrastructure', [directOutcome.error || 'direct Driver receipt was not admitted']);
  const directFinished = Date.now();
  directEvaluation.controller_metrics = {
    branch_latency_ms: directFinished - directStarted,
    runtime_latency_ms: Date.parse(directOutcome.receipt.lifecycle.finished_at) - Date.parse(directOutcome.receipt.lifecycle.started_at),
    verification_latency_ms: directFinished - directVerificationStarted,
    repair_count: 0, retry_count: 0, escalation_count: 0, human_correction: null,
  };
  directEvaluation.evaluation_hash = hashObject(directEvaluation, ['evaluation_hash']);
  await atomicWrite(path.join(directRoot, 'evaluation.json'), `${JSON.stringify(directEvaluation, null, 2)}\n`);
  directEvaluationEvent = await record('evaluation_recorded', 'verification', {
    mode: 'direct', evaluation_hash: directEvaluation.evaluation_hash,
    accepted: directEvaluation.accepted, verifier_passed: directEvaluation.verifier_passed,
    controller_metrics: directEvaluation.controller_metrics,
  });
  const receiptRef = path.relative(runRoot, path.join(directRoot, 'runtime', `${directExecutionId}.receipt.json`)).replaceAll('\\', '/');
  const rawRef = path.relative(runRoot, path.join(directRoot, 'runtime', `${directExecutionId}.events.jsonl`)).replaceAll('\\', '/');
  driverExecutions.push(buildDriverExecutionRecord({
    executionId: directExecutionId,
    pairedBranch: 'direct',
    stage: 'task_execution',
    usageEventId: directUsageEvent.event_id,
    receipt: directOutcome.receipt,
    receiptArtifactRef: receiptRef,
    rawEventsArtifactRef: rawRef,
    taskHash: sha256(canonical(task)),
    snapshotHash: snapshotManifest.snapshot_hash,
    pairedContractHash: template.contract_hash,
    evaluatorKind: directEvaluation.kind,
    evaluatorVersion: directEvaluation.evaluator_version,
  }));
}
const contextEventId = eventId();
const context = buildRepoScoutContext({
  runId,
  gateEventId: contextEventId,
  task,
  template,
  snapshotManifest,
  repositoryCommit,
  stateRef,
  runtimePolicy,
  createdAt: new Date().toISOString(),
});
const sandbox = await createExecutionSandbox(path.join(branchRoot, 'sandbox'), {
  'SYSTEM.md': systemPrompt,
  'context.md': context.rendered,
  'task.json': `${JSON.stringify(workerTask, null, 2)}\n`,
  'contract.json': `${JSON.stringify(template.definition, null, 2)}\n`,
  'runtime.yml': runtimeConfig,
});
const authority = buildAuthorityManifest({
  mode: 'scout',
  sandboxFiles: await listSandboxFiles(sandbox),
  hostTools,
  runtimePolicy,
  systemPromptHash,
  runtimeConfigHash,
  controllerExtensionHash,
});
await atomicWrite(path.join(branchRoot, 'authority.json'), `${JSON.stringify(authority.authority, null, 2)}\n`);
await atomicWrite(path.join(branchRoot, 'context-manifest.json'), `${JSON.stringify(context.manifest, null, 2)}\n`);
await atomicWrite(path.join(branchRoot, 'rendered-context.md'), context.rendered);
const toolHash = toolsHash(hostTools);
await record('context_compiled', 'context_compilation', {
  mode: 'scout',
  frozen_state_ref: stateRef,
  context_manifest_hash: context.manifestHash,
  context_hash: context.contextHash,
  snapshot_hash: snapshotManifest.snapshot_hash,
  snapshot_files: snapshotManifest.files.length,
  authority_hash: authority.authorityHash,
  tools_hash: toolHash,
}, contextEventId);

const delegationId = `${runId}-scout-delegation`;
const expected = {
  delegation_id: delegationId,
  profile: runtimePolicy.profile,
  provider: runtimePolicy.provider,
  model: runtimePolicy.model,
  thinking: runtimePolicy.thinking,
  role_contract_hash: roleContractHash,
  contract_hash: template.contract_hash,
  context_manifest_hash: context.manifestHash,
  context_hash: context.contextHash,
  tools_hash: toolHash,
  authority_hash: authority.authorityHash,
  output_budget_chars: runtimePolicy.output_budget_chars,
};
await record('delegation_started', 'execution', {
  mode: 'scout',
  delegation_id: delegationId,
  contract_hash: template.contract_hash,
  context_hash: context.contextHash,
  role_contract_hash: roleContractHash,
  tools_hash: toolHash,
  authority_hash: authority.authorityHash,
  expected_route: `${runtimePolicy.provider}/${runtimePolicy.model}:${runtimePolicy.thinking}`,
});
const launch = buildOmpRpcLaunch({
  ompBin,
  cwd: sandbox,
  model: `${runtimePolicy.provider}/${runtimePolicy.model}`,
  thinking: runtimePolicy.thinking,
  systemPromptFile: path.join(sandbox, 'SYSTEM.md'),
  configFile: path.join(sandbox, 'runtime.yml'),
  extensionFile: controllerExtensionFile,
  env: childEnv,
});
const runtime = new ExecutionRuntime({ launch, runtimeName: runtimePolicy.runtime, runtimeVersion: runtimePolicy.runtime_version, timeoutMs: 180000 });
const started = Date.now();
const outcome = await runtime.execute({
  ...expected,
  prompt: buildRepoScoutPrompt({ task, template, snapshotManifest, outputBudgetChars: runtimePolicy.output_budget_chars }),
  runtimeRoot: path.join(branchRoot, 'runtime'),
  hostTools,
});
await record('model_usage_recorded', 'execution', {
  mode: 'scout',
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
    semanticRubric,
    delegationId,
    toolCalls: outcome.receipt.tool_calls,
    outputBudgetChars: runtimePolicy.output_budget_chars,
  })
  : failureEvaluation(delegationId, 'infrastructure', [outcome.error || 'runtime receipt was not admitted']);
const initialRepairDecision = allowRepair
  ? decideBoundedRepair({ evaluation, repairRoundLimit: template.definition.repair_round_limit })
  : { action: evaluation.accepted ? 'accept' : 'stop', reason: 'repair_protocol_disabled' };
const finished = Date.now();
evaluation.controller_metrics = {
  branch_latency_ms: finished - started,
  runtime_latency_ms: Date.parse(outcome.receipt.lifecycle.finished_at) - Date.parse(outcome.receipt.lifecycle.started_at),
  verification_latency_ms: finished - verificationStarted,
  repair_count: 0,
  retry_count: 0,
  escalation_count: initialRepairDecision.action === 'escalate' ? 1 : 0,
  human_correction: null,
};
evaluation.evaluation_hash = hashObject(evaluation, ['evaluation_hash']);
await atomicWrite(path.join(branchRoot, 'evaluation.json'), `${JSON.stringify(evaluation, null, 2)}\n`);
await record('delegation_finished', 'acceptance_escalation', {
  mode: 'scout',
  delegation_id: delegationId,
  runtime_status: outcome.status,
  result_hash: outcome.receipt.result.hash,
  output_chars: outcome.receipt.result.chars,
  within_budget: outcome.receipt.result.within_budget,
});
await record('evaluation_recorded', 'verification', {
  mode: 'scout',
  delegation_id: delegationId,
  evaluation_hash: evaluation.evaluation_hash,
  schema_valid: evaluation.schema_valid,
  verifier_passed: evaluation.verifier_passed,
  verified_handles: evaluation.verified_handles,
  accepted: evaluation.accepted,
  repair_required: evaluation.repair_required,
  failure_class: evaluation.failure_class,
  controller_metrics: evaluation.controller_metrics,
});
const initialMetrics = metricsFromBranch({
  receipt: outcome.receipt,
  evaluation,
  manifest: context.manifest,
  staleAtoms: 0,
  controllerMetrics: evaluation.controller_metrics,
});
let finalOutcome = outcome;
let finalEvaluation = evaluation;
let repairAttempt = null;
if (initialRepairDecision.action === 'repair') {
  plannedEvents = eventPlans.repair;
  const repairDelegationId = `${runId}-scout-repair-1`;
  const repairRoot = path.join(runRoot, 'scout-repair');
  const repairFrozen = await verifyLedger(ledger.file, ledger.headFile);
  const repairStateRef = { ledger_offset: repairFrozen.count - 1, event_hash: repairFrozen.tail_hash };
  const repairContextEventId = eventId();
  const repairContext = buildRepairContext({
    initialContext: context,
    runId,
    gateEventId: repairContextEventId,
    stateRef: repairStateRef,
    initialReceipt: outcome.receipt,
    initialEvaluation: evaluation,
    createdAt: new Date().toISOString(),
  });
  const repairSandbox = await createExecutionSandbox(path.join(repairRoot, 'sandbox'), {
    'SYSTEM.md': systemPrompt,
    'context.md': repairContext.rendered,
    'task.json': `${JSON.stringify(workerTask, null, 2)}\n`,
    'contract.json': `${JSON.stringify(template.definition, null, 2)}\n`,
    'runtime.yml': runtimeConfig,
  });
  const repairAuthority = buildAuthorityManifest({
    mode: 'scout-repair',
    sandboxFiles: await listSandboxFiles(repairSandbox),
    hostTools,
    runtimePolicy,
    systemPromptHash,
    runtimeConfigHash,
    controllerExtensionHash,
  });
  await atomicWrite(path.join(repairRoot, 'authority.json'), `${JSON.stringify(repairAuthority.authority, null, 2)}\n`);
  await atomicWrite(path.join(repairRoot, 'context-manifest.json'), `${JSON.stringify(repairContext.manifest, null, 2)}\n`);
  await atomicWrite(path.join(repairRoot, 'rendered-context.md'), repairContext.rendered);
  await atomicWrite(path.join(repairRoot, 'task-contract.json'), `${JSON.stringify(template.definition, null, 2)}\n`);
  await record('context_compiled', 'context_compilation', {
    mode: 'scout', stage: 'repair_round_1', repair_of: delegationId,
    frozen_state_ref: repairStateRef,
    context_manifest_hash: repairContext.manifestHash,
    context_hash: repairContext.contextHash,
    snapshot_hash: snapshotManifest.snapshot_hash,
    authority_hash: repairAuthority.authorityHash,
    tools_hash: toolHash,
  }, repairContextEventId);
  const repairExpected = {
    delegation_id: repairDelegationId,
    profile: runtimePolicy.profile,
    provider: runtimePolicy.provider,
    model: runtimePolicy.model,
    thinking: runtimePolicy.thinking,
    role_contract_hash: roleContractHash,
    contract_hash: template.contract_hash,
    context_manifest_hash: repairContext.manifestHash,
    context_hash: repairContext.contextHash,
    tools_hash: toolHash,
    authority_hash: repairAuthority.authorityHash,
    output_budget_chars: runtimePolicy.output_budget_chars,
  };
  await record('delegation_started', 'execution', {
    mode: 'scout', stage: 'repair_round_1', repair_of: delegationId,
    delegation_id: repairDelegationId,
    contract_hash: template.contract_hash,
    context_hash: repairContext.contextHash,
    role_contract_hash: roleContractHash,
    tools_hash: toolHash,
    authority_hash: repairAuthority.authorityHash,
    expected_route: `${runtimePolicy.provider}/${runtimePolicy.model}:${runtimePolicy.thinking}`,
  });
  const repairLaunch = buildOmpRpcLaunch({
    ompBin,
    cwd: repairSandbox,
    model: `${runtimePolicy.provider}/${runtimePolicy.model}`,
    thinking: runtimePolicy.thinking,
    systemPromptFile: path.join(repairSandbox, 'SYSTEM.md'),
    configFile: path.join(repairSandbox, 'runtime.yml'),
    extensionFile: controllerExtensionFile,
    env: childEnv,
  });
  const repairRuntime = new ExecutionRuntime({
    launch: repairLaunch,
    runtimeName: runtimePolicy.runtime,
    runtimeVersion: runtimePolicy.runtime_version,
    timeoutMs: 180000,
  });
  const repairStarted = Date.now();
  repairOutcome = await repairRuntime.execute({
    ...repairExpected,
    prompt: buildRepairPrompt({
      basePrompt: buildRepoScoutPrompt({ task, template, snapshotManifest, outputBudgetChars: runtimePolicy.output_budget_chars }),
      initialReceipt: outcome.receipt,
      initialEvaluation: evaluation,
    }),
    runtimeRoot: path.join(repairRoot, 'runtime'),
    hostTools,
  });
  await record('model_usage_recorded', 'execution', {
    mode: 'scout', stage: 'repair_round_1', repair_of: delegationId,
    delegation_id: repairDelegationId,
    receipt_hash: repairOutcome.receipt.receipt_hash,
    usage: repairOutcome.receipt.usage,
    tool_calls: repairOutcome.receipt.tool_calls.length,
    runtime_status: repairOutcome.status,
  });
  const repairVerificationStarted = Date.now();
  repairEvaluation = repairOutcome.status === 'completed'
    ? await evaluateRepoScoutCompletion({
      text: repairOutcome.receipt.result.text,
      snapshotRoot,
      template,
      task,
      semanticRubric,
      delegationId: repairDelegationId,
      toolCalls: repairOutcome.receipt.tool_calls,
      outputBudgetChars: runtimePolicy.output_budget_chars,
    })
    : failureEvaluation(repairDelegationId, 'infrastructure', [repairOutcome.error || 'repair receipt was not admitted']);
  const terminalRepairDecision = decideBoundedRepair({
    evaluation: repairEvaluation,
    repairRoundLimit: template.definition.repair_round_limit,
    priorRepairCount: 1,
  });
  const repairFinished = Date.now();
  repairEvaluation.controller_metrics = {
    branch_latency_ms: repairFinished - repairStarted,
    runtime_latency_ms: Date.parse(repairOutcome.receipt.lifecycle.finished_at) - Date.parse(repairOutcome.receipt.lifecycle.started_at),
    verification_latency_ms: repairFinished - repairVerificationStarted,
    repair_count: 1,
    retry_count: 0,
    escalation_count: terminalRepairDecision.action === 'escalate' ? 1 : 0,
    human_correction: null,
  };
  repairEvaluation.evaluation_hash = hashObject(repairEvaluation, ['evaluation_hash']);
  await atomicWrite(path.join(repairRoot, 'evaluation.json'), `${JSON.stringify(repairEvaluation, null, 2)}\n`);
  await record('delegation_finished', 'acceptance_escalation', {
    mode: 'scout', stage: 'repair_round_1', repair_of: delegationId,
    delegation_id: repairDelegationId,
    runtime_status: repairOutcome.status,
    result_hash: repairOutcome.receipt.result.hash,
    output_chars: repairOutcome.receipt.result.chars,
    within_budget: repairOutcome.receipt.result.within_budget,
  });
  await record('evaluation_recorded', 'verification', {
    mode: 'scout', stage: 'repair_round_1', repair_of: delegationId,
    delegation_id: repairDelegationId,
    evaluation_hash: repairEvaluation.evaluation_hash,
    schema_valid: repairEvaluation.schema_valid,
    verifier_passed: repairEvaluation.verifier_passed,
    verified_handles: repairEvaluation.verified_handles,
    accepted: repairEvaluation.accepted,
    repair_required: repairEvaluation.repair_required,
    failure_class: repairEvaluation.failure_class,
    terminal_action: terminalRepairDecision.action,
  });
  repairMetrics = metricsFromBranch({
    receipt: repairOutcome.receipt,
    evaluation: repairEvaluation,
    manifest: repairContext.manifest,
    staleAtoms: 0,
    controllerMetrics: repairEvaluation.controller_metrics,
  });
  finalOutcome = repairOutcome;
  finalEvaluation = repairEvaluation;
  repairAttempt = {
    round: 1,
    delegation_id: repairDelegationId,
    receipt_hash: repairOutcome.receipt.receipt_hash,
    evaluation: repairEvaluation,
  };
}
const repairSummary = buildBoundedRepairSummary({
  enabled: allowRepair,
  repairRoundLimit: template.definition.repair_round_limit,
  initialDelegationId: delegationId,
  initialEvaluation: evaluation,
  attempt: repairAttempt,
});
await atomicWrite(path.join(runRoot, 'repair-summary.json'), `${JSON.stringify(repairSummary, null, 2)}\n`);
if (measureDriver) {
  const reviewExecutionId = `${runId}-driver-delegated-review`;
  const reviewRoot = path.join(runRoot, 'driver-executions', 'delegated-review');
  const reviewFrozen = await verifyLedger(ledger.file, ledger.headFile);
  const reviewStateRef = { ledger_offset: reviewFrozen.count - 1, event_hash: reviewFrozen.tail_hash };
  const reviewContextEventId = eventId();
  const reviewContext = buildDriverReviewContext({
    runId,
    gateEventId: reviewContextEventId,
    task,
    template,
    snapshotManifest,
    repositoryCommit,
    stateRef: reviewStateRef,
    runtimePolicy: driverPolicy,
    scoutReceipt: finalOutcome.receipt,
    scoutEvaluation: finalEvaluation,
    createdAt: new Date().toISOString(),
  });
  const reviewSandbox = await createExecutionSandbox(path.join(reviewRoot, 'sandbox'), {
    'SYSTEM.md': driverSystemPrompt,
    'context.md': reviewContext.rendered,
    'task.json': `${JSON.stringify(workerTask, null, 2)}\n`,
    'contract.json': `${JSON.stringify(DRIVER_REVIEW_CONTRACT, null, 2)}\n`,
    'runtime.yml': runtimeConfig,
  });
  const reviewHostTools = [];
  const reviewToolsHash = toolsHash(reviewHostTools);
  const reviewAuthority = buildAuthorityManifest({
    mode: 'driver-delegated-review',
    sandboxFiles: await listSandboxFiles(reviewSandbox),
    hostTools: reviewHostTools,
    runtimePolicy: driverPolicy,
    systemPromptHash: driverSystemPromptHash,
    runtimeConfigHash,
    controllerExtensionHash,
  });
  await atomicWrite(path.join(reviewRoot, 'authority.json'), `${JSON.stringify(reviewAuthority.authority, null, 2)}\n`);
  await atomicWrite(path.join(reviewRoot, 'context-manifest.json'), `${JSON.stringify(reviewContext.manifest, null, 2)}\n`);
  await atomicWrite(path.join(reviewRoot, 'rendered-context.md'), reviewContext.rendered);
  await record('context_compiled', 'context_compilation', {
    mode: 'driver', paired_branch: 'delegated', stage: 'verification_integration',
    frozen_state_ref: reviewStateRef,
    context_manifest_hash: reviewContext.manifestHash,
    context_hash: reviewContext.contextHash,
    snapshot_hash: snapshotManifest.snapshot_hash,
    authority_hash: reviewAuthority.authorityHash,
    tools_hash: reviewToolsHash,
  }, reviewContextEventId);
  const reviewLaunch = buildOmpRpcLaunch({
    ompBin,
    cwd: reviewSandbox,
    model: `${driverPolicy.provider}/${driverPolicy.model}`,
    thinking: driverPolicy.thinking,
    systemPromptFile: path.join(reviewSandbox, 'SYSTEM.md'),
    configFile: path.join(reviewSandbox, 'runtime.yml'),
    extensionFile: controllerExtensionFile,
    env: childEnv,
  });
  const reviewRuntime = new ExecutionRuntime({
    launch: reviewLaunch,
    runtimeName: driverPolicy.runtime,
    runtimeVersion: driverPolicy.runtime_version,
    timeoutMs: 180000,
  });
  const reviewStarted = Date.now();
  const reviewOutcome = await reviewRuntime.execute({
    delegation_id: reviewExecutionId,
    profile: driverPolicy.profile,
    provider: driverPolicy.provider,
    model: driverPolicy.model,
    thinking: driverPolicy.thinking,
    role_contract_hash: driverRoleContractHash,
    contract_hash: DRIVER_REVIEW_CONTRACT_HASH,
    context_manifest_hash: reviewContext.manifestHash,
    context_hash: reviewContext.contextHash,
    tools_hash: reviewToolsHash,
    authority_hash: reviewAuthority.authorityHash,
    output_budget_chars: driverPolicy.review_output_budget_chars,
    prompt: buildDriverReviewPrompt({
      scoutReceipt: finalOutcome.receipt,
      scoutEvaluation: finalEvaluation,
      outputBudgetChars: driverPolicy.review_output_budget_chars,
    }),
    runtimeRoot: path.join(reviewRoot, 'runtime'),
    hostTools: reviewHostTools,
  });
  const reviewUsageEvent = await record('model_usage_recorded', 'execution', {
    mode: 'driver', paired_branch: 'delegated', stage: 'verification_integration',
    receipt_hash: reviewOutcome.receipt.receipt_hash,
    usage: reviewOutcome.receipt.usage,
    tool_calls: reviewOutcome.receipt.tool_calls.length,
    runtime_status: reviewOutcome.status,
  });
  const reviewVerificationStarted = Date.now();
  reviewEvaluation = reviewOutcome.status === 'completed'
    ? evaluateDriverReview({
      text: reviewOutcome.receipt.result.text,
      executionId: reviewExecutionId,
      scoutReceipt: finalOutcome.receipt,
      scoutEvaluation: finalEvaluation,
      outputBudgetChars: driverPolicy.review_output_budget_chars,
    })
    : failureEvaluation(reviewExecutionId, 'infrastructure', [reviewOutcome.error || 'delegated Driver review receipt was not admitted']);
  const reviewFinished = Date.now();
  reviewEvaluation.controller_metrics = {
    branch_latency_ms: reviewFinished - reviewStarted,
    runtime_latency_ms: Date.parse(reviewOutcome.receipt.lifecycle.finished_at) - Date.parse(reviewOutcome.receipt.lifecycle.started_at),
    verification_latency_ms: reviewFinished - reviewVerificationStarted,
    repair_count: 0, retry_count: 0, escalation_count: 0, human_correction: null,
  };
  reviewEvaluation.evaluation_hash = hashObject(reviewEvaluation, ['evaluation_hash']);
  await atomicWrite(path.join(reviewRoot, 'evaluation.json'), `${JSON.stringify(reviewEvaluation, null, 2)}\n`);
  await record('evaluation_recorded', 'verification', {
    mode: 'driver_review', paired_branch: 'delegated',
    evaluation_hash: reviewEvaluation.evaluation_hash,
    accepted: reviewEvaluation.accepted,
    verifier_passed: reviewEvaluation.verifier_passed,
    controller_metrics: reviewEvaluation.controller_metrics,
  });
  const reviewReceiptRef = path.relative(runRoot, path.join(reviewRoot, 'runtime', `${reviewExecutionId}.receipt.json`)).replaceAll('\\', '/');
  const reviewRawRef = path.relative(runRoot, path.join(reviewRoot, 'runtime', `${reviewExecutionId}.events.jsonl`)).replaceAll('\\', '/');
  driverExecutions.push(buildDriverExecutionRecord({
    executionId: reviewExecutionId,
    pairedBranch: 'delegated',
    stage: 'verification_integration',
    usageEventId: reviewUsageEvent.event_id,
    receipt: reviewOutcome.receipt,
    receiptArtifactRef: reviewReceiptRef,
    rawEventsArtifactRef: reviewRawRef,
    taskHash: sha256(canonical(task)),
    snapshotHash: snapshotManifest.snapshot_hash,
    pairedContractHash: template.contract_hash,
    evaluatorKind: directEvaluation.kind,
    evaluatorVersion: directEvaluation.evaluator_version,
  }));
  directComparator = buildObservedDirectComparator({
    runId,
    task,
    evaluation: directEvaluation,
    receipt: directOutcome.receipt,
    repositoryCommit,
    taskHash: sha256(canonical(task)),
    snapshotHash: snapshotManifest.snapshot_hash,
    contractHash: template.contract_hash,
    evaluationEventId: directEvaluationEvent.event_id,
    usageEventId: directUsageEvent.event_id,
    pairedBranch: 'scout',
    driverExecutions,
    driverReviewEvaluation: reviewEvaluation,
  });
  await atomicWrite(path.join(runRoot, 'direct-comparator.json'), `${JSON.stringify(directComparator, null, 2)}\n`);
}
const runAccepted = repairSummary.accepted
  && (!directComparator || directEvaluation?.accepted === true)
  && (!measureDriver || reviewEvaluation?.accepted === true);
await record('run_finished', 'trajectory_review', {
  task_id: task.task_id,
  accepted: runAccepted,
  verifier_passed: finalEvaluation.verifier_passed && (!directComparator || directEvaluation?.verifier_passed === true),
  deviation_grade: runAccepted ? 'L0' : 'L1',
  phase_2_gate_passed: false,
});
if (plannedCursor !== plannedEvents.length) throw new Error('ledger event sequence ended before the preflight plan');
const closedLedger = await verifyLedger(ledger.file, ledger.headFile);
const report = {
  schema_version: 1,
  kind: 'governed-repo-scout-report',
  task_id: task.task_id,
  task_hash: sha256(canonical(task)),
  run_id: runId,
  repository_commit: repositoryCommit,
  runtime: observedVersion,
  capacity_preflight: capacity,
  contract_template: template.definition.template_id,
  contract_hash: template.contract_hash,
  snapshot_hash: snapshotManifest.snapshot_hash,
  semantic_rubric_hash: task.semantic_rubric?.sha256 ?? null,
  branch_metrics: { scout: initialMetrics, ...(repairMetrics ? { 'scout-repair': repairMetrics } : {}) },
  branch_receipt_hashes: { scout: outcome.receipt.receipt_hash, ...(repairOutcome ? { 'scout-repair': repairOutcome.receipt.receipt_hash } : {}) },
  branch_evaluation_hashes: { scout: evaluation.evaluation_hash, ...(repairEvaluation ? { 'scout-repair': repairEvaluation.evaluation_hash } : {}) },
  final_scout_delegation_id: repairSummary.final_delegation_id,
  repair_summary_hash: repairSummary.summary_hash,
  direct_comparator: directComparator ? {
    accepted: directEvaluation.accepted,
    evaluation_hash: directEvaluation.evaluation_hash,
    direct_plan_hash: directComparator.direct_plan_hash ?? null,
    direct_receipt_hash: directComparator.direct_receipt_hash ?? null,
    driver_execution_count: directComparator.driver_executions?.length || 0,
    driver_review_accepted: reviewEvaluation?.accepted ?? null,
  } : null,
  accepted: runAccepted,
  phase_2_gate_passed: false,
  ledger: { event_count: closedLedger.count, tail_hash: closedLedger.tail_hash, ledger_sha256: closedLedger.ledger_sha256 },
  cost_policy: costPolicy,
  ...(completeCostInput ? { complete_cost_input: {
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
  } } : {}),
  raw_runtime_root: runRoot,
};
report.report_hash = hashObject(report, ['report_hash']);
await atomicWrite(path.join(runRoot, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
if (!runAccepted) process.exitCode = 2;

function failureEvaluation(delegationId, failureClass, errors) {
  const value = {
    schema_version: 1,
    kind: 'controller-evaluation',
    evaluator_version: 'repo-scout-evidence-v1',
    delegation_id: delegationId,
    contract_complete: false,
    schema_valid: false,
    binding_valid: false,
    verifier_executed: false,
    verifier_passed: false,
    repair_required: false,
    accepted: false,
    failure_class: failureClass,
    verified_handles: 0,
    errors,
  };
  value.evaluation_hash = hashObject(value, ['evaluation_hash']);
  return value;
}
