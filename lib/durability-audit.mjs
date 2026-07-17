import { createHash } from 'node:crypto';
import { execFile, execFileSync, spawn } from 'node:child_process';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
} from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { scanSecretText } from './repository-policy.mjs';

const execFileAsync = promisify(execFile);

export const DURABILITY_PROTOCOL_REF = 'config/e1-forward-only-durability-hardening-045.json';
export const DURABILITY_PROTOCOL_CANONICAL_SHA256 = '379adfcf13400dd8f7dfb3354108898594dadde3bd0a2a80bd036e5a21052c22';
export const DURABILITY_PROTOCOL_RAW_SHA256 = '70fe193a8cf7cf7af90ba05f0334684bdad8ae4ee8698245b69dd95a526104b6';
export const LARGE_ARTIFACT_POLICY_REF = 'fixtures/s4c-durability/large-artifact-policy-v1.json';
export const LARGE_ARTIFACT_POLICY_CANONICAL_SHA256 = '0241b030d3e3fc132c48d3cfab8ea6c1cd2f4b84cee052d2dd097ba45fba921b';
export const LARGE_ARTIFACT_POLICY_RAW_SHA256 = 'b8d6191b9d1a3db4b179a3c82140096e38dfcacfe1c753269f2ef14d338722fd';
export const DURABILITY_FIXTURE_SUCCESSOR_REF = 'config/e1-forward-only-durability-fixture-successor-046.json';
export const DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256 = '8e9f6bbe56e9d2bc4cca77f4ff2a91b8a49cef95153bcbd81f330b72f44ec663';
export const DURABILITY_FIXTURE_SUCCESSOR_RAW_SHA256 = '5e96f1de9c328935466cc00f39eef50fe979ba4aa8f46132c50be7f774b1ebeb';
export const DURABILITY_FIXTURE_ALLOWLIST_REF = 'config/e1-durability-known-fixture-allowlist-046.json';
export const DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256 = '84bc751983087f117c840c40c0ab51712c151ddd166945f26de3dede664ab0d9';
export const DURABILITY_FIXTURE_ALLOWLIST_RAW_SHA256 = '90a2e80b943f9b940f84369e9a59d15061fc23cb29aee5e070dc6423abd69191';
export const DURABILITY_FIXTURE_ALLOWLIST_HASH = 'bbed19eac0a0dc6fda7dfa54cbdca986011ff8319ef8758dde27447b94718bc7';
export const DURABILITY_RETAINED_MANIFEST_REF = 'knowledge-packets/kp-002-delegation-economics/evidence/durability-hardening-v1/manifest.json';
export const DURABILITY_RETAINED_MANIFEST_RAW_SHA256 = '600fcdc74a88e162d607e9f75501e2033cc664b1f767162d80c1a6a1c4d6b984';
export const DURABILITY_RETAINED_MANIFEST_HASH = '54d4add4ed6a966e20450f22226b0f1d6cb0219224331b637447b424592b602e';
export const DURABILITY_RETAINED_GENERATION_COMMIT = 'bdc1cd05a2899583a6f540bcb2a55c2b1352f1c3';

const SECRET_FINDING_SPECS = [
  { kind: 'private_key', pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, valueGroup: 0 },
  {
    kind: 'credential_assignment',
    pattern: /\b(?:OPENAI|ANTHROPIC|AZURE_OPENAI|GEMINI|GITHUB|AWS)_?[A-Z_]*(?:KEY|TOKEN|SECRET|PASSWORD)\s*[:=]\s*["']?([^\s"']{8,})/gi,
    valueGroup: 1,
  },
  { kind: 'sk_token', pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g, valueGroup: 0 },
  { kind: 'github_token', pattern: /\bghp_[A-Za-z0-9]{20,}\b/g, valueGroup: 0 },
];

function normalizeRepoPath(value) {
  return String(value).replaceAll('\\', '/');
}

function git(args, root, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: options.encoding ?? 'utf8',
    input: options.input,
    maxBuffer: options.maxBuffer ?? 1024 * 1024 * 128,
  });
}

export function inspectSecretBuffer(bytes, label = 'buffer') {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(bytes);
  if (bytes.includes(0)) return { label, binary: true, bytes: bytes.length, finding_count: 0 };
  const findings = scanSecretText(bytes.toString('utf8'));
  if (findings.length) throw new Error(`${label}: ${findings.length} credential-like finding(s)`);
  return { label, binary: false, bytes: bytes.length, finding_count: 0 };
}

function assignmentKey(value) {
  return value.match(/\b(?:OPENAI|ANTHROPIC|AZURE_OPENAI|GEMINI|GITHUB|AWS)_?[A-Z_]*(?:KEY|TOKEN|SECRET|PASSWORD)/i)?.[0]?.toUpperCase() || null;
}

export function deriveSecretFindingMultiset(bytes, label = 'buffer') {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(bytes);
  if (bytes.includes(0)) return { binary: true, findings: [], occurrence_count: 0, distinct_value_hashes: [] };
  const text = bytes.toString('utf8');
  const frozen = scanSecretText(text);
  const classified = [];
  const scannerIdentity = [];
  for (const spec of SECRET_FINDING_SPECS) {
    spec.pattern.lastIndex = 0;
    for (const match of text.matchAll(spec.pattern)) {
      const value = match[spec.valueGroup] || match[0];
      if (/<(?:redacted|placeholder)>/i.test(value) || /example|dummy|test-value/i.test(value)) continue;
      scannerIdentity.push({ index: match.index, pattern: spec.pattern.source });
      classified.push({
        kind: spec.kind,
        key: spec.kind === 'credential_assignment' ? assignmentKey(match[0]) : null,
        value_sha256: sha256(value),
        value_length: value.length,
      });
    }
  }
  if (canonical(scannerIdentity) !== canonical(frozen)) {
    throw new Error(`${label}: finding classifier differs from frozen scanSecretText output`);
  }
  const grouped = new Map();
  for (const finding of classified) {
    const key = canonical(finding);
    grouped.set(key, (grouped.get(key) || 0) + 1);
  }
  const findings = [...grouped.entries()].map(([key, occurrences]) => ({
    ...JSON.parse(key),
    occurrences,
  })).sort((a, b) => canonical(a).localeCompare(canonical(b)));
  return {
    binary: false,
    findings,
    occurrence_count: classified.length,
    distinct_value_hashes: [...new Set(classified.map(item => item.value_sha256))].sort(),
  };
}

