import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  compareLogicalObjectStoreWitnesses,
  parseCountObjects,
  validateLogicalObjectReconstruction,
  validatePhysicalRepackTransition,
} from '../lib/git-object-store.mjs';

function witness() {
  return {
    repository: {
      head: 'a'.repeat(40), refs: ['refs/heads/main a'], tracked_file_count: 2,
      tracked_manifest_hash: 'b', archive_count: 1, archive_manifest_hash: 'c',
    },
    refs_hash: 'd',
    reachable: { count: 4, oid_hash: 'e', identity_hash: 'f' },
    storage: {
      loose_object_count: 3000, loose_object_bytes: 10000, in_pack_object_count: 0,
      pack_count: 0, garbage_count: 0, pack_files: [],
    },
  };
}

test('E1-048 protocol retains its frozen seals', async () => {
  const bytes = await readFile('config/e1-git-object-repack-048.json');
  assert.equal(bytes.length, 3083);
  assert.equal(sha256(bytes), '7af658e90bfd2f9fe32d32acb1bafa7dc1d3d3d8c1819bf688cc71dbb2caa6e1');
  assert.equal(sha256(canonical(JSON.parse(bytes))), 'f1aba4c701310888c73b0f39f7ba51b934f6bc2da2bf7488092bd9288e0c7e46');
});

test('E1-052 protocol retains its frozen seals', async () => {
  const bytes = await readFile('config/e1-logical-object-reconstruction-successor-052.json');
  assert.equal(bytes.length, 2801);
  assert.equal(sha256(bytes), 'd9e3e64a49efb4de5555a4e4d6f3f6e2db1c441242744803bcaf3748de1ce70b');
  assert.equal(sha256(canonical(JSON.parse(bytes))), '626e2e0a027566b2e97382be845917d34fee8b5b6942db1b8310648eceeb1666');
});

test('count-objects parser requires the complete numeric contract', () => {
  const parsed = parseCountObjects('count: 2\nsize: 3\nin-pack: 4\npacks: 1\nsize-pack: 5\nprune-packable: 0\ngarbage: 0\nsize-garbage: 0\n');
  assert.equal(parsed.count, 2);
  assert.throws(() => parseCountObjects('count: 2\n'), /field missing/);
  assert.throws(() => parseCountObjects('count: nope\n'), /invalid count-objects value/);
});

test('logical witness comparison rejects every protected identity drift', () => {
  const before = witness();
  assert.equal(compareLogicalObjectStoreWitnesses(before, structuredClone(before)), true);
  for (const mutate of [
    row => { row.repository.head = 'z'; },
    row => { row.refs_hash = 'z'; },
    row => { row.repository.tracked_manifest_hash = 'z'; },
    row => { row.repository.archive_manifest_hash = 'z'; },
    row => { row.reachable.count += 1; },
    row => { row.reachable.oid_hash = 'z'; },
    row => { row.reachable.identity_hash = 'z'; },
  ]) {
    const changed = structuredClone(before);
    mutate(changed);
    assert.throws(() => compareLogicalObjectStoreWitnesses(before, changed), /logical rejection/);
  }
});

test('physical transition requires a pack pair and a real loose-object reduction', () => {
  const before = witness();
  const after = structuredClone(before);
  after.storage = {
    loose_object_count: 7, loose_object_bytes: 100, in_pack_object_count: 3000,
    pack_count: 1, garbage_count: 0,
    pack_files: [{ path: 'pack/a.idx' }, { path: 'pack/a.pack' }],
  };
  assert.equal(validatePhysicalRepackTransition(before, after), true);
  const noPack = structuredClone(after);
  noPack.storage.pack_count = 0;
  noPack.storage.pack_files = [];
  assert.throws(() => validatePhysicalRepackTransition(before, noPack), /pack\/index pair is missing/);
  const noReduction = structuredClone(after);
  noReduction.storage.loose_object_count = before.storage.loose_object_count;
  assert.throws(() => validatePhysicalRepackTransition(before, noReduction), /count did not decrease/);
});

test('logical reconstruction ignores pack encoding but rejects reachable identity drift', () => {
  const retained = witness();
  const operationReachable = structuredClone(retained.reachable);
  const current = witness();
  current.reachable.count = 5;
  current.storage = {
    loose_object_count: 0, loose_object_bytes: 0, in_pack_object_count: 5,
    pack_count: 1, garbage_count: 0,
    pack_files: [{ path: 'pack/different.idx' }, { path: 'pack/different.pack' }],
  };
  assert.equal(validateLogicalObjectReconstruction(retained, operationReachable, current), true);
  for (const mutate of [
    row => { row.count += 1; },
    row => { row.oid_hash = 'z'; },
    row => { row.identity_hash = 'z'; },
  ]) {
    const changed = structuredClone(operationReachable);
    mutate(changed);
    assert.throws(() => validateLogicalObjectReconstruction(retained, changed, current), /logical reconstruction rejection/);
  }
});
