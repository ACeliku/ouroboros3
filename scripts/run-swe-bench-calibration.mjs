import { execFile as execFileCallback, execFileSync, spawn } from 'node:child_process';
import { cpus, arch, platform, totalmem } from 'node:os';
import {
  access,
  mkdir,
  readFile,
  realpath,
  readdir,
  stat,
  statfs,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  EMPTY_SHA256,
  SWE_PROBE_ARMS,
  SWE_PROBE_IMAGE_TAG,
  SWE_PROBE_IMPLEMENTATION_VERSION,
  SWE_PROBE_INSTANCE_ID,
  SWE_PROBE_PROTOCOL_HASH,
  SWE_PROBE_PROTOCOL_REF,
  SWE_PROBE_SUCCESSOR_HASH,
  SWE_PROBE_SUCCESSOR_REF,
  buildDjangoEvalScript,
  candidatePlan,
  deriveDjangoDirectives,
  deriveSweProbeImageTag,
  deriveTestFiles,
  dockerCreateArgs,
  gradeDjangoOutput,
  parseDockerManifestVerbose,
  sealSweProbeRecord,
  validateCandidateSeal,
  validateSealedRecord,
  validateSweProbeProtocol,
  validateSweProbeSuccessor,
  verifyPulledImageInspect,
  verifyRetainedSweCensus,
} from '../lib/swe-bench-calibration.mjs';
import {
  independentlyReplaySweProbe,
  independentlyVerifySweProbeArchive,
} from '../lib/swe-bench-calibration-replay.mjs';

const execFile = promisify(execFileCallback);
const requested = process.argv.slice(2);
const allowedModes = new Set([
  '--static', '--resolve', '--run', '--verify',
  '--static-058', '--resolve-058', '--run-058', '--verify-058',
  '--static-059', '--resolve-059', '--run-059', '--verify-059',
  '--static-060', '--resolve-060', '--run-060', '--verify-060',
]);
if (requested.length !== 1 || !allowedModes.has(requested[0])) {
  throw new Error(`SWE-bench calibration accepts exactly one of ${[...allowedModes].join(', ')} before side effects`);
}

const requestedMode = requested[0].slice(2);
const repairGeneration = /-(058|059|060)$/.exec(requestedMode)?.[1] || null;
const repairMode = repairGeneration !== null;
const mode = requestedMode.replace(/-(058|059|060)$/, '');
const root = process.cwd();
const docker = process.env.DOCKER_BIN || 'docker';
const python = process.env.PYTHON_BIN || 'python';
const protocolBytes = readFileSyncCommitted(SWE_PROBE_PROTOCOL_REF);
const successorBytes = readFileSyncCommitted(SWE_PROBE_SUCCESSOR_REF);
const protocol = JSON.parse(protocolBytes);
const successor = JSON.parse(successorBytes);
const protocolErrors = validateSweProbeProtocol(protocol, protocolBytes);
const successorErrors = validateSweProbeSuccessor(successor, successorBytes);
if (protocolErrors.length || successorErrors.length) {
  throw new Error(`E1-057 protocol rejected: ${[...protocolErrors, ...successorErrors].join('; ')}`);
}

const repairIdentities = {
  '058': {
    ref: 'config/e1-swe-bench-calibration-repair-058.json',
    bytes: 2897,
    fileHash: '17983f293037223e63bc30ca66ab223531ef29c011145299ff3e66de3dcc8ee0',
    canonicalHash: '89ad248ba06a46383b174aea6f02ba765d1448906d9def7e5c951a78e02f1ecc',
    experimentId: 'e1-058-swe-bench-zero-model-calibration',
    baselineCommit: 'c14a3cbbb39fed5d1ca1823c7941ff478fceba4d',
    predecessorManifest: 'ab26697df0e729d11e6697d6013849db28fa2abdb59138b04c3ed8bc69d36fc5',
    implementationVersion: 'swe-bench-thin-adapter-v2',
  },
  '059': {
    ref: 'config/e1-swe-bench-calibration-repair-059.json',
    bytes: 2478,
    fileHash: '2823f7a3327c406680742c19aa245b297c423e8fd95cef0c39cb2551826adc94',
    canonicalHash: '57bb676935c9af30144c69d1342dfb103c5680d23eab0a06622a964f91ca9f17',
    experimentId: 'e1-059-swe-bench-zero-model-calibration',
    baselineCommit: 'c0100c0a672694ab53efe8bb14e79aa794972291',
    predecessorManifest: 'a96336f5a02d045112fa18d0d0acbced7ba9b0e655869fb152c46ebd4b4a2a0d',
    implementationVersion: 'swe-bench-thin-adapter-v3',
  },
  '060': {
    ref: 'config/e1-swe-bench-calibration-repair-060.json',
    bytes: 2196,
    fileHash: 'b58b2956f92a115f68d863d41adf41e3540999fad3e28e97c05db1622a6198fb',
    canonicalHash: '37a96985cfa55dfde75cd888964c48856549a2790e9bd32e55d26cccd5e69b37',
    experimentId: 'e1-060-swe-bench-zero-model-calibration',
    baselineCommit: '5cb0ffa9ede7242374f8da361967c8e7e9462101',
    predecessorManifest: 'd9e1b40e9d2fdaf61c4bfa9b7e7456c77522187963f5ac5e5bb408c5b6bc1778',
    implementationVersion: 'swe-bench-thin-adapter-v4',
  },
};
const repairIdentity = repairMode ? repairIdentities[repairGeneration] : null;
const repairRef = repairIdentity?.ref || null;
const repairBytes = repairMode ? readFileSyncCommitted(repairRef) : null;
const repair = repairBytes ? JSON.parse(repairBytes) : null;
const repairHash = repair ? sha256(canonical(repair)) : null;
if (repair && (
  repairBytes.length !== repairIdentity.bytes
  || sha256(repairBytes) !== repairIdentity.fileHash
  || repairHash !== repairIdentity.canonicalHash
  || repair.experiment_id !== repairIdentity.experimentId
  || repair.baseline_commit !== repairIdentity.baselineCommit
  || repair.predecessor?.manifest_hash !== repairIdentity.predecessorManifest
  || repair.predecessor?.selected_instance_id !== SWE_PROBE_INSTANCE_ID
  || repair.preserved?.model_requests !== 0
  || repair.preserved?.provider_requests !== 0
  || repair.preserved?.parallel_containers !== 1
)) throw new Error(`${repairGeneration} repair binding rejected`);

