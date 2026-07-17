import { spawnSync } from 'node:child_process';
import { cpus, freemem, platform, arch, totalmem } from 'node:os';
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import {
  SWE_CENSUS_BASELINE_COMMIT,
  SWE_CENSUS_PROTOCOL_BYTES,
  SWE_CENSUS_PROTOCOL_FILE_SHA256,
  SWE_CENSUS_PROTOCOL_HASH,
  SWE_CENSUS_PROTOCOL_REF,
  SWE_DATASET_REVISION,
  SWE_HARNESS_COMMIT,
  buildDatasetTaskIndex,
  buildSweCensusManifest,
  datasetCardLicense,
  deriveOfficialImageTag,
  parseGitTree,
  parseLfsPointer,
  scanHarnessMechanics,
  sealRecord,
  validateDatasetProjection,
  validateSweCensusProtocol,
} from '../lib/swe-bench-census.mjs';
import { canonical, sha256 } from '../lib/canonical.mjs';

const args = process.argv.slice(2);
if (args.length !== 1 || !['--fetch', '--verify'].includes(args[0])) {
  throw new Error(`E1-056 accepts exactly --fetch or --verify before side effects; received: ${args.join(' ') || '<none>'}`);
}
const mode = args[0].slice(2);
const root = process.cwd();
const outputRoot = path.resolve(root, 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1');

function execute(file, arguments_, options = {}) {
  const result = spawnSync(file, arguments_, {
    cwd: options.cwd || root,
    encoding: options.encoding === null ? null : 'utf8',
    env: options.env || process.env,
    maxBuffer: options.maxBuffer || 128 * 1024 * 1024,
    timeout: options.timeout || 180_000,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString('utf8') : result.stderr;
    throw new Error(`${file} ${arguments_[0] || ''} failed (${result.status ?? result.error?.code}): ${(stderr || '').trim().slice(-2000)}`);
  }
  return result.stdout;
}

function git(arguments_, options = {}) {
  return execute('git', arguments_, options);
}

function gitText(repository, arguments_) {
  return git(arguments_, { cwd: repository }).toString('utf8').trim();
}

function gitBytes(repository, arguments_) {
  return git(arguments_, { cwd: repository, encoding: null });
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

function sourceRow(ref, bytes) {
  return { ref, sha256: sha256(bytes), bytes: bytes.length };
}

function safeText(bytes, label) {
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) throw new Error(`${label} is not canonical UTF-8 text`);
  return text;
}

async function ensureRepository(repository, remote) {
  await mkdir(repository, { recursive: true });
  if (!await exists(path.join(repository, '.git'))) {
    git(['init', '--quiet'], { cwd: repository });
    git(['config', 'core.autocrlf', 'false'], { cwd: repository });
    git(['config', 'submodule.recurse', 'false'], { cwd: repository });
    git(['remote', 'add', 'origin', remote], { cwd: repository });
  }
  if (gitText(repository, ['remote', 'get-url', 'origin']) !== remote) {
    throw new Error(`external cache remote drift: ${repository}`);
  }
}

function fetchHarness(repository, binding) {
  git(['fetch', '--depth=1', '--no-tags', '--no-recurse-submodules', 'origin', binding.peeled_commit], {
    cwd: repository,
    timeout: 300_000,
  });
  git(['fetch', '--depth=1', '--no-recurse-submodules', 'origin',
    `refs/tags/${binding.tag}:refs/tags/${binding.tag}`], { cwd: repository, timeout: 300_000 });
}

function fetchDataset(repository, binding) {
  const env = { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' };
  git(['fetch', '--depth=1', '--no-tags', '--no-recurse-submodules', 'origin', binding.revision], {
    cwd: repository,
    env,
    timeout: 300_000,
  });
}

function verifyHarness(repository, binding) {
  const fetched = gitText(repository, ['rev-parse', 'FETCH_HEAD^{commit}']);
  const tagCommit = gitText(repository, ['rev-parse', `refs/tags/${binding.tag}^{commit}`]);
  if (fetched !== binding.peeled_commit || tagCommit !== binding.peeled_commit) {
    throw new Error(`harness identity mismatch: fetched=${fetched} tag=${tagCommit}`);
  }
  return { fetched_commit: fetched, tag_peeled_commit: tagCommit };
}

function verifyDataset(repository, binding) {
  const fetched = gitText(repository, ['rev-parse', 'FETCH_HEAD^{commit}']);
  if (fetched !== binding.revision) throw new Error(`dataset identity mismatch: ${fetched}`);
  return { fetched_commit: fetched };
}

function readBlob(repository, commit, blobPath) {
  return gitBytes(repository, ['show', `${commit}:${blobPath}`]);
}

async function materializeDatasetObject(repository, binding, tree) {
  const parquetPaths = tree
    .filter(row => row.type === 'blob' && /^data\/.*\.parquet$/i.test(row.path))
    .map(row => row.path);
  if (parquetPaths.length !== 1) {
    throw new Error(`expected exactly one data Parquet blob; found ${parquetPaths.length}`);
  }
  const parquetPath = parquetPaths[0];
  const pointerBytes = readBlob(repository, binding.revision, parquetPath);
  const pointer = parseLfsPointer(pointerBytes);
  if (mode === 'fetch') {
    git(['lfs', 'fetch', `--include=${parquetPath}`, '--exclude=', 'origin', binding.revision], {
      cwd: repository,
      env: { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' },
      timeout: 600_000,
    });
  }
  const objectPath = path.join(repository, '.git', 'lfs', 'objects',
    pointer.oid_sha256.slice(0, 2), pointer.oid_sha256.slice(2, 4), pointer.oid_sha256);
  const objectBytes = await readFile(objectPath);
  if (objectBytes.length !== pointer.size || sha256(objectBytes) !== pointer.oid_sha256) {
    throw new Error('materialized Parquet object does not match pinned Git LFS pointer');
  }
  return { objectBytes, objectPath, parquetPath, pointer, pointerBytes };
}

function parserProjection(objectPath) {
  const output = execute('python', ['scripts/read-swe-bench-parquet.py', objectPath], {
    maxBuffer: 128 * 1024 * 1024,
    timeout: 180_000,
  });
  let projection;
  try {
    projection = JSON.parse(output);
  } catch {
    throw new Error('solution-free Parquet parser returned non-JSON output');
  }
  return validateDatasetProjection(projection);
}

function mechanicSourceFiles(repository, commit, tree) {
  const paths = tree.filter(row => row.type === 'blob' && (
    /^(LICENSE|LICENSE\.md|README\.md|pyproject\.toml)$/i.test(row.path)
      || /^swebench\/harness\/.*\.(py|md)$/i.test(row.path)
      || /^docs\/.*\.md$/i.test(row.path)
  )).map(row => row.path).sort();
  if (paths.length === 0) throw new Error('no harness mechanic source files found');
  let totalBytes = 0;
  return paths.map(blobPath => {
    const bytes = readBlob(repository, commit, blobPath);
    totalBytes += bytes.length;
    if (bytes.length > 2 * 1024 * 1024 || totalBytes > 24 * 1024 * 1024) {
      throw new Error('harness source census byte ceiling exceeded');
    }
    const text = safeText(bytes, blobPath);
    return { path: blobPath, bytes: bytes.length, sha256: sha256(bytes), text };
  });
}

function stripSourceText(files) {
  return files.map(({ text: _text, ...metadata }) => metadata);
}

function packageVersion(files) {
  const pyproject = files.find(file => file.path.toLowerCase() === 'pyproject.toml')?.text || '';
  return /^version\s*=\s*["']([^"']+)["']\s*$/m.exec(pyproject)?.[1] || null;
}

function licenseEvidence(files) {
  const license = files.find(file => /^license(?:\.md)?$/i.test(file.path));
  if (!license) return { status: 'unknown', spdx: null, ref: null, sha256: null, bytes: null };
  const mit = license.text.includes('MIT License')
    && license.text.includes('Permission is hereby granted, free of charge');
  return {
    status: mit ? 'verified' : 'unknown',
    spdx: mit ? 'MIT' : null,
    ref: license.path,
    sha256: license.sha256,
    bytes: license.bytes,
  };
}

function sourceCensus({ binding, identity, treeBytes, tree, files, selectedInstanceId }) {
  const mechanics = scanHarnessMechanics(files);
  const license = licenseEvidence(files);
  const imageTag = deriveOfficialImageTag(selectedInstanceId, files, 'x86_64');
  const requiredMechanics = [
    'image_naming', 'prediction_patch', 'repository_reset', 'protected_verifier',
    'reward_grading', 'execution_controls', 'cleanup', 'architecture',
  ];
  const gaps = [];
  if (license.status !== 'verified') gaps.push('harness_license');
  if (!imageTag) gaps.push('selected_image_tag_derivation');
  for (const id of requiredMechanics) if (mechanics[id].status !== 'located') gaps.push(id);
  return sealRecord({
    schema_version: 1,
    kind: 'swe-bench-harness-source-census-v1',
    remote: binding.remote,
    tag: binding.tag,
    commit: identity.fetched_commit,
    tag_peeled_commit: identity.tag_peeled_commit,
    tree_oid: gitText(path.resolve(root, binding._cache_path), ['rev-parse', `${binding.peeled_commit}^{tree}`]),
    tree_listing_sha256: sha256(treeBytes),
    tree_entry_count: tree.length,
    symlink_count: tree.filter(row => row.mode === '120000').length,
    submodule_count: tree.filter(row => row.mode === '160000' || row.type === 'commit').length,
    package_version: packageVersion(files),
    license,
    mechanic_files: stripSourceText(files),
    mechanics,
    selected_image: {
      instance_id: selectedInstanceId,
      architecture: 'x86_64',
      tag: imageTag,
      manifest_digest: null,
      digest_status: 'unknown_requires_separate_registry_gate',
    },
    static_gaps: gaps,
    disposition: gaps.length === 0 ? 'VERIFIED_CENSUS' : 'UNKNOWN',
    source_census_hash: '',
  }, 'source_census_hash');
}

function datasetCensus({ binding, identity, treeBytes, tree, datasetReadme, parquet, projection }) {
  const nullCounts = {};
  for (const field of ['created_at', 'environment_setup_commit', 'version']) {
    nullCounts[field] = projection.rows.filter(row => row.identity[field] === null).length;
  }
  const contentTotals = {};
  for (const field of ['problem_statement', 'hints_text', 'patch', 'test_patch']) {
    contentTotals[field] = projection.rows.reduce((sum, row) => sum + row.content[field].bytes, 0);
  }
  return sealRecord({
    schema_version: 1,
    kind: 'swe-bench-verified-dataset-census-v1',
    remote: binding.remote,
    revision: identity.fetched_commit,
    config: binding.config,
    split: binding.split,
    row_count: projection.parquet.row_count,
    unique_instance_ids: new Set(projection.rows.map(row => row.identity.instance_id)).size,
    tree_oid: gitText(path.resolve(root, binding._cache_path), ['rev-parse', `${binding.revision}^{tree}`]),
    tree_listing_sha256: sha256(treeBytes),
    tree_entry_count: tree.length,
    dataset_card_license: datasetCardLicense(datasetReadme),
    dataset_card_sha256: sha256(Buffer.from(datasetReadme)),
    parquet: {
      ref: parquet.parquetPath,
      pointer_sha256: sha256(parquet.pointerBytes),
      lfs_oid_sha256: parquet.pointer.oid_sha256,
      bytes: parquet.pointer.size,
      row_groups: projection.parquet.row_group_count,
      columns: projection.parquet.columns,
    },
    optional_identity_null_counts: nullCounts,
    content_bytes_hashed_not_retained: contentTotals,
    raw_task_content_retained: false,
    frame_disposition: 'verified_complete_500_row_frame',
    dataset_census_hash: '',
  }, 'dataset_census_hash');
}

async function resourceCensus(cacheRoot, sourceCensusRecord) {
  const fileSystem = await statfs(cacheRoot, { bigint: true });
  const available = Number(fileSystem.bavail * fileSystem.bsize);
  const total = Number(fileSystem.blocks * fileSystem.bsize);
  return sealRecord({
    schema_version: 1,
    kind: 'swe-bench-static-resource-census-v1',
    host: {
      platform: platform(),
      architecture: arch(),
      logical_cpus: cpus().length,
      total_memory_bytes: totalmem(),
      free_memory_bytes_observed: freemem(),
      cache_volume_total_bytes: total,
      cache_volume_available_bytes_observed: available,
    },
    official_source_guidance: {
      status: sourceCensusRecord.mechanics.resource_guidance.status === 'located' ? 'located' : 'unknown',
      evidence: sourceCensusRecord.mechanics.resource_guidance.token_evidence,
      numeric_minimums: null,
      rule: 'E1-056 does not infer numeric requirements from token presence.',
    },
    proposed_probe_ceiling: {
      max_workers: 1,
      parallel_containers: 1,
      architecture: 'linux/amd64',
      cpu_count: 4,
      memory_bytes: 8 * 1024 ** 3,
      pids: 4096,
      per_arm_timeout_seconds: 1800,
      additional_disk_bytes: 20 * 1024 ** 3,
      minimum_free_disk_after_bytes: 30 * 1024 ** 3,
    },
    execution_only_unknowns: [
      'container_manifest_digest', 'compressed_image_bytes', 'extracted_image_bytes',
      'peak_memory_bytes', 'verifier_duration_seconds', 'docker_compatibility',
    ],
    docker_cli_invoked: false,
    docker_daemon_invoked: false,
    resource_census_hash: '',
  }, 'resource_census_hash');
}

function buildProbePlan({ selection, sourceCensusRecord, resourceCensusRecord }) {
  const image = sourceCensusRecord.selected_image;
  const status = sourceCensusRecord.disposition === 'VERIFIED_CENSUS' && image.tag
    ? 'PROPOSED_NOT_AUTHORIZED'
    : 'BLOCKED_UNKNOWN';
  return sealRecord({
    schema_version: 1,
    kind: 'swe-bench-calibration-probe-plan-v1',
    proposed_experiment_id: 'e1-057-swe-bench-calibration-probe',
    status,
    purpose: 'zero_model_adapter_plumbing_only',
    selected_instance_id: selection.selected_instance_id,
    selected_repo: selection.selected_repo,
    selected_base_commit: selection.selected_base_commit,
    image: {
      tag: image.tag,
      digest: null,
      first_step: 'Resolve the linux/amd64 registry manifest digest without pulling layers; stop if the mutable tag or architecture is ambiguous.',
      pull_rule: 'Only a later explicitly approved runner may pull by the resolved immutable digest.',
    },
    resources: resourceCensusRecord.proposed_probe_ceiling,
    arm_order: ['base', 'reference', 'oracle_replay'],
    commands: {
      prediction_materialization: {
        base: 'Create one local JSON prediction with the selected instance_id and an empty model_patch.',
        reference: 'Create one local JSON prediction with the selected instance_id and the hash-verified dataset patch.',
        oracle_replay: 'Independently rematerialize the same hash-verified dataset patch into a distinct prediction file.',
      },
      evaluation_template: 'python -m swebench.harness.run_evaluation --dataset_name <pinned-local-dataset> --split test --instance_ids <selected-instance> --predictions_path <arm-json> --max_workers 1 --run_id <unique-arm-id> --timeout 1800',
      execution_rule: 'Use a fresh reset for each arm and run serially. The exact CLI must be checked against the pinned source before execution; donor code is not imported by E1-056.',
    },
    verifier: {
      protected_test_patch: 'Injected only inside the evaluation phase after candidate materialization.',
      expected_calibration_shape: 'base is not assumed to fail; reference and oracle_replay are expected to agree, and any disagreement stops as infrastructure/protocol failure.',
      reward: 'Binary resolved disposition from the official report, independently projected into the Phoenix neutral adapter.',
    },
    cleanup: {
      rule: 'Archive reports/logs and hash the run bundle before deleting only containers and selected-instance images created by the probe.',
      no_global_prune: true,
      preserve_failures: true,
    },
    archive_and_replay: {
      bind: [
        'source and dataset revisions', 'selected task and rank', 'image tag and digest', 'prediction hash',
        'fresh-reset witness', 'verifier report', 'reward', 'resource events', 'cleanup', 'protocol hash',
      ],
      independent_replay: 'A separate Phoenix path re-hashes inputs and reconstructs reward from the archived official report.',
      complete_cost: 'Docker disk, CPU, memory, latency, verification, cleanup, and human attention remain raw components; missing values are unknown.',
    },
    hostile_tests: [
      'mutable tag or wrong manifest architecture',
      'task ID, base commit, patch, or test-patch drift',
      'protected test exposure before candidate completion',
      'dirty reset or cross-arm state',
      'max_workers above one or overlapping containers',
      'timeout, memory, disk, PID, or cleanup ceiling breach',
      'reference/oracle disagreement',
      'reward/replay disagreement',
      'archive or complete-cost omission',
    ],
    model_requests: 0,
    benchmark_score_authorized: false,
    probe_plan_hash: '',
  }, 'probe_plan_hash');
}

function ownerRequest({ plan, selection, sourceCensusRecord, datasetCensusRecord, manifestHash = '<generated-at-retention>' }) {
  // A self-hashing manifest cannot embed its own hash without a circular fixed point.
  manifestHash = 'see sibling manifest.json';
  const imageTag = plan.image.tag || 'UNKNOWN';
  if (plan.status !== 'PROPOSED_NOT_AUTHORIZED') {
    return `# E1-057 Owner Judgment: SWE-bench Source Census Gaps\n\nStatus: BLOCKED; NO EXECUTION REQUESTED.\n\nE1-056 verified the pinned dataset frame and reward-blind selection \`${selection.selected_instance_id}\`, but the static harness census could not freeze every execution prerequisite. Unresolved fields: ${sourceCensusRecord.static_gaps.map(gap => `\`${gap}\``).join(', ')}.\n\nDo not resolve a registry digest, pull an image, run Docker, execute donor code, or make a model/provider request. A prospective source-census successor must address these gaps without changing the selected task or sampling rule.\n\n## Claims\n\n- Dataset census: \`${datasetCensusRecord.dataset_census_hash}\`.\n- Selection: \`${selection.selection_hash}\`.\n- Source disposition: \`${sourceCensusRecord.disposition}\`.\n- E1-056 manifest: \`${manifestHash}\`.\n`;
  }
  return `# E1-057 Owner Request: One SWE-bench Zero-Model Calibration Probe\n\nStatus: PROPOSED; NOT AUTHORIZED.\n\nApprove one serial, zero-model base/reference/oracle-replay calibration for the reward-blind E1-056 selection:\n\n- Instance: \`${selection.selected_instance_id}\`.\n- Selection rank: \`${selection.selected_rank}\` from the complete 500-row frame.\n- Harness: tag \`v4.1.0\`, commit \`${SWE_HARNESS_COMMIT}\`.\n- Dataset: revision \`${SWE_DATASET_REVISION}\`.\n- Image tag: \`${imageTag}\`; resolve and bind the linux/amd64 manifest digest before pulling any layer.\n- Concurrency: \`max_workers=1\`, one container at a time.\n- Ceiling: 4 CPUs, 8 GiB RAM, 4,096 PIDs, 1,800 seconds per arm, 20 GiB additional disk, and at least 30 GiB free after acquisition.\n\nThe probe may resolve the selected tag's registry manifest, pull only the resolved immutable image, and run three fresh serial arms: empty-patch base, hash-verified reference patch, and an independently rematerialized oracle-replay patch. Protected verifier material enters only after candidate materialization. Reference/oracle disagreement, route or source drift, dirty reset, resource breach, verifier/replay disagreement, archive omission, or cleanup failure stops and preserves the run. No global Docker prune is allowed.\n\nThe probe does not authorize a model/provider request, task solution, benchmark accuracy claim, multi-task calibration, artifact donor or recipient run, route/profile change, dependency admission, powered cohort, policy promotion, fine-tuning, publication, or public action. Base reward is not assumed; this is plumbing evidence only.\n\nApproval text: \"Approve E1-057 exactly as scoped in the retained E1-056 owner request.\"\n\n## Claims\n\n- E1-056 verified the exact harness and dataset frame and selected one task without reward or task-content input.\n- E1-056 did not access a Docker registry, pull an image, execute donor code, run a verifier, or produce a benchmark score.\n- A successful E1-057 would establish adapter plumbing for one task only.\n\n## Evidence\n\n- Source census: \`${sourceCensusRecord.source_census_hash}\`.\n- Dataset census: \`${datasetCensusRecord.dataset_census_hash}\`.\n- Selection: \`${selection.selection_hash}\`.\n- Probe plan: \`${plan.probe_plan_hash}\`.\n- E1-056 manifest: \`${manifestHash}\`.\n`;
}

async function retainOutputs(outputs) {
  if (await exists(outputRoot)) {
    for (const [name, bytes] of Object.entries(outputs)) {
      const retained = await readFile(path.join(outputRoot, name));
      if (!retained.equals(bytes)) throw new Error(`retained E1-056 artifact drift: ${name}`);
    }
    const retainedNames = (await import('node:fs/promises')).readdir(outputRoot);
    const names = await retainedNames;
    if (canonical(names.sort()) !== canonical(Object.keys(outputs).sort())) {
      throw new Error('retained E1-056 artifact set drift');
    }
    return 'verified';
  }
  const parent = path.dirname(outputRoot);
  await mkdir(parent, { recursive: true });
  const temporary = await mkdtemp(path.join(parent, '.swe-bench-census-v1-'));
  try {
    for (const [name, bytes] of Object.entries(outputs)) {
      await writeFile(path.join(temporary, name), bytes, { flag: 'wx' });
    }
    await rename(temporary, outputRoot);
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
  return 'written';
}

const protocolBytes = await readFile(path.resolve(root, SWE_CENSUS_PROTOCOL_REF));
if (protocolBytes.length !== SWE_CENSUS_PROTOCOL_BYTES
  || sha256(protocolBytes) !== SWE_CENSUS_PROTOCOL_FILE_SHA256) {
  throw new Error('E1-056 protocol byte seal mismatch');
}
const protocol = JSON.parse(protocolBytes);
const protocolErrors = validateSweCensusProtocol(protocol);
if (protocolErrors.length) throw new Error(`E1-056 protocol rejected: ${protocolErrors.join('; ')}`);

for (const binding of Object.values(protocol.source_bindings)) {
  const bytes = git(['show', `${SWE_CENSUS_BASELINE_COMMIT}:${binding.ref}`], { encoding: null });
  if (bytes.length !== binding.bytes || sha256(bytes) !== binding.raw_sha256) {
    throw new Error(`frozen baseline source drift: ${binding.ref}`);
  }
}

const implementationRefs = [
  'registry/swe-bench-census-environment-lock-v1.json',
  'knowledge-packets/kp-002-delegation-economics/design/e1-056-swe-bench-source-data-census.md',
  'lib/swe-bench-census.mjs',
  'scripts/census-swe-bench-source-data.mjs',
  'scripts/read-swe-bench-parquet.py',
  'test/swe-bench-census-core.test.mjs',
  'test/swe-bench-census-runner.test.mjs',
  'package.json',
];
const repositoryCommit = git(['log', '-1', '--format=%H', '--', ...implementationRefs]).toString('utf8').trim();
if (!/^[a-f0-9]{40}$/.test(repositoryCommit)) throw new Error('E1-056 implementation commit unavailable');
if (git(['status', '--porcelain']).toString('utf8').trim()) {
  throw new Error('E1-056 requires a clean committed implementation before fetch or verification');
}

const lockBytes = await readFile(path.resolve(root, 'registry/swe-bench-census-environment-lock-v1.json'));
const lock = JSON.parse(lockBytes);
const environment = {
  platform: platform(),
  architecture: arch(),
  node: process.version.replace(/^v/, ''),
  git: execute('git', ['--version']).toString('utf8').trim().replace(/^git version /, ''),
  git_lfs: execute('git', ['lfs', 'version']).toString('utf8').match(/^git-lfs\/([^ ]+)/)?.[1] || 'unknown',
  python: execute('python', ['--version']).toString('utf8').trim().replace(/^Python /, ''),
  pyarrow: execute('python', ['-c', "import importlib.metadata as m; print(m.version('pyarrow'))"]).toString('utf8').trim(),
};
for (const [key, value] of Object.entries(environment)) {
  if (lock[key] !== value) throw new Error(`E1-056 environment lock mismatch: ${key}=${value}`);
}
const packageJson = JSON.parse(await readFile(path.resolve(root, 'package.json')));
if (Object.keys(packageJson.dependencies || {}).length !== 0
  || Object.keys(lock.project_dependencies).length !== 0) {
  throw new Error('E1-056 project dependency boundary violated');
}

const cacheRoot = path.resolve(root, protocol.cache_contract.root);
const relativeCache = path.relative(root, cacheRoot);
if (!relativeCache.startsWith('..') || path.isAbsolute(relativeCache)) {
  throw new Error('E1-056 cache must resolve outside the worktree');
}
await mkdir(cacheRoot, { recursive: true });
const harnessRepository = path.join(cacheRoot, 'harness', SWE_HARNESS_COMMIT);
const datasetRepository = path.join(cacheRoot, 'dataset', SWE_DATASET_REVISION);
await ensureRepository(harnessRepository, protocol.upstream_bindings.harness.remote);
await ensureRepository(datasetRepository, protocol.upstream_bindings.dataset.remote);
if (mode === 'fetch') {
  fetchHarness(harnessRepository, protocol.upstream_bindings.harness);
  fetchDataset(datasetRepository, protocol.upstream_bindings.dataset);
}

const harnessBinding = { ...protocol.upstream_bindings.harness, _cache_path: path.relative(root, harnessRepository) };
const datasetBinding = { ...protocol.upstream_bindings.dataset, _cache_path: path.relative(root, datasetRepository) };
const harnessIdentity = verifyHarness(harnessRepository, harnessBinding);
const datasetIdentity = verifyDataset(datasetRepository, datasetBinding);
const harnessTreeBytes = gitBytes(harnessRepository, ['ls-tree', '-r', '-z', '--full-tree', SWE_HARNESS_COMMIT]);
const datasetTreeBytes = gitBytes(datasetRepository, ['ls-tree', '-r', '-z', '--full-tree', SWE_DATASET_REVISION]);
const harnessTree = parseGitTree(harnessTreeBytes);
const datasetTree = parseGitTree(datasetTreeBytes);
if (harnessTree.some(row => row.mode === '160000' || row.type === 'commit')
  || datasetTree.some(row => row.mode === '160000' || row.type === 'commit')) {
  throw new Error('E1-056 rejects submodule-bearing upstream trees');
}
const parquet = await materializeDatasetObject(datasetRepository, datasetBinding, datasetTree);
const projection = parserProjection(parquet.objectPath);
const { index, selection } = buildDatasetTaskIndex(projection);
const harnessFiles = mechanicSourceFiles(harnessRepository, SWE_HARNESS_COMMIT, harnessTree);
const datasetReadmePath = datasetTree.find(row => /^README\.md$/i.test(row.path))?.path;
if (!datasetReadmePath) throw new Error('dataset card README absent');
const datasetReadmeBytes = readBlob(datasetRepository, SWE_DATASET_REVISION, datasetReadmePath);
const datasetReadme = safeText(datasetReadmeBytes, datasetReadmePath);
const harnessSourceCensus = sourceCensus({
  binding: harnessBinding,
  identity: harnessIdentity,
  treeBytes: harnessTreeBytes,
  tree: harnessTree,
  files: harnessFiles,
  selectedInstanceId: selection.selected_instance_id,
});
const verifiedDatasetCensus = datasetCensus({
  binding: datasetBinding,
  identity: datasetIdentity,
  treeBytes: datasetTreeBytes,
  tree: datasetTree,
  datasetReadme,
  parquet,
  projection,
});
const resources = await resourceCensus(cacheRoot, harnessSourceCensus);
const probePlan = buildProbePlan({ selection, sourceCensusRecord: harnessSourceCensus, resourceCensusRecord: resources });
const environmentObservation = sealRecord({
  schema_version: 1,
  kind: 'swe-bench-census-environment-observation-v1',
  ...environment,
  pyarrow_role: 'local_solution_free_parquet_parser_not_runtime_dependency',
  project_dependencies: {},
  environment_hash: '',
}, 'environment_hash');
const fetchReceipt = sealRecord({
  schema_version: 1,
  kind: 'swe-bench-source-data-fetch-receipt-v1',
  cache_root: protocol.cache_contract.root,
  harness: {
    remote: harnessBinding.remote,
    tag: harnessBinding.tag,
    commit: harnessIdentity.fetched_commit,
    tree_listing_sha256: sha256(harnessTreeBytes),
  },
  dataset: {
    remote: datasetBinding.remote,
    revision: datasetIdentity.fetched_commit,
    tree_listing_sha256: sha256(datasetTreeBytes),
    parquet_ref: parquet.parquetPath,
    parquet_sha256: parquet.pointer.oid_sha256,
    parquet_bytes: parquet.pointer.size,
  },
  allowed_operations_only: true,
  submodules_fetched: 0,
  donor_code_executed: false,
  docker_registry_requests: 0,
  model_requests: 0,
  fetch_receipt_hash: '',
}, 'fetch_receipt_hash');

const preliminaryOutputs = {
  'environment-observation.json': jsonBytes(environmentObservation),
  'fetch-receipt.json': jsonBytes(fetchReceipt),
  'harness-source-census.json': jsonBytes(harnessSourceCensus),
  'dataset-census.json': jsonBytes(verifiedDatasetCensus),
  'dataset-task-index.json': jsonBytes(index),
  'calibration-selection.json': jsonBytes(selection),
  'resource-census.json': jsonBytes(resources),
  'adapter-probe-plan.json': jsonBytes(probePlan),
};
const implementationSources = [];
for (const ref of [SWE_CENSUS_PROTOCOL_REF, 'config/swe-bench-census-environment-lock-v1.json',
  ...implementationRefs.filter(item => item !== 'registry/swe-bench-census-environment-lock-v1.json')]) {
  if (implementationSources.some(row => row.ref === ref)) continue;
  const current = ref === 'config/swe-bench-census-environment-lock-v1.json'
    ? 'registry/swe-bench-census-environment-lock-v1.json'
    : ref;
  const bytes = await readFile(path.resolve(root, current));
  implementationSources.push(sourceRow(ref, bytes));
}
implementationSources.push(sourceRow(`external-cache:harness-tree@${SWE_HARNESS_COMMIT}`, harnessTreeBytes));
implementationSources.push(sourceRow(`external-cache:dataset-tree@${SWE_DATASET_REVISION}`, datasetTreeBytes));
implementationSources.push(sourceRow(`external-cache:${parquet.parquetPath}@${SWE_DATASET_REVISION}`, parquet.objectBytes));
implementationSources.push(sourceRow(`external-cache:${datasetReadmePath}@${SWE_DATASET_REVISION}`, datasetReadmeBytes));

const ownerRequestWithoutManifest = ownerRequest({
  plan: probePlan,
  selection,
  sourceCensusRecord: harnessSourceCensus,
  datasetCensusRecord: verifiedDatasetCensus,
});
preliminaryOutputs['owner-request.md'] = Buffer.from(ownerRequestWithoutManifest);
let manifest = buildSweCensusManifest({
  repositoryCommit,
  sources: implementationSources,
  artifacts: Object.entries(preliminaryOutputs).map(([name, bytes]) => sourceRow(
    `knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/${name}`, bytes,
  )),
  summary: {
    disposition: harnessSourceCensus.disposition === 'VERIFIED_CENSUS'
      ? 'VERIFIED_CENSUS'
      : 'UNKNOWN',
    harness_commit: SWE_HARNESS_COMMIT,
    dataset_revision: SWE_DATASET_REVISION,
    dataset_rows: verifiedDatasetCensus.row_count,
    selected_instance_id: selection.selected_instance_id,
    selected_image_tag: harnessSourceCensus.selected_image.tag,
    selected_image_digest: null,
    raw_task_content_retained: false,
    follow_on_status: probePlan.status,
  },
});
const finalOwnerRequest = ownerRequest({
  plan: probePlan,
  selection,
  sourceCensusRecord: harnessSourceCensus,
  datasetCensusRecord: verifiedDatasetCensus,
  manifestHash: manifest.manifest_hash,
});
preliminaryOutputs['owner-request.md'] = Buffer.from(finalOwnerRequest);
manifest = buildSweCensusManifest({
  repositoryCommit,
  sources: implementationSources,
  artifacts: Object.entries(preliminaryOutputs).map(([name, bytes]) => sourceRow(
    `knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/${name}`, bytes,
  )),
  summary: manifest.summary,
});
const outputs = { ...preliminaryOutputs, 'manifest.json': jsonBytes(manifest) };
const retained = await retainOutputs(outputs);
console.log(JSON.stringify({
  mode,
  retained,
  disposition: manifest.summary.disposition,
  manifest_hash: manifest.manifest_hash,
  selected_instance_id: selection.selected_instance_id,
  selected_image_tag: harnessSourceCensus.selected_image.tag,
  image_digest: null,
  model_requests: 0,
  docker_runs: 0,
}, null, 2));
