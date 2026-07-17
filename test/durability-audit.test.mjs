import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  DURABILITY_PROTOCOL_CANONICAL_SHA256,
  DURABILITY_PROTOCOL_RAW_SHA256,
  DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256,
  DURABILITY_FIXTURE_ALLOWLIST_HASH,
  DURABILITY_FIXTURE_ALLOWLIST_RAW_SHA256,
  DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256,
  DURABILITY_FIXTURE_SUCCESSOR_RAW_SHA256,
  LARGE_ARTIFACT_POLICY_CANONICAL_SHA256,
  LARGE_ARTIFACT_POLICY_RAW_SHA256,
  evaluateLargeArtifactPolicy,
  findArchiveBindingRefs,
  findSharedFileIdentities,
  inspectSecretBuffer,
  parseLsTreeRecords,
  scanExtractedArchive,
  compareRepositoryWitnesses,
  classifyArchiveMemberFindings,
  deriveSecretFindingMultiset,
  validateArchiveMemberNames,
  validateKnownFixtureAllowlist,
  validateOriginPushRequest,
} from '../lib/durability-audit.mjs';

function syntheticCredential() {
  const key = ['OPENAI', 'API', 'KEY'].join('_');
  const value = ['sk', 'live-durability-fixture-123456789'].join('-');
  return `${key}=${value}`;
}

test('E1-045 protocol and large-artifact policy retain their frozen byte seals', async () => {
  const protocolBytes = await readFile('config/e1-forward-only-durability-hardening-045.json');
  const policyBytes = await readFile('fixtures/s4c-durability/large-artifact-policy-v1.json');
  const successorBytes = await readFile('config/e1-forward-only-durability-fixture-successor-046.json');
  const allowlistBytes = await readFile('config/e1-durability-known-fixture-allowlist-046.json');
  assert.equal(sha256(canonical(JSON.parse(protocolBytes))), DURABILITY_PROTOCOL_CANONICAL_SHA256);
  assert.equal(sha256(protocolBytes), DURABILITY_PROTOCOL_RAW_SHA256);
  assert.equal(sha256(canonical(JSON.parse(policyBytes))), LARGE_ARTIFACT_POLICY_CANONICAL_SHA256);
  assert.equal(sha256(policyBytes), LARGE_ARTIFACT_POLICY_RAW_SHA256);
  assert.equal(sha256(canonical(JSON.parse(successorBytes))), DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256);
  assert.equal(sha256(successorBytes), DURABILITY_FIXTURE_SUCCESSOR_RAW_SHA256);
  assert.equal(sha256(canonical(JSON.parse(allowlistBytes))), DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256);
  assert.equal(sha256(allowlistBytes), DURABILITY_FIXTURE_ALLOWLIST_RAW_SHA256);
  assert.equal(JSON.parse(allowlistBytes).allowlist_hash, DURABILITY_FIXTURE_ALLOWLIST_HASH);
});

test('current and historical text scans reject credential-like content without retaining its value', () => {
  for (const scope of ['current', 'history']) {
    assert.throws(() => inspectSecretBuffer(Buffer.from(syntheticCredential()), scope), new RegExp(`${scope}: \\d+ credential-like finding`));
  }
  assert.deepEqual(inspectSecretBuffer(Buffer.from([0, 1, 2]), 'binary'), {
    label: 'binary', binary: true, bytes: 3, finding_count: 0,
  });
});

test('archive member validation rejects traversal, drive paths, backslashes, duplicates, and case collisions', () => {
  assert.equal(validateArchiveMemberNames(['root/', 'root/a.txt', 'root/nested/b.json']).length, 3);
  for (const members of [
    ['../escape'],
    ['C:/escape'],
    ['root\\escape'],
    ['/absolute'],
    ['root/a', 'root/a'],
    ['root/A', 'root/a'],
  ]) assert.throws(() => validateArchiveMemberNames(members), /archive member|archive contains/);
});

test('archive binding requires path and digest in the same canonical JSON object', () => {
  const archivePath = 'evidence/example-run.zip';
  const digest = 'a'.repeat(64);
  const documents = [
    { ref: 'unrelated.json', value: { ref: archivePath, nested: { sha256: digest } } },
    { ref: 'binding.json', value: { run_archive: { ref: archivePath, sha256: digest, bytes: 3 } } },
  ];
  assert.deepEqual(findArchiveBindingRefs(archivePath, digest, documents), ['binding.json']);
  assert.throws(() => findArchiveBindingRefs(archivePath, 'b'.repeat(64), documents), /no path-associated/);
});