const runSpec = repairMode ? {
  experimentId: repair.experiment_id,
  implementationVersion: repairIdentity.implementationVersion,
  bindingRef: repairRef,
  bindingHash: repairHash,
  evidenceRelative: repair.execution.evidence_root,
  externalRelative: repair.execution.external_root,
  attemptId: repair.execution.attempt_id,
  containerLabel: repair.execution.container_label,
} : {
  experimentId: protocol.experiment_id,
  implementationVersion: SWE_PROBE_IMPLEMENTATION_VERSION,
  bindingRef: SWE_PROBE_SUCCESSOR_REF,
  bindingHash: SWE_PROBE_SUCCESSOR_HASH,
  evidenceRelative: 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-calibration-v1',
  externalRelative: protocol.archive_contract.external_root,
  attemptId: protocol.archive_contract.attempt_id,
  containerLabel: 'e1-057',
};
const evidenceRoot = path.resolve(root, runSpec.evidenceRelative);
const externalRoot = path.resolve(root, runSpec.externalRelative);
const e1056Cache = path.resolve(root, '../MythiPiPhonenix-cache/e1-056');
if (externalRoot.startsWith(`${root}${path.sep}`) || externalRoot === root) throw new Error('SWE-bench external archive resolved inside worktree');
const parquetPath = path.join(
  e1056Cache,
  'dataset',
  protocol.frozen_e1_056.dataset_revision,
  '.git', 'lfs', 'objects', 'a4', '5b', protocol.frozen_e1_056.parquet_sha256,
);
const harnessCache = path.join(e1056Cache, 'harness', protocol.frozen_e1_056.harness_commit);
const implementationRefs = [
  SWE_PROBE_PROTOCOL_REF,
  SWE_PROBE_SUCCESSOR_REF,
  ...(repairMode ? [repairRef] : []),
  'registry/swe-bench-calibration-environment-lock-v1.json',
  'lib/swe-bench-calibration.mjs',
  'lib/swe-bench-calibration-replay.mjs',
  'scripts/extract-swe-bench-calibration.py',
  'scripts/run-swe-bench-calibration.mjs',
  'scripts/replay-swe-bench-calibration.mjs',
  'test/swe-bench-calibration-core.test.mjs',
  'test/swe-bench-calibration-replay.test.mjs',
  'test/swe-bench-calibration-runner.test.mjs',
  'package.json',
];

