import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  POLICY_JOINT_IDS,
  buildPiPolicyExample,
  buildPolicyJointRegistry,
  defaultPolicyJoints,
  validatePiPolicyArtifact,
} from '../lib/benchmark-readiness-policy.mjs';

const protocol = JSON.parse(readFileSync('config/e1-benchmark-readiness-zero-request-055.json', 'utf8'));
const registrySchema = JSON.parse(readFileSync('contracts/policy-joint-registry.schema.json', 'utf8'));
const piSchema = JSON.parse(readFileSync('contracts/pi-policy-artifact.schema.json', 'utf8'));

function registry() {
  return buildPolicyJointRegistry({ protocol, schema: registrySchema, joints: defaultPolicyJoints() });
}

test('D1-D9 registry separates treatment semantics from implementation', () => {
  const value = registry();
  assert.deepEqual(value.joints.map(row => row.joint_id), POLICY_JOINT_IDS);
  assert.equal(value.driver_owned_decomposition, true);
  assert.match(value.model_effort_factor_rule, /categorical factors/);
  for (const row of value.joints) assert.equal(row.stable_treatment_id.includes(row.implementation_version), false);
});

test('joint registry rejects omission, order drift, identity mixing, and hidden-CoT dependence', () => {
  const cases = [
    rows => { rows.pop(); },
    rows => { rows.reverse(); },
    rows => { delete rows[0].falsifier; },
    rows => { rows[0].stable_treatment_id += '/policy-joint-registry-v1'; },
    rows => { rows[0].eligible_features.push('hidden_chain_of_thought'); },
  ];
  for (const mutate of cases) {
    const rows = defaultPolicyJoints();
    mutate(rows);
    assert.throws(() => buildPolicyJointRegistry({ protocol, schema: registrySchema, joints: rows }));
  }
});

test('Pi policy example is hash-bound, shadow-only, and benchmark-neutral', () => {
  const policy = buildPiPolicyExample({ protocol, schema: piSchema, registry: registry() });
  assert.equal(policy.deployment_status, 'shadow_only');
  assert.deepEqual(validatePiPolicyArtifact(piSchema, policy), []);
  assert.doesNotMatch(JSON.stringify(policy.feature_extractor), /benchmark|task_id|category|chain_of_thought/);
  assert.equal(policy.fallback.model_substitution, false);
  assert.equal(policy.rollback.evidence_preserved, true);
});

test('Pi policy rejects benchmark labels, hidden CoT, fallback, rollback, and hash drift', () => {
  const original = buildPiPolicyExample({ protocol, schema: piSchema, registry: registry() });
  const cases = [
    value => { value.feature_extractor.allowed_inputs.push('benchmark_id'); },
    value => { value.feature_extractor.allowed_inputs.push('hidden_chain_of_thought'); },
    value => { value.fallback.model_substitution = true; },
    value => { value.rollback.evidence_preserved = false; },
    value => { value.artifact_hash = '0'.repeat(64); },
  ];
  for (const mutate of cases) {
    const value = structuredClone(original);
    mutate(value);
    assert.notDeepEqual(validatePiPolicyArtifact(piSchema, value), []);
  }
});
