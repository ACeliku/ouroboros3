import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { createExecutionSandbox, listSandboxFiles, safeRelativePath } from '../lib/context-authority.mjs';
import { evaluateWorkerResult, parseStructuredResult } from '../lib/evaluator.mjs';
import { EventLedger, verifyLedger } from '../lib/event-ledger.mjs';
import { buildOmpRpcLaunch, ExecutionRuntime } from '../lib/execution-runtime.mjs';
import { parseOmpCapacity } from '../lib/omp-capacity.mjs';
import { compareBranches, createReplayCut, replayCut, thresholdsFromPreregistration } from '../lib/replay.mjs';
import {
  baselineRetrievalComplete, buildAuthorityManifest, buildContextManifest, buildOmpRuntimeConfig,
  buildSystemPrompt, buildWorkerPrompt, compileContextFromReplayCut, createBaselineHostTools,
  measureStaleAtomExposure, metricsFromBranch, prepareInvalidatedFixture, toolsHash,
} from '../lib/slice-orchestrator.mjs';
import { verifyWorkerResult } from './verify-slice-contract.mjs';

if (!process.argv.includes('--live')) {
  process.stdout.write(`${JSON.stringify({ status: 'not-run', reason: 'pass --live to spend the frozen two-branch OMP experiment' })}\n`);
  process.exit(0);
}

const preregistrationArg = process.argv.indexOf('--preregistration');
if (preregistrationArg < 0 || !process.argv[preregistrationArg + 1]) {
  throw new Error('--preregistration requires an explicit repository-relative file');
}
const preregistrationRef = safeRelativePath(process.argv[preregistrationArg + 1]);
throw new Error('SIGNED_MEASUREMENT_LANE_REQUIRED: governed slice execution remains unavailable before S7');

const root = process.cwd();
const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
if (status.trim()) throw new Error('live slice requires a clean, committed worktree');
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const ompBin = process.env.OMP_BIN || path.join(process.env.LOCALAPPDATA || '', 'omp', 'omp.exe');
const observedVersion = execFileSync(ompBin, ['--version'], { encoding: 'utf8' }).trim();
if (!/(?:^|[/v])16\.4\.6$/.test(observedVersion)) throw new Error(`expected OMP 16.4.6, observed ${observedVersion}`);
const capacity = parseOmpCapacity(execFileSync(ompBin, ['usage'], { encoding: 'utf8' }));
if (!capacity.available) throw new Error(`OMP_CAPACITY_UNAVAILABLE: ${capacity.status === 'observed' ? `${capacity.limiting_window} quota ${capacity.used_percent}% used; resets in ${capacity.resets_in}` : capacity.reason}`);

const preregistrationBytes = await readFile(path.join(root, preregistrationRef));
const preregistration = JSON.parse(preregistrationBytes.toString('utf8'));
const comparisonThresholds = thresholdsFromPreregistration(preregistration);
const canonicalFixture = path.join(root, 'fixtures', 'kp-000-closure-integrity');
const runtimePolicy = JSON.parse(await readFile(path.join(root, 'registry', 'runtime-policy.json'), 'utf8'));
const costPolicy = JSON.parse(await readFile(path.join(root, 'registry', 'cost-policy.json'), 'utf8'));
const contractBytes = await readFile(path.join(canonicalFixture, 'task-contract.json'));
const contract = JSON.parse(contractBytes.toString('utf8'));
const contractHash = sha256(contractBytes);
const workerSchema = JSON.parse(await readFile(path.join(root, 'contracts', 'worker-result.schema.json'), 'utf8'));
const roleBytes = await readFile(path.join(root, runtimePolicy.role_contract));
const roleContractHash = sha256(roleBytes);
const controllerExtensionFile = path.join(root, runtimePolicy.controller_extension);
const controllerExtensionHash = sha256(await readFile(controllerExtensionFile));
const systemPrompt = buildSystemPrompt(roleBytes.toString('utf8'));
const systemPromptHash = sha256(systemPrompt);
const verifierHash = sha256(await readFile(new URL('./verify-slice-contract.mjs', import.meta.url)));
const experimentId = preregistration.experiment_id;
const runId = `${experimentId}-${randomUUID()}`;
const runRoot = path.join(root, 'runs', runId);
await mkdir(runRoot, { recursive: true });
await atomicWrite(path.join(runRoot, 'preregistration.json'), preregistrationBytes);

