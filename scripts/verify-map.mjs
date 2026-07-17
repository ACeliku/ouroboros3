import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function hashFile(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function parseMapPaths(markdown) {
  return markdown.split(/\r?\n/)
    .map(line => line.match(/^\| `([^`]+)` \|/)?.[1])
    .filter(Boolean);
}

export function validateMapPaths(root, mapPaths) {
  const errors = [];
  const duplicates = mapPaths.filter((value, index) => mapPaths.indexOf(value) !== index);
  for (const duplicate of [...new Set(duplicates)]) errors.push(`MAP duplicates ${duplicate}`);
  for (const relative of mapPaths) {
    if (!existsSync(path.join(root, relative))) errors.push(`MAP path is missing: ${relative}`);
  }
  return errors;
}

export function verifyMapRepository(root = DEFAULT_ROOT) {
  const errors = [];
  const mapPath = path.join(root, 'MAP.md');
  const statePath = path.join(root, 'STATE.json');
  const portManifestPath = path.join(root, 'PORT-MANIFEST.json');
  const mapPaths = parseMapPaths(readFileSync(mapPath, 'utf8'));
  errors.push(...validateMapPaths(root, mapPaths));

  const state = readJson(statePath);
  const charterPath = path.join(root, state.build_charter?.path || '');
  if (!state.build_charter?.path || !existsSync(charterPath)) errors.push('STATE build charter path is missing');
  else if (hashFile(charterPath) !== state.build_charter.sha256) errors.push('STATE build charter hash differs');
  if (!mapPaths.includes(state.build_charter?.path)) errors.push('MAP omits STATE build charter');

  const packetRoot = path.join(root, state.active_packet || '');
  const packetFile = path.join(packetRoot, 'packet.json');
  if (!state.active_packet || !existsSync(packetFile)) errors.push('STATE active packet is missing');
  else {
    const packet = readJson(packetFile);
    if (packet.kp_id !== path.basename(state.active_packet)) errors.push('active packet ID differs from its path');
    if (packet.active_slice !== state.current_slice) errors.push('packet and STATE active slices differ');
    const summaryFile = path.join(packetRoot, packet.summary_ref || '');
    const summaryRelative = path.relative(root, summaryFile).split(path.sep).join('/');
    const s5Atomized = state.current_slice === 'S5'
      && state.active_packet === 'packets/kp-000-ouroboros-foundation'
      && ((packet.status === 'active' && state.verification?.s5?.status === 'candidate-pass')
        || (packet.status === 'complete' && state.verification?.s5?.status === 'pass'));
    const s6Atomized = state.current_slice === 'S6'
      && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair'
      && ((packet.status === 'active'
        && ['target-frozen', 'candidate-pass'].includes(state.verification?.s6?.status))
        || (packet.status === 'complete' && state.verification?.s6?.status === 'pass'));
    const s8Atomized = state.current_slice === 'S8'
      && state.active_packet === 'packets/kp-009-cutover'
      && ((packet.status === 'active' && state.verification?.s8?.status === 'candidate-pass')
        || (packet.status === 'complete' && state.verification?.s8?.status === 'pass'));
    if (!['open', 'closed'].includes(packet.status) && !s5Atomized && !s6Atomized && !s8Atomized) {
      errors.push('active packet status is invalid');
    }
    if (!packet.summary_ref) errors.push('active packet summary reference is missing');
    else if (['closed', 'complete'].includes(packet.status) && !existsSync(summaryFile)) errors.push('active packet summary is missing');
    else if (existsSync(summaryFile) && !mapPaths.includes(summaryRelative)) errors.push('MAP omits active packet summary');
    const activeSubSlice = state.verification?.[state.current_slice.toLowerCase()]?.active_sub_slice;
    const closesSlice = packet.completed_slices?.includes(state.current_slice);
    const closesSubSlice = typeof activeSubSlice === 'string' && packet.completed_sub_slices?.includes(activeSubSlice);
    if (packet.status === 'closed' && !closesSlice && !closesSubSlice) {
      errors.push('closed packet does not include the current slice or active sub-slice');
    }
    if (packet.status === 'complete' && !closesSlice) errors.push('complete packet does not include the current slice');
  }

  const archivePath = path.join(root, state.source_archive?.binding || '');
  if (!state.source_archive?.binding || !existsSync(archivePath)) errors.push('STATE archive binding is missing');
  else {
    const archive = readJson(archivePath);
    if (archive.archive_commit !== state.source_archive.commit) errors.push('STATE and archive commits differ');
    if (!archive.declared_read_only) errors.push('source archive is not declared read-only');
  }

  for (const [name, binding] of Object.entries(state.registry_hashes || {})) {
    if (!binding || typeof binding !== 'object' || !binding.path || !binding.sha256) {
      errors.push(`registry hash ${name} lacks path and sha256`);
      continue;
    }
    const file = path.join(root, binding.path);
    if (!existsSync(file)) errors.push(`registry hash path is missing: ${binding.path}`);
    else if (hashFile(file) !== binding.sha256) errors.push(`registry hash differs: ${name}`);
  }

  const manifest = readJson(portManifestPath);
  for (const row of manifest.files || []) {
    const target = path.join(root, row.target_path || '');
    if (!row.target_path || !existsSync(target)) {
      errors.push(`port target is missing: ${row.target_path || '<missing>'}`);
      continue;
    }
    const actual = hashFile(target);
    if (!row.target_sha256 || actual !== row.target_sha256) errors.push(`port target hash differs: ${row.target_path}`);
    if (row.class === 'byte' && row.target_sha256 !== row.v1_sha256) errors.push(`byte port differs: ${row.target_path}`);
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`invalid port class: ${row.target_path}`);
    if (row.class === 'adapted' && !row.reason) errors.push(`adapted port lacks reason: ${row.target_path}`);
    if (!mapPaths.includes(row.target_path)) errors.push(`MAP omits port target: ${row.target_path}`);
  }

  const packageJson = readJson(path.join(root, 'package.json'));
  const packageLock = readJson(path.join(root, 'package-lock.json'));
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    if (packageJson[key] && Object.keys(packageJson[key]).length > 0) errors.push(`package.json ${key} must remain empty`);
  }
  if (Object.keys(packageLock.packages || {}).some(key => key !== '')) errors.push('package lock contains third-party packages');

  return {
    errors: [...new Set(errors)],
    counts: {
      map_paths: mapPaths.length,
      port_rows: manifest.files?.length || 0,
      registry_hashes: Object.keys(state.registry_hashes || {}).length,
    },
  };
}

function main() {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_ROOT;
  const result = verifyMapRepository(root);
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
