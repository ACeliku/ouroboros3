import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { sealPacket, verifyPacketSeal } from '../lib/kp-seal.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const command = process.argv[2];
const requested = process.argv[3];
const state = JSON.parse(await readFile(path.join(root, 'STATE.json'), 'utf8'));
const activeRelative = state.active_packet;
if (typeof activeRelative !== 'string' || !activeRelative.startsWith('packets/')) {
  throw new Error('STATE.active_packet must resolve under packets/');
}
const activeId = path.posix.basename(activeRelative);
const kpId = requested || activeId;
if (!/^kp-[0-9]{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(kpId)) throw new Error(`invalid packet ID: ${kpId}`);
const packetRoot = path.join(root, 'packets', kpId);
const packetFile = path.join(packetRoot, 'packet.json');
const packet = JSON.parse(await readFile(packetFile, 'utf8'));
const atomized = packet.atom_schema && existsSync(path.join(packetRoot, 'manifest.json'))
  && existsSync(path.join(packetRoot, 'artifacts.json')) && ['active', 'complete'].includes(packet.status);

if (!atomized) {
  process.stdout.write(`${JSON.stringify({
    status: 'unavailable',
    kp_id: kpId,
    reason: 'S5 must establish atom manifests and active/complete lifecycle compatibility',
  })}\n`);
  process.exitCode = 2;
} else if (command === 'verify') {
  if (packet.status !== 'complete') {
    process.stdout.write(`${JSON.stringify({ status: 'active', kp_id: kpId, sealed: false })}\n`);
  } else {
    const result = await verifyPacketSeal(packetRoot);
    process.stdout.write(`${JSON.stringify({ status: result.ok ? 'pass' : 'fail', kp_id: kpId, sealed: result.ok, errors: result.errors })}\n`);
    if (!result.ok) process.exitCode = 1;
  }
} else if (command === 'seal') {
  const seal = await sealPacket(packetRoot);
  process.stdout.write(`${JSON.stringify({ status: 'pass', kp_id: kpId, closure_sha256: seal.root_hash })}\n`);
} else if (command === 'close') {
  await readFile(path.join(packetRoot, 'SUMMARY.md'), 'utf8');
  if (packet.status !== 'active') throw new Error(`packet status must be active, observed ${packet.status}`);
  packet.status = 'complete';
  packet.summary_ref = 'SUMMARY.md';
  packet.closure_sha256 = null;
  packet.updated_at = new Date().toISOString();
  await writeFile(packetFile, `${JSON.stringify(packet, null, 2)}\n`);
  const seal = await sealPacket(packetRoot);
  process.stdout.write(`${JSON.stringify({ status: 'pass', kp_id: kpId, disposition: 'closed', closure_sha256: seal.root_hash })}\n`);
} else {
  throw new Error('usage: node scripts/kp.mjs <verify|seal|close> [kp-id]');
}