const runtimeConfig = buildOmpRuntimeConfig();
const runtimeConfigHash = sha256(runtimeConfig);
const childEnv = { ...process.env };
delete childEnv.OPENAI_API_KEY;

const ledger = new EventLedger(path.join(runRoot, 'events.jsonl'), { repositoryCommit, policyVersion: runtimePolicy.policy_version });
let eventSequence = 0;
let lastEvent = null;
const eventId = () => `${runId}-event-${String(++eventSequence).padStart(3, '0')}`;
async function record(event_kind, gate_type, payload, explicitId = eventId()) {
  const event = await ledger.append({ event_id: explicitId, event_kind, run_id: runId, gate_type, timestamp: new Date().toISOString(), parent_event_id: lastEvent?.event_id || null, payload });
  lastEvent = event;
  return event;
}

await record('gate_opened', 'problem_representation', {
  experiment_id: experimentId,
  objective: contract.objective,
  repository_commit: repositoryCommit,
  contract_hash: contractHash,
  verifier_hash: verifierHash,
  runtime_policy: runtimePolicy.policy_version,
  cost_policy: costPolicy.policy_version,
});
await record('decision_recorded', 'decomposition', {
  candidates: ['paired-baseline-candidate', 'stop-without-model-spend'],
  selected_action: 'paired-baseline-candidate',
  selected_reason: 'deterministic P1-P3 and fake-runtime receipt gates passed before live spend',
  human_correction: null,
});
const frozenState = await verifyLedger(ledger.file, ledger.headFile);
const frozenStateRef = { ledger_offset: frozenState.count - 1, event_hash: frozenState.tail_hash };

async function prepareBranch(mode, contextEventId) {
  const branchRoot = path.join(runRoot, mode);
  const fixtureRoot = path.join(branchRoot, 'fixture');
  await mkdir(branchRoot, { recursive: true });
  const evaluated = await prepareInvalidatedFixture(canonicalFixture, fixtureRoot);
  const context = buildContextManifest({
    mode, evaluated, runId, gateEventId: contextEventId, taskContractHash: contractHash,
    repositoryCommit, stateRef: frozenStateRef, runtimePolicy, createdAt: new Date().toISOString(),
  });
  const hostTools = mode === 'baseline' ? createBaselineHostTools(fixtureRoot, { maxBytes: runtimePolicy.tool_read_max_bytes }) : [];
  const sandbox = await createExecutionSandbox(path.join(branchRoot, 'sandbox'), {
    'SYSTEM.md': systemPrompt,
    'context.md': context.rendered,
    'task.json': `${JSON.stringify(contract, null, 2)}\n`,
    'runtime.yml': runtimeConfig,
  });
  const sandboxFiles = await listSandboxFiles(sandbox);
  const authority = buildAuthorityManifest({ mode, sandboxFiles, hostTools, runtimePolicy, systemPromptHash, runtimeConfigHash, controllerExtensionHash });
  const authorityRef = path.join(branchRoot, 'authority.json');
  await atomicWrite(authorityRef, `${JSON.stringify(authority.authority, null, 2)}\n`);
  const manifestRef = path.join(branchRoot, 'context-manifest.json');
  await atomicWrite(manifestRef, `${JSON.stringify(context.manifest, null, 2)}\n`);
  const contextRef = path.join(branchRoot, 'rendered-context.md');
  await atomicWrite(contextRef, context.rendered);
  return { mode, branchRoot, fixtureRoot, evaluated, context, hostTools, sandbox, authority, authorityRef, manifestRef, contextRef };
}

