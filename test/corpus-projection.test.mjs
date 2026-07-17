import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  atomHash,
  loadKnowledgeCorpus,
  rebuildCorpusProjection,
  sha256,
} from '../lib/relational-foundation.mjs';

const root = path.resolve(import.meta.dirname, '..');
const packetsRoot = path.join(root, 'packets');
const ddl = path.join(root, 'contracts', 'sqlite-v1.sql');

test('whole-corpus rebuild is byte-identical and validity is derived', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-corpus-'));
  try {
    const corpus = await loadKnowledgeCorpus(packetsRoot);
    const first = path.join(temp, 'first.sqlite');
    const second = path.join(temp, 'second.sqlite');
    await rebuildCorpusProjection(first, ddl, corpus);
    await rebuildCorpusProjection(second, ddl, corpus);
    assert.equal(sha256(await readFile(first)), sha256(await readFile(second)));

    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(first, { readOnly: true });
    assert.equal(db.prepare("SELECT count(*) AS n FROM pragma_table_info('atom') WHERE name = 'effective_status'").get().n, 0);
    assert.ok(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'view' AND name = 'atom_effective_status'").get().n === 1);
    db.close();
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('a changed real packet artifact quarantines direct and transitive atoms', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-invalidation-'));
  try {
    const copiedPackets = path.join(temp, 'packets');
    await cp(packetsRoot, copiedPackets, { recursive: true });
    const packetRoot = path.join(copiedPackets, 'kp-000-ouroboros-foundation');
    const evidence = path.join(packetRoot, 'checkpoint.md');
    const registryFile = path.join(packetRoot, 'artifacts.json');
    const registry = JSON.parse(await readFile(registryFile, 'utf8'));
    registry.artifacts.push({
      artifact_id: 'ART-000-001',
      kind: 'owner_requirement',
      path: 'checkpoint.md',
      sha256: sha256(await readFile(evidence)),
      immutable: true,
    });
    await writeFile(registryFile, `${JSON.stringify(registry, null, 2)}\n`);
    const goalFile = path.join(packetRoot, 'atoms', 'GOAL-000-001.json');
    const goal = JSON.parse(await readFile(goalFile, 'utf8'));
    goal.source_artifacts = ['ART-000-001'];
    goal.content_hash = atomHash(goal);
    await writeFile(goalFile, `${JSON.stringify(goal, null, 2)}\n`);
    const manifestFile = path.join(packetRoot, 'manifest.json');
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
    manifest.atoms.find(row => row.atom_id === goal.atom_id).content_hash = goal.content_hash;
    await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    await writeFile(evidence, `${await readFile(evidence, 'utf8')}changed\n`);
    const corpus = await loadKnowledgeCorpus(copiedPackets);
    const dbPath = path.join(temp, 'invalidated.sqlite');
    await rebuildCorpusProjection(dbPath, ddl, corpus);

    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const rows = db.prepare("SELECT atom_id, effective_status FROM atom_effective_status WHERE atom_id IN ('DECISION-000-001', 'GOAL-000-001') ORDER BY atom_id").all();
      assert.deepEqual(rows.map(row => ({ ...row })), [
        { atom_id: 'DECISION-000-001', effective_status: 'suspect' },
        { atom_id: 'GOAL-000-001', effective_status: 'suspect' },
      ]);
    } finally {
      db.close();
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
