import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  buildGitObjectStoreWitness,
  buildReachableObjectIdentity,
  compareLogicalObjectStoreWitnesses,
  validateLogicalObjectReconstruction,
  validatePhysicalRepackTransition,
  verifyGitObjectDatabase,
} from '../lib/git-object-store.mjs';

const root = process.cwd();
const protocolRef = 'config/e1-git-object-repack-048.json';
const protocolRawSha256 = '7af658e90bfd2f9fe32d32acb1bafa7dc1d3d3d8c1819bf688cc71dbb2caa6e1';
const protocolCanonicalSha256 = 'f1aba4c701310888c73b0f39f7ba51b934f6bc2da2bf7488092bd9288e0c7e46';
const outputRef = 'knowledge-packets/kp-002-delegation-economics/evidence/durability-hardening-v1/object-repack.json';
const implementationRefs = [
  protocolRef,
  'lib/git-object-store.mjs',
  'scripts/repack-git-object-store.mjs',
  'test/git-object-store.test.mjs',
  'config/e1-logical-object-reconstruction-successor-052.json',
  'package.json',
];

const selectedModes = [
  ['--apply', 'apply'],
  ['--verify', 'verify'],
  ['--logical-verify', 'logical-verify'],
].filter(([flag]) => process.argv.includes(flag));
if (selectedModes.length !== 1 || process.argv.slice(2).length !== 1) {
  throw new Error('select exactly one of --apply, --verify, or --logical-verify');
}
const mode = selectedModes[0][1];
const protocolBytes = await readFile(protocolRef);
const protocol = JSON.parse(protocolBytes);
if (sha256(protocolBytes) !== protocolRawSha256 || sha256(canonical(protocol)) !== protocolCanonicalSha256) {
  throw new Error('E1-048 protocol seal drift');
}
const implementationStatus = execFileSync('git', ['status', '--porcelain', '--', ...implementationRefs], {
  cwd: root, encoding: 'utf8', windowsHide: true,
}).trim();
if (implementationStatus) throw new Error(`repack implementation must be committed:\n${implementationStatus}`);
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
execFileSync('git', ['merge-base', '--is-ancestor', protocol.baseline_commit, repositoryCommit], {
  cwd: root, windowsHide: true,
});

if (mode === 'apply') {
  try {
    await readFile(outputRef);
    throw new Error('E1-048 retained output already exists; second apply is forbidden');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
  if (status) throw new Error(`E1-048 apply requires a clean worktree:\n${status}`);
  const before = await buildGitObjectStoreWitness(root);
  verifyGitObjectDatabase(root);
  if (before.storage.pack_count !== 0 || before.storage.loose_object_count < 2700) {
    throw new Error('E1-048 apply precondition differs from the frozen loose-object baseline');
  }
  execFileSync('git', ['repack', '-a', '-d'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const after = await buildGitObjectStoreWitness(root);
  verifyGitObjectDatabase(root, after.storage.pack_files);
  compareLogicalObjectStoreWitnesses(before, after);
  validatePhysicalRepackTransition(before, after);
  const result = {
    schema_version: 1,
    kind: 'git-object-repack-result-v1',
    experiment_id: protocol.experiment_id,
    protocol_ref: protocolRef,
    protocol_canonical_sha256: protocolCanonicalSha256,
    repository_commit: repositoryCommit,
    command: protocol.operation.exact_command,
    before,
    after,
    logical_identity_unchanged: true,
    history_rewritten: false,
    unreachable_objects_pruned: false,
    model_requests: 0,
    benchmark_runs: 0,
    result_hash: '',
  };
  result.result_hash = hashObject(result, ['result_hash']);
  await atomicWrite(path.resolve(root, outputRef), Buffer.from(`${JSON.stringify(result, null, 2)}\n`));
  process.stdout.write(`${JSON.stringify({ status: 'repacked', repository_commit: repositoryCommit,
    before: before.storage, after: after.storage, result_hash: result.result_hash }, null, 2)}\n`);
} else {
  const resultBytes = await readFile(outputRef);
  const result = JSON.parse(resultBytes);
  if (result.result_hash !== hashObject(result, ['result_hash']) || result.protocol_canonical_sha256 !== protocolCanonicalSha256) {
    throw new Error('E1-048 retained result identity drift');
  }
  compareLogicalObjectStoreWitnesses(result.before, result.after);
  validatePhysicalRepackTransition(result.before, result.after);
  const current = await buildGitObjectStoreWitness(root);
  if (mode === 'verify') {
    verifyGitObjectDatabase(root, result.after.storage.pack_files);
    for (const retained of result.after.storage.pack_files) {
      const observed = current.storage.pack_files.find(item => item.path === retained.path);
      if (!observed || canonical(observed) !== canonical(retained)) throw new Error(`retained pack identity drift: ${retained.path}`);
    }
    process.stdout.write(`${JSON.stringify({ status: 'verified', result_hash: result.result_hash,
      operation_commit: result.repository_commit, verification_commit: repositoryCommit,
      current_loose_objects: current.storage.loose_object_count }, null, 2)}\n`);
  } else {
    const operationReachable = await buildReachableObjectIdentity(root, { revision: result.repository_commit });
    validateLogicalObjectReconstruction(result.after, operationReachable, current);
    verifyGitObjectDatabase(root, current.storage.pack_files);
    process.stdout.write(`${JSON.stringify({ status: 'verified_logical_reconstruction', result_hash: result.result_hash,
      operation_commit: result.repository_commit, verification_commit: repositoryCommit,
      operation_reachable: operationReachable, current_reachable: current.reachable,
      current_pack_count: current.storage.pack_count }, null, 2)}\n`);
  }
}
