import assert from 'node:assert/strict';
import test from 'node:test';

import {
  loadS4aTargetDocuments,
  validateS4aTargetDocuments,
  verifyS4aTarget,
} from '../scripts/verify-s4a-target.mjs';

test('S4a target materializes exact harness ports and bounded adaptations', async () => {
  const result = await verifyS4aTarget(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.source_targets, 35);
  assert.equal(result.counts.byte_targets, 28);
  assert.equal(result.counts.adapted_targets, 7);
  assert.equal(result.counts.donor_tests, 55);
  assert.equal(result.counts.target_owned_tests, 2);
  assert.equal(result.counts.fixture_files, 9);
  assert.equal(result.counts.port_rows, 98);
  assert.equal(result.counts.local_imports, 44);
  assert.equal(result.counts.fake_rpc_launches, 12);
  assert.equal(result.counts.deferred_targets, 0);
  assert.equal(result.counts.code_hash_pins, 0);
  assert.equal(result.counts.contract_templates, 2);
});

test('S4a target verifier rejects path, projection, transport, and provenance drift', () => {
  const documents = loadS4aTargetDocuments(process.cwd());
  const hostiles = [
    value => { value.targetFiles['lib/event-ledger.mjs'] = value.targetFiles['lib/event-ledger.mjs'].replace('../contracts/event.schema.json', '../knowledge-packets/event.schema.json'); },
    value => { value.targetFiles['lib/relational-foundation.mjs'] = value.targetFiles['lib/relational-foundation.mjs'].replace('?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?', '?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?'); },
    value => { value.targetFiles['lib/contract-registry.mjs'] = value.targetFiles['lib/contract-registry.mjs'].replace('if (!reference.startsWith(legacyOutputSchemaPrefix))', 'if (false)'); },
    value => { value.targetFiles['test/execution-runtime.test.mjs'] = value.targetFiles['test/execution-runtime.test.mjs'].replace('test/fixtures/fake-omp-rpc.mjs', 'omp'); },
    value => { value.manifest.files.find(row => row.target_path === 'lib/run-projection.mjs').target_sha256 = '0'.repeat(64); },
    value => { value.deferredPresent.push('test/run-projection.test.mjs'); },
    value => { value.knowledgeRootPresent = true; },
    value => { value.targetFiles['test/s4a-run-projection.test.mjs'] = ''; },
  ];

  for (const mutate of hostiles) {
    const hostile = structuredClone(documents);
    mutate(hostile);
    assert.notDeepEqual(validateS4aTargetDocuments(hostile).errors, []);
  }
});