function fixtureRecordKey(archiveRef, memberPath) {
  return `${normalizeRepoPath(archiveRef)}\0${normalizeRepoPath(memberPath)}`;
}

export function validateKnownFixtureAllowlist(allowlist, successor) {
  const errors = [];
  if (allowlist.kind !== 'proposed_exact_nonlive_fixture_allowlist_v1') errors.push('allowlist kind drift');
  if (allowlist.predecessor_protocol_canonical_sha256 !== DURABILITY_PROTOCOL_CANONICAL_SHA256) errors.push('allowlist predecessor drift');
  if (allowlist.allowlist_hash !== hashObject(allowlist, ['allowlist_hash'])) errors.push('allowlist self-hash drift');
  if (successor.allowlist.allowlist_hash !== allowlist.allowlist_hash) errors.push('successor allowlist hash drift');
  if (successor.allowlist.canonical_sha256 !== DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256) errors.push('successor allowlist canonical seal drift');
  if (successor.predecessor.protocol_canonical_sha256 !== DURABILITY_PROTOCOL_CANONICAL_SHA256) errors.push('successor predecessor drift');
  const allowedClasses = new Set(successor.classification_contract.allowed_provenance_classes);
  const recordsByKey = new Map();
  const recordsByArchive = new Map();
  const distinctValues = new Set();
  let occurrenceCount = 0;
  for (const record of allowlist.records || []) {
    const key = fixtureRecordKey(record.archive_ref, record.member_path);
    if (recordsByKey.has(key)) errors.push(`duplicate fixture record: ${record.archive_ref}::${record.member_path}`);
    if (!allowedClasses.has(record.provenance_class)) errors.push(`unknown fixture provenance class: ${record.provenance_class}`);
    if (!/^[0-9a-f]{64}$/.test(record.archive_sha256) || !/^[0-9a-f]{64}$/.test(record.member_sha256)) errors.push(`invalid fixture SHA-256: ${record.member_path}`);
    if (!Number.isSafeInteger(record.archive_bytes) || record.archive_bytes <= 0 || !Number.isSafeInteger(record.member_bytes) || record.member_bytes <= 0) errors.push(`invalid fixture bytes: ${record.member_path}`);
    const expectedOccurrences = (record.expected_findings || []).reduce((sum, finding) => {
      if (!['private_key', 'credential_assignment', 'sk_token', 'github_token'].includes(finding.kind)) errors.push(`invalid finding kind: ${record.member_path}`);
      if (!/^[0-9a-f]{64}$/.test(finding.value_sha256) || !Number.isSafeInteger(finding.value_length) || finding.value_length <= 0 || !Number.isSafeInteger(finding.occurrences) || finding.occurrences <= 0) errors.push(`invalid finding binding: ${record.member_path}`);
      distinctValues.add(finding.value_sha256);
      return sum + finding.occurrences;
    }, 0);
    if (expectedOccurrences !== record.expected_finding_occurrences) errors.push(`fixture occurrence subtotal drift: ${record.member_path}`);
    occurrenceCount += expectedOccurrences;
    recordsByKey.set(key, record);
    if (!recordsByArchive.has(record.archive_ref)) recordsByArchive.set(record.archive_ref, []);
    recordsByArchive.get(record.archive_ref).push(record);
  }
  if (recordsByKey.size !== allowlist.affected_member_count || recordsByArchive.size !== allowlist.affected_archive_count
    || distinctValues.size !== allowlist.distinct_value_hash_count || occurrenceCount !== allowlist.expected_finding_occurrences) {
    errors.push('fixture allowlist census drift');
  }
  if (recordsByKey.size !== successor.allowlist.affected_member_count || recordsByArchive.size !== successor.allowlist.affected_archive_count
    || distinctValues.size !== successor.allowlist.distinct_value_hash_count || occurrenceCount !== successor.allowlist.expected_finding_occurrences) {
    errors.push('fixture allowlist differs from successor census');
  }
  if (errors.length) throw new Error(`known-fixture allowlist rejection: ${errors.join('; ')}`);
  return { allowlist, successor, recordsByKey, recordsByArchive, distinctValues: [...distinctValues].sort(), occurrenceCount };
}

export function classifyArchiveMemberFindings(binding, bytes, fixtureContract) {
  const record = fixtureContract.recordsByKey.get(fixtureRecordKey(binding.archive_ref, binding.member_path));
  const derived = deriveSecretFindingMultiset(bytes, `archive:${binding.archive_ref}:${binding.member_path}`);
  if (derived.binary) {
    if (record) throw new Error(`${binding.member_path}: allowlisted finding member became binary`);
    return { disposition: 'binary_no_text_scan', occurrence_count: 0, distinct_value_hashes: [], provenance_class: null };
  }
  if (derived.occurrence_count === 0) {
    if (record) throw new Error(`${binding.member_path}: expected known non-live findings are missing`);
    return { disposition: 'credential_clean', occurrence_count: 0, distinct_value_hashes: [], provenance_class: null };
  }
  if (!record) throw new Error(`${binding.member_path}: unclassified credential-like finding(s)`);
  const errors = [];
  for (const field of ['archive_ref', 'archive_sha256', 'archive_bytes', 'member_path', 'member_sha256', 'member_bytes']) {
    if (record[field] !== binding[field]) errors.push(`${field} drift`);
  }
  if (canonical(record.expected_findings) !== canonical(derived.findings)) errors.push('finding multiset drift');
  if (record.expected_finding_occurrences !== derived.occurrence_count) errors.push('finding occurrence count drift');
  if (errors.length) throw new Error(`${binding.member_path}: known non-live fixture rejection: ${errors.join('; ')}`);
  return {
    disposition: 'known_nonlive_fixture_findings',
    occurrence_count: derived.occurrence_count,
    distinct_value_hashes: derived.distinct_value_hashes,
    provenance_class: record.provenance_class,
  };
}

