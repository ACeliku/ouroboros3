import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { canonical, sha256 } from './canonical.mjs';
import { parseExternalTaskConfig } from './external-task-source.mjs';

export const ADMITTED_SOURCE_PROTOCOL_REF = 'config/e1-executable-task-admission-017.json';
export const ADMITTED_SOURCE_PROTOCOL_RAW_SHA256 = '84ba368be130e3a98aecfd783cdb122bd2d614290642bfd7b68b78390f906285';
export const ADMITTED_SOURCE_PROTOCOL_CANONICAL_SHA256 = '0e0a15830f443c53b42870825f387fb9d2064373be36e1b66eebf53288e98da4';
export const ADMITTED_SOURCE_ROOT_TREE_OID = 'ec7c02c7f0b59ce8ed2f7c88d1e70cda7427edfa';
export const ADMITTED_SOURCE_TARGET = 'runtime/terminal-bench-2';

const EXPECTED_REPOSITORY = 'https://github.com/laude-institute/terminal-bench-2.git';
const EXPECTED_COMMIT = '2fd12b88aafdd04a52c298e3940bcb189f9766d6';
const EXPECTED_LICENSE_SHA256 = 'c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4';

function git(root, args, encoding = 'utf8') {
  return execFileSync('git', ['-C', root, ...args], { encoding });
}

export function readProductTaskSourceFile({ sourceRoot, sourceCommit, taskId, relativePath }) {
  if (!/^[a-z0-9][a-z0-9-]+$/.test(taskId || '')
    || typeof relativePath !== 'string' || !relativePath || relativePath.startsWith('/')
    || relativePath.includes('..') || relativePath.includes('\\')) {
    throw new Error('product task source path is invalid');
  }
  return git(sourceRoot, ['show', `${sourceCommit}:${taskId}/${relativePath}`], 'buffer');
}

export function buildCommittedProductTaskSourceManifest({ sourceRoot, selectionProtocol, candidate }) {
  const sourceCommit = git(sourceRoot, ['rev-parse', 'HEAD']).trim();
  const sourceClean = git(sourceRoot, ['status', '--porcelain']).trim() === '';
  const sourceRepository = git(sourceRoot, ['remote', 'get-url', 'origin']).trim();
  if (sourceCommit !== selectionProtocol?.source?.commit || !sourceClean
    || sourceRepository !== selectionProtocol?.source?.repository) {
    throw new Error('product task source repository differs from the frozen clean source');
  }
  const treeOid = git(sourceRoot, ['rev-parse', `${sourceCommit}:${candidate.task_id}`]).trim();
  const listing = git(sourceRoot, ['ls-tree', '-r', '-l', '-z', sourceCommit, '--', candidate.task_id], 'buffer');
  const files = listing.toString('utf8').split('\0').filter(Boolean).map(line => {
    const match = /^(\d+) blob ([a-f0-9]{40})\s+(\d+)\t(.+)$/.exec(line);
    if (!match || !match[4].startsWith(`${candidate.task_id}/`)) throw new Error('invalid frozen task tree entry');
    const relative = match[4].slice(candidate.task_id.length + 1);
    const bytes = readProductTaskSourceFile({ sourceRoot, sourceCommit, taskId: candidate.task_id, relativePath: relative });
    if (bytes.length !== Number(match[3])) throw new Error(`${relative}: Git blob size mismatch`);
    return { path: relative, mode: match[1], bytes: bytes.length, sha256: sha256(bytes) };
  }).sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const file = relative => files.find(entry => entry.path === relative);
  const tests = files.filter(entry => entry.path.startsWith('tests/'));
  const taskConfigBytes = readProductTaskSourceFile({
    sourceRoot,
    sourceCommit,
    taskId: candidate.task_id,
    relativePath: 'task.toml',
  });
  const taskConfig = parseExternalTaskConfig(taskConfigBytes);
  const treeBytes = files.reduce((sum, entry) => sum + entry.bytes, 0);
  if (!file('instruction.md') || !file('solution/solve.sh') || !file('task.toml') || tests.length === 0
    || treeOid !== candidate.source_tree_oid || treeBytes !== candidate.task_tree_bytes
    || taskConfig.name !== `terminal-bench/${candidate.task_id}` || taskConfig.image_ref !== candidate.image_ref
    || taskConfig.agent_timeout_sec !== candidate.agent_timeout_sec
    || taskConfig.verifier_timeout_sec !== candidate.verifier_timeout_sec
    || taskConfig.expert_time_estimate_min !== candidate.expert_time_estimate_min) {
    throw new Error(`${candidate.task_id}: committed source manifest differs from the frozen candidate`);
  }
  return {
    source_repository: sourceRepository,
    source_commit: sourceCommit,
    source_clean: sourceClean,
    license: {
      id: selectionProtocol.source.license,
      path: selectionProtocol.source.license_ref,
      sha256: selectionProtocol.source.license_sha256,
    },
    task_id: candidate.task_id,
    tree_oid: treeOid,
    tree_bytes: treeBytes,
    tree_sha256: sha256(canonical(files)),
    files,
    task_config: taskConfig,
    instruction_sha256: file('instruction.md').sha256,
    solution: { path: 'solution/solve.sh', sha256: file('solution/solve.sh').sha256 },
    tests: { files: tests, tree_sha256: sha256(canonical(tests)) },
  };
}

