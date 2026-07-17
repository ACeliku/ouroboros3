import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { canonical, sha256 } from '../lib/canonical.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packetRoot = path.join(root, 'packets');
const contractRoot = path.join(root, 'contracts');
const errors = [];

function fail(message) {
  errors.push(message);
}

function regularFile(file, label) {
  if (!fs.existsSync(file)) {
    fail(`${label}: missing`);
    return false;
  }
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    fail(`${label}: must be a regular non-symlink file`);
    return false;
  }
  return true;
}

function readJson(file, label) {
  if (!regularFile(file, label)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { fail(`${label}: invalid JSON: ${error.message}`); return null; }
}

const state = readJson(path.join(root, 'STATE.json'), 'STATE.json');
const archive = readJson(path.join(root, 'archive.json'), 'archive.json');
if (state?.source_archive?.commit !== archive?.archive_commit || archive?.declared_read_only !== true) {
  fail('archive binding is not exact and read-only');
}

const packetEntries = fs.readdirSync(packetRoot, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && /^kp-[0-9]{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name))
  .sort((left, right) => left.name.localeCompare(right.name));
let atomizedPackets = 0;
let manifestAtoms = 0;
for (const entry of packetEntries) {
  const directory = path.join(packetRoot, entry.name);
  const packet = readJson(path.join(directory, 'packet.json'), `${entry.name}/packet.json`);
  if (packet?.kp_id !== entry.name || !['open', 'closed', 'active', 'complete'].includes(packet?.status)) {
    fail(`${entry.name}: packet identity or lifecycle differs`);
  }
  if (packet?.status === 'closed' && !regularFile(path.join(directory, packet.summary_ref || ''), `${entry.name}/summary`)) {
    fail(`${entry.name}: closed packet summary is unavailable`);
  }
  const hasManifest = fs.existsSync(path.join(directory, 'manifest.json'));
  const hasArtifacts = fs.existsSync(path.join(directory, 'artifacts.json'));
  if (hasManifest !== hasArtifacts) fail(`${entry.name}: partial atomic packet metadata`);
  if (hasManifest && hasArtifacts) {
    atomizedPackets += 1;
    const manifest = readJson(path.join(directory, 'manifest.json'), `${entry.name}/manifest.json`);
    const artifacts = readJson(path.join(directory, 'artifacts.json'), `${entry.name}/artifacts.json`);
    if (manifest?.kp_id !== entry.name || artifacts?.kp_id !== entry.name
        || !Array.isArray(manifest?.atoms) || !Array.isArray(artifacts?.artifacts)) {
      fail(`${entry.name}: atomic packet indexes differ`);
    } else manifestAtoms += manifest.atoms.length;
  }
}

const activePacket = state?.active_packet;
if (typeof activePacket !== 'string' || !activePacket.startsWith('packets/')
    || !regularFile(path.join(root, activePacket, 'packet.json'), 'STATE active packet')) {
  fail('STATE active packet does not resolve under packets/');
} else {
  const active = readJson(path.join(root, activePacket, 'packet.json'), 'active packet metadata');
  if (active?.kp_id !== path.posix.basename(activePacket)) fail('STATE active packet identity differs');
}

const requiredContracts = [
  ['atom.schema.json', 'mythipi://schemas/atom-v1'],
  ['context-manifest.schema.json', 'mythipi://schemas/context-manifest-v1'],
  ['event.schema.json', 'mythipi://schemas/event-v1'],
  ['execution-receipt.schema.json', 'mythipi://schemas/execution-receipt-v1'],
  ['worker-result.schema.json', 'mythipi://schemas/worker-result-v1'],
];
for (const [name, id] of requiredContracts) {
  const schema = readJson(path.join(contractRoot, name), `contracts/${name}`);
  if (schema?.$id !== id) fail(`contracts/${name}: schema identity differs`);
}

let sqlTables = 0;
let sqlViews = 0;
const ddlFile = path.join(contractRoot, 'sqlite-v1.sql');
if (regularFile(ddlFile, 'contracts/sqlite-v1.sql')) {
  try {
    const db = new DatabaseSync(':memory:');
    db.exec(fs.readFileSync(ddlFile, 'utf8'));
    sqlTables = Number(db.prepare(
      "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    ).get().n);
    sqlViews = Number(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'view'").get().n);
    db.close();
    if (sqlTables !== 16 || sqlViews !== 1) fail(`contracts/sqlite-v1.sql: expected 16 tables and 1 view, found ${sqlTables}/${sqlViews}`);
  } catch (error) {
    fail(`contracts/sqlite-v1.sql: ${error.message}`);
  }
}

let registryBindings = 0;
for (const [name, binding] of Object.entries(state?.registry_hashes || {})) {
  const file = path.join(root, binding?.path || '');
  if (!binding?.path || !/^[a-f0-9]{64}$/.test(binding?.sha256 || '') || !regularFile(file, `registry binding ${name}`)) continue;
  if (sha256(fs.readFileSync(file)) !== binding.sha256) fail(`registry binding hash differs: ${name}`);
  registryBindings += 1;
}

try {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  if (!/^[a-f0-9]{40}$/.test(head)) fail('repository HEAD is invalid');
} catch (error) {
  fail(`repository HEAD unavailable: ${error.message}`);
}

if (errors.length > 0) {
  for (const error of errors) process.stderr.write(`FOUNDATION_ERROR ${error}\n`);
  process.exitCode = 1;
} else {
  const observation = {
    packets: packetEntries.length,
    atomized_packets: atomizedPackets,
    manifest_atoms: manifestAtoms,
    registry_bindings: registryBindings,
    sql_tables: sqlTables,
    sql_views: sqlViews,
  };
  process.stdout.write(`${JSON.stringify({
    status: 'pass',
    active_packet: activePacket,
    ...observation,
    observation_sha256: sha256(canonical(observation)),
  })}\n`);
}