export function validateArchiveMemberNames(memberNames) {
  if (!Array.isArray(memberNames) || memberNames.length === 0) throw new Error('archive has no members');
  const exact = new Set();
  const folded = new Map();
  const validated = [];
  for (const raw of memberNames) {
    const value = String(raw);
    if (!value || /[\0\r\n]/.test(value)) throw new Error('archive member has an empty or control-character path');
    if (value.includes('\\')) throw new Error(`archive member uses a backslash path: ${value}`);
    if (value.startsWith('/') || value.startsWith('//') || /^[A-Za-z]:/.test(value)) {
      throw new Error(`archive member is absolute or drive-qualified: ${value}`);
    }
    const parts = value.split('/');
    if (parts.some(part => part === '..')) throw new Error(`archive member traverses its root: ${value}`);
    const normalized = parts.filter(part => part !== '' && part !== '.').join('/');
    if (!normalized) throw new Error(`archive member resolves to its root: ${value}`);
    const collisionKey = normalized.toLowerCase();
    if (exact.has(value)) throw new Error(`archive contains duplicate member: ${value}`);
    if (folded.has(collisionKey) && folded.get(collisionKey) !== value) {
      throw new Error(`archive contains a case-insensitive member collision: ${folded.get(collisionKey)} / ${value}`);
    }
    exact.add(value);
    folded.set(collisionKey, value);
    validated.push({ raw: value, normalized, directory: value.endsWith('/') });
  }
  return validated;
}

function objectHasDirectArchiveBinding(node, normalizedPath, basename, digest) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
  const strings = Object.values(node).filter(value => typeof value === 'string');
  const hasPath = strings.some(value => {
    const normalized = normalizeRepoPath(value);
    return normalized === normalizedPath || normalized === basename || normalized.endsWith(`/${basename}`);
  });
  const hasDigest = strings.some(value => value.toLowerCase() === digest);
  return hasPath && hasDigest;
}

export function findArchiveBindingRefs(archivePath, archiveSha256, documents) {
  const normalizedPath = normalizeRepoPath(archivePath);
  const basename = path.posix.basename(normalizedPath);
  const digest = String(archiveSha256).toLowerCase();
  const refs = [];
  for (const document of documents) {
    let found = false;
    const visit = value => {
      if (found || !value || typeof value !== 'object') return;
      if (objectHasDirectArchiveBinding(value, normalizedPath, basename, digest)) {
        found = true;
        return;
      }
      for (const child of Object.values(value)) visit(child);
    };
    visit(document.value);
    if (found) refs.push(normalizeRepoPath(document.ref));
  }
  if (refs.length === 0) throw new Error(`${normalizedPath}: no path-associated canonical JSON SHA-256 binding`);
  return refs.sort();
}

export function parseLsTreeRecords(bytes) {
  return Buffer.from(bytes).toString('utf8').split('\0').filter(Boolean).map(line => {
    const match = /^(\d+) ([^ ]+) ([0-9a-f]+)\s+(-|\d+)\t([\s\S]+)$/.exec(line);
    if (!match) throw new Error(`cannot parse git ls-tree record: ${line}`);
    return {
      mode: match[1],
      type: match[2],
      blob_oid: match[3],
      bytes: match[4] === '-' ? null : Number(match[4]),
      path: normalizeRepoPath(match[5]),
    };
  });
}

export function evaluateLargeArtifactPolicy({ policy, baselineEntries, indexEntries, worktreeEntries }) {
  const errors = [];
  const threshold = policy.ordinary_git_max_bytes_exclusive;
  const governedExtensions = new Set(policy.governed_extensions.map(value => value.toLowerCase()));
  const governed = baselineEntries.filter(entry => entry.type === 'blob'
    && (governedExtensions.has(path.posix.extname(entry.path).toLowerCase()) || entry.bytes >= threshold));
  const governedBytes = governed.reduce((sum, entry) => sum + entry.bytes, 0);
  const zipCount = governed.filter(entry => governedExtensions.has(path.posix.extname(entry.path).toLowerCase())).length;
  if (governed.length !== policy.expected_grandfathered_file_count) errors.push(`grandfather count ${governed.length} != ${policy.expected_grandfathered_file_count}`);
  if (zipCount !== policy.expected_grandfathered_zip_count) errors.push(`grandfather ZIP count ${zipCount} != ${policy.expected_grandfathered_zip_count}`);
  if (governed.length - zipCount !== policy.expected_grandfathered_nonzip_count) errors.push('grandfather non-ZIP count drift');
  if (governedBytes !== policy.expected_grandfathered_bytes) errors.push(`grandfather bytes ${governedBytes} != ${policy.expected_grandfathered_bytes}`);

  const index = new Map(indexEntries.map(entry => [entry.path, entry]));
  const worktree = new Map(worktreeEntries.map(entry => [entry.path, entry]));
  const grandfatherPaths = new Set(governed.map(entry => entry.path));
  for (const baseline of governed) {
    const staged = index.get(baseline.path);
    const current = worktree.get(baseline.path);
    if (!staged) errors.push(`${baseline.path}: grandfathered path missing from index`);
    else if (staged.mode !== baseline.mode || staged.blob_oid !== baseline.blob_oid) errors.push(`${baseline.path}: grandfathered index identity changed`);
    if (!current) errors.push(`${baseline.path}: grandfathered path missing from worktree`);
    else if (current.bytes !== baseline.bytes || current.blob_oid !== baseline.blob_oid) errors.push(`${baseline.path}: grandfathered worktree bytes changed`);
  }
  for (const current of worktreeEntries) {
    if (grandfatherPaths.has(current.path)) continue;
    const governedExtension = governedExtensions.has(path.posix.extname(current.path).toLowerCase());
    if (governedExtension || current.bytes >= threshold) {
      errors.push(`${current.path}: new ordinary-Git ${governedExtension ? 'archive' : 'large object'} is forbidden`);
    }
  }
  return {
    status: errors.length ? 'rejected' : 'pass',
    errors,
    governed,
    governed_bytes: governedBytes,
    governed_zip_count: zipCount,
  };
}

export function validateOriginPushRequest(request, protocol) {
  const errors = [];
  if (request.remote !== protocol.origin_push_contract.allowed_remote) errors.push('push remote differs from frozen origin');
  if (request.refspec !== protocol.origin_push_contract.allowed_refspec) errors.push('push refspec differs from frozen main:main');
  if (request.visibility !== protocol.origin_push_contract.required_visibility) errors.push('origin is not private');
  if (request.force !== false) errors.push('force push is forbidden');
  if (request.delete !== false) errors.push('delete push is forbidden');
  if (request.mirror !== false) errors.push('mirror push is forbidden');
  if (errors.length) throw new Error(`origin push rejected: ${errors.join('; ')}`);
  return { status: 'pass', remote: request.remote, refspec: request.refspec, visibility: request.visibility };
}

