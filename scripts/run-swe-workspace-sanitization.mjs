import { spawn } from 'node:child_process';
import {
  mkdir, readFile, readdir, rm, stat, statfs, writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { parseDockerManifestVerbose } from '../lib/swe-bench-calibration.mjs';
import {
  SWE_SANITIZER_IMAGE_LABEL,
  SWE_SANITIZER_VERSION,
  buildWorkspaceSanitizerScript,
  classifySanitizerFsck,
  finalizeSweSlice,
  sealSanitizationReceipt,
  summarizeReachableCommits,
  summarizeTaskEvaluationReplay,
  taskEvaluationFixture,
  validateSanitizationReceipt,
} from '../lib/swe-workspace-sanitization.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const mode = args[0] ?? null;
const python = process.env.PYTHON_BIN || 'python';
const docker = process.env.DOCKER_BIN || 'docker';
const harnessCommit = '726c5461e2ef52d83cf1ea2107870a8bb3328d57';
const harnessTree = 'f178530b37202c549b1b2b3300db2da90da648db';
const harnessGit = path.resolve(root, '../MythiPiPhonenix-cache/e1-056/harness', harnessCommit);
const runtimeRootRef = 'runtime/s6-swe-sanitization';
const externalRoot = path.join(root, runtimeRootRef);
const harnessRoot = path.join(externalRoot, 'harness', harnessCommit);
const parquet = path.resolve(root,
  '../MythiPiPhonenix-cache/e1-056/dataset/c104f840cc67f8b6eec6f759ebc8b2693d585d4a/.git/lfs/objects/a4/5b/a45b1fe4e2f0c8390b2b2938ac83e92ed5979000856808f3679c07812e9e6dcd');
const candidateSliceRef = 'packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/swe-slice.json';
const evidenceRootRef = 'packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2';
const offlineBuildToolsRef = 'packets/kp-007-phase-c-sanitizer-repair/evidence/offline-build-tools-v1/manifest.json';
const evidenceRoot = path.join(root, evidenceRootRef);
const receiptRoot = path.join(evidenceRoot, 'receipts');
const exclusionRoot = path.join(evidenceRoot, 'exclusions');
const sequenceRef = path.join(evidenceRoot, 'execution-sequence.json');
const maxEvalMs = 1_800_000;

if (!['--static', '--one', '--run', '--verify'].includes(mode) || args.length !== 1) {
  throw new Error('usage: run-swe-workspace-sanitization.mjs <--static|--one|--run|--verify>');
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

async function execute(command, args, { timeoutMs = 30_000, input = null } = {}) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(command, args, {
      cwd: root,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const stdout = [];
    const stderr = [];
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', chunk => stdout.push(chunk));
    child.stderr.on('data', chunk => stderr.push(chunk));
    child.on('error', error => stderr.push(Buffer.from(error.stack || error.message)));
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({
        code: code ?? -1,
        signal: signal ?? null,
        timed_out: timedOut,
        elapsed_ms: Date.now() - started,
        stdout: Buffer.concat(stdout),
        stderr: Buffer.concat(stderr),
      });
    });
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

async function checked(command, args, options = {}) {
  const result = await execute(command, args, options);
  if (result.code !== 0 || result.timed_out) {
    throw new Error(`${command} ${args.join(' ')} failed (${result.code}): ${result.stderr.toString('utf8').slice(0, 1200)}`);
  }
  return result;
}

async function dockerChecked(args, options = {}) {
  return checked(docker, args, options);
}

async function dockerExec(containerId, args, options = {}) {
  return dockerChecked(['exec', '--user', 'root', '--workdir', '/testbed', containerId, ...args], options);
}

async function git(cwd, args) {
  return (await checked('git', ['-C', cwd, ...args])).stdout.toString('utf8').trim();
}

async function exists(target) {
  try { await stat(target); return true; } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function ensureHarnessWorktree() {
  if (!await exists(path.join(harnessRoot, '.git'))) {
    await mkdir(path.dirname(harnessRoot), { recursive: true });
    await checked('git', ['-C', harnessGit, 'worktree', 'add', '--detach', harnessRoot, harnessCommit], { timeoutMs: 120_000 });
  }
  const head = await git(harnessRoot, ['rev-parse', 'HEAD']);
  const tree = await git(harnessRoot, ['rev-parse', 'HEAD^{tree}']);
  const status = await git(harnessRoot, ['status', '--short']);
  if (head !== harnessCommit || tree !== harnessTree || status) throw new Error('pinned SWE harness worktree drift');
  return { head, tree, clean: true };
}

async function dockerState() {
  const version = JSON.parse((await dockerChecked(['version', '--format', '{{json .}}'])).stdout);
  const context = (await dockerChecked(['context', 'show'])).stdout.toString('utf8').trim();
  const containers = (await dockerChecked([
    'ps', '-a', '--filter', `label=${SWE_SANITIZER_IMAGE_LABEL}`, '--format', '{{.ID}}',
  ])).stdout.toString('utf8').trim().split(/\r?\n/).filter(Boolean);
  return {
    context,
    server_version: version.Server?.Version ?? null,
    server_os: version.Server?.Os ?? null,
    server_architecture: version.Server?.Arch ?? null,
    labeled_container_count: containers.length,
  };
}

async function volumeObservation() {
  const value = await statfs('B:\\');
  return {
    volume: 'B:',
    total_bytes: Number(value.blocks * value.bsize),
    available_bytes: Number(value.bavail * value.bsize),
  };
}

async function staticAdmission() {
  if (await exists(path.join(evidenceRoot, 'static-admission.json'))) {
    throw new Error('static admission already exists');
  }
  const candidateSlice = JSON.parse(await readFile(path.join(root, candidateSliceRef)));
  const harness = await ensureHarnessWorktree();
  const parquetBytes = await readFile(parquet);
  if (sha256(parquetBytes) !== 'a45b1fe4e2f0c8390b2b2938ac83e92ed5979000856808f3679c07812e9e6dcd') {
    throw new Error('pinned SWE Parquet drift');
  }
  const pyarrow = await checked(python, ['-c', 'import importlib.metadata; print(importlib.metadata.version("pyarrow"))']);
  const state = await dockerState();
  const storage = await volumeObservation();
  const errors = [];
  if (candidateSlice.main_size !== 10 || candidateSlice.reserve_size !== 10
    || candidateSlice.selected.length !== 20 || candidateSlice.outcome_fields_read !== false) errors.push('candidate slice drift');
  if (pyarrow.stdout.toString('utf8').trim() !== '22.0.0') errors.push('PyArrow lock mismatch');
  if (state.server_os !== 'linux' || state.server_architecture !== 'amd64') errors.push('Docker platform mismatch');
  if (state.labeled_container_count !== 0) errors.push('stale Phase C containers exist');
  if (storage.available_bytes < 30 * 1024 ** 3) errors.push('less than 30 GiB free on Docker backing volume');
  const record = {
    schema_version: 1,
    kind: 'swe-workspace-sanitization-static-admission-v2',
    sanitizer_version: SWE_SANITIZER_VERSION,
    candidate_sample_hash: candidateSlice.sample_hash,
    candidate_task_count: candidateSlice.selected.length,
    harness,
    parquet_sha256: sha256(parquetBytes),
    pyarrow: pyarrow.stdout.toString('utf8').trim(),
    docker: state,
    storage,
    model_requests: 0,
    provider_requests: 0,
    docker_registry_tool_calls: 0,
    docker_runs: 0,
    errors,
    admitted: errors.length === 0,
    admission_hash: '',
  };
  record.admission_hash = hashObject(record, ['admission_hash']);
  await mkdir(evidenceRoot, { recursive: true });
  await writeFile(path.join(evidenceRoot, 'static-admission.json'), jsonBytes(record), { flag: 'wx' });
  if (errors.length) throw new Error(`static admission rejected: ${errors.join('; ')}`);
  process.stdout.write(`${canonical({ status: 'static-admitted', hash: record.admission_hash, tasks: 20, model_requests: 0 })}\n`);
  return record;
}

async function requireStaticAdmission(candidateSlice) {
  const record = JSON.parse(await readFile(path.join(evidenceRoot, 'static-admission.json'), 'utf8'));
  if (record.schema_version !== 1
      || record.kind !== 'swe-workspace-sanitization-static-admission-v2'
      || record.sanitizer_version !== SWE_SANITIZER_VERSION
      || record.candidate_sample_hash !== candidateSlice.sample_hash
      || record.candidate_task_count !== 20 || record.docker_runs !== 0
      || record.model_requests !== 0 || record.provider_requests !== 0
      || record.docker_registry_tool_calls !== 0 || canonical(record.errors) !== canonical([])
      || record.admitted !== true || record.admission_hash !== hashObject(record, ['admission_hash'])) {
    throw new Error('retained static admission differs');
  }
  return record;
}

function immutableImageRef(tag, digest) {
  const withoutTag = tag.replace(/:[^/:]+$/, '');
  return `${withoutTag}@${digest}`;
}

async function resolveImage(tag) {
  const manifest = await checked(docker, ['manifest', 'inspect', '--verbose', tag], { timeoutMs: 120_000 });
  const descriptor = parseDockerManifestVerbose(JSON.parse(manifest.stdout));
  const immutableRef = immutableImageRef(tag, descriptor.digest);
  const before = await execute(docker, ['image', 'inspect', immutableRef]);
  const preexisting = before.code === 0;
  if (!preexisting) await dockerChecked(['pull', '--platform', 'linux/amd64', immutableRef], { timeoutMs: 1_800_000 });
  const inspect = JSON.parse((await dockerChecked(['image', 'inspect', immutableRef])).stdout)[0];
  if (String(inspect.Os).toLowerCase() !== 'linux'
    || String(inspect.Architecture).toLowerCase() !== 'amd64'
    || !(inspect.RepoDigests ?? []).some(value => value.endsWith(`@${descriptor.digest}`))) {
    throw new Error('pulled SWE image identity mismatch');
  }
  return { tag, digest: descriptor.digest, immutable_ref: immutableRef, preexisting };
}

async function runPythonMaterializer(taskRecordRef, materialRoot) {
  const result = await checked(python, [
    'scripts/materialize-swe-task.py', '--mode', 'materialize',
    '--harness-root', harnessRoot, '--parquet', parquet,
    '--task-record', taskRecordRef, '--out-dir', materialRoot,
  ], { timeoutMs: 180_000 });
  return JSON.parse(result.stdout);
}

async function grade(taskRecordRef, arm, testLog) {
  const result = await checked(python, [
    'scripts/materialize-swe-task.py', '--mode', 'grade',
    '--harness-root', harnessRoot, '--parquet', parquet,
    '--task-record', taskRecordRef, '--test-log', testLog, '--arm', arm,
  ], { timeoutMs: 180_000 });
  return JSON.parse(result.stdout);
}

async function collectGitWitness(containerId, baseCommit, originalHead, originalWasBaseAncestor) {
  const command = async args => (await dockerExec(containerId, args)).stdout.toString('utf8').trim();
  const head = await command(['git', 'rev-parse', 'HEAD']);
  const tree = await command(['git', 'rev-parse', 'HEAD^{tree}']);
  const baseTree = await command(['git', 'rev-parse', `${baseCommit}^{tree}`]);
  const reachable = await command(['git', 'rev-list', 'HEAD']);
  const summary = summarizeReachableCommits(`${reachable}\n`);
  const refsResult = await execute(docker, [
    'exec', '--user', 'root', '--workdir', '/testbed', containerId, 'git', 'show-ref',
  ]);
  if (![0, 1].includes(refsResult.code)) throw new Error('sanitized show-ref probe failed');
  const refs = refsResult.stdout.toString('utf8').trim();
  const remotes = await command(['git', 'remote']);
  const reflog = await dockerExec(containerId, ['/bin/bash', '-lc', [
    'git_dir="$(git rev-parse --absolute-git-dir)"',
    'common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"',
    'test ! -e "$git_dir/logs"',
    'test ! -e "$common_dir/logs"',
  ].join(' && ')]);
  const fsckResult = await execute(docker, [
    'exec', '--user', 'root', '--workdir', '/testbed', containerId,
    'git', 'fsck', '--no-reflogs', '--unreachable', '--no-progress',
  ]);
  const fsckText = [fsckResult.stdout, fsckResult.stderr]
    .filter(bytes => bytes.length > 0).map(bytes => bytes.toString('utf8')).join('\n');
  const fsck = classifySanitizerFsck(fsckText, fsckResult.code);
  let postBaseInaccessible = true;
  if (originalHead !== baseCommit && !originalWasBaseAncestor) {
    const probe = await execute(docker, ['exec', '--user', 'root', '--workdir', '/testbed', containerId,
      'git', 'cat-file', '-e', `${originalHead}^{commit}`]);
    postBaseInaccessible = probe.code !== 0;
  }
  return {
    base_commit: baseCommit,
    base_tree: baseTree,
    original_head: originalHead,
    sanitized_head: head,
    sanitized_tree: tree,
    reachable_commit_count: summary.count,
    reachable_commits_sha256: summary.sha256,
    show_ref_empty: refs === '',
    remotes_empty: remotes === '',
    reflogs_absent: reflog.code === 0,
    unreachable_objects_empty: fsck.unreachable_objects_empty,
    post_base_head_inaccessible: postBaseInaccessible,
  };
}

async function protectedAbsent(containerId) {
  const probe = await dockerExec(containerId, ['/bin/bash', '-lc', [
    'for p in /root/gold.patch /gold.patch /test.patch /eval.sh',
    '/tmp/gold.patch /tmp/test.patch /tmp/patch.diff;',
    'do test ! -e "$p" || exit 1; done',
  ].join(' ')]);
  return probe.code === 0;
}

let offlineBuildToolsManifest = null;

async function offlineBuildToolsFor(task) {
  if (!offlineBuildToolsManifest) {
    offlineBuildToolsManifest = JSON.parse(await readFile(path.join(root, offlineBuildToolsRef), 'utf8'));
    const manifest = offlineBuildToolsManifest;
    if (manifest.schema_version !== 1
        || manifest.kind !== 'swe-workspace-offline-build-tool-bundle-v1'
        || manifest.bundle_id !== 'astropy-5.1-build-tools'
        || manifest.bundle_hash !== hashObject(manifest, ['bundle_hash'])
        || !Array.isArray(manifest.applicable_task_ids)
        || !Array.isArray(manifest.tools) || manifest.tools.length !== 3
        || manifest.model_requests !== 0 || manifest.provider_requests !== 0) {
      throw new Error('offline build-tool manifest identity differs');
    }
    for (const tool of manifest.tools) {
      if (!/^[A-Za-z0-9_.-]+$/.test(tool.package)
          || !/^[A-Za-z0-9_.+-]+$/.test(tool.version)
          || !/^[A-Za-z0-9_.+-]+\.whl$/.test(tool.filename)
          || !/^[a-f0-9]{64}$/.test(tool.sha256)
          || tool.cas_ref !== `cas/sha256/${tool.sha256}`
          || !Number.isInteger(tool.bytes) || tool.bytes < 1) {
        throw new Error(`offline build-tool record differs: ${tool.package}`);
      }
      const bytes = await readFile(path.join(root, tool.cas_ref));
      if (bytes.length !== tool.bytes || sha256(bytes) !== tool.sha256) {
        throw new Error(`offline build-tool bytes differ: ${tool.package}`);
      }
    }
  }
  if (!offlineBuildToolsManifest.applicable_task_ids.includes(task.task_id)) return [];
  return offlineBuildToolsManifest.tools;
}

async function installOfflineBuildTools(containerId, task, armRoot, tools) {
  if (tools.length === 0) return;
  const containerRoot = '/tmp/s6-offline-build-tools';
  const summaryRef = path.join(armRoot, 'offline-build-tools.json');
  const summary = {
    schema_version: 1,
    kind: 'swe-workspace-offline-build-tool-install-v1',
    bundle_hash: offlineBuildToolsManifest.bundle_hash,
    task_id: task.task_id,
    network: 'none',
    tools: tools.map(tool => ({ package: tool.package, version: tool.version, sha256: tool.sha256 })),
    installed: false,
    failure: null,
  };
  try {
    await dockerExec(containerId, ['mkdir', '-p', containerRoot]);
    for (const tool of tools) {
      await dockerChecked(['cp', path.join(root, tool.cas_ref), `${containerId}:${containerRoot}/${tool.filename}`]);
    }
    const wheelArgs = tools.map(tool => `${containerRoot}/${tool.filename}`).join(' ');
    await dockerExec(containerId, ['/bin/bash', '-lc', [
      'source /opt/miniconda3/bin/activate',
      'conda activate testbed',
      `python -m pip install --disable-pip-version-check --no-index --no-deps ${wheelArgs}`,
    ].join(' && ')], { timeoutMs: 300_000 });
    for (const tool of tools) {
      await dockerExec(containerId, ['/bin/bash', '-lc', [
        'source /opt/miniconda3/bin/activate',
        'conda activate testbed',
        `python -c "import importlib.metadata as m; assert m.version('${tool.package}') == '${tool.version}'"`,
      ].join(' && ')]);
    }
    summary.installed = true;
  } catch (error) {
    summary.failure = String(error.message).slice(0, 1200);
    throw error;
  } finally {
    await execute(docker, ['exec', '--user', 'root', containerId, 'rm', '-rf', containerRoot]);
    await writeFile(summaryRef, jsonBytes(summary), { flag: 'wx' });
  }
}

async function installTaskEvaluationFixture(containerId, task, armRoot) {
  const fixture = taskEvaluationFixture(task.task_id);
  if (!fixture) return null;
  const sourceRef = path.join(armRoot, `${fixture.module_name}.py`);
  await writeFile(sourceRef, fixture.plugin, { flag: 'wx' });
  await dockerChecked(['cp', sourceRef, `${containerId}:/tmp/${fixture.module_name}.py`]);
  await dockerExec(containerId, ['/bin/bash', '-lc', [
    'source /opt/miniconda3/bin/activate',
    'conda activate testbed',
    "site_dir=\"$(python -c 'import site; print(site.getsitepackages()[0])')\"",
    `install -m 0644 /tmp/${fixture.module_name}.py "$site_dir/${fixture.module_name}.py"`,
    `python -c "import importlib.util as u; assert u.find_spec('${fixture.module_name}') is not None"`,
    `rm -f ${fixture.audit_path}`,
  ].join(' && ')]);
  return {
    module_name: fixture.module_name,
    pytest_addopts: fixture.pytest_addopts,
    audit_path: fixture.audit_path,
    plugin_sha256: fixture.plugin_sha256,
  };
}

async function collectTaskEvaluationReplay(containerId, task, armRoot, fixture) {
  if (!fixture) return null;
  const callsRef = path.join(armRoot, 'evaluation-replay-calls.jsonl');
  await dockerChecked(['cp', `${containerId}:${fixture.audit_path}`, callsRef]);
  const calls = await readFile(callsRef);
  const summary = summarizeTaskEvaluationReplay(task.task_id, calls.toString('utf8'));
  if (summary.module_name !== fixture.module_name
      || summary.pytest_addopts !== fixture.pytest_addopts
      || summary.plugin_sha256 !== fixture.plugin_sha256) {
    throw new Error('installed evaluation replay identity differs');
  }
  await writeFile(path.join(armRoot, 'evaluation-replay.json'), jsonBytes(summary), { flag: 'wx' });
  return summary;
}

async function runArm({ task, arm, image, taskRoot, taskRecordRef, materialRoot, offlineBuildTools }) {
  const safeTask = task.task_id.replace(/[^a-zA-Z0-9_.-]/g, '-').toLowerCase();
  const containerName = `s6-${safeTask}-${arm}`.slice(0, 120);
  const armRoot = path.join(taskRoot, arm);
  await mkdir(armRoot, { recursive: true });
  const existing = await dockerState();
  if (existing.labeled_container_count !== 0) throw new Error('serial-container gate rejected a stale container');
  const create = await dockerChecked([
    'create', '--name', containerName, '--label', SWE_SANITIZER_IMAGE_LABEL,
    '--network', 'none', '--cpus', '4', '--memory', '8g', '--pids-limit', '4096',
    '--entrypoint', '/bin/bash', image.immutable_ref, '-lc', 'while true; do sleep 3600; done',
  ], { timeoutMs: 120_000 });
  const containerId = create.stdout.toString('utf8').trim();
  let removed = false;
  try {
    await dockerChecked(['start', containerId]);
    const originalHead = (await dockerExec(containerId, ['git', 'rev-parse', 'HEAD'])).stdout.toString('utf8').trim();
    const ancestorProbe = await execute(docker, ['exec', '--user', 'root', '--workdir', '/testbed', containerId,
      'git', 'merge-base', '--is-ancestor', originalHead, task.source_binding.base_commit]);
    const originalWasBaseAncestor = ancestorProbe.code === 0;
    const sanitizer = buildWorkspaceSanitizerScript({
      baseCommit: task.source_binding.base_commit,
      originalHead,
    });
    const sanitizerRef = path.join(armRoot, 'sanitize.sh');
    await writeFile(sanitizerRef, sanitizer, { flag: 'wx' });
    await dockerChecked(['cp', sanitizerRef, `${containerId}:/tmp/s6-sanitize.sh`]);
    await dockerExec(containerId, ['/bin/bash', '/tmp/s6-sanitize.sh'], { timeoutMs: 300_000 });
    await dockerExec(containerId, ['rm', '-f', '/tmp/s6-sanitize.sh']);
    const gitWitness = await collectGitWitness(
      containerId, task.source_binding.base_commit, originalHead, originalWasBaseAncestor,
    );
    const absent = await protectedAbsent(containerId);
    if (!absent) throw new Error('protected material exists before candidate seal');
    await installOfflineBuildTools(containerId, task, armRoot, offlineBuildTools);
    if (arm === 'gold') {
      await dockerChecked(['cp', path.join(materialRoot, 'protected', 'gold.patch'), `${containerId}:/tmp/s6-gold.patch`]);
      await dockerExec(containerId, ['git', 'apply', '--verbose', '/tmp/s6-gold.patch'], { timeoutMs: 120_000 });
      await dockerExec(containerId, ['rm', '-f', '/tmp/s6-gold.patch']);
    }
    const candidateDiff = await dockerExec(containerId, ['git', '-c', 'core.fileMode=false', 'diff', '--binary', 'HEAD', '--']);
    const candidateStatus = await dockerExec(containerId, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
    const candidateSeal = {
      arm,
      diff_sha256: sha256(candidateDiff.stdout),
      diff_bytes: candidateDiff.stdout.length,
      status_sha256: sha256(candidateStatus.stdout),
      status_bytes: candidateStatus.stdout.length,
      protected_absent: absent,
    };
    await writeFile(path.join(armRoot, 'candidate-seal.json'), jsonBytes(candidateSeal), { flag: 'wx' });
    const evaluationFixture = await installTaskEvaluationFixture(containerId, task, armRoot);
    await dockerChecked(['cp', path.join(materialRoot, 'protected', 'eval.sh'), `${containerId}:/eval.sh`]);
    // Pip maps its negative env option to the positive build_isolation value.
    const evaluationEnvironment = [
      '--env', 'PIP_NO_BUILD_ISOLATION=0', '--env', 'PIP_NO_INDEX=1',
    ];
    if (evaluationFixture) {
      evaluationEnvironment.push('--env', `PYTEST_ADDOPTS=${evaluationFixture.pytest_addopts}`);
    }
    const evaluation = await execute(docker, [
      'exec', '--user', 'root', '--workdir', '/testbed',
      ...evaluationEnvironment, containerId,
      '/bin/bash', '-lc', '/bin/bash /eval.sh 2>&1',
    ], { timeoutMs: maxEvalMs });
    const testLog = path.join(armRoot, 'test-output.log');
    await writeFile(testLog, evaluation.stdout, { flag: 'wx' });
    await writeFile(path.join(armRoot, 'test-stderr.log'), evaluation.stderr, { flag: 'wx' });
    if (evaluation.timed_out) throw new Error(`${arm} verifier timed out`);
    const evaluationReplay = await collectTaskEvaluationReplay(
      containerId, task, armRoot, evaluationFixture,
    );
    const primary = await grade(taskRecordRef, arm, testLog);
    const replay = await grade(taskRecordRef, arm, testLog);
    const replayAgrees = canonical(primary) === canonical(replay);
    await writeFile(path.join(armRoot, 'grade.json'), jsonBytes(primary), { flag: 'wx' });
    await writeFile(path.join(armRoot, 'grade-replay.json'), jsonBytes(replay), { flag: 'wx' });
    return {
      git: gitWitness,
      candidate: candidateSeal,
      grade: primary,
      replay_agrees: replayAgrees,
      evaluation_replay: evaluationReplay,
      verifier_lifecycle: {
        exit_code: evaluation.code,
        timed_out: evaluation.timed_out,
        elapsed_ms: evaluation.elapsed_ms,
        stdout_sha256: sha256(evaluation.stdout),
        stderr_sha256: sha256(evaluation.stderr),
      },
    };
  } finally {
    const cleanup = await execute(docker, ['rm', '-f', containerId], { timeoutMs: 60_000 });
    removed = cleanup.code === 0;
    await writeFile(path.join(armRoot, 'container-cleanup.json'), jsonBytes({ removed, global_prune: false }));
  }
}

function compareGitWitnesses(base, gold) {
  const left = structuredClone(base);
  const right = structuredClone(gold);
  return canonical(left) === canonical(right);
}

async function writeExclusion(task, stage, error, taskRoot) {
  await mkdir(exclusionRoot, { recursive: true });
  const attempts = (await readdir(exclusionRoot).catch(() => []))
    .filter(name => name.startsWith(`${task.task_id}-attempt-`)).length;
  const value = {
    schema_version: 1,
    kind: 'swe-workspace-sanitization-infrastructure-exclusion-v2',
    sanitizer_version: SWE_SANITIZER_VERSION,
    task_id: task.task_id,
    task_digest: task.task_digest,
    attempt: attempts + 1,
    stage,
    error_class: error.constructor?.name ?? 'Error',
    message: String(error.message).slice(0, 1200),
    external_attempt_root: path.relative(root, taskRoot).replaceAll('\\', '/'),
    model_requests: 0,
    provider_requests: 0,
    exclusion_hash: '',
  };
  value.exclusion_hash = hashObject(value, ['exclusion_hash']);
  await writeFile(path.join(exclusionRoot, `${task.task_id}-attempt-${String(attempts + 1).padStart(3, '0')}.json`), jsonBytes(value), { flag: 'wx' });
  return value;
}

async function runTask(task) {
  await mkdir(receiptRoot, { recursive: true });
  const receiptRef = path.join(receiptRoot, `${task.task_id}.json`);
  if (await exists(receiptRef)) throw new Error(`sanitization receipt already exists: ${task.task_id}`);
  const taskAttemptsRoot = path.join(externalRoot, 'tasks', task.task_id);
  await mkdir(taskAttemptsRoot, { recursive: true });
  const priorAttempts = (await readdir(taskAttemptsRoot))
    .filter(name => /^attempt-[0-9]{3}$/.test(name)).sort();
  const attemptNumber = priorAttempts.length + 1;
  const attemptRoot = path.join(taskAttemptsRoot, `attempt-${String(attemptNumber).padStart(3, '0')}`);
  if (await exists(attemptRoot)) throw new Error(`external task attempt identity collision: ${task.task_id}`);
  await mkdir(attemptRoot, { recursive: true });
  const taskRecordRef = path.join(attemptRoot, 'task-record.json');
  await writeFile(taskRecordRef, jsonBytes(task), { flag: 'wx' });
  let image = null;
  let base = null;
  let gold = null;
  let offlineBuildTools = [];
  let containersRemoved = false;
  let imageRemovedOrPreexisting = false;
  let stage = 'offline_build_tool_preflight';
  try {
    offlineBuildTools = await offlineBuildToolsFor(task);
    stage = 'image_resolution';
    image = await resolveImage(task.source_binding.image_tag);
    stage = 'protected_materialization';
    const materialRoot = path.join(attemptRoot, 'materialized');
    const materialization = await runPythonMaterializer(taskRecordRef, materialRoot);
    await writeFile(path.join(attemptRoot, 'materialization-summary.json'), jsonBytes(materialization), { flag: 'wx' });
    stage = 'base_arm';
    base = await runArm({ task, arm: 'base', image, taskRoot: attemptRoot, taskRecordRef, materialRoot, offlineBuildTools });
    stage = 'gold_arm';
    gold = await runArm({ task, arm: 'gold', image, taskRoot: attemptRoot, taskRecordRef, materialRoot, offlineBuildTools });
    containersRemoved = (await dockerState()).labeled_container_count === 0;
    const gitAgrees = compareGitWitnesses(base.git, gold.git);
    const admissionFailures = [];
    if (!gitAgrees) throw new Error('base/gold sanitization witnesses disagree');
    if ((base.evaluation_replay === null) !== (gold.evaluation_replay === null)
        || base.evaluation_replay?.replay_hash !== gold.evaluation_replay?.replay_hash) {
      throw new Error('base/gold evaluation replay profiles disagree');
    }
    if (base.git.sanitized_head !== base.git.base_commit) admissionFailures.push('sanitized_head_drift');
    if (base.git.sanitized_tree !== base.git.base_tree) admissionFailures.push('sanitized_tree_drift');
    if (!base.git.show_ref_empty) admissionFailures.push('refs_retained');
    if (!base.git.remotes_empty) admissionFailures.push('remotes_retained');
    if (!base.git.reflogs_absent) admissionFailures.push('reflogs_retained');
    if (!base.git.unreachable_objects_empty) admissionFailures.push('unreachable_objects_retained');
    if (!base.git.post_base_head_inaccessible) admissionFailures.push('post_base_head_accessible');
    if (!base.candidate.protected_absent || !gold.candidate.protected_absent) admissionFailures.push('protected_material_exposed');
    if (base.grade.resolved !== false) admissionFailures.push('base_resolved');
    if (gold.grade.resolved !== true) admissionFailures.push('gold_unresolved');
    if (!base.replay_agrees) admissionFailures.push('base_replay_disagreement');
    if (!gold.replay_agrees) admissionFailures.push('gold_replay_disagreement');
    if (!containersRemoved) admissionFailures.push('container_cleanup_failed');
    if (!image.preexisting) {
      const removal = await execute(docker, ['image', 'rm', image.immutable_ref], { timeoutMs: 180_000 });
      imageRemovedOrPreexisting = removal.code === 0;
    } else imageRemovedOrPreexisting = true;
    if (!imageRemovedOrPreexisting) admissionFailures.push('image_cleanup_failed');
    const receipt = sealSanitizationReceipt({
      schema_version: 1,
      kind: 'swe-workspace-zero-model-sanitization-receipt-v2',
      sanitizer_version: SWE_SANITIZER_VERSION,
      task_id: task.task_id,
      task_digest: task.task_digest,
      image: {
        tag: image.tag,
        immutable_ref: image.immutable_ref,
        digest: image.digest,
        platform: 'linux/amd64',
        preexisting: image.preexisting,
      },
      git: base.git,
      protected_material: {
        absent_before_verification: base.candidate.protected_absent && gold.candidate.protected_absent,
        gold_patch_copied_only_to_gold_arm: true,
        eval_script_copied_after_candidate_seal: true,
      },
      verification: {
        base: { resolved: base.grade.resolved, replay_agrees: base.replay_agrees },
        gold: { resolved: gold.grade.resolved, replay_agrees: gold.replay_agrees },
      },
      resources: { container_concurrency: 1, network: 'none' },
      cleanup: { containers_removed: containersRemoved, image_removed_or_preexisting: imageRemovedOrPreexisting, global_prune: false },
      model_requests: 0,
      provider_requests: 0,
      disposition: admissionFailures.length === 0 ? 'admitted' : 'rejected',
      admission_failures: admissionFailures,
      failure: null,
      receipt_hash: '',
    });
    const errors = validateSanitizationReceipt(receipt);
    if (errors.length) throw new Error(`generated receipt rejected: ${errors.join('; ')}`);
    await writeFile(receiptRef, jsonBytes(receipt), { flag: 'wx' });
    process.stdout.write(`${canonical({
      status: receipt.disposition,
      task_id: receipt.task_id,
      base_resolved: receipt.verification.base.resolved,
      gold_resolved: receipt.verification.gold.resolved,
      failures: receipt.admission_failures,
      receipt_hash: receipt.receipt_hash,
    })}\n`);
    return receipt;
  } catch (error) {
    if ((await dockerState()).labeled_container_count !== 0) {
      await execute(docker, ['ps', '-aq', '--filter', `label=${SWE_SANITIZER_IMAGE_LABEL}`])
        .then(async result => {
          const ids = result.stdout.toString('utf8').trim().split(/\r?\n/).filter(Boolean);
          for (const id of ids) await execute(docker, ['rm', '-f', id]);
        });
    }
    if (image && !image.preexisting) await execute(docker, ['image', 'rm', image.immutable_ref], { timeoutMs: 180_000 });
    const exclusion = await writeExclusion(task, stage, error, attemptRoot);
    process.stdout.write(`${canonical({ status: 'infra-excluded', task_id: task.task_id, stage, exclusion_hash: exclusion.exclusion_hash })}\n`);
    throw error;
  }
}

async function loadReceipts() {
  if (!await exists(receiptRoot)) return [];
  const names = (await readdir(receiptRoot)).filter(name => name.endsWith('.json')).sort();
  return Promise.all(names.map(async name => JSON.parse(await readFile(path.join(receiptRoot, name)))));
}

async function loadSequence() {
  if (!await exists(sequenceRef)) return null;
  return JSON.parse(await readFile(sequenceRef, 'utf8'));
}

async function exclusionNames() {
  if (!await exists(exclusionRoot)) return [];
  return (await readdir(exclusionRoot)).sort();
}

function receiptMap(candidateSlice, receipts) {
  const byTask = new Map(receipts.map(receipt => [receipt.task_id, receipt]));
  if (byTask.size !== receipts.length) throw new Error('duplicate retained sanitization receipt');
  const candidateIds = new Set(candidateSlice.selected.slice(0, 10).map(row => row.task_id));
  for (const receipt of receipts) {
    if (!candidateIds.has(receipt.task_id)) throw new Error(`receipt is outside the first ten tasks: ${receipt.task_id}`);
    const errors = validateSanitizationReceipt(receipt);
    if (errors.length) throw new Error(`retained receipt rejected: ${receipt.task_id}: ${errors.join('; ')}`);
  }
  return byTask;
}

function validateExecutionSequence(sequence, candidateSlice, receipts) {
  if (!sequence) throw new Error('execution sequence is missing');
  const byTask = receiptMap(candidateSlice, receipts);
  if (sequence.schema_version !== 1
      || sequence.kind !== 'swe-workspace-sanitization-sequence-v2'
      || sequence.sanitizer_version !== SWE_SANITIZER_VERSION
      || sequence.required_first_task !== candidateSlice.selected[0].task_id
      || sequence.model_requests !== 0 || sequence.provider_requests !== 0
      || sequence.sequence_hash !== hashObject(sequence, ['sequence_hash'])
      || !Array.isArray(sequence.entries) || sequence.entries.length !== receipts.length
      || sequence.entries.length < 1 || sequence.entries.length > 10) {
    throw new Error('execution sequence identity differs');
  }
  for (const [index, entry] of sequence.entries.entries()) {
    const expectedTask = candidateSlice.selected[index];
    const receipt = byTask.get(expectedTask.task_id);
    if (entry.ordinal !== index + 1 || entry.task_id !== expectedTask.task_id
        || entry.command_mode !== (index === 0 ? 'one' : 'run')
        || entry.disposition !== receipt?.disposition || entry.receipt_hash !== receipt?.receipt_hash) {
      throw new Error(`execution sequence entry differs: ${index + 1}`);
    }
  }
  return byTask;
}

async function recordExecution({ candidateSlice, task, receipt, commandMode }) {
  const previous = await loadSequence();
  const entries = previous?.entries ?? [];
  const ordinal = entries.length + 1;
  if (ordinal > 10 || candidateSlice.selected[ordinal - 1]?.task_id !== task.task_id) {
    throw new Error('execution order differs from the frozen first ten tasks');
  }
  if ((ordinal === 1 && commandMode !== 'one') || (ordinal > 1 && commandMode !== 'run')) {
    throw new Error('execution command mode differs');
  }
  const sequence = {
    schema_version: 1,
    kind: 'swe-workspace-sanitization-sequence-v2',
    sanitizer_version: SWE_SANITIZER_VERSION,
    required_first_task: candidateSlice.selected[0].task_id,
    entries: [...entries, {
      ordinal,
      command_mode: commandMode,
      task_id: task.task_id,
      disposition: receipt.disposition,
      receipt_hash: receipt.receipt_hash,
    }],
    model_requests: 0,
    provider_requests: 0,
    sequence_hash: '',
  };
  sequence.sequence_hash = hashObject(sequence, ['sequence_hash']);
  if (previous) await writeFile(sequenceRef, jsonBytes(sequence));
  else await writeFile(sequenceRef, jsonBytes(sequence), { flag: 'wx' });
  return sequence;
}

function orderedReceipts(candidateSlice, receipts) {
  const byTask = receiptMap(candidateSlice, receipts);
  return candidateSlice.selected.slice(0, 10).map(row => byTask.get(row.task_id)).filter(Boolean);
}

function buildEvidenceManifest(candidateSlice, admittedSlice, sequence, receipts) {
  const ordered = orderedReceipts(candidateSlice, receipts);
  const nonPreexisting = ordered.filter(receipt => receipt.image.preexisting === false).length;
  const manifest = {
    schema_version: 1,
    kind: 'swe-workspace-sanitization-manifest-v2',
    sanitizer_version: SWE_SANITIZER_VERSION,
    candidate_sample_hash: candidateSlice.sample_hash,
    admitted_slice_hash: admittedSlice.slice_hash,
    sequence_hash: sequence.sequence_hash,
    receipt_count: ordered.length,
    admitted_count: ordered.filter(receipt => receipt.disposition === 'admitted').length,
    rejected_count: ordered.filter(receipt => receipt.disposition === 'rejected').length,
    docker_task_runs: ordered.length,
    docker_container_runs: ordered.length * 2,
    docker_registry_tool_calls: ordered.length + nonPreexisting,
    raw_http_requests: 'unknown',
    receipts: ordered.map(receipt => ({
      task_id: receipt.task_id,
      disposition: receipt.disposition,
      receipt_ref: `receipts/${receipt.task_id}.json`,
      receipt_hash: receipt.receipt_hash,
      image_digest: receipt.image.digest,
      image_preexisting: receipt.image.preexisting,
    })),
    model_requests: 0,
    provider_requests: 0,
    worker_requests: 0,
    experiment_requests: 0,
    benchmark_requests: 0,
    live_omp_requests: 0,
    manifest_hash: '',
  };
  manifest.manifest_hash = hashObject(manifest, ['manifest_hash']);
  return manifest;
}

async function finalize(candidateSlice, receipts) {
  if (receipts.length !== 10 || receipts.some(receipt => receipt.disposition !== 'admitted')) {
    throw new Error('finalization requires ten admitted receipts');
  }
  const sequence = await loadSequence();
  validateExecutionSequence(sequence, candidateSlice, receipts);
  if (sequence.entries.length !== 10) throw new Error('finalization requires ten ordered sequence entries');
  const admittedSlice = finalizeSweSlice({ candidateSlice, receipts, mainSize: 10 });
  const manifest = buildEvidenceManifest(candidateSlice, admittedSlice, sequence, receipts);
  await writeFile(path.join(evidenceRoot, 'admitted-slice.json'), jsonBytes(admittedSlice), { flag: 'wx' });
  await writeFile(path.join(evidenceRoot, 'manifest.json'), jsonBytes(manifest), { flag: 'wx' });
  process.stdout.write(`${canonical({
    status: 'finalized',
    main_tasks: admittedSlice.main.map(row => row.task_id),
    sequence_hash: sequence.sequence_hash,
    manifest_hash: manifest.manifest_hash,
  })}\n`);
}

async function verifyRetained() {
  const candidateSlice = JSON.parse(await readFile(path.join(root, candidateSliceRef)));
  await requireStaticAdmission(candidateSlice);
  const exclusions = await exclusionNames();
  if (exclusions.length !== 0) throw new Error(`retained infrastructure exclusions exist: ${exclusions.join(',')}`);
  const receipts = await loadReceipts();
  if (receipts.length !== 10 || receipts.some(receipt => receipt.disposition !== 'admitted')) {
    throw new Error('retained evidence does not contain ten admitted receipts');
  }
  const sequence = await loadSequence();
  validateExecutionSequence(sequence, candidateSlice, receipts);
  if (sequence.entries.length !== 10) throw new Error('retained execution sequence is incomplete');
  const admittedSlice = JSON.parse(await readFile(path.join(evidenceRoot, 'admitted-slice.json')));
  const regenerated = finalizeSweSlice({ candidateSlice, receipts, mainSize: 10 });
  if (canonical(admittedSlice) !== canonical(regenerated)) throw new Error('retained admitted slice drift');
  const manifest = JSON.parse(await readFile(path.join(evidenceRoot, 'manifest.json')));
  const expectedManifest = buildEvidenceManifest(candidateSlice, admittedSlice, sequence, receipts);
  if (canonical(manifest) !== canonical(expectedManifest)) throw new Error('retained evidence manifest drift');
  process.stdout.write(`${canonical({
    status: 'verified',
    receipts: receipts.length,
    admitted: regenerated.main.length,
    slice_hash: regenerated.slice_hash,
    manifest_hash: manifest.manifest_hash,
  })}\n`);
}

if (mode === '--static') await staticAdmission();
else if (mode === '--verify') await verifyRetained();
else {
  const candidateSlice = JSON.parse(await readFile(path.join(root, candidateSliceRef)));
  await requireStaticAdmission(candidateSlice);
  const exclusions = await exclusionNames();
  if (exclusions.length !== 0) throw new Error(`infrastructure exclusions stop S6: ${exclusions.join(',')}`);
  const receipts = await loadReceipts();
  if (mode === '--one') {
    if (receipts.length !== 0 || await loadSequence()
        || await exists(path.join(evidenceRoot, 'admitted-slice.json'))
        || await exists(path.join(evidenceRoot, 'manifest.json'))) {
      throw new Error('--one requires a fresh static-only evidence root');
    }
    const task = candidateSlice.selected[0];
    const receipt = await runTask(task);
    await recordExecution({ candidateSlice, task, receipt, commandMode: 'one' });
    if (receipt.disposition !== 'admitted') throw new Error('first-task disconfirmation did not admit');
  } else {
    const sequence = await loadSequence();
    validateExecutionSequence(sequence, candidateSlice, receipts);
    if (sequence.entries[0].command_mode !== 'one'
        || receipts.some(receipt => receipt.disposition !== 'admitted')) {
      throw new Error('--run requires an admitted --one sequence');
    }
    for (let index = sequence.entries.length; index < 10; index += 1) {
      const task = candidateSlice.selected[index];
      const receipt = await runTask(task);
      await recordExecution({ candidateSlice, task, receipt, commandMode: 'run' });
      if (receipt.disposition !== 'admitted') throw new Error(`uniform gate rejected ${task.task_id}`);
    }
    await finalize(candidateSlice, await loadReceipts());
  }
}
