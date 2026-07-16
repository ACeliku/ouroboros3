import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';

import {
  evaluateValidity,
  importFixture,
  rebuildProjection,
} from '../lib/relational-foundation.mjs';
import { queryPairedComparisons } from '../lib/run-projection.mjs';

const root = path.resolve(import.meta.dirname, '..');

test('closure fixture rebuild uses the root disposable projection contract', async () => {
  const fixture = path.join(root, 'fixtures', 'kp-000-closure-integrity');
  const imported = await importFixture(fixture);
  const evaluated = await evaluateValidity(fixture, imported);
  const dump = await rebuildProjection(':memory:', path.join(root, 'contracts', 'sqlite-v1.sql'), evaluated);
  assert.equal(dump.artifacts.length, 3);
  assert.equal(dump.atoms.length, 2);
  assert.deepEqual(dump.atoms.map(row => row.effective_status), ['active', 'active']);
  assert.equal(dump.relations.length, 1);
});

test('run projection query preserves unknown cost and final disposition semantics', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'ouroboros3-s4a-run-projection-'));
  try {
    const dbPath = path.join(temp, 'projection.sqlite');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE evaluation (
        evaluation_id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        delegation_id TEXT,
        accepted INTEGER,
        accuracy_score REAL,
        result_json TEXT
      );
      CREATE TABLE resource_usage (
        run_id TEXT NOT NULL,
        component_type TEXT NOT NULL,
        monetary_estimate REAL,
        human_seconds REAL,
        raw_usage_json TEXT
      );
    `);
    const insertEvaluation = db.prepare('INSERT INTO evaluation VALUES (?, ?, ?, ?, ?, ?)');
    insertEvaluation.run('initial', 'repair-run', 'scout-initial', 0, 0, JSON.stringify({ final_disposition: false }));
    insertEvaluation.run('repair', 'repair-run', 'scout-repair', 1, 1, JSON.stringify({ final_disposition: true }));
    insertEvaluation.run('direct', 'repair-run', null, 1, 1, '{}');
    const insertUsage = db.prepare('INSERT INTO resource_usage VALUES (?, ?, ?, ?, ?)');
    insertUsage.run('repair-run', 'scout', 0.04, null, '{}');
    insertUsage.run('repair-run', 'scout', 0.02, null, '{}');
    insertUsage.run('repair-run', 'driver', null, null, JSON.stringify({ paired_branch: 'delegated', monetary_status: 'unknown' }));
    insertUsage.run('repair-run', 'driver', 0.05, null, JSON.stringify({ paired_branch: 'direct', monetary_status: 'complete' }));
    db.close();

    assert.deepEqual(queryPairedComparisons(dbPath), [{
      run_id: 'repair-run',
      delegated_accepted: 1,
      direct_accepted: 1,
      delegated_accuracy: 1,
      direct_accuracy: 1,
      delegated_known_cost: 0.06,
      direct_known_cost: 0.05,
      direct_human_seconds: null,
      delegated_driver_known_cost: null,
      direct_driver_known_cost: 0.05,
      driver_cost_status: 'partial',
    }]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