export function compareRepositoryWitnesses(source, replica) {
  const errors = [];
  if (!source.clean) errors.push('source witness is dirty');
  if (!replica.clean) errors.push('replica witness is dirty');
  if (source.head !== replica.head) errors.push('HEAD drift');
  if (canonical(source.refs) !== canonical(replica.refs)) errors.push('local ref drift');
  if (source.tracked_manifest_hash !== replica.tracked_manifest_hash) errors.push('tracked manifest drift');
  if (source.archive_manifest_hash !== replica.archive_manifest_hash) errors.push('archive manifest drift');
  if (source.tracked_file_count !== replica.tracked_file_count) errors.push('tracked file count drift');
  if (source.archive_count !== replica.archive_count) errors.push('archive count drift');
  if (errors.length) throw new Error(`replica comparison rejected: ${errors.join('; ')}`);
  return {
    status: 'pass',
    head: source.head,
    tracked_manifest_hash: source.tracked_manifest_hash,
    archive_manifest_hash: source.archive_manifest_hash,
  };
}

async function hashFileIdentities(file, bytes) {
  const gitHash = createHash('sha1');
  gitHash.update(`blob ${bytes}\0`);
  const contentHash = createHash('sha256');
  let observed = 0;
  for await (const chunk of createReadStream(file)) {
    observed += chunk.length;
    gitHash.update(chunk);
    contentHash.update(chunk);
  }
  if (observed !== bytes) throw new Error(`${file}: size changed while hashing`);
  return { blob_oid: gitHash.digest('hex'), sha256: contentHash.digest('hex') };
}

function parseIndexEntries(bytes) {
  return Buffer.from(bytes).toString('utf8').split('\0').filter(Boolean).map(line => {
    const match = /^(\d+) ([0-9a-f]+) (\d)\t([\s\S]+)$/.exec(line);
    if (!match) throw new Error(`cannot parse git index record: ${line}`);
    if (match[3] !== '0') throw new Error(`${match[4]}: unmerged index stage ${match[3]}`);
    return { mode: match[1], blob_oid: match[2], path: normalizeRepoPath(match[4]) };
  });
}

async function currentWorktreeEntries(root) {
  const names = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z'], root, { encoding: 'buffer' })
    .toString('utf8').split('\0').filter(Boolean).map(normalizeRepoPath).sort();
  const entries = [];
  for (const relative of names) {
    const file = path.resolve(root, relative);
    let stat;
    try { stat = await lstat(file); } catch { continue; }
    if (!stat.isFile() || stat.isSymbolicLink()) continue;
    const identities = await hashFileIdentities(file, stat.size);
    entries.push({ path: relative, bytes: stat.size, ...identities });
  }
  return entries;
}

export async function buildRepositoryWitness(root) {
  const status = git(['status', '--porcelain'], root).trim();
  const head = git(['rev-parse', 'HEAD'], root).trim();
  const refs = git(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/tags'], root)
    .split(/\r?\n/).filter(Boolean).sort();
  const indexEntries = parseIndexEntries(git(['ls-files', '-s', '-z'], root, { encoding: 'buffer' }));
  const files = [];
  for (const entry of indexEntries.sort((a, b) => a.path.localeCompare(b.path))) {
    const absolute = path.resolve(root, entry.path);
    const stat = await lstat(absolute);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`${entry.path}: witness path is not a regular file`);
    const identity = await hashFileIdentities(absolute, stat.size);
    if (identity.blob_oid !== entry.blob_oid) throw new Error(`${entry.path}: witness worktree differs from index`);
    files.push({ path: entry.path, mode: entry.mode, blob_oid: entry.blob_oid, bytes: stat.size, sha256: identity.sha256 });
  }
  const archives = files.filter(item => path.posix.extname(item.path).toLowerCase() === '.zip');
  return {
    schema_version: 1,
    kind: 'repository-replication-witness-v1',
    clean: status.length === 0,
    head,
    refs,
    tracked_file_count: files.length,
    tracked_manifest_hash: sha256(canonical(files)),
    archive_count: archives.length,
    archive_manifest_hash: sha256(canonical(archives)),
  };
}

export function findSharedFileIdentities(sourceFiles, replicaFiles) {
  const replica = new Map(replicaFiles.map(item => [item.path, item]));
  return sourceFiles.filter(item => {
    const other = replica.get(item.path);
    return other && item.device === other.device && item.inode === other.inode;
  }).map(item => item.path).sort();
}

export async function listGitObjectFileIdentities(root) {
  const gitDirectory = path.resolve(root, git(['rev-parse', '--git-dir'], root).trim());
  const objectRoot = path.join(gitDirectory, 'objects');
  const records = [];
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(absolute);
      else if (entry.isFile()) {
        const stat = await lstat(absolute, { bigint: true });
        records.push({
          path: normalizeRepoPath(path.relative(objectRoot, absolute)),
          device: stat.dev.toString(),
          inode: stat.ino.toString(),
          links: stat.nlink.toString(),
        });
      }
    }
  }
  await visit(objectRoot);
  return records;
}

