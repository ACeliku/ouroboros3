import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { authorAtom } from '../lib/knowledge-authoring.mjs';
import { loadKnowledgeCorpus, rebuildCorpusProjection, sha256 } from '../lib/relational-foundation.mjs';

const root = path.resolve(import.meta.dirname, '..');
const sourceCommit = 'abea7740206c426ceef446aa7208f29999aa54f0';

async function copyActiveCorpus(temp) {
  const packetsRoot = path.join(temp, 'packets');
  await cp(path.join(root, 'packets'), packetsRoot, { recursive: true });
  await mkdir(path.join(temp, 'contracts'), { recursive: true });
  await cp(path.join(root, 'contracts', 'atom.schema.json'), path.join(temp, 'contracts', 'atom.schema.json'));
  const packetRoot = path.join(packetsRoot, 'kp-000-ouroboros-foundation');
  const packetFile = path.join(packetRoot, 'packet.json');
  const packet = JSON.parse(await readFile(packetFile, 'utf8'));
  packet.status = 'active';
  packet.closure_sha256 = null;
  await writeFile(packetFile, `${JSON.stringify(packet, null, 2)}\n`);
  await rm(path.join(packetRoot, 'SEAL.json'), { force: true });
  return { packetsRoot, packetRoot };
}

test('authoring validates, updates the manifest, and makes supersession derived', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-authoring-'));
  try {
    const { packetsRoot, packetRoot } = await copyActiveCorpus(temp);
    const evidence = path.join(packetRoot, 'evidence', 'authoring-source.md');
    await mkdir(path.dirname(evidence), { recursive: true });
    await writeFile(evidence, 'synthetic authoring source\n');
    const registryFile = path.join(packetRoot, 'artifacts.json');
    const registry = JSON.parse(await readFile(registryFile, 'utf8'));
    registry.artifacts.push({
      artifact_id: 'ART-000-001', kind: 'owner_requirement', path: 'evidence/authoring-source.md',
      sha256: sha256(await readFile(evidence)), immutable: true,
    });
    await writeFile(registryFile, `${JSON.stringify(registry, null, 2)}\n`);
    const initialUpdatedAt = JSON.parse(await readFile(path.join(packetRoot, 'packet.json'), 'utf8')).updated_at;
    const initialManifest = JSON.parse(await readFile(path.join(packetRoot, 'manifest.json'), 'utf8'));
    const nextTaskNumber = initialManifest.atoms
      .map(entry => /^TASK-000-([0-9]{3})$/.exec(entry.atom_id))
      .filter(Boolean)
      .reduce((maximum, match) => Math.max(maximum, Number(match[1])), 0) + 1;
    const atom = await authorAtom(packetRoot, {
      logical_key: 's5.synthetic-kickoff-task',
      type: 'task',
      summary: 'Replace the synthetic kickoff task after its verifier executes.',
      body: null,
      status: 'active',
      confidence: 1,
      source_commit: sourceCommit,
      provenance: { kind: 'repository', actor: 'test', recorded_at: initialUpdatedAt, source_ref: 'test/knowledge-authoring.test.mjs' },
      source_artifacts: ['ART-000-001'],
      relations: [{ type: 'supersedes', target: 'GOAL-000-001' }],
      details: { test: true },
    });
    assert.equal(atom.atom_id, `TASK-000-${String(nextTaskNumber).padStart(3, '0')}`);
    await authorAtom(packetRoot, {
      logical_key: 's5.synthetic-historical-observation', type: 'observation', summary: 'Older evidence must not move packet updated_at backwards.',
      body: null, status: 'historical', confidence: 1, source_commit: sourceCommit,
      provenance: { kind: 'repository', actor: 'test', recorded_at: '2026-07-16T20:00:00.000Z', source_ref: 'test/knowledge-authoring.test.mjs' },
      source_artifacts: ['ART-000-001'], relations: [], details: { test: true },
    });
    assert.equal(JSON.parse(await readFile(path.join(packetRoot, 'packet.json'), 'utf8')).updated_at, initialUpdatedAt);
    const corpus = await loadKnowledgeCorpus(packetsRoot);
    assert.ok(corpus.atoms.some(candidate => candidate.atom_id === atom.atom_id));
    const dbPath = path.join(temp, 'projection.sqlite');
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      assert.equal(db.prepare("SELECT effective_status FROM atom_effective_status WHERE atom_id = 'GOAL-000-001'").get().effective_status, 'superseded');
    } finally {
      db.close();
    }

    await writeFile(evidence, `${await readFile(evidence, 'utf8')}changed\n`);
    const invalidatedDbPath = path.join(temp, 'invalidated.sqlite');
    await rebuildCorpusProjection(invalidatedDbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), await loadKnowledgeCorpus(packetsRoot));
    const invalidatedDb = new DatabaseSync(invalidatedDbPath, { readOnly: true });
    try {
      assert.equal(invalidatedDb.prepare("SELECT effective_status FROM atom_effective_status WHERE atom_id = 'GOAL-000-001'").get().effective_status, 'active');
    } finally {
      invalidatedDb.close();
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('authoring rejects unresolved relations before writing', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-authoring-reject-'));
  try {
    const { packetRoot } = await copyActiveCorpus(temp);
    await assert.rejects(authorAtom(packetRoot, {
      logical_key: 'invalid.reference', type: 'claim', summary: 'Must not be written.', status: 'active', confidence: 1,
      source_commit: sourceCommit,
      provenance: { kind: 'repository', actor: 'test', recorded_at: '2026-07-17T05:30:00+02:00', source_ref: 'test' },
      relations: [{ type: 'depends_on', target: 'CLAIM-999-999' }],
    }), /unknown relation target/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