test('serial extracted-content scan rejects an archive secret and accepts a clean member manifest', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'phoenix-durability-test-'));
  try {
    await writeFile(path.join(temp, 'trace.txt'), 'bounded evidence\n');
    const clean = await scanExtractedArchive(temp, [{ normalized: 'trace.txt', directory: false }], 'fixture.zip');
    assert.equal(clean.finding_count, 0);
    assert.equal(clean.member_file_count, 1);
    await writeFile(path.join(temp, 'trace.txt'), syntheticCredential());
    await assert.rejects(scanExtractedArchive(temp, [{ normalized: 'trace.txt', directory: false }], 'fixture.zip'), /credential-like finding/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

function policyFixture() {
  const policy = {
    ordinary_git_max_bytes_exclusive: 10,
    governed_extensions: ['.zip'],
    expected_grandfathered_file_count: 1,
    expected_grandfathered_zip_count: 1,
    expected_grandfathered_nonzip_count: 0,
    expected_grandfathered_bytes: 3,
  };
  const baselineEntries = [{ path: 'evidence/a.zip', mode: '100644', type: 'blob', blob_oid: 'aaa', bytes: 3 }];
  const indexEntries = [{ path: 'evidence/a.zip', mode: '100644', blob_oid: 'aaa' }];
  const worktreeEntries = [{ path: 'evidence/a.zip', bytes: 3, blob_oid: 'aaa', sha256: 'ignored' }];
  return { policy, baselineEntries, indexEntries, worktreeEntries };
}

test('forward-only policy accepts exact grandfathered identity', () => {
  assert.equal(evaluateLargeArtifactPolicy(policyFixture()).status, 'pass');
});

test('forward-only policy rejects changed, missing, new ZIP, and new large objects', () => {
  const changed = policyFixture();
  changed.worktreeEntries[0].blob_oid = 'bbb';
  assert.match(evaluateLargeArtifactPolicy(changed).errors.join(';'), /worktree bytes changed/);

  const missing = policyFixture();
  missing.indexEntries = [];
  missing.worktreeEntries = [];
  assert.match(evaluateLargeArtifactPolicy(missing).errors.join(';'), /missing/);

  const zip = policyFixture();
  zip.worktreeEntries.push({ path: 'evidence/new.zip', bytes: 1, blob_oid: 'ccc' });
  assert.match(evaluateLargeArtifactPolicy(zip).errors.join(';'), /new ordinary-Git archive/);

  const large = policyFixture();
  large.worktreeEntries.push({ path: 'evidence/new.bin', bytes: 10, blob_oid: 'ddd' });
  assert.match(evaluateLargeArtifactPolicy(large).errors.join(';'), /new ordinary-Git large object/);
});

test('Git tree parser preserves mode, object, size, and spaced paths', () => {
  const records = parseLsTreeRecords(Buffer.from('100644 blob abcdef   12\tdir/a file.zip\0'));
  assert.deepEqual(records, [{ mode: '100644', type: 'blob', blob_oid: 'abcdef', bytes: 12, path: 'dir/a file.zip' }]);
});

test('origin push validator admits only private origin main:main without destructive flags', async () => {
  const protocol = JSON.parse(await readFile('config/e1-forward-only-durability-hardening-045.json'));
  const valid = { remote: 'origin', refspec: 'main:main', visibility: 'PRIVATE', force: false, delete: false, mirror: false };
  assert.equal(validateOriginPushRequest(valid, protocol).status, 'pass');
  for (const mutation of [
    { remote: 'other' },
    { refspec: '--all' },
    { visibility: 'PUBLIC' },
    { force: true },
    { delete: true },
    { mirror: true },
  ]) assert.throws(() => validateOriginPushRequest({ ...valid, ...mutation }, protocol), /origin push rejected/);
});

test('replication witness rejects dirty state, ref, tracked-byte, and archive drift', () => {
  const source = {
    clean: true,
    head: 'a'.repeat(40),
    refs: ['refs/heads/main ' + 'a'.repeat(40)],
    tracked_manifest_hash: 'b'.repeat(64),
    archive_manifest_hash: 'c'.repeat(64),
    tracked_file_count: 600,
    archive_count: 37,
  };
  assert.equal(compareRepositoryWitnesses(source, structuredClone(source)).status, 'pass');
  for (const mutation of [
    { clean: false },
    { head: 'd'.repeat(40) },
    { refs: [] },
    { tracked_manifest_hash: 'e'.repeat(64) },
    { archive_manifest_hash: 'f'.repeat(64) },
    { tracked_file_count: 599 },
    { archive_count: 36 },
  ]) assert.throws(() => compareRepositoryWitnesses(source, { ...structuredClone(source), ...mutation }), /replica comparison rejected/);
});

test('no-hardlink comparison identifies shared Git object file identities', () => {
  const source = [{ path: 'aa/object', device: '1', inode: '2' }, { path: 'pack/a.pack', device: '1', inode: '3' }];
  const copied = [{ path: 'aa/object', device: '1', inode: '4' }, { path: 'pack/a.pack', device: '1', inode: '5' }];
  assert.deepEqual(findSharedFileIdentities(source, copied), []);
  copied[1].inode = '3';
  assert.deepEqual(findSharedFileIdentities(source, copied), ['pack/a.pack']);
});

test('E1-046 allowlist validates its exact census without retaining raw values', async () => {
  const successor = JSON.parse(await readFile('config/e1-forward-only-durability-fixture-successor-046.json'));
  const allowlist = JSON.parse(await readFile('config/e1-durability-known-fixture-allowlist-046.json'));
  const validated = validateKnownFixtureAllowlist(allowlist, successor);
  assert.equal(validated.recordsByKey.size, 55);
  assert.equal(validated.recordsByArchive.size, 11);
  assert.equal(validated.distinctValues.length, 10);
  assert.equal(validated.occurrenceCount, 1429);
  assert.equal(JSON.stringify(allowlist).includes(syntheticCredential()), false);

  const drift = structuredClone(allowlist);
  drift.records[0].provenance_class = 'ambient_credential';
  drift.allowlist_hash = hashObject(drift, ['allowlist_hash']);
  assert.throws(() => validateKnownFixtureAllowlist(drift, successor), /known-fixture allowlist rejection/);
});

test('E1-046 exact-member classifier reports bound non-live findings and no raw value', () => {
  const bytes = Buffer.from(syntheticCredential());
  const derived = deriveSecretFindingMultiset(bytes, 'fixture');
  assert.equal(derived.occurrence_count, 2);
  assert.equal(JSON.stringify(derived).includes(syntheticCredential()), false);
  const binding = {
    archive_ref: 'evidence/a.zip',
    archive_sha256: 'a'.repeat(64),
    archive_bytes: 100,
    member_path: 'run/test.txt',
    member_sha256: sha256(bytes),
    member_bytes: bytes.length,
  };
  const record = {
    ...binding,
    provenance_class: 'pinned_benchmark_fixture_trace',
    expected_findings: derived.findings,
    expected_finding_occurrences: derived.occurrence_count,
  };
  const contract = { recordsByKey: new Map([[`${binding.archive_ref}\0${binding.member_path}`, record]]) };
  const result = classifyArchiveMemberFindings(binding, bytes, contract);
  assert.equal(result.disposition, 'known_nonlive_fixture_findings');
  assert.equal(result.occurrence_count, 2);
});

test('E1-046 exact-member classifier rejects every binding and finding drift class', () => {
  const bytes = Buffer.from(syntheticCredential());
  const derived = deriveSecretFindingMultiset(bytes, 'fixture');
  const binding = {
    archive_ref: 'evidence/a.zip',
    archive_sha256: 'a'.repeat(64),
    archive_bytes: 100,
    member_path: 'run/test.txt',
    member_sha256: sha256(bytes),
    member_bytes: bytes.length,
  };
  const record = {
    ...binding,
    provenance_class: 'pinned_benchmark_fixture_trace',
    expected_findings: derived.findings,
    expected_finding_occurrences: derived.occurrence_count,
  };
  const makeContract = value => ({ recordsByKey: new Map([[`${value.archive_ref}\0${value.member_path}`, value]]) });
  for (const [field, value] of [
    ['archive_sha256', 'b'.repeat(64)],
    ['archive_bytes', 101],
    ['member_sha256', 'c'.repeat(64)],
    ['member_bytes', bytes.length + 1],
  ]) {
    const changed = { ...record, [field]: value };
    assert.throws(() => classifyArchiveMemberFindings(binding, bytes, makeContract(changed)), /known non-live fixture rejection/);
  }
  const moved = { ...record, member_path: 'run/moved.txt' };
  assert.throws(() => classifyArchiveMemberFindings(binding, bytes, makeContract(moved)), /unclassified credential-like/);

  const countDrift = structuredClone(record);
  countDrift.expected_findings[0].occurrences += 1;
  assert.throws(() => classifyArchiveMemberFindings(binding, bytes, makeContract(countDrift)), /finding multiset drift/);

  const valueDrift = Buffer.from(`${syntheticCredential()}x`);
  assert.throws(() => classifyArchiveMemberFindings({ ...binding, member_sha256: sha256(valueDrift), member_bytes: valueDrift.length }, valueDrift, makeContract(record)), /known non-live fixture rejection/);
  assert.throws(() => classifyArchiveMemberFindings(binding, bytes, { recordsByKey: new Map() }), /unclassified credential-like/);
  assert.throws(() => classifyArchiveMemberFindings(binding, Buffer.from('clean\n'), makeContract(record)), /expected known non-live findings are missing/);
  assert.throws(() => classifyArchiveMemberFindings(binding, Buffer.from([0, 1]), makeContract(record)), /became binary/);
});