const contextEventIds = { candidate: eventId(), baseline: eventId() };
const plans = {
  candidate: await prepareBranch('candidate', contextEventIds.candidate),
  baseline: await prepareBranch('baseline', contextEventIds.baseline),
};
for (const mode of ['candidate', 'baseline']) {
  const plan = plans[mode];
  await record('context_compiled', 'context_compilation', {
    mode,
    frozen_state_ref: frozenStateRef,
    context_manifest_hash: plan.context.manifestHash,
    context_hash: plan.context.contextHash,
    items: plan.context.manifest.items.length,
    exclusions: plan.context.manifest.exclusions.length,
    authority_hash: plan.authority.authorityHash,
    tools_hash: toolsHash(plan.hostTools),
  }, contextEventIds[mode]);
}

const order = Number.parseInt(sha256(`${runId}:${repositoryCommit}`).slice(0, 2), 16) % 2 === 0 ? ['baseline', 'candidate'] : ['candidate', 'baseline'];
await record('decision_recorded', 'worker_selection', {
  available_actions: ['baseline-first', 'candidate-first'],
  selected_action: `${order[0]}-first`,
  randomization_method: 'low byte parity of SHA-256(run_id:repository_commit)',
  branch_model: `${runtimePolicy.provider}/${runtimePolicy.model}`,
  thinking: runtimePolicy.thinking,
});

