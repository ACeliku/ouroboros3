import assert from 'node:assert/strict';
import test from 'node:test';
import {
  loadS4cTargetDocuments,
  validateS4cTargetDocuments,
  verifyS4cTarget,
} from '../scripts/verify-s4c-target.mjs';

test('S4c target materializes exact campaign, benchmark, source, and durability boundaries', async () => {
  const result = await verifyS4cTarget(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.source_targets, 123);
  assert.equal(result.counts.byte_targets, 101);
  assert.equal(result.counts.adapted_targets, 22);
  assert.equal(result.counts.donor_test_files, 28);
  assert.equal(result.counts.donor_tests, 158);
  assert.equal(result.counts.target_owned_test_files, 5);
  assert.equal(result.counts.target_owned_tests, 25);
  assert.equal(result.counts.fixture_files, 4);
  assert.equal(result.counts.port_rows, 245);
  assert.equal(result.counts.local_imports, 217);
  assert.equal(result.counts.deferred_targets, 0);
  assert.equal(result.counts.excluded_targets, 0);
  assert.equal(result.counts.source_pin_identifiers, 29);
  assert.equal(result.counts.source_pin_occurrences, 104);
  assert.equal(result.counts.port_byte_rows, 189);
  assert.equal(result.counts.port_adapted_rows, 56);
});

test('S4c target verifier rejects provenance, authority, deferral, policy, and extraction drift', () => {
  const documents = loadS4cTargetDocuments(process.cwd());
  const hostiles = [
    value => { value.targetFiles['lib/artifact-transfer-statistics.mjs'] += '\n// drift\n'; },
    value => { value.manifest.files.find(row => row.target_path === 'lib/admitted-source-bootstrap.mjs').target_sha256 = '0'.repeat(64); },
    value => { value.targetFiles['lib/admitted-source-bootstrap.mjs'] = `import './product-cohort.mjs';\n${value.targetFiles['lib/admitted-source-bootstrap.mjs']}`; },
    value => { value.targetFiles['lib/structured-worker-output.mjs'] = `import './native-codex-pilot.mjs';\n${value.targetFiles['lib/structured-worker-output.mjs']}`; },
    value => { value.repositoryPolicy.allowed_roots.push('knowledge-packets/'); },
    value => { value.targetFiles['lib/repository-policy.mjs'] = value.targetFiles['lib/repository-policy.mjs'].replace('../registry/repository-policy.json', '../config/repository-policy.json'); },
    value => { value.currentLargeArtifactPolicyHash = value.closure.admitted_files.find(row => row.target_path === 'fixtures/s4c-durability/large-artifact-policy-v1.json').v1_sha256; },
    value => { value.closure.adaptation_contract.sanitizer_boundary.fresh_sanitization_evidence = true; },
    value => { value.deferredPresent.push('test/executable-think-pair.test.mjs'); },
    value => { value.targetFiles['test/s4c-artifact-transfer.test.mjs'] = ''; },
    value => { value.package.scripts['product:cohort:pair:live'] = 'node excluded.mjs'; },
    value => { value.state.verification.s4.s4c.whole_s4_admitted = true; },
  ];
  for (const mutate of hostiles) {
    const hostile = structuredClone(documents);
    mutate(hostile);
    assert.notDeepEqual(validateS4cTargetDocuments(hostile).errors, []);
  }
});
