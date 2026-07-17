import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadS4bTargetDocuments,
  validateS4bTargetDocuments,
  verifyS4bTarget,
} from '../scripts/verify-s4b-target.mjs';

test('S4b target materializes exact ports and bounded governance, cost, semantic, and knowledge adaptations', async () => {
  const result = await verifyS4bTarget(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.source_targets, 25);
  assert.equal(result.counts.byte_targets, 12);
  assert.equal(result.counts.adapted_targets, 13);
  assert.equal(result.counts.donor_test_files, 7);
  assert.equal(result.counts.donor_tests, 20);
  assert.equal(result.counts.target_owned_test_files, 4);
  assert.equal(result.counts.target_owned_tests, 17);
  assert.equal(result.counts.fixture_files, 1);
  assert.equal(result.counts.port_rows, 123);
  assert.equal(result.counts.local_imports, 59);
  assert.equal(result.counts.deferred_targets, 0);
  assert.equal(result.counts.excluded_targets, 0);
  assert.equal(result.counts.code_hash_pins, 0);
  assert.equal(result.counts.semantic_witnesses, 7);
  assert.equal(result.counts.routes, 3);
});

test('S4b target verifier rejects provenance, authority, extraction, and deferral drift', () => {
  const documents = loadS4bTargetDocuments(process.cwd());
  const hostiles = [
    value => { value.targetFiles['lib/paired-driver.mjs'] = value.targetFiles['lib/paired-driver.mjs'].replace('../contracts/context-manifest.schema.json', '../knowledge-packets/context-manifest.schema.json'); },
    value => { value.targetFiles['lib/kp-seal.mjs'] = value.targetFiles['lib/kp-seal.mjs'].replace('sha256(schemaBytes) !== binding.sha256', 'false'); },
    value => { value.targetFiles['lib/complete-cost.mjs'] = value.targetFiles['lib/complete-cost.mjs'].replace('policy.source_record_ref !== LEGACY_HUMAN_RATE_SOURCE_REF', 'false'); },
    value => { value.targetFiles['lib/normalized-provider-cost.mjs'] = value.targetFiles['lib/normalized-provider-cost.mjs'].replace('registry/routes.json', 'config/normalized-provider-cost-v1.json'); },
    value => { value.targetFiles['lib/semantic-witnesses.mjs'] = `import './phase2-gate.mjs';\n${value.targetFiles['lib/semantic-witnesses.mjs']}`; },
    value => { value.manifest.files.find(row => row.target_path === 'lib/direct-comparator.mjs').target_sha256 = '0'.repeat(64); },
    value => { value.deferredPresent.push('test/semantic-rubric.test.mjs'); },
    value => { value.targetFiles['test/s4b-think-pipeline.test.mjs'] = ''; },
    value => { value.state.verification.s4.s4b.whole_s4_admitted = true; },
  ];
  for (const mutate of hostiles) {
    const hostile = structuredClone(documents);
    mutate(hostile);
    assert.notDeepEqual(validateS4bTargetDocuments(hostile).errors, []);
  }
});