async function executeBranch(plan) {
  const delegationId = `${runId}-${plan.mode}-delegation`;
  const toolHash = toolsHash(plan.hostTools);
  const expected = {
    delegation_id: delegationId,
    profile: runtimePolicy.profile,
    provider: runtimePolicy.provider,
    model: runtimePolicy.model,
    thinking: runtimePolicy.thinking,
    role_contract_hash: roleContractHash,
    contract_hash: contractHash,
    context_manifest_hash: plan.context.manifestHash,
    context_hash: plan.context.contextHash,
    tools_hash: toolHash,
    authority_hash: plan.authority.authorityHash,
    output_budget_chars: runtimePolicy.output_budget_chars,
  };
  await record('delegation_started', 'execution', {
    mode: plan.mode,
    delegation_id: delegationId,
    contract_hash: contractHash,
    context_hash: plan.context.contextHash,
    role_contract_hash: roleContractHash,
    tools_hash: toolHash,
    authority_hash: plan.authority.authorityHash,
    expected_route: `${runtimePolicy.provider}/${runtimePolicy.model}:${runtimePolicy.thinking}`,
  });
  const launch = buildOmpRpcLaunch({
    ompBin,
    cwd: plan.sandbox,
    model: `${runtimePolicy.provider}/${runtimePolicy.model}`,
    thinking: runtimePolicy.thinking,
    systemPromptFile: path.join(plan.sandbox, 'SYSTEM.md'),
    configFile: path.join(plan.sandbox, 'runtime.yml'),
    extensionFile: controllerExtensionFile,
    env: childEnv,
  });
  const runtime = new ExecutionRuntime({ launch, runtimeName: runtimePolicy.runtime, runtimeVersion: runtimePolicy.runtime_version, timeoutMs: 180000 });
  const prompt = buildWorkerPrompt({ mode: plan.mode, contract, delegationId, contractHash, contextHash: plan.context.contextHash, renderedContext: plan.context.rendered });
  const branchStarted = Date.now();
  const outcome = await runtime.execute({ ...expected, prompt, runtimeRoot: path.join(plan.branchRoot, 'runtime'), hostTools: plan.hostTools });
  await record('model_usage_recorded', 'execution', {
    mode: plan.mode,
    delegation_id: delegationId,
    receipt_hash: outcome.receipt.receipt_hash,
    usage: outcome.receipt.usage,
    tool_calls: outcome.receipt.tool_calls.length,
    runtime_status: outcome.status,
  });
  const verificationStarted = Date.now();
  let evaluation;
  if (outcome.status !== 'completed') {
    evaluation = failureEvaluation(delegationId, 'infrastructure', [outcome.error || 'runtime receipt was not admitted']);
  } else {
    try {
      const result = parseStructuredResult(outcome.receipt.result.text);
      evaluation = evaluateWorkerResult({
        result, schema: workerSchema, delegationId, contractHash, contextHash: plan.context.contextHash,
        outputBudgetChars: runtimePolicy.output_budget_chars,
        frozenVerifier: output => verifyWorkerResult(output, 'invalidated'),
      });
    } catch (error) {
      evaluation = failureEvaluation(delegationId, 'schema', [error.message]);
    }
    if (plan.mode === 'baseline' && !baselineRetrievalComplete(outcome.receipt.tool_calls)) {
      evaluation = failureEvaluation(delegationId, 'protocol', ['baseline did not perform the frozen grep plus three-read retrieval contract']);
    }
  }
  const verificationFinished = Date.now();
  evaluation.controller_metrics = {
    branch_latency_ms: verificationFinished - branchStarted,
    runtime_latency_ms: Date.parse(outcome.receipt.lifecycle.finished_at) - Date.parse(outcome.receipt.lifecycle.started_at),
    verification_latency_ms: verificationFinished - verificationStarted,
    repair_count: 0, retry_count: 0, escalation_count: 0, human_correction: null,
  };
  evaluation.evaluation_hash = hashObject(evaluation, ['evaluation_hash']);
  const evaluationRef = path.join(plan.branchRoot, 'evaluation.json');
  await atomicWrite(evaluationRef, `${JSON.stringify(evaluation, null, 2)}\n`);
  await record('delegation_finished', 'acceptance_escalation', {
    mode: plan.mode,
    delegation_id: delegationId,
    runtime_status: outcome.status,
    result_hash: outcome.receipt.result.hash,
    output_chars: outcome.receipt.result.chars,
    within_budget: outcome.receipt.result.within_budget,
  });
  await record('evaluation_recorded', 'verification', {
    mode: plan.mode,
    delegation_id: delegationId,
    evaluation_hash: evaluation.evaluation_hash,
    schema_valid: evaluation.schema_valid,
    verifier_passed: evaluation.verifier_passed,
    accepted: evaluation.accepted,
    repair_required: evaluation.repair_required,
    repair_count: 0,
    retry_count: 0,
    escalation_count: 0,
    human_correction: null,
    failure_class: evaluation.failure_class,
  });
  return {
    mode: plan.mode,
    outcome,
    evaluation,
    metrics: metricsFromBranch({
      receipt: outcome.receipt, evaluation, manifest: plan.context.manifest,
      staleAtoms: measureStaleAtomExposure({ rendered: plan.context.rendered, toolCalls: outcome.receipt.tool_calls, evaluated: plan.evaluated }),
      controllerMetrics: evaluation.controller_metrics,
    }),
    verification_latency_ms: evaluation.controller_metrics.verification_latency_ms,
  };
}

const branches = {};
for (const mode of order) {
  branches[mode] = await executeBranch(plans[mode]);
  if (branches[mode].outcome.status !== 'completed') break;
}

let comparison;
const bothCompleted = branches.baseline?.outcome.status === 'completed' && branches.candidate?.outcome.status === 'completed';
if (!bothCompleted) {
  comparison = { schema_version: 1, disposition: 'INCONCLUSIVE', failures: ['paired execution stopped after infrastructure failure'], objective_claim_admissible: false };
} else {
  comparison = compareBranches(branches.baseline.metrics, branches.candidate.metrics, comparisonThresholds);
}
const comparisonRef = path.join(runRoot, 'paired-comparison.json');
await atomicWrite(comparisonRef, `${JSON.stringify(comparison, null, 2)}\n`);

