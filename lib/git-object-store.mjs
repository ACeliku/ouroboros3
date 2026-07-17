import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { buildRepositoryWitness } from './durability-audit.mjs';

function git(root, args, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    ...options,
  });
}

export function parseCountObjects(text) {
  const result = {};
  for (const line of String(text).trim().split(/\r?\n/).filter(Boolean)) {
    const separator = line.indexOf(':');
    if (separator < 1) throw new Error(`invalid count-objects row: ${line}`);
    const key = line.slice(0, separator);
    const value = Number(line.slice(separator + 1).trim());
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`invalid count-objects value: ${line}`);
    result[key] = value;
  }
  for (const key of ['count', 'size', 'in-pack', 'packs', 'size-pack', 'prune-packable', 'garbage', 'size-garbage']) {
    if (!(key in result)) throw new Error(`count-objects field missing: ${key}`);
  }
  return result;
}

async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function buildReachableObjectIdentity(root, { revision = '--all' } = {}) {
  if (revision !== '--all' && !/^[0-9a-f]{40}$/.test(revision)) throw new Error('reachable-object revision is invalid');
  const oids = [...new Set(git(root, ['rev-list', '--objects', revision]).trim()
    .split(/\r?\n/).filter(Boolean).map(line => line.split(' ', 1)[0]))].sort();
  const rows = git(root, ['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'], {
    input: `${oids.join('\n')}\n`,
  }).trim().split(/\r?\n/).filter(Boolean).map(line => {
    const match = /^([0-9a-f]{40}) (blob|commit|tag|tree) (\d+)$/.exec(line);
    if (!match) throw new Error(`invalid cat-file identity row: ${line}`);
    return { oid: match[1], type: match[2], bytes: Number(match[3]) };
  }).sort((a, b) => a.oid.localeCompare(b.oid));
  if (rows.length !== oids.length || rows.some((row, index) => row.oid !== oids[index])) {
    throw new Error('reachable object identity coverage drift');
  }
  return {
    count: rows.length,
    oid_hash: sha256(canonical(oids)),
    identity_hash: sha256(canonical(rows)),
  };
}

export async function buildObjectStorageInventory(root) {
  const gitDirValue = git(root, ['rev-parse', '--git-dir']).trim();
  const gitDir = path.resolve(root, gitDirValue);
  const objectRoot = path.join(gitDir, 'objects');
  const loose = [];
  const packFiles = [];

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(absolute);
      else if (entry.isFile()) {
        const relative = path.relative(objectRoot, absolute).replaceAll('\\', '/');
        const stat = await lstat(absolute);
        if (/^[0-9a-f]{2}\/[0-9a-f]{38}$/.test(relative)) loose.push({ path: relative, bytes: stat.size });
        else if (relative.startsWith('pack/')) {
          packFiles.push({ path: relative, bytes: stat.size, sha256: await hashFile(absolute) });
        }
      }
    }
  }
  await visit(objectRoot);
  const counts = parseCountObjects(git(root, ['count-objects', '-v']));
  const looseBytes = loose.reduce((sum, item) => sum + item.bytes, 0);
  if (counts.count !== loose.length || counts.packs !== packFiles.filter(item => item.path.endsWith('.pack')).length) {
    throw new Error('physical object inventory differs from git count-objects');
  }
  return {
    loose_object_count: loose.length,
    loose_object_bytes: looseBytes,
    in_pack_object_count: counts['in-pack'],
    pack_count: counts.packs,
    pack_bytes_kib: counts['size-pack'],
    prune_packable: counts['prune-packable'],
    garbage_count: counts.garbage,
    garbage_bytes_kib: counts['size-garbage'],
    pack_files: packFiles.sort((a, b) => a.path.localeCompare(b.path)),
    result_hash: hashObject({ loose, packFiles, counts }),
  };
}

