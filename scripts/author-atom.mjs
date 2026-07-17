import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { authorAtom } from '../lib/knowledge-authoring.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const inputFile = process.argv[2];
if (!inputFile) throw new Error('usage: npm run atom:author -- <input.json>');
const state = JSON.parse(await readFile(path.join(root, 'STATE.json'), 'utf8'));
if (typeof state.active_packet !== 'string' || !state.active_packet.startsWith('packets/')) {
  throw new Error('STATE.active_packet must resolve under packets/');
}
const packetRoot = path.join(root, state.active_packet);
const packet = JSON.parse(await readFile(path.join(packetRoot, 'packet.json'), 'utf8'));
if (!packet.atom_schema || packet.status !== 'active'
    || !existsSync(path.join(packetRoot, 'manifest.json'))
    || !existsSync(path.join(packetRoot, 'artifacts.json'))) {
  throw new Error('atom authoring is unavailable until S5 establishes an active atomized packet');
}
const input = JSON.parse(await readFile(path.resolve(inputFile), 'utf8'));
const atom = await authorAtom(packetRoot, input);
process.stdout.write(`${JSON.stringify({ status: 'authored', atom_id: atom.atom_id, content_hash: atom.content_hash })}\n`);