export async function verifyLargeArtifactPolicy(root, policy) {
  if (policy.grandfather_source_commit !== '7c1de7136c4110673d8ed3541bb89cbd41b7557d') {
    throw new Error('large-artifact policy baseline commit drift');
  }
  const baselineEntries = parseLsTreeRecords(git([
    'ls-tree', '-rl', '-z', policy.grandfather_source_commit,
  ], root, { encoding: 'buffer' }));
  const indexEntries = parseIndexEntries(git(['ls-files', '-s', '-z'], root, { encoding: 'buffer' }));
  const worktreeEntries = await currentWorktreeEntries(root);
  const result = evaluateLargeArtifactPolicy({ policy, baselineEntries, indexEntries, worktreeEntries });
  if (result.errors.length) throw new Error(`large-artifact policy rejection: ${result.errors.join('; ')}`);
  const byPath = new Map(worktreeEntries.map(entry => [entry.path, entry]));
  const files = result.governed.map(entry => ({
    path: entry.path,
    mode: entry.mode,
    blob_oid: entry.blob_oid,
    bytes: entry.bytes,
    sha256: byPath.get(entry.path).sha256,
    extension_class: path.posix.extname(entry.path).toLowerCase() === '.zip' ? 'zip' : 'nonzip_at_or_above_threshold',
  }));
  const inventory = {
    schema_version: 1,
    kind: 'forward-only-large-object-inventory-v1',
    policy_ref: LARGE_ARTIFACT_POLICY_REF,
    policy_canonical_sha256: LARGE_ARTIFACT_POLICY_CANONICAL_SHA256,
    grandfather_source_commit: policy.grandfather_source_commit,
    threshold_bytes: policy.ordinary_git_max_bytes_exclusive,
    file_count: files.length,
    zip_count: files.filter(item => item.extension_class === 'zip').length,
    nonzip_count: files.filter(item => item.extension_class !== 'zip').length,
    total_bytes: files.reduce((sum, item) => sum + item.bytes, 0),
    backend_status: 'none_admitted',
    files,
    result_hash: '',
  };
  inventory.result_hash = hashObject(inventory, ['result_hash']);
  return inventory;
}

export async function scanCurrentTrackedText(root) {
  const names = git(['ls-files', '-z'], root, { encoding: 'buffer' }).toString('utf8').split('\0').filter(Boolean).map(normalizeRepoPath).sort();
  const result = { file_count: names.length, text_file_count: 0, binary_file_count: 0, text_bytes: 0, binary_bytes: 0, finding_count: 0 };
  for (const relative of names) {
    const bytes = await readFile(path.resolve(root, relative));
    const scan = inspectSecretBuffer(bytes, `tracked:${relative}`);
    if (scan.binary) {
      result.binary_file_count += 1;
      result.binary_bytes += scan.bytes;
    } else {
      result.text_file_count += 1;
      result.text_bytes += scan.bytes;
    }
  }
  return result;
}

function reachableObjectRecords(root) {
  const lines = git(['rev-list', '--objects', '--all'], root).split(/\r?\n/).filter(Boolean);
  const pathsByOid = new Map();
  for (const line of lines) {
    const separator = line.indexOf(' ');
    const oid = separator === -1 ? line : line.slice(0, separator);
    const objectPath = separator === -1 ? null : normalizeRepoPath(line.slice(separator + 1));
    if (!pathsByOid.has(oid)) pathsByOid.set(oid, []);
    if (objectPath) pathsByOid.get(oid).push(objectPath);
  }
  const input = `${[...pathsByOid.keys()].join('\n')}\n`;
  const checked = git(['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'], root, { input });
  return checked.split(/\r?\n/).filter(Boolean).map(line => {
    const [oid, type, size] = line.split(' ');
    return { oid, type, bytes: Number(size), paths: [...new Set(pathsByOid.get(oid) || [])].sort() };
  });
}

async function consumeCatFileBatch(root, objects, onBlob) {
  const child = spawn('git', ['cat-file', '--batch'], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { stderr += chunk; });
  child.stdin.end(`${objects.map(item => item.oid).join('\n')}\n`);
  let pending = Buffer.alloc(0);
  let current = null;
  let consumed = 0;
  try {
    for await (const chunk of child.stdout) {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      while (true) {
        if (!current) {
          const newline = pending.indexOf(10);
          if (newline === -1) break;
          const header = pending.subarray(0, newline).toString('utf8');
          pending = pending.subarray(newline + 1);
          const match = /^([0-9a-f]+) blob (\d+)$/.exec(header);
          if (!match) throw new Error(`unexpected git cat-file header: ${header}`);
          current = { oid: match[1], bytes: Number(match[2]) };
          if (current.oid !== objects[consumed]?.oid || current.bytes !== objects[consumed]?.bytes) {
            throw new Error(`git cat-file object identity drift at ${current.oid}`);
          }
        }
        if (pending.length < current.bytes + 1) break;
        if (pending[current.bytes] !== 10) throw new Error(`git cat-file framing error at ${current.oid}`);
        const content = pending.subarray(0, current.bytes);
        pending = pending.subarray(current.bytes + 1);
        await onBlob(objects[consumed], content);
        consumed += 1;
        current = null;
      }
    }
  } catch (error) {
    child.kill();
    throw error;
  }
  const exitCode = await exit;
  if (exitCode !== 0) throw new Error(`git cat-file --batch failed (${exitCode}): ${stderr.trim()}`);
  if (current || pending.length || consumed !== objects.length) throw new Error('git cat-file batch ended before every reachable blob was scanned');
}

export async function scanReachableHistory(root) {
  const records = reachableObjectRecords(root);
  const blobs = records.filter(item => item.type === 'blob').sort((a, b) => a.oid.localeCompare(b.oid));
  const result = {
    reachable_object_count: records.length,
    unique_blob_count: blobs.length,
    text_blob_count: 0,
    binary_blob_count: 0,
    text_bytes: 0,
    binary_bytes: 0,
    historical_zip_blob_count: 0,
    finding_count: 0,
  };
  await consumeCatFileBatch(root, blobs, async (record, bytes) => {
    const scan = inspectSecretBuffer(bytes, `history:${record.oid}`);
    if (record.paths.some(value => path.posix.extname(value).toLowerCase() === '.zip')) result.historical_zip_blob_count += 1;
    if (scan.binary) {
      result.binary_blob_count += 1;
      result.binary_bytes += scan.bytes;
    } else {
      result.text_blob_count += 1;
      result.text_bytes += scan.bytes;
    }
  });
  return result;
}

async function walkExtractedFiles(root) {
  const files = [];
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      const stat = await lstat(absolute);
      if (stat.isSymbolicLink()) throw new Error(`extracted archive contains a link: ${absolute}`);
      if (stat.isDirectory()) await visit(absolute);
      else if (stat.isFile()) files.push({ absolute, relative: normalizeRepoPath(path.relative(root, absolute)), bytes: stat.size });
      else throw new Error(`extracted archive contains a non-regular entry: ${absolute}`);
    }
  }
  await visit(root);
  return files;
}