export function validateAdmittedSourceProtocol(protocol) {
  const errors = [];
  if (protocol?.experiment_id !== 'e1-017-executable-task-admission') errors.push('experiment identity drift');
  if (protocol?.source?.repository !== EXPECTED_REPOSITORY) errors.push('repository drift');
  if (protocol?.source?.commit !== EXPECTED_COMMIT) errors.push('commit drift');
  if (protocol?.source?.required_clean !== true) errors.push('clean-source requirement drift');
  if (protocol?.source?.license !== 'Apache-2.0' || protocol?.source?.license_ref !== 'LICENSE'
    || protocol?.source?.license_sha256 !== EXPECTED_LICENSE_SHA256) errors.push('license boundary drift');
  if (!Array.isArray(protocol?.candidates) || protocol.candidates.length !== 10
    || new Set(protocol.candidates.map(candidate => candidate.task_id)).size !== 10) errors.push('candidate set drift');
  if (errors.length) throw new Error(`admitted source protocol rejected: ${errors.join('; ')}`);
  return protocol;
}

export function loadAdmittedSourceProtocol(repositoryRoot) {
  const protocolPath = path.join(repositoryRoot, ...ADMITTED_SOURCE_PROTOCOL_REF.split('/'));
  const bytes = readFileSync(protocolPath);
  const protocol = JSON.parse(bytes.toString('utf8'));
  if (sha256(bytes) !== ADMITTED_SOURCE_PROTOCOL_RAW_SHA256
    || sha256(canonical(protocol)) !== ADMITTED_SOURCE_PROTOCOL_CANONICAL_SHA256) {
    throw new Error('admitted source protocol seal drift');
  }
  return validateAdmittedSourceProtocol(protocol);
}

function requireDetachedHead(sourceRoot) {
  const result = spawnSync('git', ['-C', sourceRoot, 'symbolic-ref', '-q', 'HEAD'], { encoding: 'utf8' });
  if (result.status === 0) throw new Error('admitted source checkout must use detached HEAD');
  if (result.status !== 1) throw new Error(`cannot determine admitted source HEAD state: ${result.stderr?.trim() || result.status}`);
}

function targetFor(repositoryRoot) {
  const runtimeRoot = path.resolve(repositoryRoot, 'runtime');
  const target = path.resolve(repositoryRoot, ...ADMITTED_SOURCE_TARGET.split('/'));
  if (path.dirname(target) !== runtimeRoot || target === repositoryRoot) throw new Error('admitted source target escaped runtime');
  return target;
}

