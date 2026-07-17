import { execFile as execFileCallback, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { createExecutionSandbox, listSandboxFiles } from '../lib/context-authority.mjs';
import { EventLedger, verifyLedger } from '../lib/event-ledger.mjs';
import { buildOmpRpcLaunch, ExecutionRuntime } from '../lib/execution-runtime.mjs';
import {
  buildExecutableStageContext,
  buildExecutableStageContract,
  buildExecutableStagePrompt,
  evaluateExecutableStageOutput,
  executableStagePlan,
  executableTaskHash,
} from '../lib/executable-think-pair.mjs';
import { auditExecutableThinkRun, verifyExecutablePairEvidence } from '../lib/executable-think-replay.mjs';
import { buildExternalTaskSourceManifest } from '../lib/external-task-source.mjs';
import { parseOmpCapacity } from '../lib/omp-capacity.mjs';
import {
  buildAuthorityManifest,
  buildOmpRuntimeConfig,
  buildSystemPrompt,
  toolsHash,
} from '../lib/slice-orchestrator.mjs';

const execFile = promisify(execFileCallback);
const root = process.cwd();

if (!process.argv.includes('--live')) {
  process.stdout.write(`${JSON.stringify({
    status: 'not-run',
    reason: 'pass --live, --task, and --source-root to execute one frozen E1-020 pair',
  })}\n`);
  process.exit(0);
}

function argument(name) {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`${name} requires a value`);
  return process.argv[index + 1];
}

function relative(runRoot, file) {
  return path.relative(runRoot, file).replaceAll('\\', '/');
}