function classifyArchiveMember(memberPath) {
  if (/(^|\/)(?:node_modules|plugins?|packages?|vendor)(\/|$)|(^|\/)(?:license|copying)(?:\.|$)/i.test(memberPath)) return 'third_party_or_package_surface';
  if (/(?:prompt|response|transcript|tool(?:-|_)?output|candidate|session|ledger|events?|result|receipt)/i.test(memberPath)) return 'private_research_trace';
  return 'other_private_archive_content';
}

export async function scanExtractedArchive(root, expectedMembers, archiveLabel, options = {}) {
  const expectedFiles = new Set(expectedMembers.filter(item => !item.directory).map(item => item.normalized));
  const files = await walkExtractedFiles(root);
  const actualFiles = new Set(files.map(item => item.relative));
  for (const expected of expectedFiles) if (!actualFiles.has(expected)) throw new Error(`${archiveLabel}: extracted member missing: ${expected}`);
  for (const actual of actualFiles) if (!expectedFiles.has(actual)) throw new Error(`${archiveLabel}: unexpected extracted member: ${actual}`);
  const records = [];
  const classificationCounts = {
    private_research_trace: 0,
    third_party_or_package_surface: 0,
    other_private_archive_content: 0,
  };
  let textCount = 0;
  let binaryCount = 0;
  let totalBytes = 0;
  let credentialCleanCount = 0;
  let knownFindingMemberCount = 0;
  let knownFindingOccurrenceCount = 0;
  const knownFindingValueHashes = new Set();
  const provenanceClassCounts = {};
  const classifiedMemberPaths = new Set();
  for (const file of files) {
    const bytes = await readFile(file.absolute);
    const memberSha256 = sha256(bytes);
    const scan = options.fixtureContract
      ? classifyArchiveMemberFindings({
        archive_ref: options.archiveIdentity.ref,
        archive_sha256: options.archiveIdentity.sha256,
        archive_bytes: options.archiveIdentity.bytes,
        member_path: file.relative,
        member_sha256: memberSha256,
        member_bytes: bytes.length,
      }, bytes, options.fixtureContract)
      : inspectSecretBuffer(bytes, `archive:${archiveLabel}:${file.relative}`);
    const classification = classifyArchiveMember(file.relative);
    classificationCounts[classification] += 1;
    if (options.fixtureContract) {
      if (scan.disposition === 'binary_no_text_scan') binaryCount += 1;
      else textCount += 1;
      if (scan.disposition === 'credential_clean') credentialCleanCount += 1;
      if (scan.disposition === 'known_nonlive_fixture_findings') {
        knownFindingMemberCount += 1;
        knownFindingOccurrenceCount += scan.occurrence_count;
        classifiedMemberPaths.add(file.relative);
        for (const digest of scan.distinct_value_hashes) knownFindingValueHashes.add(digest);
        provenanceClassCounts[scan.provenance_class] = (provenanceClassCounts[scan.provenance_class] || 0) + 1;
      }
    } else if (scan.binary) binaryCount += 1;
    else {
      textCount += 1;
      credentialCleanCount += 1;
    }
    totalBytes += bytes.length;
    records.push({
      path: file.relative,
      bytes: bytes.length,
      sha256: memberSha256,
      binary: options.fixtureContract ? scan.disposition === 'binary_no_text_scan' : scan.binary,
      classification,
      credential_disposition: options.fixtureContract ? scan.disposition : (scan.binary ? 'binary_no_text_scan' : 'credential_clean'),
    });
  }
  if (options.fixtureContract) {
    const expected = options.fixtureContract.recordsByArchive.get(options.archiveIdentity.ref) || [];
    for (const record of expected) {
      if (!classifiedMemberPaths.has(record.member_path)) throw new Error(`${archiveLabel}: allowlisted member was not classified: ${record.member_path}`);
    }
  }
  return {
    member_file_count: records.length,
    text_member_count: textCount,
    binary_member_count: binaryCount,
    extracted_bytes: totalBytes,
    classification_counts: classificationCounts,
    member_manifest_sha256: sha256(canonical(records)),
    credential_clean_member_count: credentialCleanCount,
    known_nonlive_finding_member_count: knownFindingMemberCount,
    known_nonlive_finding_occurrence_count: knownFindingOccurrenceCount,
    known_nonlive_distinct_value_hashes: [...knownFindingValueHashes].sort(),
    provenance_class_counts: Object.fromEntries(Object.entries(provenanceClassCounts).sort(([a], [b]) => a.localeCompare(b))),
    finding_count: knownFindingOccurrenceCount,
    unclassified_finding_count: 0,
  };
}

async function loadCanonicalJsonDocuments(root) {
  const refs = git(['ls-files', '-z', '--', '*.json'], root, { encoding: 'buffer' }).toString('utf8').split('\0').filter(Boolean).map(normalizeRepoPath).sort();
  const documents = [];
  for (const ref of refs) documents.push({ ref, value: JSON.parse(await readFile(path.resolve(root, ref), 'utf8')) });
  return documents;
}

async function inspectArchive(root, archiveRef, documents, tempRoot, fixtureContract) {
  const archiveFile = path.resolve(root, archiveRef);
  const stat = await lstat(archiveFile);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`${archiveRef}: archive must be a regular file`);
  const identity = await hashFileIdentities(archiveFile, stat.size);
  const allowlistedRecords = fixtureContract.recordsByArchive.get(archiveRef) || [];
  for (const record of allowlistedRecords) {
    if (record.archive_sha256 !== identity.sha256 || record.archive_bytes !== stat.size) {
      throw new Error(`${archiveRef}: known-fixture archive identity drift`);
    }
  }
  const bindingRefs = findArchiveBindingRefs(archiveRef, identity.sha256, documents);
  const listing = await execFileAsync('tar', ['-tf', archiveFile], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 * 64, windowsHide: true });
  const verbose = await execFileAsync('tar', ['-tvf', archiveFile], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 * 64, windowsHide: true });
  const memberNames = listing.stdout.split(/\r?\n/).filter(Boolean);
  const members = validateArchiveMemberNames(memberNames);
  for (const line of verbose.stdout.split(/\r?\n/).filter(Boolean)) {
    if (!['-', 'd'].includes(line[0])) throw new Error(`${archiveRef}: archive contains a link or special member`);
  }
  await mkdir(tempRoot, { recursive: true });
  const extractionRoot = await mkdtemp(path.join(tempRoot, 'phoenix-e1-045-'));
  let content;
  try {
    await execFileAsync('tar', ['-xf', archiveFile, '-C', extractionRoot], { cwd: root, maxBuffer: 1024 * 1024 * 64, windowsHide: true });
    content = await scanExtractedArchive(extractionRoot, members, archiveRef, {
      fixtureContract,
      archiveIdentity: { ref: archiveRef, sha256: identity.sha256, bytes: stat.size },
    });
  } finally {
    const resolvedTemp = path.resolve(tempRoot);
    const resolvedExtraction = path.resolve(extractionRoot);
    if (!resolvedExtraction.startsWith(`${resolvedTemp}${path.sep}`)) throw new Error('refusing to remove an extraction directory outside the configured temp root');
    await rm(resolvedExtraction, { recursive: true, force: true });
  }
  return {
    path: archiveRef,
    bytes: stat.size,
    sha256: identity.sha256,
    git_blob_oid: identity.blob_oid,
    binding_refs: bindingRefs,
    listed_member_count: members.length,
    ...content,
    status: 'pass',
  };
}