export function verifyAdmittedSourceCheckout(repositoryRoot) {
  const protocol = loadAdmittedSourceProtocol(repositoryRoot);
  const sourceRoot = targetFor(repositoryRoot);
  if (!existsSync(path.join(sourceRoot, '.git'))) throw new Error(`${ADMITTED_SOURCE_TARGET} is absent; run npm run source:bootstrap`);
  const head = git(sourceRoot, ['rev-parse', 'HEAD']).trim();
  const tree = git(sourceRoot, ['rev-parse', `${head}^{tree}`]).trim();
  const origin = git(sourceRoot, ['remote', 'get-url', 'origin']).trim();
  const status = git(sourceRoot, ['status', '--porcelain']).trim();
  requireDetachedHead(sourceRoot);
  if (head !== protocol.source.commit || tree !== ADMITTED_SOURCE_ROOT_TREE_OID
    || origin !== protocol.source.repository || status) {
    throw new Error('admitted source checkout differs from frozen origin, commit, tree, or clean state');
  }
  const licenseBytes = git(sourceRoot, ['show', `${head}:${protocol.source.license_ref}`], 'buffer');
  if (sha256(licenseBytes) !== protocol.source.license_sha256) throw new Error('admitted source license blob drift');
  const taskManifests = protocol.candidates.map(candidate => {
    const manifest = buildCommittedProductTaskSourceManifest({ sourceRoot, selectionProtocol: protocol, candidate });
    return {
      task_id: manifest.task_id,
      tree_oid: manifest.tree_oid,
      tree_bytes: manifest.tree_bytes,
      tree_sha256: manifest.tree_sha256,
    };
  });
  const result = {
    schema_version: 1,
    kind: 'admitted-source-bootstrap-result-v1',
    source_protocol_ref: ADMITTED_SOURCE_PROTOCOL_REF,
    source_protocol_raw_sha256: ADMITTED_SOURCE_PROTOCOL_RAW_SHA256,
    repository: origin,
    commit: head,
    root_tree_oid: tree,
    clean: true,
    detached_head: true,
    license_blob_sha256: sha256(licenseBytes),
    candidate_count: taskManifests.length,
    candidate_manifest_hash: sha256(canonical(taskManifests)),
    model_requests: 0,
    benchmark_runs: 0,
  };
  return { ...result, result_hash: sha256(canonical(result)) };
}

export function ensureAdmittedSourceCheckout(repositoryRoot, { allowNetwork = false } = {}) {
  const target = targetFor(repositoryRoot);
  if (existsSync(path.join(target, '.git'))) {
    return { action: 'verified_existing', ...verifyAdmittedSourceCheckout(repositoryRoot) };
  }
  if (existsSync(target)) {
    if (!statSync(target).isDirectory()) throw new Error(`${ADMITTED_SOURCE_TARGET} exists and is not a directory`);
    throw new Error(`${ADMITTED_SOURCE_TARGET} exists without a Git checkout; inspect it before retrying`);
  }
  if (!allowNetwork) throw new Error(`${ADMITTED_SOURCE_TARGET} is absent and network bootstrap is disabled`);
  const ignored = spawnSync('git', ['check-ignore', '-q', ADMITTED_SOURCE_TARGET], { cwd: repositoryRoot });
  if (ignored.status !== 0) throw new Error(`${ADMITTED_SOURCE_TARGET} is not covered by the repository ignore boundary`);
  const protocol = loadAdmittedSourceProtocol(repositoryRoot);
  mkdirSync(path.dirname(target), { recursive: true });
  execFileSync('git', [
    'clone', '--filter=blob:none', '--no-checkout', '--no-tags', protocol.source.repository, target,
  ], { cwd: repositoryRoot, stdio: 'inherit' });
  execFileSync('git', ['-C', target, 'checkout', '--detach', protocol.source.commit], { stdio: 'inherit' });
  return { action: 'cloned_and_verified', ...verifyAdmittedSourceCheckout(repositoryRoot) };
}