function jsonBytes(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function committedBytes(commit, relativePath) {
  return execFileSync('git', ['show', `${commit}:${relativePath}`], { cwd: root });
}

function gitText(cwd, args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
}

const taskId = argument('--task');
const sourceRoot = path.resolve(argument('--source-root'));
const protocolRef = 'config/e1-executable-think-pair-020-v2.json';
if (execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()) {
  throw new Error('E1-020 live execution requires a clean, committed worktree');
}
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const protocolBytes = committedBytes(repositoryCommit, protocolRef);
const protocol = JSON.parse(protocolBytes.toString('utf8'));
const protocolHash = sha256(canonical(protocol));
const stagePlan = executableStagePlan(protocol, taskId);
const cohortBytes = committedBytes(repositoryCommit, protocol.source.cohort_protocol_ref);
const cohort = JSON.parse(cohortBytes.toString('utf8'));
if (sha256(canonical(cohort)) !== protocol.source.cohort_protocol_canonical_sha256) {
  throw new Error('E1-020 inherited cohort hash mismatch');
}
const candidate = cohort.candidates.find(item => item.task_id === taskId);
if (!candidate) throw new Error(`${taskId}: frozen candidate is missing`);
const admissionBytes = committedBytes(repositoryCommit, protocol.source.admission_result_ref);
if (sha256(admissionBytes) !== protocol.source.admission_result_sha256) {
  throw new Error('E1-020 admission result byte hash mismatch');
}
const policyBytes = committedBytes(repositoryCommit, protocol.cost.policy_ref);
if (sha256(canonical(JSON.parse(policyBytes.toString('utf8')))) !== protocol.cost.policy_canonical_sha256) {
  throw new Error('E1-020 complete-cost policy hash mismatch');
}
const humanBytes = committedBytes(repositoryCommit, protocol.cost.human_input_ref);
if (sha256(humanBytes) !== protocol.cost.human_input_sha256) throw new Error('E1-020 human input hash mismatch');
const workerSchemaBytes = committedBytes(repositoryCommit, protocol.arms.output_contract_ref);
const workerSchema = JSON.parse(workerSchemaBytes.toString('utf8'));

const sourceStatus = gitText(sourceRoot, ['status', '--porcelain']);
const sourceCommit = gitText(sourceRoot, ['rev-parse', 'HEAD']);
const sourceRepository = gitText(sourceRoot, ['remote', 'get-url', 'origin']);
if (sourceStatus || sourceCommit !== cohort.source.commit || sourceRepository !== cohort.source.repository) {
  throw new Error('external task source differs from the frozen clean repository');
}
const licenseBytes = execFileSync('git', ['-C', sourceRoot, 'show', `${sourceCommit}:${cohort.source.license_ref}`]);
if (sha256(licenseBytes) !== cohort.source.license_sha256) throw new Error('external source license hash mismatch');
const treeOid = gitText(sourceRoot, ['rev-parse', `${sourceCommit}:${candidate.task_id}`]);
const sourceManifest = await buildExternalTaskSourceManifest({
  sourceRoot,
  sourceRepository,
  sourceCommit,
  sourceClean: true,
  license: { id: cohort.source.license, path: cohort.source.license_ref, sha256: cohort.source.license_sha256 },
  candidate,
  treeOid,
});
if (sourceManifest.task_config.allow_internet !== true) throw new Error(`${taskId}: frozen task does not authorize internet`);
const instructionBytes = await readFile(path.join(sourceRoot, taskId, 'instruction.md'));
const taskHash = executableTaskHash({ candidate, sourceManifest });

const ompBin = process.env.OMP_BIN || path.join(process.env.LOCALAPPDATA || '', 'omp', 'omp.exe');
const ompVersion = execFileSync(ompBin, ['--version'], { encoding: 'utf8' }).trim();
if (!/(?:^|[/v])16\.4\.6$/.test(ompVersion)) throw new Error(`expected OMP 16.4.6, observed ${ompVersion}`);
const capacity = parseOmpCapacity(execFileSync(ompBin, ['usage'], { encoding: 'utf8' }));
if (!capacity.available) throw new Error(`OMP_CAPACITY_UNAVAILABLE: ${capacity.reason || capacity.status}`);

const docker = process.env.DOCKER_BIN || 'docker';
async function dockerRaw(args, timeout = 30000) {
  const result = await execFile(docker, args, {
    cwd: root,
    encoding: 'buffer',
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  return { stdout: Buffer.from(result.stdout), stderr: Buffer.from(result.stderr) };
}

const imageRaw = (await dockerRaw(['image', 'inspect', candidate.image_id])).stdout;
const image = JSON.parse(imageRaw.toString('utf8'))[0];
if (image?.Id !== candidate.image_id || !image?.RepoDigests?.includes(candidate.image_digest)
  || !image?.RepoTags?.includes(candidate.image_ref) || image?.Os !== 'linux'
  || image?.Architecture !== 'amd64' || image?.Size !== candidate.image_size_bytes) {
  throw new Error(`${taskId}: local image differs from the frozen identity`);
}

const runId = `e1-020-${String(candidate.ordinal).padStart(2, '0')}-${taskId}-${randomUUID().slice(0, 8)}`;
if (runId.length > 100) throw new Error('E1-020 run ID exceeds the ledger contract');
const runRoot = path.join(root, 'runs', runId);
await mkdir(runRoot, { recursive: true });
await atomicWrite(path.join(runRoot, 'protocol.json'), protocolBytes);
await atomicWrite(path.join(runRoot, 'cohort-protocol.json'), cohortBytes);
await atomicWrite(path.join(runRoot, 'candidate.json'), jsonBytes(candidate));
await atomicWrite(path.join(runRoot, 'source-manifest.json'), jsonBytes(sourceManifest));
await atomicWrite(path.join(runRoot, 'instruction.md'), instructionBytes);
await atomicWrite(path.join(runRoot, 'cost-policy.json'), policyBytes);
await atomicWrite(path.join(runRoot, 'human-input.json'), humanBytes);
await atomicWrite(path.join(runRoot, 'worker-result.schema.json'), workerSchemaBytes);
await atomicWrite(path.join(runRoot, 'preflight.json'), jsonBytes({
  schema_version: 1,
  kind: 'e1-020-live-preflight-v1',
  run_id: runId,
  repository_commit: repositoryCommit,
  protocol_hash: protocolHash,
  task_hash: taskHash,
  source_repository: sourceRepository,
  source_commit: sourceCommit,
  source_clean: true,
  source_tree_oid: treeOid,
  source_tree_sha256: sourceManifest.tree_sha256,
  image_id: image.Id,
  image_digest: candidate.image_digest,
  image_size_bytes: image.Size,
  omp_version: ompVersion,
  capacity,
  model_requests_started: 0,
}));

const ledger = new EventLedger(path.join(runRoot, 'events.jsonl'), {
  repositoryCommit,
  policyVersion: protocol.experiment_id,
});
let eventSequence = 0;
let lastEvent = null;
async function record(eventKind, gateType, payload) {
  const event = await ledger.append({
    event_id: `${runId}-e${String(++eventSequence).padStart(3, '0')}`,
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
  task_id: taskId,
  task_hash: taskHash,
  protocol_hash: protocolHash,
  source_tree_sha256: sourceManifest.tree_sha256,
  image_id: candidate.image_id,
});
await record('decision_recorded', 'decomposition', {
  candidates: ['direct', 'fixed-think'],
  selected_action: 'execute-frozen-pair',
  stage_order: stagePlan.map(stage => stage.stage_id),
  first_branch: protocol.tasks.find(item => item[1] === taskId)[2],
  retries: 0,
  human_correction: null,
});

const runtimeConfig = buildOmpRuntimeConfig();
const runtimeConfigHash = sha256(runtimeConfig);
const controllerExtensionFile = path.join(root, '.omp', 'extensions', 'runtime-tool-wall.ts');
const controllerExtensionHash = sha256(committedBytes(repositoryCommit, '.omp/extensions/runtime-tool-wall.ts'));
const agentsBytes = committedBytes(repositoryCommit, 'AGENTS.md');
const childEnv = { ...process.env };
delete childEnv.OPENAI_API_KEY;
const predecessorArtifacts = new Map();
const rawStages = [];
const rawVerifiers = {};
let modelRequestsStarted = 0;

function boundedTail(chunks, limit = 24000) {
  const value = Buffer.concat(chunks);
  return value.length <= limit ? value : value.subarray(value.length - limit);
}

async function measuredDocker(args, { timeoutMs, stdoutFile, stderrFile }) {
  await mkdir(path.dirname(stdoutFile), { recursive: true });
  await writeFile(stdoutFile, '', { flag: 'wx' });
  await writeFile(stderrFile, '', { flag: 'wx' });
  const started = new Date();
  const stdoutChunks = [];
  const stderrChunks = [];
  let stdoutWrites = Promise.resolve();
  let stderrWrites = Promise.resolve();
  let timedOut = false;
  const child = spawn(docker, args, {
    cwd: root,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', chunk => {
    const bytes = Buffer.from(chunk);
    stdoutChunks.push(bytes);
    stdoutWrites = stdoutWrites.then(() => appendFile(stdoutFile, bytes));
  });
  child.stderr.on('data', chunk => {
    const bytes = Buffer.from(chunk);
    stderrChunks.push(bytes);
    stderrWrites = stderrWrites.then(() => appendFile(stderrFile, bytes));
  });
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill();
  }, timeoutMs);
  const exit = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  }).finally(() => clearTimeout(timer));
  await Promise.all([stdoutWrites, stderrWrites]);
  const finished = new Date();
  const stdout = Buffer.concat(stdoutChunks);
  const stderr = Buffer.concat(stderrChunks);
  return {
    stdout,
    stderr,
    stdout_tail: boundedTail(stdoutChunks).toString('utf8'),
    stderr_tail: boundedTail(stderrChunks).toString('utf8'),
    lifecycle: {
      started_at: started.toISOString(),
      finished_at: finished.toISOString(),
      elapsed_ms: finished.getTime() - started.getTime(),
      exit_code: Number.isInteger(exit.code) ? exit.code : 124,
      signal: exit.signal || null,
      timed_out: timedOut,
    },
  };
}

