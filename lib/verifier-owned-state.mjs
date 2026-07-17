import { canonical, sha256 } from './canonical.mjs';

function decodeUtf8(bytes, label) {
  if (!Buffer.isBuffer(bytes)) throw new TypeError(`${label} must be a Buffer`);
  if (bytes.includes(0)) throw new Error(`${label} contains NUL bytes`);
  const text = bytes.toString('utf8');
  if (!Buffer.from(text).equals(bytes)) throw new Error(`${label} is not canonical UTF-8`);
  return text;
}

function validatePath(value, label) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\\')
    || value.startsWith('/') || value.split('/').includes('..') || /[\r\n\t]/.test(value)
    || value.startsWith('"') || value.includes(' -> ')) {
    throw new Error(`${label} is not a simple repository path`);
  }
  return value;
}

export function parseGitDiffSections(bytes) {
  const text = decodeUtf8(bytes, 'git diff');
  if (text.length === 0) return [];
  const matches = [...text.matchAll(/^diff --git a\/([^\s]+) b\/([^\s]+)\r?$/gm)];
  if (matches.length === 0 || matches[0].index !== 0) throw new Error('git diff has no leading file header');
  const seen = new Set();
  return matches.map((match, index) => {
    const before = validatePath(match[1], 'git diff source path');
    const after = validatePath(match[2], 'git diff target path');
    if (before !== after) throw new Error('git diff rename or path disagreement is unsupported');
    if (seen.has(before)) throw new Error(`duplicate git diff path: ${before}`);
    seen.add(before);
    const start = match.index;
    const end = index + 1 < matches.length ? matches[index + 1].index : text.length;
    const section = text.slice(start, end);
    if (!section.includes(`--- a/${before}\n`) || !section.includes(`+++ b/${after}\n`)) {
      throw new Error(`git diff section is not a tracked-file modification: ${before}`);
    }
    return { path: before, bytes: Buffer.from(section) };
  });
}

export function parsePorcelainStatus(bytes) {
  const text = decodeUtf8(bytes, 'git status');
  if (text.length === 0) return [];
  if (!text.endsWith('\n')) throw new Error('git status must end with LF');
  const seen = new Set();
  return text.slice(0, -1).split('\n').map(line => {
    const match = /^(.{2}) (.+)$/.exec(line);
    if (!match) throw new Error('git status row is malformed');
    const status = match[1];
    const candidatePath = validatePath(match[2], 'git status path');
    if (!/^[ MADRCU?!]{2}$/.test(status) || status === '??') {
      throw new Error(`unsupported git status state for ${candidatePath}: ${status}`);
    }
    if (seen.has(candidatePath)) throw new Error(`duplicate git status path: ${candidatePath}`);
    seen.add(candidatePath);
    return { path: candidatePath, bytes: Buffer.from(`${line}\n`) };
  });
}

function assertSamePaths(diffRows, statusRows, label) {
  const diffPaths = diffRows.map(row => row.path).sort();
  const statusPaths = statusRows.map(row => row.path).sort();
  if (canonical(diffPaths) !== canonical(statusPaths)) {
    throw new Error(`${label} diff/status path disagreement`);
  }
}

export function verifyVerifierOwnedStateTransition({
  candidateDiff, candidateStatus, postDiff, postStatus, verifierOwnedPaths,
}) {
  if (!Array.isArray(verifierOwnedPaths) || verifierOwnedPaths.length === 0) {
    throw new Error('verifier-owned paths must be a non-empty array');
  }
  const owned = verifierOwnedPaths.map(value => validatePath(value, 'verifier-owned path'));
  if (new Set(owned).size !== owned.length) throw new Error('verifier-owned paths contain duplicates');
  const ownedSet = new Set(owned);
  const beforeDiff = parseGitDiffSections(candidateDiff);
  const beforeStatus = parsePorcelainStatus(candidateStatus);
  const afterDiff = parseGitDiffSections(postDiff);
  const afterStatus = parsePorcelainStatus(postStatus);
  assertSamePaths(beforeDiff, beforeStatus, 'candidate');
  assertSamePaths(afterDiff, afterStatus, 'post-verifier');
  if (afterDiff.some(row => ownedSet.has(row.path)) || afterStatus.some(row => ownedSet.has(row.path))) {
    throw new Error('post-verifier state still contains a verifier-owned path');
  }
  const filteredDiff = Buffer.concat(beforeDiff.filter(row => !ownedSet.has(row.path)).map(row => row.bytes));
  const filteredStatus = Buffer.concat(beforeStatus.filter(row => !ownedSet.has(row.path)).map(row => row.bytes));
  if (!filteredDiff.equals(postDiff) || !filteredStatus.equals(postStatus)) {
    throw new Error('non-owned candidate state changed during verification');
  }
  const ownedPresent = beforeDiff.filter(row => ownedSet.has(row.path)).map(row => row.path).sort();
  return {
    valid: true,
    verifier_owned_paths: [...owned].sort(),
    verifier_owned_paths_sha256: sha256(canonical([...owned].sort())),
    verifier_owned_paths_present_in_candidate: ownedPresent,
    raw_candidate_diff_sha256: sha256(candidateDiff),
    raw_candidate_status_sha256: sha256(candidateStatus),
    evaluated_candidate_diff_sha256: sha256(postDiff),
    evaluated_candidate_status_sha256: sha256(postStatus),
    evaluated_candidate_paths: afterDiff.map(row => row.path),
  };
}