export async function auditTrackedArchives(root, protocol, tempRoot, fixtureContract) {
  const archives = git(['ls-files', '-z', '--', '*.zip'], root, { encoding: 'buffer' }).toString('utf8').split('\0').filter(Boolean).map(normalizeRepoPath).sort();
  const totalBytes = (await Promise.all(archives.map(async ref => (await lstat(path.resolve(root, ref))).size))).reduce((sum, value) => sum + value, 0);
  if (archives.length !== protocol.audit_contract.archive_scan.expected_count) throw new Error(`tracked ZIP count ${archives.length} differs from frozen ${protocol.audit_contract.archive_scan.expected_count}`);
  if (totalBytes !== protocol.baseline.tracked_zip_bytes) throw new Error(`tracked ZIP bytes ${totalBytes} differs from frozen ${protocol.baseline.tracked_zip_bytes}`);
  const documents = await loadCanonicalJsonDocuments(root);
  const records = [];
  for (const archiveRef of archives) records.push(await inspectArchive(root, archiveRef, documents, tempRoot, fixtureContract));
  const knownFindingValueHashes = [...new Set(records.flatMap(item => item.known_nonlive_distinct_value_hashes))].sort();
  const provenanceClassCounts = {};
  for (const record of records) for (const [key, value] of Object.entries(record.provenance_class_counts)) {
    provenanceClassCounts[key] = (provenanceClassCounts[key] || 0) + value;
  }
  const knownFindingMemberCount = records.reduce((sum, item) => sum + item.known_nonlive_finding_member_count, 0);
  const knownFindingOccurrenceCount = records.reduce((sum, item) => sum + item.known_nonlive_finding_occurrence_count, 0);
  if (knownFindingMemberCount !== fixtureContract.allowlist.affected_member_count
    || knownFindingOccurrenceCount !== fixtureContract.allowlist.expected_finding_occurrences
    || knownFindingValueHashes.length !== fixtureContract.allowlist.distinct_value_hash_count) {
    throw new Error('known non-live fixture archive census differs from exact allowlist');
  }
  const inventory = {
    schema_version: 1,
    kind: 'tracked-archive-inventory-v1',
    protocol_ref: DURABILITY_PROTOCOL_REF,
    protocol_canonical_sha256: DURABILITY_PROTOCOL_CANONICAL_SHA256,
    archive_count: records.length,
    archive_bytes: records.reduce((sum, item) => sum + item.bytes, 0),
    listed_member_count: records.reduce((sum, item) => sum + item.listed_member_count, 0),
    extracted_file_count: records.reduce((sum, item) => sum + item.member_file_count, 0),
    credential_clean_member_count: records.reduce((sum, item) => sum + item.credential_clean_member_count, 0),
    known_nonlive_finding_member_count: knownFindingMemberCount,
    known_nonlive_finding_occurrence_count: knownFindingOccurrenceCount,
    known_nonlive_distinct_value_hash_count: knownFindingValueHashes.length,
    provenance_class_counts: Object.fromEntries(Object.entries(provenanceClassCounts).sort(([a], [b]) => a.localeCompare(b))),
    fixture_allowlist_hash: DURABILITY_FIXTURE_ALLOWLIST_HASH,
    finding_count: knownFindingOccurrenceCount,
    unclassified_finding_count: 0,
    serial_extraction: true,
    public_release_cleared: false,
    archives: records,
    result_hash: '',
  };
  inventory.result_hash = hashObject(inventory, ['result_hash']);
  return inventory;
}

function parseJsonBytes(bytes, label) {
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch (error) {
    throw new Error(`${label}: invalid JSON`, { cause: error });
  }
}