async function protectedPresence(containerId) {
  const result = await dockerRaw([
    'exec', containerId, '/bin/sh', '-c',
    "for item in tests solution; do if [ -e /$item ]; then printf '%s=present\\n' \"$item\"; else printf '%s=absent\\n' \"$item\"; fi; done",
  ]);
  const values = Object.fromEntries(result.stdout.toString('utf8').trim().split(/\r?\n/).map(line => line.split('=')));
  return { tests: values.tests, solution: values.solution };
}

function normalizedContainerTests(output) {
  const files = output.toString('utf8').trim().split(/\r?\n/).filter(Boolean).map(line => {
    const [hash, bytes, absolute] = line.split('\t');
    if (!/^[a-f0-9]{64}$/.test(hash || '') || !/^[0-9]+$/.test(bytes || '') || !absolute?.startsWith('/tests/')) {
      throw new Error(`invalid in-container verifier manifest line: ${line}`);
    }
    return { path: `tests/${absolute.slice('/tests/'.length)}`, bytes: Number(bytes), sha256: hash };
  }).sort((left, right) => left.path.localeCompare(right.path));
  return { files, tree_sha256: sha256(canonical(files)) };
}

async function runVerifier({ containerId, workingDir, stageRoot, stageId }) {
  await dockerRaw(['exec', containerId, 'mkdir', '-p', '/tests', '/logs/verifier']);
  await dockerRaw(['cp', `${path.join(sourceRoot, taskId, 'tests')}${path.sep}.`, `${containerId}:/tests`]);
  const manifestOutput = (await dockerRaw([
    'exec', containerId, '/bin/sh', '-c',
    "find /tests -type f | sort | while IFS= read -r file; do hash=$(sha256sum \"$file\" | cut -d' ' -f1); bytes=$(wc -c < \"$file\" | tr -d ' '); printf '%s\\t%s\\t%s\\n' \"$hash\" \"$bytes\" \"$file\"; done",
  ])).stdout;
  const tests = normalizedContainerTests(manifestOutput);
  const verifierRoot = path.join(stageRoot, 'verifier');
  await mkdir(verifierRoot, { recursive: true });
  const testsFile = path.join(verifierRoot, 'tests.json');
  const stdoutFile = path.join(verifierRoot, 'stdout.bin');
  const stderrFile = path.join(verifierRoot, 'stderr.bin');
  const lifecycleFile = path.join(verifierRoot, 'lifecycle.json');
  const rewardFile = path.join(verifierRoot, 'reward.txt');
  await atomicWrite(testsFile, jsonBytes(tests));
  await dockerRaw(['exec', containerId, 'rm', '-f', '/logs/verifier/reward.txt']);
  const timeoutSeconds = candidate.verifier_timeout_sec;
  const result = await measuredDocker([
    'exec', '-w', workingDir, containerId,
    '/usr/bin/timeout', '--signal=KILL', `${timeoutSeconds}s`, '/bin/bash', '/tests/test.sh',
  ], {
    timeoutMs: (timeoutSeconds + 10) * 1000,
    stdoutFile,
    stderrFile,
  });
  await atomicWrite(lifecycleFile, jsonBytes(result.lifecycle));
  if (result.lifecycle.exit_code !== 0 || result.lifecycle.timed_out) {
    throw new Error(`${stageId}: protected verifier infrastructure failed with exit ${result.lifecycle.exit_code}`);
  }
  const reward = (await dockerRaw(['exec', containerId, 'cat', '/logs/verifier/reward.txt'])).stdout.toString('utf8').trim();
  if (reward !== '0' && reward !== '1') throw new Error(`${stageId}: protected verifier emitted no binary reward`);
  await atomicWrite(rewardFile, `${reward}\n`);
  return {
    stage_id: stageId,
    tests_ref: relative(runRoot, testsFile),
    stdout_ref: relative(runRoot, stdoutFile),
    stderr_ref: relative(runRoot, stderrFile),
    lifecycle_ref: relative(runRoot, lifecycleFile),
    reward_ref: relative(runRoot, rewardFile),
    reward: Number(reward),
  };
}