export async function buildGitObjectStoreWitness(root) {
  const repository = await buildRepositoryWitness(root);
  const reachable = await buildReachableObjectIdentity(root);
  const storage = await buildObjectStorageInventory(root);
  return {
    schema_version: 1,
    kind: 'git-object-store-witness-v1',
    repository,
    refs_hash: sha256(canonical(repository.refs)),
    reachable,
    storage,
    result_hash: hashObject({ repository, reachable, storage }),
  };
}

export function compareLogicalObjectStoreWitnesses(before, after) {
  const errors = [];
  for (const [label, left, right] of [
    ['HEAD', before.repository.head, after.repository.head],
    ['refs', before.refs_hash, after.refs_hash],
    ['tracked file count', before.repository.tracked_file_count, after.repository.tracked_file_count],
    ['tracked manifest', before.repository.tracked_manifest_hash, after.repository.tracked_manifest_hash],
    ['archive count', before.repository.archive_count, after.repository.archive_count],
    ['archive manifest', before.repository.archive_manifest_hash, after.repository.archive_manifest_hash],
    ['reachable object count', before.reachable.count, after.reachable.count],
    ['reachable OID set', before.reachable.oid_hash, after.reachable.oid_hash],
    ['reachable identity set', before.reachable.identity_hash, after.reachable.identity_hash],
  ]) if (left !== right) errors.push(`${label} drift`);
  if (errors.length) throw new Error(`Git object repack logical rejection: ${errors.join('; ')}`);
  return true;
}

export function validateLogicalObjectReconstruction(retainedAfter, operationReachable, current) {
  const errors = [];
  for (const [label, expected, observed] of [
    ['operation reachable count', retainedAfter.reachable.count, operationReachable.count],
    ['operation reachable OID set', retainedAfter.reachable.oid_hash, operationReachable.oid_hash],
    ['operation reachable identity set', retainedAfter.reachable.identity_hash, operationReachable.identity_hash],
  ]) if (expected !== observed) errors.push(`${label} drift`);
  if (current.reachable.count < operationReachable.count) errors.push('current reachable set is smaller than the operation set');
  if (current.storage.garbage_count !== 0) errors.push('current object garbage is nonzero');
  if (current.storage.pack_count > 0 && (!current.storage.pack_files.some(item => item.path.endsWith('.pack'))
    || !current.storage.pack_files.some(item => item.path.endsWith('.idx')))) errors.push('current pack/index pair is incomplete');
  if (errors.length) throw new Error(`Git logical reconstruction rejection: ${errors.join('; ')}`);
  return true;
}

export function validatePhysicalRepackTransition(before, after, minimumLoose = 2700) {
  const errors = [];
  if (before.storage.pack_count !== 0) errors.push('pre-repack pack count is not zero');
  if (before.storage.loose_object_count < minimumLoose) errors.push('pre-repack loose-object count is below the frozen floor');
  if (after.storage.pack_count < 1 || !after.storage.pack_files.some(item => item.path.endsWith('.pack'))
    || !after.storage.pack_files.some(item => item.path.endsWith('.idx'))) errors.push('post-repack pack/index pair is missing');
  if (after.storage.loose_object_count >= before.storage.loose_object_count) errors.push('loose-object count did not decrease');
  if (after.storage.loose_object_bytes >= before.storage.loose_object_bytes) errors.push('loose-object bytes did not decrease');
  if (after.storage.in_pack_object_count < before.reachable.count) errors.push('pack does not cover every reachable object');
  if (after.storage.garbage_count !== 0) errors.push('post-repack object garbage is nonzero');
  if (errors.length) throw new Error(`Git object repack physical rejection: ${errors.join('; ')}`);
  return true;
}

export function verifyGitObjectDatabase(root, packFiles = []) {
  git(root, ['fsck', '--full', '--no-dangling'], { stdio: ['ignore', 'ignore', 'pipe'] });
  for (const item of packFiles.filter(entry => entry.path.endsWith('.idx'))) {
    const gitDir = path.resolve(root, git(root, ['rev-parse', '--git-dir']).trim());
    git(root, ['verify-pack', '-v', path.join(gitDir, 'objects', ...item.path.split('/'))], {
      stdio: ['ignore', 'ignore', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
    });
  }
  return true;
}
