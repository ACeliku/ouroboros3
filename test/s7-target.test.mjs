import assert from 'node:assert/strict';
import test from 'node:test';

import {
  EXPECTED_EXPERIMENT_RECORD,
  EXPECTED_LANE_REGISTRY,
  REQUIRED_CAMPAIGN_MARKERS,
  REQUIRED_OWNER_GATE_MARKERS,
  extractExperimentRecord,
  loadS7TargetDocuments,
  validateCampaignMarkdown,
  validateExperimentRecord,
  validateLaneRegistry,
  validateOwnerGatesMarkdown,
  validateS7TargetDocuments,
} from '../scripts/verify-s7-target.mjs';

function current() {
  return loadS7TargetDocuments(process.cwd());
}

function recordMarkdown(record = EXPECTED_EXPERIMENT_RECORD) {
  return [
    ...REQUIRED_CAMPAIGN_MARKERS,
    '<!-- phoenix-experiment-record:start -->',
    '```json',
    JSON.stringify(record, null, 2),
    '```',
    '<!-- phoenix-experiment-record:end -->',
  ].join('\n');
}

test('S7 target follows the frozen absent-or-admitted lifecycle', () => {
  const documents = current();
  const result = validateS7TargetDocuments(documents);
  if (documents.state.verification?.s7?.status === 'target-frozen') {
    const joined = result.errors.join('\n');
    assert.match(joined, /S7 experiment record is missing/);
    assert.match(joined, /S7 measurement-lane registry is missing/);
    assert.match(joined, /S7 owner-gates ledger is missing/);
    assert.equal(documents.artifacts.artifacts.length, 0);
    assert.equal(documents.manifest.atoms.length, 4);
  } else assert.deepEqual(result.errors, []);
});

test('embedded experiment record is exact and schema-valid', () => {
  const documents = current();
  assert.deepEqual(validateExperimentRecord(EXPECTED_EXPERIMENT_RECORD, documents.experimentSchema), []);
  assert.deepEqual(extractExperimentRecord(recordMarkdown()), EXPECTED_EXPERIMENT_RECORD);
});

test('experiment fence rejects missing, duplicate, and malformed records', () => {
  assert.throws(() => extractExperimentRecord(''), /markers must occur exactly once/);
  assert.throws(() => extractExperimentRecord(`${recordMarkdown()}\n${recordMarkdown()}`), /markers must occur exactly once/);
  assert.throws(() => extractExperimentRecord(recordMarkdown().replace('```json', '```yaml')), /fence differs/);
});

test('unsigned experiment boundary rejects authority-bearing drift', async t => {
  const schema = current().experimentSchema;
  const mutations = [
    ['protocol digest', value => { value.preregistration.protocol_sha256 = '0'.repeat(64); }],
    ['measurement lane', value => { value.preregistration.measurement_lane_id = 'LANE-E1-064'; }],
    ['spend cap', value => { value.preregistration.spend_cap_usd = 50; }],
    ['verifier digest', value => { value.preregistration.verifier_sha256 = '0'.repeat(64); }],
    ['registration time', value => { value.preregistration.registered_at = '2026-07-17T00:00:00.000Z'; }],
    ['route expansion', value => { value.preregistration.eligible_routes.push('terra'); }],
    ['observation', value => { value.observation = {}; }],
    ['question drift', value => { value.primary_question = 'Q3'; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = structuredClone(EXPECTED_EXPERIMENT_RECORD);
      mutate(changed);
      assert.notDeepEqual(validateExperimentRecord(changed, schema), []);
    });
  }
});

test('campaign prose requires counts, contrast order, integrity continuation, and branches', async t => {
  const schema = current().experimentSchema;
  assert.deepEqual(validateCampaignMarkdown(recordMarkdown(), schema), []);
  for (const marker of REQUIRED_CAMPAIGN_MARKERS) {
    await t.test(marker, () => {
      const changed = recordMarkdown().replace(marker, 'removed');
      assert.notDeepEqual(validateCampaignMarkdown(changed, schema), []);
    });
  }
});

test('measurement-lane registry is exactly empty and unsigned', () => {
  assert.deepEqual(validateLaneRegistry(EXPECTED_LANE_REGISTRY), []);
  const changed = structuredClone(EXPECTED_LANE_REGISTRY);
  changed.lanes.push({ status: 'signed' });
  assert.notDeepEqual(validateLaneRegistry(changed), []);
});

test('owner-gates ledger rejects a missing gate or signed E1-064 lane', () => {
  const baseline = REQUIRED_OWNER_GATE_MARKERS.join('\n');
  assert.deepEqual(validateOwnerGatesMarkdown(baseline), []);
  assert.notDeepEqual(validateOwnerGatesMarkdown(baseline.replace(REQUIRED_OWNER_GATE_MARKERS[2], 'removed')), []);
  assert.notDeepEqual(validateOwnerGatesMarkdown(`${baseline}\nE1-064 measurement-lane signature | approved`), []);
});