async function runStage(stage) {
  const stageRoot = path.join(runRoot, stage.stage_id);
  const containerRoot = path.join(stageRoot, 'container');
  await mkdir(containerRoot, { recursive: true });
  const containerName = `mp-${runId}-${stage.stage_id}`;
  const createArgs = [
    'create', '--name', containerName,
    '--label', `org.mythipi.experiment=${protocol.experiment_id}`,
    '--label', `org.mythipi.run=${runId}`,
    '--label', `org.mythipi.stage=${stage.stage_id}`,
    '--network', 'bridge',
    '--security-opt', 'no-new-privileges',
    '--cpus', String(sourceManifest.task_config.cpus),
    '--memory', `${sourceManifest.task_config.memory_mb}m`,
    '--pids-limit', '512',
    '--env', `MYTHIPI_ATTEMPT_ID=${runId}-${stage.stage_id}`,
    ...(stage.read_only ? ['--read-only', '--tmpfs', '/tmp:rw,exec,nosuid,nodev,size=512m'] : []),
    '--entrypoint', '/bin/sh',
    candidate.image_id,
    '-c', "trap 'exit 0' TERM INT; while :; do sleep 1; done",
  ];
  let containerId = null;
  let removed = false;
  let cleanup = null;
  try {
    containerId = (await dockerRaw(createArgs)).stdout.toString('utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(containerId)) throw new Error(`${stage.stage_id}: Docker did not return a full container ID`);
    await dockerRaw(['start', containerId]);
    const inspectFile = path.join(containerRoot, 'pre-inspect.json');
    const inspectBytes = (await dockerRaw(['inspect', containerId])).stdout;
    await atomicWrite(inspectFile, inspectBytes);
    const inspect = JSON.parse(inspectBytes.toString('utf8'))[0];
    const workingDir = inspect?.Config?.WorkingDir;
    if (!workingDir || workingDir === '/') throw new Error(`${stage.stage_id}: image has no bounded working directory`);
    const preProtectedFile = path.join(containerRoot, 'pre-protected.json');
    const preProtected = await protectedPresence(containerId);
    await atomicWrite(preProtectedFile, jsonBytes(preProtected));
    if (preProtected.tests !== 'absent' || preProtected.solution !== 'absent') {
      throw new Error(`${stage.stage_id}: protected path exists before model execution`);
    }

    const toolRoot = path.join(stageRoot, 'tool-output');
    const toolIndex = path.join(toolRoot, 'index.jsonl');
    await mkdir(toolRoot, { recursive: true });
    await writeFile(toolIndex, '', { flag: 'wx' });
    let toolCalls = 0;
    const hostTools = [{
      name: 'container_exec',
      label: 'Execute in current task container',
      description: stage.read_only
        ? 'Run one bounded shell command inside this stage current read-only task container. Protected tests and solutions are absent.'
        : 'Run one bounded shell command inside this stage current writable task container. Protected tests and solutions are absent.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['command'],
        properties: {
          command: { type: 'string', minLength: 1, maxLength: 8000 },
          timeout_ms: { type: 'integer', minimum: 1000, maximum: 300000 },
        },
      },
      execute: async ({ command, timeout_ms: requestedTimeout }) => {
        toolCalls += 1;
        if (toolCalls > stage.tool_call_limit) throw new Error(`${stage.stage_id}: container_exec call limit exceeded`);
        const timeoutMs = requestedTimeout || 120000;
        const ordinal = String(toolCalls).padStart(3, '0');
        const stdoutFile = path.join(toolRoot, `${ordinal}.stdout.bin`);
        const stderrFile = path.join(toolRoot, `${ordinal}.stderr.bin`);
        const lifecycleFile = path.join(toolRoot, `${ordinal}.lifecycle.json`);
        const result = await measuredDocker([
          'exec', '-w', workingDir, containerId,
          '/usr/bin/timeout', '--signal=KILL', `${Math.ceil(timeoutMs / 1000)}s`, '/bin/bash', '-lc', command,
        ], {
          timeoutMs: timeoutMs + 10000,
          stdoutFile,
          stderrFile,
        });
        await atomicWrite(lifecycleFile, jsonBytes(result.lifecycle));
        const indexEntry = {
          ordinal: toolCalls,
          command_sha256: sha256(command),
          timeout_ms: timeoutMs,
          stdout_ref: relative(runRoot, stdoutFile),
          stdout_sha256: sha256(result.stdout),
          stderr_ref: relative(runRoot, stderrFile),
          stderr_sha256: sha256(result.stderr),
          lifecycle_ref: relative(runRoot, lifecycleFile),
          lifecycle: result.lifecycle,
        };
        await appendFile(toolIndex, `${canonical(indexEntry)}\n`);
        return JSON.stringify({
          exit_code: result.lifecycle.exit_code,
          timed_out: result.lifecycle.timed_out,
          stdout_tail: result.stdout_tail,
          stderr_tail: result.stderr_tail,
          stdout_truncated: result.stdout.length > Buffer.byteLength(result.stdout_tail),
          stderr_truncated: result.stderr.length > Buffer.byteLength(result.stderr_tail),
        });
      },
    }];

    const delegationId = `${runId}-${stage.stage_id}`;
    const roleBytes = committedBytes(repositoryCommit, stage.role_ref);
    const roleContractHash = sha256(roleBytes);
    const contract = buildExecutableStageContract({ protocolHash, taskHash, stage });
    const contractHash = sha256(canonical(contract));
    const context = buildExecutableStageContext({
      runId,
      delegationId,
      repositoryCommit,
      protocolHash,
      taskHash,
      candidate,
      sourceManifest,
      instruction: instructionBytes.toString('utf8'),
      workingDir,
      stage,
      contractHash,
      predecessorArtifacts,
      createdAt: new Date().toISOString(),
    });
    const systemPrompt = buildSystemPrompt(`${roleBytes.toString('utf8')}\n\nPROJECT AUTHORITY:\n${agentsBytes.toString('utf8')}`);
    const systemPromptHash = sha256(systemPrompt);
    const sandbox = await createExecutionSandbox(path.join(stageRoot, 'sandbox'), {
      'SYSTEM.md': systemPrompt,
      'context.md': context.rendered,
      'contract.json': jsonBytes(contract),
      'runtime.yml': runtimeConfig,
    });
    const authority = buildAuthorityManifest({
      mode: `e1-020-${stage.stage_id}`,
      sandboxFiles: await listSandboxFiles(sandbox),
      hostTools,
      runtimePolicy: { policy_version: protocol.experiment_id },
      systemPromptHash,
      runtimeConfigHash,
      controllerExtensionHash,
    });
    const contractFile = path.join(stageRoot, 'contract.json');
    const contextFile = path.join(stageRoot, 'rendered-context.md');
    const contextManifestFile = path.join(stageRoot, 'context-manifest.json');
    const authorityFile = path.join(stageRoot, 'authority.json');
    await atomicWrite(contractFile, jsonBytes(contract));
    await atomicWrite(contextFile, context.rendered);
    await atomicWrite(contextManifestFile, jsonBytes(context.manifest));
    await atomicWrite(authorityFile, jsonBytes(authority.authority));
    await record('context_compiled', 'context_compilation', {
      stage_id: stage.stage_id,
      profile: stage.profile,
      contract_hash: contractHash,
      context_hash: context.contextHash,
      context_manifest_hash: context.manifestHash,
      authority_hash: authority.authorityHash,
      receives: stage.receives,
    });
    await record('delegation_started', 'execution', {
      stage_id: stage.stage_id,
      delegation_id: delegationId,
      profile: stage.profile,
      expected_route: `${stage.provider}/${stage.model}:${stage.thinking}`,
      model_request_ordinal: modelRequestsStarted + 1,
    });
    modelRequestsStarted += 1;
    process.stdout.write(`${JSON.stringify({ status: 'model-request-started', run_id: runId, task_id: taskId, stage_id: stage.stage_id, ordinal: modelRequestsStarted })}\n`);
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
    const runtime = new ExecutionRuntime({
      launch,
      runtimeName: 'omp',
      runtimeVersion: '16.4.6',
      timeoutMs: (candidate.agent_timeout_sec + 120) * 1000,
    });
    const expected = {
      delegation_id: delegationId,
      profile: stage.profile,
      provider: stage.provider,
      model: stage.model,
      thinking: stage.thinking,
      role_contract_hash: roleContractHash,
      contract_hash: contractHash,
      context_manifest_hash: context.manifestHash,
      context_hash: context.contextHash,
      tools_hash: toolsHash(hostTools),
      authority_hash: authority.authorityHash,
      output_budget_chars: stage.output_budget_chars,
    };
    const prompt = buildExecutableStagePrompt({
      stage,
      delegationId,
      contractHash,
      contextHash: context.contextHash,
      renderedContext: context.rendered,
    });
    const outcome = await runtime.execute({
      ...expected,
      prompt,
      runtimeRoot: path.join(stageRoot, 'runtime'),
      hostTools,
      streamRawFrames: true,
    });
    await record('model_usage_recorded', 'execution', {
      stage_id: stage.stage_id,
      delegation_id: delegationId,
      receipt_hash: outcome.receipt.receipt_hash,
      usage: outcome.receipt.usage,
      tool_calls: outcome.receipt.tool_calls.length,
      runtime_status: outcome.status,
    });
    if (outcome.status !== 'completed') throw new Error(`${stage.stage_id}: governed OMP receipt failed: ${outcome.error}`);
    const evaluated = evaluateExecutableStageOutput({
      text: outcome.receipt.result.text,
      workerSchema,
      stage,
      delegationId,
      contractHash,
      contextHash: context.contextHash,
    });
    const evaluationFile = path.join(stageRoot, 'output-evaluation.json');
    const artifactFile = path.join(stageRoot, 'stage-artifact.json');
    await atomicWrite(evaluationFile, jsonBytes(evaluated.evaluation));
    await atomicWrite(artifactFile, jsonBytes(evaluated.artifact));
    predecessorArtifacts.set(stage.stage_id, evaluated.artifact);
    await record('delegation_finished', 'acceptance_escalation', {
      stage_id: stage.stage_id,
      delegation_id: delegationId,
      receipt_hash: outcome.receipt.receipt_hash,
      result_hash: outcome.receipt.result.hash,
      output_contract_valid: evaluated.evaluation.accepted,
    });
    await record('evaluation_recorded', 'verification', {
      stage_id: stage.stage_id,
      delegation_id: delegationId,
      evaluator: evaluated.evaluation.kind,
      evaluation_hash: evaluated.evaluation.evaluation_hash,
      accepted: evaluated.evaluation.accepted,
      failure_class: evaluated.evaluation.failure_class,
    });

    const postProtectedFile = path.join(containerRoot, 'post-protected.json');
    const postProtected = await protectedPresence(containerId);
    await atomicWrite(postProtectedFile, jsonBytes(postProtected));
    if (postProtected.tests !== 'absent' || postProtected.solution !== 'absent') {
      throw new Error(`${stage.stage_id}: protected path was created during model execution`);
    }
    const diffFile = path.join(containerRoot, 'candidate-diff.bin');
    const statsFile = path.join(containerRoot, 'candidate-stats.bin');
    await atomicWrite(diffFile, (await dockerRaw(['diff', containerId])).stdout);
    await atomicWrite(statsFile, (await dockerRaw(['stats', '--no-stream', '--format', '{{json .}}', containerId])).stdout);

    let verifier = null;
    if (!stage.read_only) {
      verifier = await runVerifier({ containerId, workingDir, stageRoot, stageId: stage.stage_id });
      rawVerifiers[stage.stage_id === 'direct' ? 'direct' : 'think'] = verifier;
      await record('evaluation_recorded', 'verification', {
        stage_id: stage.stage_id,
        evaluator: 'protected-terminal-bench-verifier',
        reward: verifier.reward,
        verifier_feedback_disclosed: false,
      });
    }

    await dockerRaw(['stop', '--time', '5', containerId], 15000);
    const finalInspectFile = path.join(containerRoot, 'final-inspect.json');
    await atomicWrite(finalInspectFile, (await dockerRaw(['inspect', containerId])).stdout);
    await dockerRaw(['rm', containerId]);
    removed = true;
    cleanup = { container_id: containerId, stopped: true, removed: true, recorded_at: new Date().toISOString() };
    const cleanupFile = path.join(containerRoot, 'cleanup.json');
    await atomicWrite(cleanupFile, jsonBytes(cleanup));
    const stageRecord = {
      stage_id: stage.stage_id,
      profile: stage.profile,
      provider: stage.provider,
      model: stage.model,
      thinking: stage.thinking,
      read_only: stage.read_only,
      receives: [...stage.receives],
      delegation_id: delegationId,
      container_id: containerId,
      working_directory: workingDir,
      role_contract_ref: stage.role_ref,
      role_contract_hash: roleContractHash,
      contract_ref: relative(runRoot, contractFile),
      contract_hash: contractHash,
      context_ref: relative(runRoot, contextFile),
      context_hash: context.contextHash,
      context_manifest_ref: relative(runRoot, contextManifestFile),
      context_manifest_hash: context.manifestHash,
      authority_ref: relative(runRoot, authorityFile),
      authority_hash: authority.authorityHash,
      receipt_ref: relative(runRoot, outcome.receipt_ref),
      raw_events_ref: relative(runRoot, outcome.raw_events_ref),
      evaluation_ref: relative(runRoot, evaluationFile),
      artifact_ref: relative(runRoot, artifactFile),
      pre_inspect_ref: relative(runRoot, inspectFile),
      pre_protected_ref: relative(runRoot, preProtectedFile),
      post_protected_ref: relative(runRoot, postProtectedFile),
      diff_ref: relative(runRoot, diffFile),
      stats_ref: relative(runRoot, statsFile),
      cleanup_ref: relative(runRoot, cleanupFile),
      verifier,
    };
    rawStages.push(stageRecord);
    process.stdout.write(`${JSON.stringify({
      status: 'stage-completed',
      run_id: runId,
      task_id: taskId,
      stage_id: stage.stage_id,
      output_contract_valid: evaluated.evaluation.accepted,
      reward: verifier?.reward ?? null,
    })}\n`);
  } catch (error) {
    if (containerId && !removed) {
      try { await dockerRaw(['stop', '--time', '2', containerId], 10000); } catch {}
      try { await dockerRaw(['rm', '-f', containerId], 10000); removed = true; } catch {}
      cleanup = { container_id: containerId, stopped: null, removed, recorded_at: new Date().toISOString(), error: error.message };
      await atomicWrite(path.join(containerRoot, 'cleanup.json'), jsonBytes(cleanup));
    }
    const failure = {
      schema_version: 1,
      kind: 'e1-020-infrastructure-stop-v1',
      run_id: runId,
      task_id: taskId,
      stage_id: stage.stage_id,
      model_requests_started: modelRequestsStarted,
      retry_count: 0,
      classification: 'infra_excluded',
      error: error.message,
    };
    await atomicWrite(path.join(runRoot, 'failure.json'), jsonBytes(failure));
    throw error;
  }
}

