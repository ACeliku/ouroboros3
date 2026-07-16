import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sha256 } from '../lib/canonical.mjs';
import { authorAtom } from '../lib/knowledge-authoring.mjs';
import { sealPacket, verifyPacketSeal } from '../lib/kp-seal.mjs';

async function createSyntheticRepository() {
  const repositoryRoot = await mkdtemp(path.join(os.tmpdir(), 'ouroboros3-authoring-'));
  const packetRoot = path.join(repositoryRoot, 'packets', 'kp-999-synthetic');
  const schemaBytes = await readFile(new URL('../contracts/atom.schema.json', import.meta.url));
  await mkdir(path.join(repositoryRoot, 'contracts'), { recursive: true });
  await mkdir(path.join(packetRoot, 'atoms'), { recursive: true });
  await writeFile(path.join(repositoryRoot, 'contracts', 'atom.schema.json'), schemaBytes);
  const packet = {
    kp_id: 'kp-999-synthetic',
    status: 'active',
    source_commit: null,
    updated_at: '2026-07-17T00:00:00.000Z',
    closure_sha256: null,
    atom_schema: {
      version: 1,
      ref: 'contracts/atom.schema.json',
      sha256: sha256(schemaBytes),
    },
  };
  await writeFile(path.join(packetRoot, 'packet.json'), `${JSON.stringify(packet, null, 2)}\n`);
  await writeFile(path.join(packetRoot, 'manifest.json'), `${JSON.stringify({ kp_id: packet.kp_id, atoms: [] }, null, 2)}\n`);
  await writeFile(path.join(packetRoot, 'artifacts.json'), `${JSON.stringify({ kp_id: packet.kp_id, artifacts: [] }, null, 2)}\n`);
  return { repositoryRoot, packetRoot, schemaBytes };
}

function atomInput(overrides = {}) {
  return {
    logical_key: 'synthetic.canonical-route-claim',
    type: 'claim',
    summary: 'The canonical route registry is the only tariff authority.',
    body: null,
    status: 'active',
    confidence: 1,
    source_commit: null,
    provenance: {
      kind: 'repository',
      actor: 's4b-synthetic-verifier',
      recorded_at: '2026-07-17T01:00:00.000Z',
      source_ref: 'registry/routes.json',
    },
    source_artifacts: [],
    relations: [],
    details: { scope: 'synthetic' },
    ...overrides,
  };
}

test('knowledge authoring validates against the packet-bound root atom schema', async () => {
  const fixture = await createSyntheticRepository();
  try {
    const atom = await authorAtom(fixture.packetRoot, atomInput());
    assert.equal(atom.atom_id, 'CLAIM-999-001');
    assert.equal(atom.schema_version, 1);
    assert.match(atom.content_hash, /^[a-f0-9]{64}$/);
    const persisted = JSON.parse(await readFile(path.join(fixture.packetRoot, 'atoms', `${atom.atom_id}.json`), 'utf8'));
    assert.deepEqual(persisted, atom);
    await assert.rejects(readFile(path.join(fixture.packetRoot, 'contracts', 'atom.schema.json')), /ENOENT/);
  } finally {
    await rm(fixture.repositoryRoot, { recursive: true, force: true });
  }
});

test('knowledge authoring rejects unresolved relation targets before writing an atom', async () => {
  const fixture = await createSyntheticRepository();
  try {
    await assert.rejects(authorAtom(fixture.packetRoot, atomInput({
      relations: [{ type: 'depends_on', target: 'CLAIM-999-999' }],
    })), /unknown relation target/);
    const manifest = JSON.parse(await readFile(path.join(fixture.packetRoot, 'manifest.json'), 'utf8'));
    assert.deepEqual(manifest.atoms, []);
  } finally {
    await rm(fixture.repositoryRoot, { recursive: true, force: true });
  }
});

test('schema drift blocks authoring and invalidates an existing D6 packet seal', async () => {
  const fixture = await createSyntheticRepository();
  try {
    const schemaFile = path.join(fixture.repositoryRoot, 'contracts', 'atom.schema.json');
    const changedSchema = JSON.parse(fixture.schemaBytes.toString('utf8'));
    changedSchema.title = `${changedSchema.title} changed`;
    await writeFile(schemaFile, `${JSON.stringify(changedSchema, null, 2)}\n`);
    await assert.rejects(authorAtom(fixture.packetRoot, atomInput()), /schema hash differs/);

    await writeFile(schemaFile, fixture.schemaBytes);
    const packetFile = path.join(fixture.packetRoot, 'packet.json');
    const packet = JSON.parse(await readFile(packetFile, 'utf8'));
    packet.status = 'complete';
    await writeFile(packetFile, `${JSON.stringify(packet, null, 2)}\n`);
    await sealPacket(fixture.packetRoot, { sealedAt: '2026-07-17T02:00:00.000Z' });
    assert.equal((await verifyPacketSeal(fixture.packetRoot)).ok, true);
    const sealFile = path.join(fixture.packetRoot, 'SEAL.json');
    const sealBytes = await readFile(sealFile);
    const malformedSeal = JSON.parse(sealBytes.toString('utf8'));
    malformedSeal.entries = null;
    await writeFile(sealFile, `${JSON.stringify(malformedSeal, null, 2)}\n`);
    assert.equal((await verifyPacketSeal(fixture.packetRoot)).ok, false);
    await writeFile(sealFile, sealBytes);
    await writeFile(schemaFile, `${JSON.stringify(changedSchema, null, 2)}\n`);
    const verification = await verifyPacketSeal(fixture.packetRoot);
    assert.equal(verification.ok, false);
    assert.match(verification.errors.join('; '), /schema hash differs|seal root hash differs/);
  } finally {
    await rm(fixture.repositoryRoot, { recursive: true, force: true });
  }
});
