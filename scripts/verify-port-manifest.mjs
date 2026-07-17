import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function safeRelative(value) {
  return typeof value === 'string' && value.length > 0 && !value.includes('\\')
    && !path.posix.isAbsolute(value) && path.posix.normalize(value) === value
    && value !== '..' && !value.startsWith('../');
}

function gitBlob(sourceRoot, commit, relative) {
  return execFileSync('git', ['-C', sourceRoot, 'show', `${commit}:${relative}`], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function loadPortManifestDocuments(root = DEFAULT_ROOT) {
  const manifest = readJson(path.join(root, 'PORT-MANIFEST.json'));
  const archive = readJson(path.join(root, 'archive.json'));
  const targetBytes = {};
  const targetKinds = {};
  const sourceBytes = {};
  for (const row of manifest.files || []) {
    if (safeRelative(row.target_path)) {
      const target = path.join(root, row.target_path);
      if (existsSync(target)) {
        const stat = lstatSync(target);
        targetKinds[row.target_path] = stat.isFile() ? 'file' : stat.isSymbolicLink() ? 'symlink' : 'other';
        if (stat.isFile()) targetBytes[row.target_path] = readFileSync(target);
      }
    }
    if (safeRelative(row.v1_path) && sourceBytes[row.v1_path] === undefined) {
      try { sourceBytes[row.v1_path] = gitBlob(archive.local_path, archive.archive_commit, row.v1_path); }
      catch { sourceBytes[row.v1_path] = null; }
    }
  }
  return { root, manifest, archive, targetBytes, targetKinds, sourceBytes };
}

export function validatePortManifestDocuments(documents, { sourceBound = false } = {}) {
  const { manifest, archive, targetBytes, targetKinds, sourceBytes } = documents;
  const errors = [];
  const rows = Array.isArray(manifest.files) ? manifest.files : [];
  const paths = rows.map(row => row.target_path);
  let byteRows = 0;
  let adaptedRows = 0;

  if (manifest.schema_version !== 1 || manifest.kind !== 'phoenix-port-manifest') {
    errors.push('PORT-MANIFEST identity differs');
  }
  if (manifest.source?.repository !== archive.local_path
      || manifest.source?.remote_url !== archive.remote_url
      || manifest.source?.commit !== archive.archive_commit) {
    errors.push('PORT-MANIFEST source binding differs');
  }
  if (new Set(paths).size !== paths.length) errors.push('PORT-MANIFEST has duplicate target paths');
  const sorted = [...paths].sort((left, right) => left.localeCompare(right));
  if (JSON.stringify(paths) !== JSON.stringify(sorted)) errors.push('PORT-MANIFEST target rows are not sorted');

  for (const row of rows) {
    const label = typeof row.target_path === 'string' ? row.target_path : '<invalid>';
    if (!safeRelative(row.target_path) || !safeRelative(row.v1_path)) {
      errors.push(`PORT-MANIFEST path is invalid: ${label}`);
      continue;
    }
    if (!/^[a-f0-9]{64}$/.test(row.v1_sha256 || '')
        || !/^[a-f0-9]{64}$/.test(row.target_sha256 || '')) {
      errors.push(`PORT-MANIFEST hash is invalid: ${label}`);
    }
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`PORT-MANIFEST class is invalid: ${label}`);
    if (typeof row.reason !== 'string' || row.reason.length < 8) errors.push(`PORT-MANIFEST reason is absent: ${label}`);
    if (row.class === 'byte') byteRows += 1;
    if (row.class === 'adapted') adaptedRows += 1;

    const target = targetBytes[row.target_path];
    if (!Buffer.isBuffer(target) || targetKinds[row.target_path] !== 'file') {
      errors.push(`PORT-MANIFEST target is missing or non-regular: ${label}`);
    } else {
      const targetHash = sha256(target);
      if (targetHash !== row.target_sha256) errors.push(`PORT-MANIFEST target hash differs: ${label}`);
      if (row.class === 'byte' && targetHash !== row.v1_sha256) errors.push(`PORT-MANIFEST byte target differs: ${label}`);
    }

    const source = sourceBytes[row.v1_path];
    if (!Buffer.isBuffer(source)) errors.push(`PORT-MANIFEST source blob is unavailable: ${row.v1_path}`);
    else if (sha256(source) !== row.v1_sha256) errors.push(`PORT-MANIFEST source hash differs: ${row.v1_path}`);
  }

  if (sourceBound) {
    try {
      const head = execFileSync('git', ['-C', archive.local_path, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      const status = execFileSync('git', ['-C', archive.local_path, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
      if (head !== archive.archive_commit) errors.push('PORT-MANIFEST source HEAD differs');
      if (status !== '') errors.push('PORT-MANIFEST source worktree is not clean');
    } catch (error) {
      errors.push(`PORT-MANIFEST source Git check failed: ${error.message}`);
    }
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      rows: rows.length,
      byte_rows: byteRows,
      adapted_rows: adaptedRows,
      unique_source_blobs: new Set(rows.map(row => row.v1_path)).size,
      source_bound: sourceBound,
    },
  };
}

export function verifyPortManifest(root = DEFAULT_ROOT, options = {}) {
  return validatePortManifestDocuments(loadPortManifestDocuments(root), options);
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = verifyPortManifest(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