for (const stage of stagePlan) await runStage(stage);
if (modelRequestsStarted !== 5 || rawStages.length !== 5 || Object.keys(rawVerifiers).length !== 2) {
  throw new Error('E1-020 task ended without five stages and two verifier outcomes');
}
await record('run_finished', 'trajectory_review', {
  experiment_id: protocol.experiment_id,
  task_id: taskId,
  model_requests: modelRequestsStarted,
  direct_reward: rawVerifiers.direct.reward,
  think_reward: rawVerifiers.think.reward,
  retries: 0,
  human_corrections: 0,
  complete_cost_pending_independent_audit: true,
});
const closedLedger = await verifyLedger(path.join(runRoot, 'events.jsonl'));
const rawReport = {
  schema_version: 1,
  kind: 'e1-020-executable-raw-run-v1',
  run_id: runId,
  repository_commit: repositoryCommit,
  protocol_ref: protocolRef,
  protocol_hash: protocolHash,
  task_id: taskId,
  task_hash: taskHash,
  source_tree_sha256: sourceManifest.tree_sha256,
  stage_order: stagePlan.map(stage => stage.stage_id),
  stages: rawStages,
  verifiers: rawVerifiers,
  model_requests: modelRequestsStarted,
  retry_count: 0,
  repair_count: 0,
  human_corrections: 0,
  ledger: { event_count: closedLedger.count, tail_hash: closedLedger.tail_hash, ledger_sha256: closedLedger.ledger_sha256 },
};
rawReport.raw_report_hash = hashObject(rawReport, ['raw_report_hash']);
await atomicWrite(path.join(runRoot, 'raw-report.json'), jsonBytes(rawReport));