function git(args, options = {}) {
  return execFileSync('git', args, { cwd: root, encoding: options.encoding || 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function readFileSyncCommitted(ref, commit = 'HEAD') {
  return Buffer.from(execFileSync('git', ['show', `${commit}:${ref}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 }));
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function fileArtifact(bytes) {
  const value = Buffer.from(bytes);
  return { bytes: value.length, sha256: sha256(value) };
}

async function exists(ref) {
  try {
    await access(ref);
    return true;
  } catch {
    return false;
  }
}

async function writeNew(ref, bytes) {
  await mkdir(path.dirname(ref), { recursive: true });
  await writeFile(ref, bytes, { flag: 'wx' });
}

async function writeJsonNew(ref, value) {
  await writeNew(ref, jsonBytes(value));
}

async function readJson(ref) {
  return JSON.parse(await readFile(ref, 'utf8'));
}

async function measuredCommand(command, args, timeout = 30000) {
  const started = new Date();
  try {
    const result = await execFile(command, args, {
      cwd: root,
      encoding: 'buffer',
      timeout,
      maxBuffer: 256 * 1024 * 1024,
      windowsHide: true,
    });
    const finished = new Date();
    return {
      stdout: Buffer.from(result.stdout),
      stderr: Buffer.from(result.stderr),
      lifecycle: {
        started_at: started.toISOString(), finished_at: finished.toISOString(),
        elapsed_ms: finished.getTime() - started.getTime(), exit_code: 0, timed_out: false,
      },
    };
  } catch (error) {
    const finished = new Date();
    return {
      stdout: Buffer.from(error.stdout || ''),
      stderr: Buffer.from(error.stderr || ''),
      lifecycle: {
        started_at: started.toISOString(), finished_at: finished.toISOString(),
        elapsed_ms: finished.getTime() - started.getTime(),
        exit_code: Number.isInteger(error.code) ? error.code : 1,
        timed_out: Boolean(error.killed || error.code === 'ETIMEDOUT'),
      },
    };
  }
}

async function commandOk(command, args, timeout = 30000) {
  const result = await measuredCommand(command, args, timeout);
  if (result.lifecycle.exit_code !== 0) {
    const error = new Error(`${path.basename(command)} ${args[0]} failed`);
    error.commandResult = result;
    throw error;
  }
  return result;
}

async function dockerOk(args, timeout = 30000) {
  return commandOk(docker, args, timeout);
}

async function diskObservation(target) {
  const stats = await statfs(target);
  return {
    block_size: stats.bsize,
    total_bytes: stats.blocks * stats.bsize,
    available_bytes: stats.bavail * stats.bsize,
  };
}

async function storageObservation() {
  if (!repairMode) {
    return {
      kind: 'archive-parent-volume-v1',
      volume: await diskObservation(path.dirname(externalRoot)),
    };
  }
  if (platform() !== 'win32' || !process.env.LOCALAPPDATA) {
    throw new Error('E1-058 Docker backing-store attestation requires Windows LOCALAPPDATA');
  }
  const visiblePath = path.join(process.env.LOCALAPPDATA, 'Docker', 'wsl', 'disk');
  const resolvedPath = await realpath(visiblePath);
  const expectedPath = path.resolve(repair.execution.docker_backing_store);
  if (resolvedPath.toLowerCase() !== expectedPath.toLowerCase()) {
    throw new Error('Docker backing-store junction does not resolve to the frozen B: path');
  }
  const vhdPath = path.join(resolvedPath, 'docker_data.vhdx');
  const vhd = await stat(vhdPath);
  if (!vhd.isFile() || vhd.size < 1) throw new Error('Docker backing VHD is absent or empty');
  return {
    kind: 'docker-desktop-wsl-backing-store-v1',
    visible_path: visiblePath,
    junction_resolved_path: resolvedPath,
    expected_path: expectedPath,
    vhd_path: vhdPath,
    vhd_bytes: vhd.size,
    volume: await diskObservation(resolvedPath),
  };
}

function cleanCommittedWorktree() {
  const status = git(['status', '--porcelain', '--untracked-files=all']).trim();
  const rows = status ? status.split(/\r?\n/) : [];
  const evidencePrefix = `${runSpec.evidenceRelative.replaceAll('\\', '/')}/`;
  const disallowed = repairMode
    ? rows.filter(row => !row.slice(3).replaceAll('\\', '/').startsWith(evidencePrefix))
    : rows;
  if (disallowed.length) throw new Error('SWE-bench operation requires committed implementation files');
  return git(['rev-parse', 'HEAD']).trim();
}

function implementationInventory(commit) {
  return implementationRefs.map(ref => {
    const bytes = readFileSyncCommitted(ref, commit);
    return { ref, ...fileArtifact(bytes) };
  });
}

async function verifyImplementationInventory(rows) {
  const errors = [];
  for (const row of rows) {
    const bytes = await readFile(path.resolve(root, row.ref));
    if (bytes.length !== row.bytes || sha256(bytes) !== row.sha256) errors.push(`implementation drift: ${row.ref}`);
  }
  return errors;
}

async function retainedCensusErrors() {
  const manifest = await readJson(path.resolve(root, protocol.frozen_e1_056.manifest_ref));
  const artifactBytes = new Map();
  for (const row of manifest.artifacts) artifactBytes.set(row.ref, await readFile(path.resolve(root, row.ref)));
  return verifyRetainedSweCensus({ protocol, manifest, artifactBytes });
}

async function staticAdmission() {
  const repositoryCommit = cleanCommittedWorktree();
  if (await exists(path.join(evidenceRoot, 'static-admission.json'))) throw new Error(`${runSpec.containerLabel} static admission already retained`);
  const errors = [...await retainedCensusErrors()];
  const inventory = implementationInventory(repositoryCommit);
  const environmentLock = JSON.parse(await readFile(path.resolve(root, 'registry/swe-bench-calibration-environment-lock-v1.json'), 'utf8'));
  if (environmentLock.node !== process.versions.node || environmentLock.host_platform !== platform()
    || environmentLock.host_architecture !== arch() || environmentLock.dependency_admissions !== 0) errors.push('environment lock drift');
  const parquetBytes = await readFile(parquetPath);
  if (parquetBytes.length !== protocol.frozen_e1_056.parquet_bytes || sha256(parquetBytes) !== protocol.frozen_e1_056.parquet_sha256) errors.push('pinned Parquet drift');

  const sourceFiles = [];
  for (const binding of protocol.source_semantics.source_file_bindings) {
    const bytes = Buffer.from(execFileSync('git', ['-C', harnessCache, 'show', `${protocol.frozen_e1_056.harness_commit}:${binding.path}`], { maxBuffer: 64 * 1024 * 1024 }));
    const observed = { path: binding.path, ...fileArtifact(bytes) };
    if (observed.sha256 !== binding.sha256) errors.push(`pinned harness source drift: ${binding.path}`);
    sourceFiles.push(observed);
  }
  if (deriveSweProbeImageTag(SWE_PROBE_INSTANCE_ID) !== SWE_PROBE_IMAGE_TAG) errors.push('image tag derivation drift');

  const datasetReadme = Buffer.from(execFileSync('git', ['-C', path.join(e1056Cache, 'dataset', protocol.frozen_e1_056.dataset_revision), 'show', `${protocol.frozen_e1_056.dataset_revision}:README.md`], { maxBuffer: 8 * 1024 * 1024 }));
  const licenseDeclared = /^license:\s*\S+/m.test(datasetReadme.toString('utf8').split('---').slice(1, 2).join(''));
  if (licenseDeclared) errors.push('dataset license state changed from owner-ratified missing declaration');

  const focusedTests = await measuredCommand(process.execPath, [
    '--test',
    'test/swe-bench-calibration-core.test.mjs',
    'test/swe-bench-calibration-replay.test.mjs',
    'test/swe-bench-calibration-runner.test.mjs',
  ], 120000);
  if (focusedTests.lifecycle.exit_code !== 0) errors.push('focused SWE-bench calibration tests failed');

  const pythonVersion = await measuredCommand(python, ['--version']);
  const pyarrowVersion = await measuredCommand(python, ['-c', 'import pyarrow; print(pyarrow.__version__)']);
  const gitVersion = await measuredCommand('git', ['--version']);
  const pythonVersionText = Buffer.concat([pythonVersion.stdout, pythonVersion.stderr]).toString('utf8');
  if (pythonVersion.lifecycle.exit_code !== 0 || !pythonVersionText.includes(environmentLock.python)) errors.push('Python environment drift');
  if (pyarrowVersion.lifecycle.exit_code !== 0 || pyarrowVersion.stdout.toString('utf8').trim() !== environmentLock.pyarrow) errors.push('PyArrow environment drift');
  if (gitVersion.lifecycle.exit_code !== 0
    || gitVersion.stdout.toString('utf8').trim() !== `git version ${environmentLock.git}`) errors.push('Git environment drift');

  const dockerVersion = await measuredCommand(docker, ['version', '--format', '{{json .}}']);
  const dockerContext = await measuredCommand(docker, ['context', 'show']);
  const priorContainers = await measuredCommand(docker, ['ps', '-a', '--filter', `label=org.mythipi.experiment=${runSpec.containerLabel}`, '--format', '{{.ID}}']);
  let dockerSummary = null;
  if (dockerVersion.lifecycle.exit_code !== 0 || dockerContext.lifecycle.exit_code !== 0 || priorContainers.lifecycle.exit_code !== 0) {
    errors.push('Docker static availability failed');
  } else {
    const value = JSON.parse(dockerVersion.stdout.toString('utf8'));
    dockerSummary = {
      context: dockerContext.stdout.toString('utf8').trim(),
      client_version: value.Client?.Version || null,
      server_version: value.Server?.Version || null,
      server_os: value.Server?.Os || null,
      server_architecture: value.Server?.Arch || null,
      platform_name: value.Server?.Platform?.Name || null,
    };
    if (String(dockerSummary.server_os).toLowerCase() !== 'linux'
      || String(dockerSummary.server_architecture).toLowerCase() !== 'amd64') errors.push('Docker server platform is not linux/amd64');
    if (priorContainers.stdout.toString('utf8').trim()) errors.push(`preexisting ${runSpec.containerLabel} container found`);
  }
  const preexistingImage = await measuredCommand(docker, ['image', 'inspect', SWE_PROBE_IMAGE_TAG]);
  let storage = null;
  try { storage = await storageObservation(); }
  catch { errors.push('Docker backing-store attestation failed'); }
  const disk = storage?.volume || { block_size: null, total_bytes: null, available_bytes: null };
  if (disk.available_bytes < protocol.resource_contract.minimum_free_disk_before_bytes) errors.push('pre-pull free disk below frozen minimum');

  const record = sealSweProbeRecord({
    schema_version: 1,
    kind: 'swe-bench-zero-model-static-admission-v1',
    experiment_id: runSpec.experimentId,
    implementation_version: runSpec.implementationVersion,
    protocol_canonical_sha256: SWE_PROBE_PROTOCOL_HASH,
    successor_canonical_sha256: runSpec.bindingHash,
    implementation_commit: repositoryCommit,
    implementation_files: inventory,
    source_files: sourceFiles,
    selected_instance_id: SWE_PROBE_INSTANCE_ID,
    selected_image_tag: SWE_PROBE_IMAGE_TAG,
    dataset_license: {
      declared: false,
      disposition: 'owner_ratified_private_research_risk',
      redistribution_authorized: false,
      publication_authorized: false,
    },
    environment: {
      node: process.versions.node,
      python: environmentLock.python,
      pyarrow: environmentLock.pyarrow,
      git: environmentLock.git,
      host_platform: platform(),
      host_architecture: arch(),
      logical_cpus: cpus().length,
      total_memory_bytes: totalmem(),
      docker: dockerSummary,
    },
    docker_backing_store: storage,
    resource_observation: disk,
    image_present_before_resolution: preexistingImage.lifecycle.exit_code === 0,
    focused_test_lifecycle: focusedTests.lifecycle,
    errors,
    disposition: errors.length === 0 ? 'STATIC_ADMITTED' : 'STATIC_REJECTED',
    model_requests: 0,
    provider_requests: 0,
    docker_registry_requests: 0,
    image_pulls: 0,
    docker_runs: 0,
    static_admission_hash: '',
  }, 'static_admission_hash');
  await writeJsonNew(path.join(evidenceRoot, 'static-admission.json'), record);
  process.stdout.write(`${JSON.stringify({
    mode: 'static', disposition: record.disposition, errors: record.errors,
    static_admission_hash: record.static_admission_hash,
    model_requests: 0, provider_requests: 0, docker_registry_requests: 0, docker_runs: 0,
  }, null, 2)}\n`);
  if (record.disposition !== 'STATIC_ADMITTED') process.exitCode = 1;
}

async function loadStaticAdmission() {
  const value = await readJson(path.join(evidenceRoot, 'static-admission.json'));
  if (!validateSealedRecord(value, 'static_admission_hash') || value.disposition !== 'STATIC_ADMITTED') {
    throw new Error(`${runSpec.containerLabel} static admission is absent, invalid, or rejected`);
  }
  const errors = await verifyImplementationInventory(value.implementation_files);
  if (errors.length) throw new Error(errors.join('; '));
  return value;
}

async function registryResolution() {
  cleanCommittedWorktree();
  const staticAdmission = await loadStaticAdmission();
  const trackedRef = path.join(evidenceRoot, 'registry-resolution.json');
  if (await exists(trackedRef)) throw new Error(`${runSpec.containerLabel} registry resolution already retained`);
  const registryRoot = path.join(externalRoot, 'registry');
  await mkdir(registryRoot, { recursive: true });
  const result = await measuredCommand(docker, ['manifest', 'inspect', '--verbose', SWE_PROBE_IMAGE_TAG], 120000);
  await writeNew(path.join(registryRoot, 'manifest-verbose.stdout.json'), result.stdout);
  await writeNew(path.join(registryRoot, 'manifest-verbose.stderr.bin'), result.stderr);
  const errors = [];
  let descriptor = null;
  if (result.lifecycle.exit_code !== 0) errors.push('Docker registry manifest resolution failed');
  else {
    try { descriptor = parseDockerManifestVerbose(JSON.parse(result.stdout.toString('utf8'))); }
    catch { errors.push('Docker registry manifest response rejected'); }
  }
  const postResolveImage = await measuredCommand(docker, ['image', 'inspect', SWE_PROBE_IMAGE_TAG]);
  if (!staticAdmission.image_present_before_resolution && postResolveImage.lifecycle.exit_code === 0) errors.push('manifest resolution unexpectedly pulled image layers');
  const rawStdout = fileArtifact(result.stdout);
  const rawStderr = fileArtifact(result.stderr);
  const record = sealSweProbeRecord({
    schema_version: 1,
    kind: 'swe-bench-zero-model-registry-resolution-v1',
    experiment_id: runSpec.experimentId,
    implementation_version: runSpec.implementationVersion,
    protocol_canonical_sha256: SWE_PROBE_PROTOCOL_HASH,
    successor_canonical_sha256: runSpec.bindingHash,
    static_admission_hash: staticAdmission.static_admission_hash,
    selected_image_tag: SWE_PROBE_IMAGE_TAG,
    selected_descriptor: descriptor,
    immutable_image_ref: descriptor ? `${SWE_PROBE_IMAGE_TAG}@${descriptor.digest}` : null,
    raw_manifest_stdout: { ref: 'registry/manifest-verbose.stdout.json', ...rawStdout },
    raw_manifest_stderr: { ref: 'registry/manifest-verbose.stderr.bin', ...rawStderr },
    lifecycle: result.lifecycle,
    layers_pulled: false,
    errors,
    disposition: errors.length === 0 ? 'RESOLVED' : 'INFRA_EXCLUDED',
    model_requests: 0,
    provider_requests: 0,
    docker_registry_requests: 1,
    image_pulls: 0,
    docker_runs: 0,
    registry_resolution_hash: '',
  }, 'registry_resolution_hash');
  await writeJsonNew(trackedRef, record);
  process.stdout.write(`${JSON.stringify({
    mode: 'resolve', disposition: record.disposition,
    digest: descriptor?.digest || null, registry_resolution_hash: record.registry_resolution_hash,
    model_requests: 0, provider_requests: 0, image_pulls: 0, docker_runs: 0,
  }, null, 2)}\n`);
  if (record.disposition !== 'RESOLVED') process.exitCode = 1;
}

async function loadRegistryResolution() {
  const value = await readJson(path.join(evidenceRoot, 'registry-resolution.json'));
  if (!validateSealedRecord(value, 'registry_resolution_hash') || value.disposition !== 'RESOLVED') {
    throw new Error(`${runSpec.containerLabel} registry resolution is absent, invalid, or excluded`);
  }
  if (value.selected_image_tag !== SWE_PROBE_IMAGE_TAG
    || !value.immutable_image_ref?.endsWith(`@${value.selected_descriptor?.digest}`)) throw new Error('registry resolution binding drift');
  for (const artifact of [value.raw_manifest_stdout, value.raw_manifest_stderr]) {
    if (!artifact || typeof artifact.ref !== 'string' || artifact.ref.includes('..') || path.isAbsolute(artifact.ref)) {
      throw new Error('registry raw artifact binding invalid');
    }
    const bytes = await readFile(path.join(externalRoot, ...artifact.ref.split('/')));
    if (bytes.length !== artifact.bytes || sha256(bytes) !== artifact.sha256) {
      throw new Error(`registry raw artifact drift: ${artifact.ref}`);
    }
  }
  return value;
}

async function dockerExec(containerId, args, timeout = 30000) {
  return dockerOk(['exec', containerId, ...args], timeout);
}

async function saveCommandResult(refRoot, name, result) {
  await writeNew(path.join(refRoot, `${name}.stdout.bin`), result.stdout);
  await writeNew(path.join(refRoot, `${name}.stderr.bin`), result.stderr);
  await writeJsonNew(path.join(refRoot, `${name}.lifecycle.json`), result.lifecycle);
}

async function runStreamingDockerExec(containerId, args, timeout) {
  const started = new Date();
  const stdout = [];
  const stderr = [];
  const combined = [];
  const stats = [];
  let timedOut = false;
  let polling = false;
  const child = spawn(docker, ['exec', containerId, ...args], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', chunk => { const bytes = Buffer.from(chunk); stdout.push(bytes); combined.push(bytes); });
  child.stderr.on('data', chunk => { const bytes = Buffer.from(chunk); stderr.push(bytes); combined.push(bytes); });
  const poll = async () => {
    if (polling) return;
    polling = true;
    try {
      const sample = await measuredCommand(docker, ['stats', '--no-stream', '--format', '{{json .}}', containerId], 15000);
      if (sample.lifecycle.exit_code === 0) stats.push({ observed_at: new Date().toISOString(), raw: sample.stdout.toString('utf8').trim() });
    } finally { polling = false; }
  };
  await poll();
  const interval = setInterval(() => { void poll(); }, 5000);
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    void measuredCommand(docker, ['kill', containerId], 15000);
  }, timeout);
  const forceCloseHandle = setTimeout(() => child.kill(), timeout + 20000);
  const exit = await new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal })));
  clearInterval(interval);
  clearTimeout(timeoutHandle);
  clearTimeout(forceCloseHandle);
  const finished = new Date();
  return {
    stdout: Buffer.concat(stdout), stderr: Buffer.concat(stderr), combined: Buffer.concat(combined), stats,
    lifecycle: {
      started_at: started.toISOString(), finished_at: finished.toISOString(),
      elapsed_ms: finished.getTime() - started.getTime(), exit_code: Number.isInteger(exit.code) ? exit.code : 1,
      signal: exit.signal || null, timed_out: timedOut,
    },
  };
}

async function recursiveArtifacts(directory, excluded = new Set()) {
  const rows = [];
  async function visit(current, prefix = '') {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (excluded.has(relative)) continue;
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) await visit(absolute, relative);
      else if (entry.isFile()) rows.push({ ref: relative, ...fileArtifact(await readFile(absolute)) });
      else throw new Error(`external archive contains unsupported entry: ${relative}`);
    }
  }
  await visit(directory);
  return rows.sort((left, right) => left.ref.localeCompare(right.ref));
}

async function createPreCleanupManifest(attemptRoot, stage) {
  const files = await recursiveArtifacts(attemptRoot, new Set(['pre-cleanup-manifest.json', 'cleanup.json']));
  const manifest = sealSweProbeRecord({
    schema_version: 1,
    kind: 'swe-bench-zero-model-external-archive-manifest-v1',
    experiment_id: runSpec.experimentId,
    attempt_id: runSpec.attemptId,
    stage,
    files,
    raw_task_content_tracked: false,
    archive_manifest_hash: '',
  }, 'archive_manifest_hash');
  await writeJsonNew(path.join(attemptRoot, 'pre-cleanup-manifest.json'), manifest);
  return { manifest, bytes: await readFile(path.join(attemptRoot, 'pre-cleanup-manifest.json')) };
}

function sanitizeStageError(stage, error) {
  return { stage, class: error?.name || 'Error', detail: 'See immutable external attempt evidence.' };
}

async function finalizeTrackedEvidence({ staticAdmission, resolution, attemptRoot, stage, arms, disposition, failure, cleanup, archiveSeal }) {
  const observationBase = {
    schema_version: 1,
    kind: 'swe-bench-zero-model-calibration-observation-v1',
    experiment_id: runSpec.experimentId,
    implementation_version: runSpec.implementationVersion,
    protocol_canonical_sha256: SWE_PROBE_PROTOCOL_HASH,
    successor_canonical_sha256: runSpec.bindingHash,
    implementation_commit: staticAdmission.implementation_commit,
    static_admission_hash: staticAdmission.static_admission_hash,
    registry_resolution_hash: resolution.registry_resolution_hash,
    selected_instance_id: SWE_PROBE_INSTANCE_ID,
    immutable_image_ref: resolution.immutable_image_ref,
    stage,
    arms,
    reference_oracle_full_agreement: false,
    archive: {
      external_root: runSpec.externalRelative,
      attempt_id: runSpec.attemptId,
      pre_cleanup_manifest_hash: archiveSeal.manifest.archive_manifest_hash,
      pre_cleanup_manifest_sha256: sha256(archiveSeal.bytes),
      pre_cleanup_manifest_bytes: archiveSeal.bytes.length,
    },
    cleanup,
    failure,
    disposition,
    benchmark_score_claimed: false,
    model_requests: 0,
    provider_requests: 0,
    task_count: 1,
    observation_hash: '',
  };
  const reference = arms.find(row => row.arm === 'reference');
  const oracle = arms.find(row => row.arm === 'oracle_replay');
  observationBase.reference_oracle_full_agreement = Boolean(reference?.report?.resolved && oracle?.report?.resolved
    && canonical(reference.report) === canonical(oracle.report));
  const observation = sealSweProbeRecord(observationBase, 'observation_hash');

  let replay;
  if (disposition === 'VALID_ZERO_MODEL_PLUMBING') {
    replay = await independentlyReplaySweProbe({ archiveRoot: attemptRoot, observation });
    if (!replay.reference_oracle_full_agreement) throw new Error('independent replay rejected reference/oracle agreement');
  } else {
    const archive = await independentlyVerifySweProbeArchive({ archiveRoot: attemptRoot, observation });
    replay = sealSweProbeRecord({
      schema_version: 1,
      kind: 'swe-bench-zero-model-calibration-independent-replay-v1',
      experiment_id: runSpec.experimentId,
      status: 'not_run_incomplete_observation',
      disposition,
      archive,
      model_requests: 0,
      provider_requests: 0,
      replay_hash: '',
    }, 'replay_hash');
  }
  const archiveReference = sealSweProbeRecord({
    schema_version: 1,
    kind: 'swe-bench-zero-model-external-archive-reference-v1',
    external_root: runSpec.externalRelative,
    attempt_id: runSpec.attemptId,
    pre_cleanup_manifest_hash: archiveSeal.manifest.archive_manifest_hash,
    pre_cleanup_manifest_sha256: sha256(archiveSeal.bytes),
    pre_cleanup_manifest_bytes: archiveSeal.bytes.length,
    raw_task_content_tracked: false,
    archive_reference_hash: '',
  }, 'archive_reference_hash');
  await writeJsonNew(path.join(evidenceRoot, 'probe-observation.json'), observation);
  await writeJsonNew(path.join(evidenceRoot, 'independent-replay.json'), replay);
  await writeJsonNew(path.join(evidenceRoot, 'external-archive-reference.json'), archiveReference);

  const artifactRefs = [
    'static-admission.json', 'registry-resolution.json', 'pre-cleanup-projection.json', 'probe-observation.json',
    'independent-replay.json', 'external-archive-reference.json',
  ];
  const artifacts = [];
  for (const name of artifactRefs) {
    const bytes = await readFile(path.join(evidenceRoot, name));
    artifacts.push({ ref: `${runSpec.evidenceRelative}/${name}`, ...fileArtifact(bytes) });
  }
  const manifest = sealSweProbeRecord({
    schema_version: 1,
    kind: 'swe-bench-zero-model-calibration-manifest-v1',
    experiment_id: runSpec.experimentId,
    implementation_version: runSpec.implementationVersion,
    protocol_ref: SWE_PROBE_PROTOCOL_REF,
    protocol_canonical_sha256: SWE_PROBE_PROTOCOL_HASH,
    successor_ref: runSpec.bindingRef,
    successor_canonical_sha256: runSpec.bindingHash,
    implementation_commit: staticAdmission.implementation_commit,
    artifacts,
    disposition,
    benchmark_score_claimed: false,
    model_requests: 0,
    provider_requests: 0,
    task_count: 1,
    manifest_hash: '',
  }, 'manifest_hash');
  await writeJsonNew(path.join(evidenceRoot, 'manifest.json'), manifest);
  return { observation, replay, archiveReference, manifest };
}

async function executeProbe() {
  cleanCommittedWorktree();
  const staticAdmission = await loadStaticAdmission();
  const resolution = await loadRegistryResolution();
  if (resolution.static_admission_hash !== staticAdmission.static_admission_hash) {
    throw new Error('registry/static admission chain mismatch');
  }
  if (await exists(path.join(evidenceRoot, 'probe-observation.json'))) throw new Error(`${runSpec.containerLabel} probe observation already retained`);
  const attemptRoot = path.join(externalRoot, runSpec.attemptId);
  if (await exists(attemptRoot)) throw new Error(`${runSpec.containerLabel} external attempt already exists`);
  await mkdir(attemptRoot, { recursive: true });
  let stage = 'pre_pull';
  let imagePresentBeforePull = false;
  let imagePulledByProbe = false;
  const containers = [];
  const arms = [];
  let failure = null;
  let disposition = 'UNKNOWN';
  let diskBefore = null;
  const cleanup = {
    containers_removed: false,
    image_removed: false,
    image_was_preexisting: false,
    image_removal_required: false,
    global_prune: false,
    events: [],
    storage_after: null,
    disk_after: null,
    errors: [],
  };
  try {
    const backingBefore = await storageObservation();
    diskBefore = backingBefore.volume;
    await writeJsonNew(path.join(attemptRoot, 'storage-before.json'), backingBefore);
    await writeJsonNew(path.join(attemptRoot, 'disk-before.json'), diskBefore);
    if (diskBefore.available_bytes < protocol.resource_contract.minimum_free_disk_before_bytes) throw new Error('pre-pull disk gate failed');
    const preexisting = await measuredCommand(docker, ['image', 'inspect', resolution.immutable_image_ref]);
    imagePresentBeforePull = preexisting.lifecycle.exit_code === 0;

    stage = 'image_pull';
    const pull = await measuredCommand(docker, ['pull', '--platform', 'linux/amd64', resolution.immutable_image_ref], 1800000);
    await saveCommandResult(path.join(attemptRoot, 'image'), 'pull', pull);
    if (pull.lifecycle.exit_code !== 0) throw new Error('immutable image pull failed');
    imagePulledByProbe = !imagePresentBeforePull;
    const inspect = await dockerOk(['image', 'inspect', resolution.immutable_image_ref]);
    await saveCommandResult(path.join(attemptRoot, 'image'), 'inspect', inspect);
    const inspectValue = JSON.parse(inspect.stdout.toString('utf8'));
    const inspectErrors = verifyPulledImageInspect(inspectValue, resolution.selected_descriptor.digest);
    if (inspectErrors.length) throw new Error('pulled image inspection rejected');
    const backingAfterPull = await storageObservation();
    const diskAfterPull = backingAfterPull.volume;
    await writeJsonNew(path.join(attemptRoot, 'storage-after-pull.json'), backingAfterPull);
    await writeJsonNew(path.join(attemptRoot, 'disk-after-pull.json'), diskAfterPull);
    if (diskBefore.available_bytes - diskAfterPull.available_bytes > protocol.resource_contract.max_additional_disk_bytes
      || diskAfterPull.available_bytes < protocol.resource_contract.minimum_free_disk_after_bytes) throw new Error('post-pull disk ceiling failed');

    stage = 'candidate_materialization';
    const candidateDir = path.join(attemptRoot, 'candidates');
    for (const arm of SWE_PROBE_ARMS) {
      const extraction = await measuredCommand(python, [
        'scripts/extract-swe-bench-calibration.py', '--mode', 'candidates', '--arm', arm,
        '--parquet', parquetPath, '--out-dir', path.join(candidateDir, arm),
      ], 120000);
      await saveCommandResult(path.join(attemptRoot, 'extraction'), `candidate-${arm}`, extraction);
      if (extraction.lifecycle.exit_code !== 0) throw new Error(`candidate extraction failed: ${arm}`);
      const extractionSummary = JSON.parse(extraction.stdout.toString('utf8'));
      const expectedHash = arm === 'base' ? EMPTY_SHA256 : protocol.frozen_e1_056.patch_sha256;
      const expectedBytes = arm === 'base' ? 0 : protocol.frozen_e1_056.patch_bytes;
      if (extractionSummary.arm !== arm || extractionSummary.candidate_sha256 !== expectedHash
        || extractionSummary.candidate_bytes !== expectedBytes || extractionSummary.raw_content_printed !== false) {
        throw new Error(`candidate extraction identity mismatch: ${arm}`);
      }
    }

    stage = 'candidate_execution';
    let sharedHead = null;
    let sharedTree = null;
    for (const arm of SWE_PROBE_ARMS) {
      const armRoot = path.join(attemptRoot, 'arms', arm);
      const containerName = `${runSpec.containerLabel}-${arm.replaceAll('_', '-')}`;
      const create = await measuredCommand(docker, dockerCreateArgs({
        arm,
        containerName,
        immutableImage: resolution.immutable_image_ref,
        experimentId: runSpec.containerLabel,
      }));
      await saveCommandResult(armRoot, 'container-create', create);
      if (create.lifecycle.exit_code !== 0) throw new Error('Docker create failed');
      const containerId = create.stdout.toString('utf8').trim();
      if (!/^[a-f0-9]{64}$/.test(containerId)) throw new Error('Docker create returned invalid container ID');
      containers.push({ arm, id: containerId, removed: false });
      const start = await dockerOk(['start', containerId]);
      await saveCommandResult(armRoot, 'container-start-candidate', start);
      const inspectContainer = await dockerOk(['inspect', containerId]);
      await saveCommandResult(armRoot, 'container-inspect-candidate', inspectContainer);
      const inspectRow = JSON.parse(inspectContainer.stdout.toString('utf8'))[0];
      if (inspectRow?.HostConfig?.NetworkMode !== 'none'
        || Number(inspectRow?.HostConfig?.NanoCpus) !== 4_000_000_000
        || Number(inspectRow?.HostConfig?.Memory) !== 8_589_934_592
        || Number(inspectRow?.HostConfig?.PidsLimit) !== 4096) throw new Error('container authority or resource limit drift');
      await dockerExec(containerId, ['git', 'cat-file', '-e', `${successor.replacement_freshness_contract.dataset_base_commit}^{commit}`]);
      await dockerExec(containerId, ['git', 'merge-base', '--is-ancestor', successor.replacement_freshness_contract.dataset_base_commit, 'HEAD']);
      const head = (await dockerExec(containerId, ['git', 'rev-parse', 'HEAD'])).stdout.toString('utf8').trim();
      const tree = (await dockerExec(containerId, ['git', 'rev-parse', 'HEAD^{tree}'])).stdout.toString('utf8').trim();
      const initialDiff = await dockerExec(containerId, ['git', '-c', 'core.fileMode=false', 'diff', 'HEAD', '--']);
      const initialStatus = await dockerExec(containerId, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
      await writeNew(path.join(armRoot, 'initial-diff.bin'), initialDiff.stdout);
      await writeNew(path.join(armRoot, 'initial-status.bin'), initialStatus.stdout);
      if (initialDiff.stdout.length || initialStatus.stdout.length) throw new Error('image baseline tree is not clean');
      if (sharedHead !== null && (head !== sharedHead || tree !== sharedTree)) throw new Error('cross-arm image baseline drift');
      sharedHead ??= head;
      sharedTree ??= tree;

      const plan = candidatePlan(arm);
      const candidateSeal = await readJson(path.join(candidateDir, arm, 'candidate-seal.json'));
      validateCandidateSeal(candidateSeal, arm);
      const candidateHash = candidateSeal.candidate_sha256;
      const applyAttempts = [];
      if (plan.copy_candidate_patch) {
        const candidateFile = path.join(candidateDir, arm, 'candidate.patch');
        if (fileArtifact(await readFile(candidateFile)).sha256 !== protocol.frozen_e1_056.patch_sha256) throw new Error('candidate file drift');
        const containerCandidate = `/tmp/${runSpec.containerLabel}-candidate.patch`;
        const copy = await dockerOk(['cp', candidateFile, `${containerId}:${containerCandidate}`]);
        await saveCommandResult(armRoot, 'candidate-copy', copy);
        const inContainerHash = (await dockerExec(containerId, ['sha256sum', containerCandidate])).stdout.toString('utf8').trim().split(/\s+/)[0];
        if (inContainerHash !== candidateHash) throw new Error('candidate copy hash mismatch');
        const applyCommands = [
          ['git', 'apply', '--verbose', containerCandidate],
          ['git', 'apply', '--verbose', '--reject', containerCandidate],
          ['patch', '--batch', '--fuzz=5', '-p1', '-i', containerCandidate],
        ];
        let applied = false;
        for (let index = 0; index < applyCommands.length && !applied; index += 1) {
          const result = await measuredCommand(docker, ['exec', containerId, ...applyCommands[index]], 120000);
          await saveCommandResult(armRoot, `candidate-apply-${index + 1}`, result);
          applyAttempts.push({ ordinal: index + 1, exit_code: result.lifecycle.exit_code });
          applied = result.lifecycle.exit_code === 0;
        }
        if (!applied) throw new Error('candidate patch did not apply');
      } else if (await exists(path.join(candidateDir, arm, 'candidate.patch'))) {
        throw new Error('base candidate patch file exists');
      }
      const candidateDiff = await dockerExec(containerId, ['git', '-c', 'core.fileMode=false', 'diff']);
      const candidateStatus = await dockerExec(containerId, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
      await writeNew(path.join(armRoot, 'candidate-diff.bin'), candidateDiff.stdout);
      await writeNew(path.join(armRoot, 'candidate-status.bin'), candidateStatus.stdout);
      const completion = {
        arm,
        container_id: containerId,
        image_head: head,
        image_tree: tree,
        candidate_sha256: candidateHash,
        candidate_diff_sha256: sha256(candidateDiff.stdout),
        candidate_status_sha256: sha256(candidateStatus.stdout),
        base_no_patch_operation: arm === 'base',
        apply_attempts: applyAttempts,
        completed_at: new Date().toISOString(),
      };
      await writeJsonNew(path.join(armRoot, 'candidate-completion.json'), completion);
      const stop = await dockerOk(['stop', '--time', '5', containerId], 15000);
      await saveCommandResult(armRoot, 'container-stop-candidate', stop);
    }
    const completionSeal = {
      schema_version: 1,
      kind: 'swe-bench-candidate-completion-seal-v1',
      instance_id: SWE_PROBE_INSTANCE_ID,
      all_candidates_completed: true,
      image_head: sharedHead,
      image_tree: sharedTree,
      arms: [],
    };
    for (const arm of SWE_PROBE_ARMS) {
      const completion = await readJson(path.join(attemptRoot, 'arms', arm, 'candidate-completion.json'));
      completionSeal.arms.push({
        arm,
        candidate_sha256: completion.candidate_sha256,
        candidate_diff_sha256: completion.candidate_diff_sha256,
        candidate_status_sha256: completion.candidate_status_sha256,
      });
    }
    await writeJsonNew(path.join(attemptRoot, 'candidate-completion-seal.json'), completionSeal);

    stage = 'verifier_materialization';
    const protectedRoot = path.join(attemptRoot, 'protected');
    const verifierExtraction = await measuredCommand(python, [
      'scripts/extract-swe-bench-calibration.py', '--mode', 'verifier',
      '--parquet', parquetPath, '--out-dir', protectedRoot,
      '--candidate-completion-seal', path.join(attemptRoot, 'candidate-completion-seal.json'),
    ], 120000);
    await saveCommandResult(path.join(attemptRoot, 'extraction'), 'verifier', verifierExtraction);
    if (verifierExtraction.lifecycle.exit_code !== 0) throw new Error('verifier extraction failed');
    const testPatch = await readFile(path.join(protectedRoot, 'test.patch'), 'utf8');
    const grading = await readJson(path.join(protectedRoot, 'grading.json'));
    const testFiles = deriveTestFiles(testPatch);
    const directives = deriveDjangoDirectives(testPatch);
    const evalScript = Buffer.from(buildDjangoEvalScript({
      testPatch,
      baseCommit: successor.replacement_freshness_contract.dataset_base_commit,
      testFiles,
      directives,
    }), 'utf8');
    await writeNew(path.join(protectedRoot, 'eval.sh'), evalScript);

    stage = 'verifier_execution';
    for (const arm of SWE_PROBE_ARMS) {
      const armRoot = path.join(attemptRoot, 'arms', arm);
      const container = containers.find(row => row.arm === arm);
      const start = await dockerOk(['start', container.id]);
      await saveCommandResult(armRoot, 'container-start-verifier', start);
      const copy = await dockerOk(['cp', path.join(protectedRoot, 'eval.sh'), `${container.id}:/eval.sh`]);
      await saveCommandResult(armRoot, 'verifier-copy', copy);
      const copiedHash = (await dockerExec(container.id, ['sha256sum', '/eval.sh'])).stdout.toString('utf8').trim().split(/\s+/)[0];
      if (copiedHash !== sha256(evalScript)) throw new Error('verifier copy hash mismatch');
      const execution = await runStreamingDockerExec(
        container.id,
        ['/bin/bash', '-lc', '/bin/bash /eval.sh 2>&1'],
        protocol.resource_contract.per_arm_timeout_seconds * 1000,
      );
      await writeNew(path.join(armRoot, 'verifier.stdout.bin'), execution.stdout);
      await writeNew(path.join(armRoot, 'verifier.stderr.bin'), execution.stderr);
      await writeNew(path.join(armRoot, 'combined-output.log'), execution.combined);
      await writeJsonNew(path.join(armRoot, 'verifier-lifecycle.json'), execution.lifecycle);
      await writeJsonNew(path.join(armRoot, 'resource-samples.json'), {
        samples: execution.stats,
        peak_memory_bytes: null,
        peak_memory_disposition: 'unknown_cli_human_units',
      });
      if (execution.lifecycle.timed_out || execution.lifecycle.exit_code !== 0) throw new Error('verifier execution failed or timed out');
      const report = gradeDjangoOutput(execution.combined.toString('utf8'), grading);
      const postDiff = await dockerExec(container.id, ['git', '-c', 'core.fileMode=false', 'diff']);
      const postStatus = await dockerExec(container.id, ['git', 'status', '--porcelain=v1', '--untracked-files=all']);
      await writeNew(path.join(armRoot, 'post-verifier-diff.bin'), postDiff.stdout);
      await writeNew(path.join(armRoot, 'post-verifier-status.bin'), postStatus.stdout);
      const completion = await readJson(path.join(armRoot, 'candidate-completion.json'));
      if (sha256(postDiff.stdout) !== completion.candidate_diff_sha256
        || sha256(postStatus.stdout) !== completion.candidate_status_sha256) {
        throw new Error('verifier changed candidate state');
      }
      const finalInspect = await dockerOk(['inspect', container.id]);
      await saveCommandResult(armRoot, 'container-inspect-final', finalInspect);
      const stop = await dockerOk(['stop', '--time', '5', container.id], 15000);
      await saveCommandResult(armRoot, 'container-stop-verifier', stop);
      arms.push({
        arm,
        candidate_sha256: completion.candidate_sha256,
        candidate_diff_sha256: completion.candidate_diff_sha256,
        candidate_status_sha256: completion.candidate_status_sha256,
        image_head: completion.image_head,
        image_tree: completion.image_tree,
        report,
        combined_output_ref: `arms/${arm}/combined-output.log`,
        verifier_lifecycle: execution.lifecycle,
        complete_cost: {
          status: 'partial_local_resources',
          provider_model_usd: null,
          docker_cpu: 'limited_to_4_cpus_usage_unknown',
          peak_memory_bytes: null,
          disk_delta_bytes: null,
          latency_ms: execution.lifecycle.elapsed_ms,
          human_attention_usd: null,
          complete_total_usd: null,
        },
      });
    }
    const reference = arms.find(row => row.arm === 'reference');
    const oracle = arms.find(row => row.arm === 'oracle_replay');
    if (!reference.report.resolved || !oracle.report.resolved || canonical(reference.report) !== canonical(oracle.report)) {
      throw new Error('reference/oracle FULL agreement failed');
    }
    disposition = 'VALID_ZERO_MODEL_PLUMBING';
    stage = 'archive_pre_cleanup';
  } catch (error) {
    failure = sanitizeStageError(stage, error);
    disposition = ['candidate_execution', 'verifier_materialization', 'verifier_execution'].includes(stage)
      ? 'PROTOCOL_FAILURE' : 'INFRA_EXCLUDED';
    await writeJsonNew(path.join(attemptRoot, 'failure.json'), failure);
  } finally {
    let archiveSeal = null;
    try {
      const backingBeforeCleanup = await storageObservation();
      const diskBeforeCleanup = backingBeforeCleanup.volume;
      await writeJsonNew(path.join(attemptRoot, 'storage-before-cleanup.json'), backingBeforeCleanup);
      await writeJsonNew(path.join(attemptRoot, 'disk-before-cleanup.json'), diskBeforeCleanup);
      if (diskBefore && diskBefore.available_bytes - diskBeforeCleanup.available_bytes
        > protocol.resource_contract.max_additional_disk_bytes) {
        disposition = 'INFRA_EXCLUDED';
        failure ??= sanitizeStageError('resource_ceiling', new Error('additional disk ceiling exceeded'));
        if (!await exists(path.join(attemptRoot, 'failure.json'))) {
          await writeJsonNew(path.join(attemptRoot, 'failure.json'), failure);
        }
      }
      archiveSeal = await createPreCleanupManifest(attemptRoot, stage);
      const preCleanupProjection = sealSweProbeRecord({
        schema_version: 1,
        kind: 'swe-bench-zero-model-pre-cleanup-projection-v1',
        experiment_id: runSpec.experimentId,
        stage,
        disposition,
        failure,
        archive_manifest_hash: archiveSeal.manifest.archive_manifest_hash,
        archive_manifest_sha256: sha256(archiveSeal.bytes),
        model_requests: 0,
        provider_requests: 0,
        pre_cleanup_projection_hash: '',
      }, 'pre_cleanup_projection_hash');
      await writeJsonNew(path.join(evidenceRoot, 'pre-cleanup-projection.json'), preCleanupProjection);
    } catch (error) {
      disposition = 'INFRA_EXCLUDED';
      failure ??= sanitizeStageError('archive_pre_cleanup', error);
    }

    for (const container of containers) {
      if (container.removed) continue;
      const result = await measuredCommand(docker, ['rm', '-f', container.id], 15000);
      if (result.lifecycle.exit_code === 0) container.removed = true;
      else cleanup.errors.push(`container_cleanup_${container.arm}`);
      cleanup.events.push({
        operation: 'container_remove', arm: container.arm,
        stdout: fileArtifact(result.stdout), stderr: fileArtifact(result.stderr),
        lifecycle: result.lifecycle,
      });
    }
    cleanup.containers_removed = containers.every(row => row.removed);

    cleanup.image_was_preexisting = imagePresentBeforePull;
    cleanup.image_removal_required = imagePulledByProbe;
    if (imagePulledByProbe) {
      const imageCleanup = await measuredCommand(docker, ['image', 'rm', resolution.immutable_image_ref], 120000);
      cleanup.events.push({
        operation: 'image_remove', stdout: fileArtifact(imageCleanup.stdout),
        stderr: fileArtifact(imageCleanup.stderr), lifecycle: imageCleanup.lifecycle,
      });
      cleanup.image_removed = imageCleanup.lifecycle.exit_code === 0;
      if (!cleanup.image_removed) cleanup.errors.push('image_cleanup');
    }
    const backingAfterCleanup = await storageObservation();
    cleanup.storage_after = backingAfterCleanup;
    cleanup.disk_after = backingAfterCleanup.volume;
    if (cleanup.disk_after.available_bytes < protocol.resource_contract.minimum_free_disk_after_bytes) {
      cleanup.errors.push('post_cleanup_disk_floor');
    }
    await writeJsonNew(path.join(attemptRoot, 'cleanup.json'), cleanup);
    if (!cleanup.containers_removed || cleanup.errors.length) disposition = 'INFRA_EXCLUDED';
    if (!archiveSeal) throw new Error(`${runSpec.containerLabel} archive could not be sealed before cleanup`);
    const result = await finalizeTrackedEvidence({
      staticAdmission, resolution, attemptRoot, stage, arms, disposition, failure, cleanup, archiveSeal,
    });
    process.stdout.write(`${JSON.stringify({
      mode: 'run', disposition: result.manifest.disposition,
      manifest_hash: result.manifest.manifest_hash,
      reference_oracle_full_agreement: result.observation.reference_oracle_full_agreement,
      model_requests: 0, provider_requests: 0, task_count: 1,
    }, null, 2)}\n`);
    if (result.manifest.disposition !== 'VALID_ZERO_MODEL_PLUMBING') process.exitCode = 1;
  }
}

async function verifyRetainedProbe() {
  const staticAdmission = await readJson(path.join(evidenceRoot, 'static-admission.json'));
  const resolution = await readJson(path.join(evidenceRoot, 'registry-resolution.json'));
  const observation = await readJson(path.join(evidenceRoot, 'probe-observation.json'));
  const preCleanupProjection = await readJson(path.join(evidenceRoot, 'pre-cleanup-projection.json'));
  const retainedReplay = await readJson(path.join(evidenceRoot, 'independent-replay.json'));
  const archiveReference = await readJson(path.join(evidenceRoot, 'external-archive-reference.json'));
  const manifest = await readJson(path.join(evidenceRoot, 'manifest.json'));
  const errors = [];
  for (const [value, field] of [
    [staticAdmission, 'static_admission_hash'], [resolution, 'registry_resolution_hash'],
    [preCleanupProjection, 'pre_cleanup_projection_hash'],
    [observation, 'observation_hash'], [retainedReplay, 'replay_hash'],
    [archiveReference, 'archive_reference_hash'], [manifest, 'manifest_hash'],
  ]) if (!validateSealedRecord(value, field)) errors.push(`${field} mismatch`);
  for (const artifact of manifest.artifacts || []) {
    const bytes = await readFile(path.resolve(root, artifact.ref));
    if (bytes.length !== artifact.bytes || sha256(bytes) !== artifact.sha256) errors.push(`tracked artifact drift: ${artifact.ref}`);
  }
  const expectedArtifactRefs = [
    'static-admission.json', 'registry-resolution.json', 'pre-cleanup-projection.json',
    'probe-observation.json', 'independent-replay.json', 'external-archive-reference.json',
  ].map(name => `${runSpec.evidenceRelative}/${name}`).sort();
  if (canonical((manifest.artifacts || []).map(row => row.ref).sort()) !== canonical(expectedArtifactRefs)) {
    errors.push('tracked artifact set drift');
  }
  if (resolution.static_admission_hash !== staticAdmission.static_admission_hash
    || preCleanupProjection.archive_manifest_hash !== observation.archive.pre_cleanup_manifest_hash
    || preCleanupProjection.archive_manifest_sha256 !== observation.archive.pre_cleanup_manifest_sha256) {
    errors.push('tracked execution chain mismatch');
  }
  const archiveRoot = path.join(externalRoot, runSpec.attemptId);
  await independentlyVerifySweProbeArchive({ archiveRoot, observation });
  if (observation.disposition === 'VALID_ZERO_MODEL_PLUMBING') {
    const replay = await independentlyReplaySweProbe({
      archiveRoot, observation,
    });
    if (canonical(replay) !== canonical(retainedReplay)) errors.push('independent replay drift');
  }
  if (errors.length) throw new Error(`retained ${runSpec.containerLabel} verification failed: ${errors.join('; ')}`);
  process.stdout.write(`${JSON.stringify({
    mode: 'verify', status: `verified_retained_${runSpec.containerLabel.replace('-', '_')}`, disposition: manifest.disposition,
    manifest_hash: manifest.manifest_hash, model_requests: 0, provider_requests: 0,
  }, null, 2)}\n`);
}

if (mode === 'static') await staticAdmission();
else if (mode === 'resolve') await registryResolution();
else if (mode === 'run') await executeProbe();
else await verifyRetainedProbe();
