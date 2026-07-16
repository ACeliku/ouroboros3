import assert from 'node:assert/strict';
import test from 'node:test';

import {
  loadS3TargetDocuments,
  validateS3TargetDocuments,
  verifyS3Target,
} from '../scripts/verify-s3-target.mjs';

test('S3 target materializes exact registries and bounded adaptations', async () => {
  const result = await verifyS3Target(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.source_targets, 17);
  assert.equal(result.counts.byte_targets, 12);
  assert.equal(result.counts.adapted_targets, 5);
  assert.equal(result.counts.new_targets, 1);
  assert.ok(result.counts.registry_files >= 17);
  assert.equal(result.counts.state_registry_hashes, 17);
  assert.equal(result.counts.policy_joints, 9);
  assert.equal(result.counts.code_hash_pins, 0);
  const state = documentsState();
  if (state.current_slice === 'S3') assert.equal(result.counts.deferred_e1_targets, 0);
});

test('S3 target adaptation boundaries reject hostile drift', () => {
  const documents = loadS3TargetDocuments(process.cwd());
  const hostiles = [
    ['tariff', value => { value.routes.routes[0].rates.input = 0; }, /routes differ/],
    ['runtime', value => { value.runtime.output_budget_chars += 1; }, /changes more than controller_extension/],
    ['freeze', value => { value.frozen.entries.push({ unsigned: true }); }, /freeze ledger/],
    ['early-e1', value => {
      value.state.current_slice = 'S3';
      value.configE1Targets.push('config/e1-early.json');
    }, /deferred e1/],
    ['policy-joint', value => { value.policyJoint.joints[0].treatment = 'drift'; }, /does not seal/],
    ['large-artifact', value => { value.largeArtifact.lfs_required = false; }, /large-artifact policy/],
  ];

  for (const [label, mutate, expected] of hostiles) {
    const hostile = structuredClone(documents);
    mutate(hostile);
    assert.match(validateS3TargetDocuments(hostile).join('\n'), expected, label);
  }
});

function documentsState() {
  return loadS3TargetDocuments(process.cwd()).state;
}