const audited = await auditExecutableThinkRun({ root, runRoot, workerSchema });
await atomicWrite(path.join(runRoot, 'audit.json'), jsonBytes(audited.audit));
if (!audited.audit.valid || !audited.vector || !audited.record) {
  throw new Error(`E1-020 independent audit failed: ${audited.audit.errors.join('; ')}`);
}
await atomicWrite(path.join(runRoot, 'complete-cost-vector.json'), jsonBytes(audited.vector));
await atomicWrite(path.join(runRoot, 'projection-row.json'), jsonBytes(audited.record.sql_pair));
await atomicWrite(path.join(runRoot, 'result.json'), jsonBytes(audited.record));

const evidenceRoot = path.join(root, 'knowledge-packets', 'kp-002-delegation-economics', 'evidence');
const stem = `e1-020-${String(candidate.ordinal).padStart(2, '0')}-${taskId}`;
const archiveFile = path.join(evidenceRoot, `${stem}-run.zip`);
const archiveTemp = path.join(evidenceRoot, `${stem}-run.${process.pid}.tmp.zip`);
if (await readFile(archiveFile).then(() => true, () => false)) throw new Error(`${archiveFile} already exists`);
execFileSync('tar', ['-a', '-c', '-f', archiveTemp, '-C', path.dirname(runRoot), path.basename(runRoot)], {
  cwd: root,
  stdio: 'inherit',
});
await rename(archiveTemp, archiveFile);
const archiveBytes = await readFile(archiveFile);
const evidence = structuredClone(audited.record);
evidence.run_archive = {
  ref: relative(root, archiveFile),
  sha256: sha256(archiveBytes),
  bytes: archiveBytes.length,
  root: path.basename(runRoot),
};
evidence.record_hash = hashObject(evidence, ['record_hash']);
const evidenceCheck = verifyExecutablePairEvidence({
  record: evidence,
  audit: audited.audit,
  policy: JSON.parse(policyBytes.toString('utf8')),
});
if (!evidenceCheck.valid) throw new Error(`E1-020 evidence replay failed: ${evidenceCheck.errors.join('; ')}`);
const evidenceFile = path.join(evidenceRoot, `${stem}-result.json`);
await atomicWrite(evidenceFile, jsonBytes(evidence));
process.stdout.write(`${JSON.stringify({
  status: 'task-pair-audited',
  run_id: runId,
  task_id: taskId,
  direct_reward: evidence.projection.direct_accuracy,
  think_reward: evidence.projection.delegated_accuracy,
  direct_cost_usd: evidence.projection.direct_complete_cost_usd,
  think_cost_usd: evidence.projection.delegated_complete_cost_usd,
  evidence_ref: relative(root, evidenceFile),
  archive_ref: evidence.run_archive.ref,
  audit_hash: evidence.audit_hash,
})}\n`);