let replay = { pass: false, errors: ['candidate branch did not execute'] };
let replayCutRecord = null;
if (plans.candidate) {
  replayCutRecord = createReplayCut({
    replay_id: `${runId}-candidate-cut`, repository_commit: repositoryCommit,
    mode: 'candidate', run_id: runId, gate_event_id: contextEventIds.candidate,
    ledger_offset: frozenStateRef.ledger_offset, ledger_event_hash: frozenStateRef.event_hash,
    state_ref: frozenStateRef,
    contract_hash: contractHash, policy_version: plans.candidate.context.manifest.policy_version,
    evaluated_state: { artifacts: plans.candidate.evaluated.artifacts, atoms: plans.candidate.evaluated.atoms },
    context_manifest: plans.candidate.context.manifest,
    rendered_context: plans.candidate.context.rendered,
    runtime: { name: runtimePolicy.runtime, version: runtimePolicy.runtime_version, provider: runtimePolicy.provider, model: runtimePolicy.model, thinking: runtimePolicy.thinking },
    runtime_policy: runtimePolicy,
    tools_hash: toolsHash(plans.candidate.hostTools), verifier_hash: verifierHash,
    environment_hash: sha256(canonical({ node: process.version, platform: process.platform, arch: process.arch, runtime_policy: runtimePolicy, cost_policy: costPolicy })),
    created_at: new Date().toISOString(),
  });
  const cutRef = path.join(runRoot, 'replay-cut.json');
  await atomicWrite(cutRef, `${JSON.stringify(replayCutRecord, null, 2)}\n`);
  replay = replayCut(replayCutRecord, compileContextFromReplayCut);
  await atomicWrite(path.join(runRoot, 'replay-result.json'), `${JSON.stringify(replay, null, 2)}\n`);
  await record('artifact_registered', 'knowledge_consolidation', { kind: 'replay_cut', replay_id: replayCutRecord.replay_id, cut_hash: replayCutRecord.cut_hash, replay_passed: replay.pass });
}

const finalLedger = await verifyLedger(ledger.file, ledger.headFile);
await record('run_finished', 'trajectory_review', {
  comparison_disposition: comparison.disposition,
  objective_claim_admissible: comparison.objective_claim_admissible,
  replay_passed: replay.pass,
  deviations: [],
});
const closedLedger = await verifyLedger(ledger.file, ledger.headFile);
const report = {
  schema_version: 1,
  experiment_id: experimentId,
  run_id: runId,
  repository_commit: repositoryCommit,
  preregistration_hash: sha256(preregistrationBytes),
  runtime: observedVersion,
  capacity_preflight: capacity,
  order,
  frozen_state_ref: frozenStateRef,
  branch_metrics: Object.fromEntries(Object.entries(branches).map(([mode, branch]) => [mode, branch.metrics])),
  branch_receipt_hashes: Object.fromEntries(Object.entries(branches).map(([mode, branch]) => [mode, branch.outcome.receipt.receipt_hash])),
  branch_evaluation_hashes: Object.fromEntries(Object.entries(branches).map(([mode, branch]) => [mode, branch.evaluation.evaluation_hash])),
  comparison,
  replay: { pass: replay.pass, errors: replay.errors, cut_hash: replayCutRecord?.cut_hash || null },
  ledger: { event_count_before_finish: finalLedger.count, event_count: closedLedger.count, tail_hash: closedLedger.tail_hash, ledger_sha256: closedLedger.ledger_sha256 },
  cost_policy: costPolicy,
  raw_runtime_root: runRoot,
};
report.report_hash = hashObject(report, ['report_hash']);
await atomicWrite(path.join(runRoot, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
if (!replay.pass || comparison.disposition !== 'QUALIFIED') process.exitCode = 2;

function failureEvaluation(delegationId, failureClass, errors) {
  const value = {
    schema_version: 1, kind: 'controller-evaluation', evaluator_version: 'frozen-slice-v1', delegation_id: delegationId,
    contract_complete: false, schema_valid: false, binding_valid: false, verifier_executed: false,
    verifier_passed: false, repair_required: false, accepted: false, failure_class: failureClass, errors,
  };
  value.evaluation_hash = hashObject(value, ['evaluation_hash']);
  return value;
}
