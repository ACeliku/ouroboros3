import { execFile as execFileCallback, execFileSync, spawn } from 'node:child_process';
import { appendFile, mkdir, readFile, realpath, readdir, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { platform } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import {
  buildDjangoEvalScript, deriveDjangoDirectives, deriveTestFiles, gradeDjangoOutput, verifyPulledImageInspect,
} from '../lib/swe-bench-calibration.mjs';
import {
  SWE_MODEL_PROTOCOL_REF, SWE_MODEL_SUCCESSOR_PROTOCOL_REF,
  independentlyReplaySweModelCalibration, sealSweModelRecord, validateSweModelProtocol,
} from '../lib/swe-bench-model-calibration.mjs';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { createExecutionSandbox, listSandboxFiles } from '../lib/context-authority.mjs';
import { EventLedger, verifyLedger } from '../lib/event-ledger.mjs';
import { buildOmpRpcLaunch, ExecutionRuntime } from '../lib/execution-runtime.mjs';
import { parseOmpCapacity } from '../lib/omp-capacity.mjs';
import { projectOmpReceiptUsage, validateNormalizedProviderCostPolicy } from '../lib/normalized-provider-cost.mjs';
import {
  buildAuthorityManifest, buildOmpRuntimeConfig, buildSystemPrompt, toolsHash,
} from '../lib/slice-orchestrator.mjs';
import { buildAdaptivePrompt, evaluateAdaptiveOutput } from '../lib/structured-worker-output.mjs';

const execFile = promisify(execFileCallback);
const root = process.cwd();
const docker = process.env.DOCKER_BIN || 'docker';
const python = process.env.PYTHON_BIN || 'python';
const ompBin = process.env.OMP_BIN || path.join(process.env.LOCALAPPDATA || '', 'omp', 'omp.exe');
const modes = process.argv.slice(2);
const allowedModes = ['--static', '--run', '--verify', '--static-062', '--run-062', '--verify-062'];
if (modes.length !== 1 || !allowedModes.includes(modes[0])) {
  throw new Error('use exactly one admitted E1-061 or E1-062 static, run, or verify mode');
}
const successorMode = modes[0].endsWith('-062');
const mode = modes[0].replace(/-062$/, '');
const protocolRef = successorMode ? SWE_MODEL_SUCCESSOR_PROTOCOL_REF : SWE_MODEL_PROTOCOL_REF;

function git(args, options = {}) {
  return execFileSync('git', args, { cwd: root, encoding: options.encoding || 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
function committedBytes(commit, ref) { return Buffer.from(execFileSync('git', ['show', `${commit}:${ref}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 })); }
function jsonBytes(value) { return Buffer.from(`${JSON.stringify(value, null, 2)}\n`); }
function fileArtifact(bytes) { const value = Buffer.from(bytes); return { bytes: value.length, sha256: sha256(value) }; }
function relative(base, ref) { return path.relative(base, ref).replaceAll('\\', '/'); }
function emit(stage, details = {}) { process.stdout.write(`${JSON.stringify({ stage, ...details })}\n`); }
async function exists(ref) { try { await stat(ref); return true; } catch { return false; } }
async function writeNew(ref, bytes) { await mkdir(path.dirname(ref), { recursive: true }); await writeFile(ref, bytes, { flag: 'wx' }); }
async function writeJsonNew(ref, value) { await writeNew(ref, jsonBytes(value)); }
async function readJson(ref) { return JSON.parse(await readFile(ref, 'utf8')); }

function boundedTail(bytes, maximum = 16000) {
  const value = Buffer.from(bytes);
  return (value.length <= maximum ? value : value.subarray(value.length - maximum)).toString('utf8');
}

async function measuredProcess(command, args, { timeoutMs, stdoutFile, stderrFile, cwd = root, signal = null }) {
  await mkdir(path.dirname(stdoutFile), { recursive: true });
  await writeFile(stdoutFile, Buffer.alloc(0), { flag: 'wx' });
  await writeFile(stderrFile, Buffer.alloc(0), { flag: 'wx' });
  const started = new Date();
  const stdoutChunks = [];
  const stderrChunks = [];
  let stdoutWrites = Promise.resolve();
  let stderrWrites = Promise.resolve();
  let timedOut = false;
  const child = spawn(command, args, {
    cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...(signal ? { signal } : {}),
  });
  child.stdout.on('data', chunk => { const bytes = Buffer.from(chunk); stdoutChunks.push(bytes); stdoutWrites = stdoutWrites.then(() => appendFile(stdoutFile, bytes)); });
  child.stderr.on('data', chunk => { const bytes = Buffer.from(chunk); stderrChunks.push(bytes); stderrWrites = stderrWrites.then(() => appendFile(stderrFile, bytes)); });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  let exit;
  try {
    exit = await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', (code, childSignal) => resolve({ code, signal: childSignal })); });
  } finally {
    clearTimeout(timer);
    await Promise.all([stdoutWrites, stderrWrites]);
  }
  const stdout = Buffer.concat(stdoutChunks);
  const stderr = Buffer.concat(stderrChunks);
  const finished = new Date();
  return {
    stdout, stderr, stdout_tail: boundedTail(stdout), stderr_tail: boundedTail(stderr),
    lifecycle: {
      started_at: started.toISOString(), finished_at: finished.toISOString(),
      elapsed_ms: finished.getTime() - started.getTime(), exit_code: Number.isInteger(exit.code) ? exit.code : 124,
      signal: exit.signal || null, timed_out: timedOut,
    },
  };
}

async function measuredCommand(command, args, timeoutMs, artifactRoot, name) {
  const result = await measuredProcess(command, args, {
    timeoutMs, stdoutFile: path.join(artifactRoot, `${name}.stdout.bin`), stderrFile: path.join(artifactRoot, `${name}.stderr.bin`),
  });
  await writeJsonNew(path.join(artifactRoot, `${name}.lifecycle.json`), result.lifecycle);
  return result;
}

async function measuredInMemory(command, args, timeoutMs) {
  const started = new Date();
  try {
    const result = await execFile(command, args, {
      cwd: root, encoding: 'buffer', timeout: timeoutMs, maxBuffer: 128 * 1024 * 1024, windowsHide: true,
    });
    const finished = new Date();
    return {
      stdout: Buffer.from(result.stdout), stderr: Buffer.from(result.stderr),
      lifecycle: { started_at: started.toISOString(), finished_at: finished.toISOString(), elapsed_ms: finished - started, exit_code: 0, signal: null, timed_out: false },
    };
  } catch (error) {
    const finished = new Date();
    return {
      stdout: Buffer.from(error.stdout || ''), stderr: Buffer.from(error.stderr || ''),
      lifecycle: {
        started_at: started.toISOString(), finished_at: finished.toISOString(), elapsed_ms: finished - started,
        exit_code: Number.isInteger(error.code) ? error.code : 1, signal: error.signal || null,
        timed_out: Boolean(error.killed || error.code === 'ETIMEDOUT'),
      },
    };
  }
}

async function dockerExec(containerId, args, timeoutMs = 300000) {
  const result = await execFile(docker, ['exec', '--user', 'root', '--workdir', '/testbed', containerId, ...args], {
    cwd: root, encoding: 'buffer', timeout: timeoutMs, maxBuffer: 128 * 1024 * 1024, windowsHide: true,
  });
  return { stdout: Buffer.from(result.stdout), stderr: Buffer.from(result.stderr) };
}

async function diskObservation(target) {
  const value = await statfs(target);
  return { block_size: value.bsize, total_bytes: value.blocks * value.bsize, available_bytes: value.bavail * value.bsize };
}

async function storageObservation(protocol) {
  if (platform() !== 'win32' || !process.env.LOCALAPPDATA) throw new Error('Docker backing-store attestation requires Windows LOCALAPPDATA');
  const visiblePath = path.join(process.env.LOCALAPPDATA, 'Docker', 'wsl', 'disk');
  const resolvedPath = await realpath(visiblePath);
  const expectedPath = path.resolve(root, protocol.archive.docker_backing_store);
  if (resolvedPath.toLowerCase() !== expectedPath.toLowerCase()) throw new Error('Docker backing-store route drift');
  const vhdPath = path.join(resolvedPath, 'docker_data.vhdx');
  const vhd = await stat(vhdPath);
  if (!vhd.isFile() || vhd.size < 1) throw new Error('Docker backing VHD missing');
  return {
    kind: 'docker-desktop-wsl-backing-store-v1', visible_path: visiblePath,
    junction_resolved_path: resolvedPath, expected_path: expectedPath,
    vhd_path: vhdPath, vhd_bytes: vhd.size, volume: await diskObservation(resolvedPath),
  };
}

function parquetPath(protocol) {
  return path.resolve(root, '../MythiPiPhonenix-cache/e1-056/dataset', protocol.task.dataset_revision,
    '.git/lfs/objects/a4/5b', protocol.task.parquet_sha256);
}

function loadCommittedProtocol() {
  const repositoryCommit = git(['rev-parse', 'HEAD']).trim();
  const bytes = committedBytes(repositoryCommit, protocolRef);
  const protocol = JSON.parse(bytes);
  const errors = validateSweModelProtocol(protocol);
  if (errors.length) throw new Error(`E1-061 protocol rejected: ${errors.join('; ')}`);
  return { repositoryCommit, bytes, protocol, protocolHash: sha256(canonical(protocol)) };
}

async function staticAdmission({ requireClean = true } = {}) {
  if (requireClean && git(['status', '--porcelain', '--untracked-files=all']).trim()) throw new Error('E1-061 execution requires a clean committed worktree');
  const loaded = loadCommittedProtocol();
  const { repositoryCommit, protocol, protocolHash } = loaded;
  git(['cat-file', '-e', `${protocol.baseline_commit}^{commit}`]);
  const predecessor = JSON.parse(committedBytes(repositoryCommit, protocol.predecessor.manifest_ref));
  if (predecessor.manifest_hash !== protocol.predecessor.manifest_hash || predecessor.disposition !== protocol.predecessor.disposition) throw new Error('E1-060 predecessor drift');
  const exactFiles = [
    [protocol.model.profile_ref, protocol.model.profile_sha256],
    [protocol.model.output_contract_ref, protocol.model.output_contract_sha256],
    [protocol.model.controller_extension_ref, protocol.model.controller_extension_sha256],
    [protocol.cost.normalized_policy_ref, protocol.cost.normalized_policy_file_sha256],
  ];
  for (const [ref, expected] of exactFiles) if (sha256(committedBytes(repositoryCommit, ref)) !== expected) throw new Error(`committed binding drift: ${ref}`);
  const runtimeConfig = buildOmpRuntimeConfig();
  if (sha256(runtimeConfig) !== protocol.model.runtime_config_sha256) throw new Error('OMP runtime config drift');
  const ompVersion = execFileSync(ompBin, ['--version'], { encoding: 'utf8' }).trim();
  if (!/(?:^|[/v])16\.4\.6$/.test(ompVersion)) throw new Error(`OMP version drift: ${ompVersion}`);
  const capacity = parseOmpCapacity(execFileSync(ompBin, ['usage'], { encoding: 'utf8' }));
  if (!capacity.available) throw new Error(`OMP capacity unavailable: ${capacity.reason || capacity.status}`);
  const dockerVersion = JSON.parse(execFileSync(docker, ['version', '--format', '{{json .Server}}'], { encoding: 'utf8' }));
  if (dockerVersion.Os !== 'linux' || dockerVersion.Arch !== 'amd64') throw new Error('Docker server platform drift');
  const storage = await storageObservation(protocol);
  if (storage.volume.available_bytes < protocol.execution.minimum_free_disk_before_bytes) throw new Error('pre-pull disk gate failed');
  const parquet = parquetPath(protocol);
  const parquetStat = await stat(parquet);
  if (!parquetStat.isFile() || sha256(await readFile(parquet)) !== protocol.task.parquet_sha256) throw new Error('Parquet identity drift');
  const resolutionRef = 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-calibration-v4/registry-resolution.json';
  const resolution = JSON.parse(committedBytes(repositoryCommit, resolutionRef));
  if (resolution.selected_descriptor?.digest !== protocol.image.digest || resolution.immutable_image_ref !== protocol.image.immutable_ref) throw new Error('immutable registry resolution drift');
  const costPolicy = JSON.parse(committedBytes(repositoryCommit, protocol.cost.normalized_policy_ref));
  const sourceRef = 'knowledge-packets/kp-002-delegation-economics/evidence/omp-16.4.6-normalized-tariff-source.json';
  const sourceBytes = committedBytes(repositoryCommit, sourceRef);
  const costErrors = validateNormalizedProviderCostPolicy(costPolicy, JSON.parse(sourceBytes), sha256(sourceBytes));
  if (costErrors.length) throw new Error(`normalized cost policy rejected: ${costErrors.join('; ')}`);
  return {
    schema_version: 1, kind: 'swe-bench-single-model-static-admission-v1', repository_commit: repositoryCommit,
    protocol_hash: protocolHash, predecessor_manifest_hash: predecessor.manifest_hash,
    selected_instance_id: protocol.task.instance_id, immutable_image_ref: protocol.image.immutable_ref,
    expected_route: `${protocol.model.provider}/${protocol.model.model}:${protocol.model.effort}`,
    host_tools: protocol.execution.host_tools, omp_version: ompVersion, capacity,
    docker_server: { os: dockerVersion.Os, architecture: dockerVersion.Arch, version: dockerVersion.Version },
    storage, parquet: fileArtifact(await readFile(parquet)), model_requests_started: 0,
    static_admission_hash: '',
  };
}

async function protectedPresence(containerId) {
  const script = "for p in /eval.sh /solution /protected /grading.json /test.patch; do if [ -e \"$p\" ]; then printf '%s=present\\n' \"$p\"; else printf '%s=absent\\n' \"$p\"; fi; done";
  const result = await dockerExec(containerId, ['/bin/sh', '-c', script]);
  return Object.fromEntries(result.stdout.toString('utf8').trim().split(/\r?\n/).map(line => line.split('=')));
}

function assertProtectedAbsent(value) {
  if (Object.keys(value).length !== 5 || Object.values(value).some(state => state !== 'absent')) throw new Error('protected verifier surface exposed before model completion');
}

function containerCreateArgs(protocol, name) {
  return [
    'create', '--name', name, '--label', `org.mythipi.experiment=${protocol.experiment_id}`,
    '--label', 'org.mythipi.arm=model-null-context', '--platform', 'linux/amd64', '--network', 'none',
    '--security-opt', 'no-new-privileges', '--cpus', String(protocol.execution.cpus),
    '--memory', String(protocol.execution.memory_bytes), '--pids-limit', String(protocol.execution.pids),
    '--workdir', protocol.execution.working_directory, '--user', 'root', '--entrypoint', '/bin/sh',
    protocol.image.immutable_ref, '-c', "trap 'exit 0' TERM INT; while :; do sleep 1; done",
  ];
}

async function recursiveArtifacts(directory, excluded = new Set()) {
  const files = [];
  async function visit(current, prefix = '') {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const ref = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (excluded.has(ref)) continue;
      if (entry.isDirectory()) await visit(path.join(current, entry.name), ref);
      else if (entry.isFile()) { const bytes = await readFile(path.join(current, entry.name)); files.push({ ref, bytes: bytes.length, sha256: sha256(bytes) }); }
      else throw new Error(`unsupported archive entry: ${ref}`);
    }
  }
  await visit(directory);
  return files.sort((a, b) => a.ref.localeCompare(b.ref));
}

async function sealArchive(attemptRoot, stage) {
  const manifest = sealSweModelRecord({
    schema_version: 1, kind: 'swe-bench-single-model-external-archive-manifest-v1',
    stage, files: await recursiveArtifacts(attemptRoot, new Set(['pre-cleanup-manifest.json', 'cleanup.json'])),
    archive_manifest_hash: '',
  }, 'archive_manifest_hash');
  await writeJsonNew(path.join(attemptRoot, 'pre-cleanup-manifest.json'), manifest);
  const bytes = await readFile(path.join(attemptRoot, 'pre-cleanup-manifest.json'));
  return { manifest, bytes };
}

async function runLive() {
  const staticValue = await staticAdmission();
  staticValue.static_admission_hash = hashObject(staticValue, ['static_admission_hash']);
  const { repositoryCommit, bytes: protocolBytes, protocol, protocolHash } = loadCommittedProtocol();
  const evidenceRoot = path.resolve(root, protocol.archive.evidence_root);
  const externalRoot = path.resolve(root, protocol.archive.external_root);
  const attemptRoot = path.join(externalRoot, protocol.archive.attempt_id);
  if (externalRoot === root || externalRoot.startsWith(`${root}${path.sep}`)) throw new Error('external archive resolved inside repository');
  if (await exists(attemptRoot) || await exists(path.join(evidenceRoot, 'observation.json'))) throw new Error('E1-061 attempt already exists');
  await mkdir(attemptRoot, { recursive: true });
  await writeNew(path.join(attemptRoot, 'protocol.json'), protocolBytes);
  await writeJsonNew(path.join(attemptRoot, 'static-admission.json'), staticValue);
  await writeNew(path.join(attemptRoot, 'cost', 'normalized-policy.json'), committedBytes(repositoryCommit, protocol.cost.normalized_policy_ref));
  await writeNew(path.join(attemptRoot, 'cost', 'tariff-source.json'), committedBytes(
    repositoryCommit, 'knowledge-packets/kp-002-delegation-economics/evidence/omp-16.4.6-normalized-tariff-source.json',
  ));
  emit('static-admission', { hash: staticValue.static_admission_hash, route: staticValue.expected_route, capacity: staticValue.capacity.available });
  let stage = 'pre_pull';
  let modelRequestsStarted = 0;
  let imagePreexisting = false;
  let imagePulled = false;
  let containerId = null;
  let receipt = null;
  let runtimeReceiptValid = false;
  let outputEvaluation = null;
  let completion = null;
  let verifier = null;
  let failure = null;
  let archiveSeal = null;
  const cleanup = { container_removed: false, image_removed: false, image_preexisting: false, image_removal_required: false, global_prune: false, events: [], storage_after: null, errors: [] };
  const runId = `e1-061-${randomUUID()}`;
  const runStarted = Date.now();
  try {
    const before = await storageObservation(protocol);
    await writeJsonNew(path.join(attemptRoot, 'storage-before.json'), before);
    const inspectBefore = await measuredCommand(docker, ['image', 'inspect', protocol.image.immutable_ref], 30000, path.join(attemptRoot, 'image'), 'inspect-before');
    imagePreexisting = inspectBefore.lifecycle.exit_code === 0;
    stage = 'image_pull';
    emit(stage, { image_preexisting: imagePreexisting });
    const pull = await measuredCommand(docker, ['pull', '--platform', 'linux/amd64', protocol.image.immutable_ref], 1800000, path.join(attemptRoot, 'image'), 'pull');
    if (pull.lifecycle.exit_code !== 0) throw new Error('immutable image pull failed');
    imagePulled = !imagePreexisting;
    const inspect = await measuredCommand(docker, ['image', 'inspect', protocol.image.immutable_ref], 30000, path.join(attemptRoot, 'image'), 'inspect-after');
    if (inspect.lifecycle.exit_code !== 0 || verifyPulledImageInspect(JSON.parse(inspect.stdout), protocol.image.digest).length) throw new Error('pulled image identity rejected');
    const afterPull = await storageObservation(protocol);
    await writeJsonNew(path.join(attemptRoot, 'storage-after-pull.json'), afterPull);
    if (before.volume.available_bytes - afterPull.volume.available_bytes > protocol.execution.max_additional_disk_bytes
      || afterPull.volume.available_bytes < protocol.execution.minimum_free_disk_after_bytes) throw new Error('image pull resource gate failed');
    emit('image-ready', { digest: protocol.image.digest, pulled: imagePulled, free_bytes: afterPull.volume.available_bytes });

    stage = 'task_materialization';
    const extraction = await measuredCommand(python, [
      'scripts/extract-swe-bench-calibration.py', '--mode', 'task', '--parquet', parquetPath(protocol), '--out-dir', path.join(attemptRoot, 'task'),
    ], 120000, path.join(attemptRoot, 'extraction'), 'task');
    if (extraction.lifecycle.exit_code !== 0) throw new Error('task statement extraction failed');
    const taskSummary = JSON.parse(extraction.stdout);
    if (taskSummary.problem_statement_sha256 !== protocol.task.problem_statement_sha256
      || taskSummary.problem_statement_bytes !== protocol.task.problem_statement_bytes || taskSummary.raw_content_printed !== false) throw new Error('task statement identity mismatch');
    emit('task-ready', { sha256: taskSummary.problem_statement_sha256, bytes: taskSummary.problem_statement_bytes, raw_content_printed: false });

    stage = 'container_creation';
    const armRoot = path.join(attemptRoot, 'arm');
    const name = 'e1-061-model-null-context';
    const create = await measuredCommand(docker, containerCreateArgs(protocol, name), 120000, armRoot, 'container-create');
    if (create.lifecycle.exit_code !== 0) throw new Error('Docker create failed');
    containerId = create.stdout.toString('utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(containerId)) throw new Error('Docker container ID invalid');
    const start = await measuredCommand(docker, ['start', containerId], 30000, armRoot, 'container-start-model');
    if (start.lifecycle.exit_code !== 0) throw new Error('Docker start failed');
    const inspectContainer = await measuredCommand(docker, ['inspect', containerId], 30000, armRoot, 'container-inspect-model');
    const container = JSON.parse(inspectContainer.stdout)[0];
    if (container?.HostConfig?.NetworkMode !== 'none' || Number(container?.HostConfig?.NanoCpus) !== 4_000_000_000
      || Number(container?.HostConfig?.Memory) !== 8589934592 || Number(container?.HostConfig?.PidsLimit) !== 4096) throw new Error('container authority drift');
    await dockerExec(containerId, ['git', 'cat-file', '-e', `${protocol.task.base_commit}^{commit}`]);
    await dockerExec(containerId, ['git', 'merge-base', '--is-ancestor', protocol.task.base_commit, 'HEAD']);
    const imageHead = (await dockerExec(containerId, ['git', 'rev-parse', 'HEAD'])).stdout.toString('utf8').trim();
    const imageTree = (await dockerExec(containerId, ['git', 'rev-parse', 'HEAD^{tree}'])).stdout.toString('utf8').trim();
    const initialDiff = await dockerExec(containerId, ['git', '-c', 'core.fileMode=false', 'diff', '--binary', 'HEAD', '--']);
    const initialStatus = await dockerExec(containerId, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
    await writeNew(path.join(armRoot, 'initial-diff.bin'), initialDiff.stdout);
    await writeNew(path.join(armRoot, 'initial-status.bin'), initialStatus.stdout);
    if (initialDiff.stdout.length || initialStatus.stdout.length) throw new Error('image baseline not clean');
    const protectedBefore = await protectedPresence(containerId);
    assertProtectedAbsent(protectedBefore);
    await writeJsonNew(path.join(armRoot, 'protected-before-model.json'), protectedBefore);
    emit('container-ready', { id_prefix: containerId.slice(0, 12), image_head: imageHead, image_tree: imageTree, network: 'none', protected_absent: true });

    stage = 'model_execution';
    const roleBytes = committedBytes(repositoryCommit, protocol.model.profile_ref);
    const controllerExtensionBytes = committedBytes(repositoryCommit, protocol.model.controller_extension_ref);
    const workerSchemaBytes = committedBytes(repositoryCommit, protocol.model.output_contract_ref);
    const workerSchema = JSON.parse(workerSchemaBytes);
    const statement = await readFile(path.join(attemptRoot, 'task', 'problem-statement.md'), 'utf8');
    const delegationId = `${runId}-implementer`;
    const contract = {
      schema_version: 1, kind: 'e1-061-single-model-contract-v1', protocol_hash: protocolHash,
      task_instance_id: protocol.task.instance_id, delegation_id: delegationId,
      profile: protocol.model.profile, objective: 'Solve the supplied repository task in the live /testbed candidate and run relevant public checks.',
      null_context: true, allowed_tools: ['container_exec'], tool_call_limit: protocol.execution.container_exec_calls_max,
      protected_verifier: 'absent_until_model_completion', child_delegation: false, retries: 0,
      output_contract: 'worker-result-v1', output_budget_chars: protocol.execution.output_budget_chars,
    };
    const contractHash = sha256(canonical(contract));
    const renderedContext = [
      `RUN ID: ${runId}`, `TASK: ${protocol.task.instance_id}`, `REPOSITORY WORKDIR: ${protocol.execution.working_directory}`,
      '', 'TASK STATEMENT:', statement.trim(), '', 'AUTHORITY:',
      '- Modify only the live task repository through container_exec.',
      '- Delegation, network access, protected tests, solution artifacts, host files, receipts, and policy state are unavailable.',
      '- Inspect the repository, implement the fix, and run relevant public checks within the time budget.',
      '- Do not claim protected verifier success. Return the required JSON after finishing the candidate.', '',
    ].join('\n');
    const contextHash = sha256(renderedContext);
    const contextManifest = {
      schema_version: 1, kind: 'e1-061-model-context-manifest-v1', run_id: runId,
      repository_commit: repositoryCommit, protocol_hash: protocolHash, delegation_id: delegationId,
      contract_hash: contractHash, task_statement_sha256: protocol.task.problem_statement_sha256,
      null_context: true, rendered_context_sha256: contextHash,
    };
    const contextManifestHash = sha256(canonical(contextManifest));
    const runtimeConfig = buildOmpRuntimeConfig();
    const systemPrompt = buildSystemPrompt(roleBytes.toString('utf8'));
    const toolRoot = path.join(armRoot, 'tool-output');
    await mkdir(toolRoot, { recursive: true });
    await writeFile(path.join(toolRoot, 'index.jsonl'), Buffer.alloc(0), { flag: 'wx' });
    let toolCalls = 0;
    const containerExec = {
      name: 'container_exec', label: 'Execute in current task container',
      description: 'Run one bounded shell command as root in /testbed. The container has no network and no protected verifier or solution.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['command'],
        properties: { command: { type: 'string', minLength: 1, maxLength: protocol.execution.command_chars_max }, timeout_ms: { type: 'integer', minimum: 1000, maximum: protocol.execution.tool_timeout_ms_max } },
      },
      execute: async (args, { signal } = {}) => {
        toolCalls += 1;
        if (toolCalls > protocol.execution.container_exec_calls_max) throw new Error('container_exec call limit exceeded');
        const forbidden = /(?:^|[\s;|&])\/(?:eval\.sh|solution|protected|grading\.json|test\.patch)(?:[\s;|&/]|$)/;
        if (forbidden.test(args.command)) throw new Error('command requested a protected root path');
        const ordinal = String(toolCalls).padStart(3, '0');
        const timeoutMs = Math.min(args.timeout_ms || 120000, protocol.execution.tool_timeout_ms_max);
        const result = await measuredProcess(docker, [
          'exec', '--user', 'root', '--workdir', protocol.execution.working_directory, containerId,
          '/usr/bin/timeout', '--signal=KILL', `${Math.ceil(timeoutMs / 1000)}s`, '/bin/bash', '-lc', args.command,
        ], { timeoutMs: timeoutMs + 10000, stdoutFile: path.join(toolRoot, `${ordinal}.stdout.bin`), stderrFile: path.join(toolRoot, `${ordinal}.stderr.bin`), signal });
        await writeJsonNew(path.join(toolRoot, `${ordinal}.lifecycle.json`), result.lifecycle);
        const entry = {
          ordinal: toolCalls, delegation_id: delegationId, arguments_hash: sha256(canonical(args)),
          command_sha256: sha256(args.command), timeout_ms: timeoutMs,
          stdout_ref: relative(attemptRoot, path.join(toolRoot, `${ordinal}.stdout.bin`)), stdout_sha256: sha256(result.stdout),
          stderr_ref: relative(attemptRoot, path.join(toolRoot, `${ordinal}.stderr.bin`)), stderr_sha256: sha256(result.stderr),
          lifecycle_ref: relative(attemptRoot, path.join(toolRoot, `${ordinal}.lifecycle.json`)), lifecycle: result.lifecycle,
        };
        await appendFile(path.join(toolRoot, 'index.jsonl'), `${canonical(entry)}\n`);
        return JSON.stringify({
          exit_code: result.lifecycle.exit_code, timed_out: result.lifecycle.timed_out,
          stdout_tail: boundedTail(result.stdout, 12000), stderr_tail: boundedTail(result.stderr, 4000),
          stdout_truncated: result.stdout.length > 12000, stderr_truncated: result.stderr.length > 4000,
        });
      },
    };
    const hostTools = [containerExec];
    const sandbox = await createExecutionSandbox(path.join(armRoot, 'model', 'sandbox'), {
      'SYSTEM.md': systemPrompt, 'context.md': renderedContext, 'contract.json': jsonBytes(contract), 'runtime.yml': runtimeConfig,
    });
    const authority = buildAuthorityManifest({
      mode: 'e1-061-model-null-context', sandboxFiles: await listSandboxFiles(sandbox), hostTools,
      runtimePolicy: { policy_version: protocol.experiment_id }, systemPromptHash: sha256(systemPrompt),
      runtimeConfigHash: sha256(runtimeConfig), controllerExtensionHash: protocol.model.controller_extension_sha256,
    });
    await writeJsonNew(path.join(armRoot, 'model', 'contract.json'), contract);
    await writeNew(path.join(armRoot, 'model', 'rendered-context.md'), Buffer.from(renderedContext));
    await writeJsonNew(path.join(armRoot, 'model', 'context-manifest.json'), contextManifest);
    await writeJsonNew(path.join(armRoot, 'model', 'authority.json'), authority.authority);
    await writeNew(path.join(armRoot, 'model', 'profile.md'), roleBytes);
    await writeNew(path.join(armRoot, 'model', 'runtime-tool-wall.ts'), controllerExtensionBytes);
    await writeNew(path.join(armRoot, 'model', 'worker-result.schema.json'), workerSchemaBytes);
    const ledger = new EventLedger(path.join(attemptRoot, 'events.jsonl'), { repositoryCommit, policyVersion: protocol.experiment_id });
    let eventOrdinal = 0;
    let lastEvent = null;
    const record = async (eventKind, gateType, payload) => {
      const event = await ledger.append({
        event_id: `${runId}-e${String(++eventOrdinal).padStart(3, '0')}`, event_kind: eventKind, run_id: runId,
        gate_type: gateType, timestamp: new Date().toISOString(), parent_event_id: lastEvent?.event_id || null, payload,
      });
      lastEvent = event;
    };
    await record('gate_opened', 'problem_representation', { protocol_hash: protocolHash, task_statement_sha256: protocol.task.problem_statement_sha256, null_context: true });
    await record('delegation_started', 'execution', { delegation_id: delegationId, profile: protocol.model.profile, expected_route: `${protocol.model.provider}/${protocol.model.model}:${protocol.model.effort}`, model_request_ordinal: 1 });
    const childEnv = { ...process.env };
    delete childEnv.OPENAI_API_KEY;
    const launch = buildOmpRpcLaunch({
      ompBin, cwd: sandbox, model: `${protocol.model.provider}/${protocol.model.model}`, thinking: protocol.model.effort,
      systemPromptFile: path.join(sandbox, 'SYSTEM.md'), configFile: path.join(sandbox, 'runtime.yml'),
      extensionFile: path.join(root, protocol.model.controller_extension_ref), env: childEnv,
    });
    const runtime = new ExecutionRuntime({ launch, runtimeName: 'omp', runtimeVersion: '16.4.6', timeoutMs: protocol.execution.model_timeout_ms });
    const expected = {
      delegation_id: delegationId, profile: protocol.model.profile, provider: protocol.model.provider,
      model: protocol.model.model, thinking: protocol.model.effort, role_contract_hash: protocol.model.profile_sha256,
      contract_hash: contractHash, context_manifest_hash: contextManifestHash, context_hash: contextHash,
      tools_hash: toolsHash(hostTools), authority_hash: authority.authorityHash, output_budget_chars: protocol.execution.output_budget_chars,
    };
    const node = { node_id: 'model-null-context', output_budget_chars: protocol.execution.output_budget_chars };
    const prompt = buildAdaptivePrompt({
      node, delegationId, contractHash, contextHash, renderedContext,
      outputTargetChars: protocol.execution.output_target_chars,
    });
    modelRequestsStarted += 1;
    emit('model-request-started', { ordinal: modelRequestsStarted, profile: protocol.model.profile, expected_route: `${protocol.model.provider}/${protocol.model.model}:${protocol.model.effort}` });
    const outcome = await runtime.execute({ ...expected, prompt, runtimeRoot: path.join(armRoot, 'model', 'runtime'), hostTools, streamRawFrames: true });
    receipt = outcome.receipt;
    runtimeReceiptValid = outcome.status === 'completed' && outcome.verification.ok;
    outputEvaluation = evaluateAdaptiveOutput({
      text: receipt.result.text, workerSchema, nodeId: node.node_id, delegationId, contractHash, contextHash,
      outputBudgetChars: protocol.execution.output_budget_chars,
    }).evaluation;
    await writeJsonNew(path.join(armRoot, 'model', 'output-evaluation.json'), outputEvaluation);
    await writeJsonNew(path.join(armRoot, 'model', 'runtime-outcome.json'), {
      status: outcome.status, error: outcome.error, verification: outcome.verification, control: outcome.control,
      receipt_hash: receipt.receipt_hash,
    });
    await record('model_usage_recorded', 'execution', { receipt_hash: receipt.receipt_hash, runtime_status: outcome.status, usage: receipt.usage, tool_calls: receipt.tool_calls.length });
    await record('delegation_finished', 'acceptance_escalation', { receipt_hash: receipt.receipt_hash, output_contract_valid: outputEvaluation.accepted, runtime_status: outcome.status });
    emit('model-request-finished', {
      runtime_status: outcome.status, actual_route: `${receipt.route.provider}/${receipt.route.model}:${receipt.route.thinking}`,
      receipt_valid: outcome.verification.ok, output_contract_valid: outputEvaluation.accepted,
      tool_calls: receipt.tool_calls.length, usage_status: receipt.usage.status, receipt_hash: receipt.receipt_hash,
    });
    if (!runtimeReceiptValid) {
      failure = {
        stage: 'model_execution', error_class: 'GovernedReceiptFailure',
        message: outcome.error || outcome.verification.errors.join('; '), model_requests_started: modelRequestsStarted,
      };
      await writeJsonNew(path.join(attemptRoot, 'failure.json'), failure);
    }
    const protectedAfter = await protectedPresence(containerId);
    assertProtectedAbsent(protectedAfter);
    await writeJsonNew(path.join(armRoot, 'protected-after-model.json'), protectedAfter);
    const candidateDiff = await dockerExec(containerId, ['git', '-c', 'core.fileMode=false', 'diff', '--binary', 'HEAD', '--']);
    const candidateStatus = await dockerExec(containerId, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
    await writeNew(path.join(armRoot, 'candidate-diff.bin'), candidateDiff.stdout);
    await writeNew(path.join(armRoot, 'candidate-status.bin'), candidateStatus.stdout);
    completion = {
      schema_version: 1, kind: 'e1-061-model-candidate-completion-v1', model_requests: modelRequestsStarted,
      runtime_status: outcome.status, receipt_hash: receipt.receipt_hash, output_contract_valid: outputEvaluation.accepted,
      image_head: imageHead, image_tree: imageTree, candidate_diff_sha256: sha256(candidateDiff.stdout),
      candidate_diff_bytes: candidateDiff.stdout.length, candidate_status_sha256: sha256(candidateStatus.stdout),
      candidate_status_bytes: candidateStatus.stdout.length, completed_at: new Date().toISOString(),
    };
    await writeJsonNew(path.join(armRoot, 'candidate-completion.json'), completion);
    const stopModel = await measuredCommand(docker, ['stop', '--time', '5', containerId], 15000, armRoot, 'container-stop-model');
    if (stopModel.lifecycle.exit_code !== 0) throw new Error('container stop after model failed');
    const completionSeal = {
      schema_version: 1, kind: 'e1-061-model-candidate-completion-seal-v1', instance_id: protocol.task.instance_id,
      all_candidates_completed: true, all_model_requests_completed: true,
      model_requests: modelRequestsStarted, receipt_hash: receipt.receipt_hash,
      candidate_diff_sha256: completion.candidate_diff_sha256, candidate_status_sha256: completion.candidate_status_sha256,
    };
    await writeJsonNew(path.join(attemptRoot, 'candidate-completion-seal.json'), completionSeal);
    emit('candidate-sealed', { diff_sha256: completion.candidate_diff_sha256, diff_bytes: completion.candidate_diff_bytes, status_bytes: completion.candidate_status_bytes, protected_absent: true });

    stage = 'verifier_materialization';
    const protectedRoot = path.join(attemptRoot, 'protected');
    const extractionVerifier = await measuredCommand(python, [
      'scripts/extract-swe-bench-calibration.py', '--mode', 'verifier', '--parquet', parquetPath(protocol), '--out-dir', protectedRoot,
      '--candidate-completion-seal', path.join(attemptRoot, 'candidate-completion-seal.json'),
    ], 120000, path.join(attemptRoot, 'extraction'), 'verifier');
    if (extractionVerifier.lifecycle.exit_code !== 0) throw new Error('protected verifier extraction failed');
    const verifierSummary = JSON.parse(extractionVerifier.stdout);
    if (verifierSummary.test_patch_sha256 !== protocol.verifier.test_patch_sha256
      || verifierSummary.fail_to_pass_count !== 2 || verifierSummary.pass_to_pass_count !== 117 || verifierSummary.raw_content_printed !== false) throw new Error('protected verifier identity mismatch');
    const testPatch = await readFile(path.join(protectedRoot, 'test.patch'), 'utf8');
    const grading = await readJson(path.join(protectedRoot, 'grading.json'));
    const evalScript = Buffer.from(buildDjangoEvalScript({
      testPatch, baseCommit: protocol.task.base_commit, testFiles: deriveTestFiles(testPatch), directives: deriveDjangoDirectives(testPatch),
    }));
    await writeNew(path.join(protectedRoot, 'eval.sh'), evalScript);
    emit('verifier-ready', { test_patch_sha256: verifierSummary.test_patch_sha256, fail_to_pass_count: 2, pass_to_pass_count: 117, raw_content_printed: false });

    stage = 'verifier_execution';
    const startVerifier = await measuredCommand(docker, ['start', containerId], 30000, armRoot, 'container-start-verifier');
    if (startVerifier.lifecycle.exit_code !== 0) throw new Error('container restart for verifier failed');
    const copyVerifier = await measuredCommand(docker, ['cp', path.join(protectedRoot, 'eval.sh'), `${containerId}:/eval.sh`], 30000, armRoot, 'verifier-copy');
    if (copyVerifier.lifecycle.exit_code !== 0) throw new Error('verifier copy failed');
    const inContainerHash = (await dockerExec(containerId, ['sha256sum', '/eval.sh'])).stdout.toString('utf8').trim().split(/\s+/)[0];
    if (inContainerHash !== sha256(evalScript)) throw new Error('verifier copy hash mismatch');
    const execution = await measuredProcess(docker, ['exec', '--user', 'root', '--workdir', '/testbed', containerId, '/bin/bash', '-lc', '/bin/bash /eval.sh 2>&1'], {
      timeoutMs: protocol.execution.verifier_timeout_seconds * 1000,
      stdoutFile: path.join(armRoot, 'verifier.stdout.bin'), stderrFile: path.join(armRoot, 'verifier.stderr.bin'),
    });
    await writeNew(path.join(armRoot, 'combined-output.log'), execution.stdout);
    await writeJsonNew(path.join(armRoot, 'verifier-lifecycle.json'), execution.lifecycle);
    if (execution.lifecycle.timed_out || execution.lifecycle.exit_code !== 0) throw new Error('verifier execution failed or timed out');
    const report = gradeDjangoOutput(execution.stdout.toString('utf8'), grading);
    const postDiff = await dockerExec(containerId, ['git', '-c', 'core.fileMode=false', 'diff', '--binary', 'HEAD', '--']);
    const postStatus = await dockerExec(containerId, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
    await writeNew(path.join(armRoot, 'post-verifier-diff.bin'), postDiff.stdout);
    await writeNew(path.join(armRoot, 'post-verifier-status.bin'), postStatus.stdout);
    if (sha256(postDiff.stdout) !== completion.candidate_diff_sha256 || sha256(postStatus.stdout) !== completion.candidate_status_sha256) throw new Error('verifier changed candidate state');
    const stopVerifier = await measuredCommand(docker, ['stop', '--time', '5', containerId], 15000, armRoot, 'container-stop-verifier');
    if (stopVerifier.lifecycle.exit_code !== 0) throw new Error('container stop after verifier failed');
    verifier = { report, reward: report.resolved ? 1 : 0, lifecycle: execution.lifecycle, combined_output_ref: 'arm/combined-output.log' };
    emit('verifier-finished', { reward: verifier.reward, resolved: report.resolved, fail_to_pass: report.fail_to_pass, pass_to_pass: report.pass_to_pass, latency_ms: execution.lifecycle.elapsed_ms });
    stage = 'archive_pre_cleanup';
  } catch (error) {
    failure = { stage, error_class: error.constructor?.name || 'Error', message: error.message, model_requests_started: modelRequestsStarted };
    await writeJsonNew(path.join(attemptRoot, 'failure.json'), failure);
    emit('failure-preserved', failure);
  } finally {
    try {
      const ledger = path.join(attemptRoot, 'events.jsonl');
      if (await exists(ledger)) await writeJsonNew(path.join(attemptRoot, 'ledger-verification.json'), await verifyLedger(ledger));
      const beforeCleanup = await storageObservation(protocol);
      await writeJsonNew(path.join(attemptRoot, 'storage-before-cleanup.json'), beforeCleanup);
      archiveSeal = await sealArchive(attemptRoot, stage);
      emit('archive-sealed', { hash: archiveSeal.manifest.archive_manifest_hash, files: archiveSeal.manifest.files.length });
    } catch (error) {
      failure ||= { stage: 'archive_pre_cleanup', error_class: error.constructor?.name || 'Error', message: error.message, model_requests_started: modelRequestsStarted };
    }
    if (containerId) {
      const remove = await measuredInMemory(docker, ['rm', '-f', containerId], 30000);
      cleanup.container_removed = remove.lifecycle.exit_code === 0;
      cleanup.events.push({ operation: 'container_remove', stdout: fileArtifact(remove.stdout), stderr: fileArtifact(remove.stderr), lifecycle: remove.lifecycle });
      if (!cleanup.container_removed) cleanup.errors.push('container_remove');
    } else cleanup.container_removed = true;
    cleanup.image_preexisting = imagePreexisting;
    cleanup.image_removal_required = imagePulled;
    if (imagePulled) {
      const removeImage = await measuredInMemory(docker, ['image', 'rm', protocol.image.immutable_ref], 120000);
      cleanup.image_removed = removeImage.lifecycle.exit_code === 0;
      cleanup.events.push({ operation: 'image_remove', stdout: fileArtifact(removeImage.stdout), stderr: fileArtifact(removeImage.stderr), lifecycle: removeImage.lifecycle });
      if (!cleanup.image_removed) cleanup.errors.push('image_remove');
    } else cleanup.image_removed = imagePreexisting;
    cleanup.storage_after = await storageObservation(protocol);
    if (cleanup.storage_after.volume.available_bytes < protocol.execution.minimum_free_disk_after_bytes) cleanup.errors.push('post_cleanup_disk_floor');
    await writeJsonNew(path.join(attemptRoot, 'cleanup.json'), cleanup);
    emit('cleanup-finished', { container_removed: cleanup.container_removed, image_removed: cleanup.image_removed, global_prune: false, errors: cleanup.errors });
  }
  if (!archiveSeal) throw new Error(`E1-061 archive seal failed: ${failure?.message || 'unknown'}`);
  const normalizedPolicy = JSON.parse(committedBytes(repositoryCommit, protocol.cost.normalized_policy_ref));
  const normalizedCost = receipt ? projectOmpReceiptUsage(normalizedPolicy, receipt) : { status: 'unknown', total_usd: null, errors: ['model receipt absent'] };
  const valid = modelRequestsStarted === 1 && runtimeReceiptValid && receipt && verifier
    && cleanup.container_removed && cleanup.errors.length === 0;
  const observation = sealSweModelRecord({
    schema_version: 1, kind: 'swe-bench-single-model-calibration-observation-v1', experiment_id: protocol.experiment_id,
    repository_commit: repositoryCommit, protocol_hash: protocolHash, run_id: runId,
    selected_instance_id: protocol.task.instance_id, immutable_image_ref: protocol.image.immutable_ref,
    disposition: valid ? 'VALID_MODEL_CALIBRATION' : 'PRESERVED_MODEL_CALIBRATION_FAILURE',
    calibration_only: true, benchmark_score_claimed: false, model_requests: modelRequestsStarted, outcome_retries: 0,
    model: receipt ? {
      model_requests: modelRequestsStarted, delegation_id: receipt.delegation_id, profile: receipt.route.profile,
      provider: receipt.route.provider, model: receipt.route.model, effort: receipt.route.thinking,
      role_contract_hash: receipt.role_contract_hash, contract_hash: receipt.contract_hash,
      context_manifest_hash: receipt.context_manifest_hash, context_hash: receipt.context_hash,
      tools_hash: receipt.tools_hash, authority_hash: receipt.authority_hash,
      receipt_ref: relative(attemptRoot, path.join(attemptRoot, 'arm', 'model', 'runtime', `${receipt.delegation_id}.receipt.json`)),
      raw_events_ref: relative(attemptRoot, receipt.raw_events.artifact_ref),
      receipt_hash: receipt.receipt_hash, usage: receipt.usage, tool_calls: receipt.tool_calls.length,
      output_contract_valid: outputEvaluation?.accepted === true,
    } : null,
    candidate: completion,
    verifier,
    cost: {
      normalized_provider: normalizedCost, actual_subscription_spend_usd: null,
      docker_cpu: 'limited_to_4_cpus_usage_unknown', peak_memory_bytes: null,
      model_and_verifier_wall_latency_ms: Date.now() - runStarted, human_attention_usd: null, complete_total_usd: null,
    },
    archive: {
      external_root: protocol.archive.external_root, attempt_id: protocol.archive.attempt_id,
      pre_cleanup_manifest_hash: archiveSeal.manifest.archive_manifest_hash,
      pre_cleanup_manifest_sha256: sha256(archiveSeal.bytes), pre_cleanup_manifest_bytes: archiveSeal.bytes.length,
    },
    cleanup, failure, observation_hash: '',
  }, 'observation_hash');
  let replay = null;
  if (valid) {
    replay = await independentlyReplaySweModelCalibration({ archiveRoot: attemptRoot, observation, protocol });
    if (!replay.valid) throw new Error(`E1-061 independent replay rejected: ${replay.errors.join('; ')}`);
  }
  await mkdir(evidenceRoot, { recursive: true });
  await writeJsonNew(path.join(evidenceRoot, 'observation.json'), observation);
  if (replay) await writeJsonNew(path.join(evidenceRoot, 'independent-replay.json'), replay);
  const archiveReference = sealSweModelRecord({
    schema_version: 1, kind: 'swe-bench-single-model-external-archive-reference-v1',
    experiment_id: protocol.experiment_id, external_root: protocol.archive.external_root, attempt_id: protocol.archive.attempt_id,
    pre_cleanup_manifest_hash: archiveSeal.manifest.archive_manifest_hash, pre_cleanup_manifest_sha256: sha256(archiveSeal.bytes),
    pre_cleanup_manifest_bytes: archiveSeal.bytes.length, archive_reference_hash: '',
  }, 'archive_reference_hash');
  await writeJsonNew(path.join(evidenceRoot, 'external-archive-reference.json'), archiveReference);
  const refs = ['observation.json', ...(replay ? ['independent-replay.json'] : []), 'external-archive-reference.json'];
  const artifacts = [];
  for (const ref of refs) { const bytes = await readFile(path.join(evidenceRoot, ref)); artifacts.push({ ref: `${protocol.archive.evidence_root}/${ref}`, ...fileArtifact(bytes) }); }
  const manifest = sealSweModelRecord({
    schema_version: 1, kind: 'swe-bench-single-model-calibration-manifest-v1', experiment_id: protocol.experiment_id,
    repository_commit: repositoryCommit, protocol_ref: protocolRef, protocol_hash: protocolHash,
    disposition: observation.disposition, model_requests: modelRequestsStarted, task_count: 1,
    reward: verifier?.reward ?? null, artifacts, manifest_hash: '',
  }, 'manifest_hash');
  await writeJsonNew(path.join(evidenceRoot, 'manifest.json'), manifest);
  emit('retained', { disposition: observation.disposition, reward: verifier?.reward ?? null, normalized_provider_usd: normalizedCost.total_usd, replay_valid: replay?.valid ?? false, manifest_hash: manifest.manifest_hash });
  if (!valid) throw new Error(`E1-061 did not produce a valid observation: ${failure?.message || 'incomplete evidence'}`);
}

async function verifyRetained() {
  const { protocol } = loadCommittedProtocol();
  const evidenceRoot = path.resolve(root, protocol.archive.evidence_root);
  const attemptRoot = path.resolve(root, protocol.archive.external_root, protocol.archive.attempt_id);
  const observation = await readJson(path.join(evidenceRoot, 'observation.json'));
  const retainedReplay = await readJson(path.join(evidenceRoot, 'independent-replay.json'));
  const replay = await independentlyReplaySweModelCalibration({ archiveRoot: attemptRoot, observation, protocol });
  if (!replay.valid || canonical(replay) !== canonical(retainedReplay)) throw new Error('retained independent replay drift');
  const manifest = await readJson(path.join(evidenceRoot, 'manifest.json'));
  if (manifest.manifest_hash !== hashObject(manifest, ['manifest_hash'])) throw new Error('tracked manifest hash drift');
  for (const row of manifest.artifacts) { const bytes = await readFile(path.resolve(root, row.ref)); if (bytes.length !== row.bytes || sha256(bytes) !== row.sha256) throw new Error(`tracked evidence drift: ${row.ref}`); }
  emit('verified', { disposition: observation.disposition, reward: observation.verifier.reward, route: `${observation.model.provider}/${observation.model.model}:${observation.model.effort}`, tool_calls: observation.model.tool_calls, normalized_provider_usd: observation.cost.normalized_provider.total_usd, replay_hash: replay.replay_hash, manifest_hash: manifest.manifest_hash });
}

if (mode === '--static') {
  const value = await staticAdmission();
  value.static_admission_hash = hashObject(value, ['static_admission_hash']);
  emit('static-admission', { hash: value.static_admission_hash, route: value.expected_route, capacity: value.capacity, storage: value.storage.volume, model_requests_started: 0 });
} else if (mode === '--run') await runLive();
else await verifyRetained();