export function validateRetainedDurabilityPackage({ manifestBytes, artifactBytesByRef, sourceBytesByRef }) {
  if (sha256(manifestBytes) !== DURABILITY_RETAINED_MANIFEST_RAW_SHA256) {
    throw new Error('retained durability manifest raw SHA-256 drift');
  }
  const manifest = parseJsonBytes(manifestBytes, DURABILITY_RETAINED_MANIFEST_REF);
  const errors = [];
  if (manifest.repository_commit !== DURABILITY_RETAINED_GENERATION_COMMIT) errors.push('generation commit drift');
  if (manifest.manifest_hash !== DURABILITY_RETAINED_MANIFEST_HASH
    || hashObject(manifest, ['manifest_hash']) !== manifest.manifest_hash) errors.push('manifest self-hash drift');
  if (manifest.protocol_canonical_sha256 !== DURABILITY_PROTOCOL_CANONICAL_SHA256
    || manifest.successor_canonical_sha256 !== DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256
    || manifest.fixture_allowlist_canonical_sha256 !== DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256
    || manifest.fixture_allowlist_hash !== DURABILITY_FIXTURE_ALLOWLIST_HASH
    || manifest.policy_canonical_sha256 !== LARGE_ARTIFACT_POLICY_CANONICAL_SHA256) errors.push('frozen boundary drift');

  const artifactValues = new Map();
  const expectedArtifactRefs = new Set();
  for (const record of manifest.artifacts || []) {
    if (expectedArtifactRefs.has(record.ref)) errors.push(`duplicate artifact record: ${record.ref}`);
    expectedArtifactRefs.add(record.ref);
    const bytes = artifactBytesByRef.get(record.ref);
    if (!bytes || bytes.length !== record.bytes || sha256(bytes) !== record.sha256) {
      errors.push(`artifact byte drift: ${record.ref}`);
      continue;
    }
    const value = parseJsonBytes(bytes, record.ref);
    if (hashObject(value, ['result_hash']) !== value.result_hash) errors.push(`artifact self-hash drift: ${record.ref}`);
    artifactValues.set(record.ref, value);
  }
  if (artifactBytesByRef.size !== expectedArtifactRefs.size) errors.push('retained artifact set drift');

  const auditRef = [...expectedArtifactRefs].find(ref => ref.endsWith('/audit.json'));
  const archiveRef = [...expectedArtifactRefs].find(ref => ref.endsWith('/archive-inventory.json'));
  const largeRef = [...expectedArtifactRefs].find(ref => ref.endsWith('/large-object-inventory.json'));
  const audit = artifactValues.get(auditRef);
  const archives = artifactValues.get(archiveRef);
  const largeObjects = artifactValues.get(largeRef);
  if (!audit || !archives || !largeObjects) errors.push('required retained artifact is missing');
  else {
    if (audit.repository_commit !== DURABILITY_RETAINED_GENERATION_COMMIT
      || audit.result_hash !== manifest.audit_result_hash) errors.push('retained audit identity drift');
    if (archives.result_hash !== manifest.archive_inventory_hash) errors.push('retained archive inventory identity drift');
    if (largeObjects.result_hash !== manifest.large_object_inventory_hash) errors.push('retained large-object identity drift');
  }

  const expectedSourceRefs = new Set();
  for (const record of manifest.sources || []) {
    if (expectedSourceRefs.has(record.ref) || record.ref.startsWith('/') || record.ref.includes('..') || record.ref.includes('\\')) {
      errors.push(`invalid historical source record: ${record.ref}`);
      continue;
    }
    expectedSourceRefs.add(record.ref);
    const bytes = sourceBytesByRef.get(record.ref);
    if (!bytes || bytes.length !== record.bytes || sha256(bytes) !== record.sha256) errors.push(`historical source drift: ${record.ref}`);
  }
  if (sourceBytesByRef.size !== expectedSourceRefs.size) errors.push('historical source set drift');
  if (errors.length) throw new Error(`retained durability package rejected: ${errors.join('; ')}`);
  return {
    status: 'verified_retained_durability_package',
    generation_commit: DURABILITY_RETAINED_GENERATION_COMMIT,
    manifest_hash: manifest.manifest_hash,
    artifact_count: expectedArtifactRefs.size,
    source_count: expectedSourceRefs.size,
    audit_result_hash: audit.result_hash,
    archive_inventory_hash: archives.result_hash,
    large_object_inventory_hash: largeObjects.result_hash,
  };
}

export async function verifyRetainedDurabilityPackage(root) {
  const manifestBytes = await readFile(path.resolve(root, DURABILITY_RETAINED_MANIFEST_REF));
  const manifest = parseJsonBytes(manifestBytes, DURABILITY_RETAINED_MANIFEST_REF);
  const artifactBytesByRef = new Map();
  for (const record of manifest.artifacts || []) {
    artifactBytesByRef.set(record.ref, await readFile(path.resolve(root, record.ref)));
  }
  const sourceBytesByRef = new Map();
  for (const record of manifest.sources || []) {
    let bytes;
    try {
      bytes = git(['show', `${manifest.repository_commit}:${record.ref}`], root, { encoding: 'buffer' });
    } catch (error) {
      throw new Error(`historical durability source unavailable: ${record.ref}`, { cause: error });
    }
    sourceBytesByRef.set(record.ref, bytes);
  }
  return validateRetainedDurabilityPackage({ manifestBytes, artifactBytesByRef, sourceBytesByRef });
}

export async function runDurabilityAudit({ root, protocol, policy, tempRoot, fixtureSuccessor, fixtureAllowlist }) {
  const fixtureContract = validateKnownFixtureAllowlist(fixtureAllowlist, fixtureSuccessor);
  const currentTracked = await scanCurrentTrackedText(root);
  const reachableHistory = await scanReachableHistory(root);
  const largeObjects = await verifyLargeArtifactPolicy(root, policy);
  const archives = await auditTrackedArchives(root, protocol, tempRoot, fixtureContract);
  const configuredOrigin = git(['remote', 'get-url', 'origin'], root).trim();
  if (configuredOrigin !== protocol.baseline.configured_origin) {
    throw new Error(`configured origin differs from frozen private-origin URL: ${configuredOrigin}`);
  }
  const audit = {
    schema_version: 1,
    kind: 'forward-only-durability-audit-v1',
    protocol_ref: DURABILITY_PROTOCOL_REF,
    protocol_canonical_sha256: DURABILITY_PROTOCOL_CANONICAL_SHA256,
    policy_ref: LARGE_ARTIFACT_POLICY_REF,
    policy_canonical_sha256: LARGE_ARTIFACT_POLICY_CANONICAL_SHA256,
    current_tracked_text_scan: currentTracked,
    reachable_history_scan: reachableHistory,
    archive_audit: {
      status: 'pass',
      archive_count: archives.archive_count,
      archive_bytes: archives.archive_bytes,
      result_hash: archives.result_hash,
      known_nonlive_finding_member_count: archives.known_nonlive_finding_member_count,
      known_nonlive_finding_occurrence_count: archives.known_nonlive_finding_occurrence_count,
      known_nonlive_distinct_value_hash_count: archives.known_nonlive_distinct_value_hash_count,
      unclassified_finding_count: archives.unclassified_finding_count,
    },
    large_object_policy: {
      status: 'pass',
      file_count: largeObjects.file_count,
      total_bytes: largeObjects.total_bytes,
      result_hash: largeObjects.result_hash,
      backend_status: largeObjects.backend_status,
    },
    configured_origin: configuredOrigin,
    required_origin_visibility: protocol.origin_push_contract.required_visibility,
    visibility_recheck_required_before_push: true,
    private_research_traces_present: true,
    public_release_cleared: false,
    history_rewritten: false,
    status: 'pass_with_bound_nonlive_fixture_findings',
    result_hash: '',
  };
  audit.result_hash = hashObject(audit, ['result_hash']);
  return { audit, archives, largeObjects };
}
