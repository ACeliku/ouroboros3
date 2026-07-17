import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANDIDATE_TELEMETRY_TYPES,
  buildSyntheticCandidateTelemetry,
  loadCandidateTelemetrySchemas,
  replayCandidateTelemetry,
  sealCandidateTelemetryRecord,
  validateCandidateTelemetryRecordSet,
} from '../lib/delegation-telemetry-candidate.mjs';

const commit = '9f232f7c72931c8654f354ad916321aa625468d9';

function changedFixture(fixture, recordType, change) {
  const copy = structuredClone(fixture);
  const index = copy.records.findIndex(record => record.record_type === recordType);
  change(copy.records[index]);
  copy.records[index] = sealCandidateTelemetryRecord(copy.records[index]);
  return copy;
}

test('candidate telemetry schemas validate all nine records and replay deterministically', async () => {
  const schemas = await loadCandidateTelemetrySchemas();
  const fixture = buildSyntheticCandidateTelemetry(commit);
  assert.deepEqual(validateCandidateTelemetryRecordSet(fixture.records, fixture.boundary, schemas), []);
  assert.deepEqual(new Set(fixture.records.map(record => record.record_type)), new Set(CANDIDATE_TELEMETRY_TYPES));
  const first = replayCandidateTelemetry(fixture.records, fixture.boundary, schemas);
  const second = replayCandidateTelemetry([...fixture.records].reverse(), fixture.boundary, schemas);
  assert.deepEqual(second, first);
  assert.equal(first.record_count, 9);
  assert.equal(first.model_requests, 0);
});

test('temporal and routing mutations fail closed', async t => {
  const schemas = await loadCandidateTelemetrySchemas();
  const fixture = buildSyntheticCandidateTelemetry(commit);
  await t.test('record after recipient outcome', () => {
    const changed = changedFixture(fixture, 'routing_record', record => {
      record.timing.sequence_index = fixture.boundary.recipient_outcome_sequence;
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /after outcome observation/);
  });
  await t.test('missing action set', () => {
    const changed = structuredClone(fixture);
    changed.records = changed.records.filter(record => record.record_type !== 'action_set_record');
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /required record absent: action_set_record/);
  });
  await t.test('missing selection propensity', () => {
    const changed = changedFixture(fixture, 'routing_record', record => {
      delete record.payload.selection_propensity;
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /selection_propensity/);
  });
  await t.test('unadmitted selected action', () => {
    const changed = changedFixture(fixture, 'routing_record', record => {
      record.payload.selected_action_id = 'absent-action';
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /selected action is not admitted/);
  });
  await t.test('post-return record before return', () => {
    const changed = changedFixture(fixture, 'admission_trace', record => {
      record.timing.sequence_index = 0;
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /not recorded after worker return/);
  });
});

test('unknown cost is null while a sourced known zero remains valid', async t => {
  const schemas = await loadCandidateTelemetrySchemas();
  const fixture = buildSyntheticCandidateTelemetry(commit);
  assert.deepEqual(validateCandidateTelemetryRecordSet(fixture.records, fixture.boundary, schemas), []);
  const integration = fixture.records.find(record => record.record_type === 'integration_record');
  assert.deepEqual(integration.payload.direct_cost, {
    status: 'known',
    value_usd: 0,
    source_ref: 'synthetic-zero-cost-controller-step',
  });
  await t.test('task feature unknown zero', () => {
    const changed = changedFixture(fixture, 'task_feature_record', record => {
      record.payload.estimated_worker_cost.value_usd = 0;
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /estimated_worker_cost/);
  });
  await t.test('routing unknown zero', () => {
    const changed = changedFixture(fixture, 'routing_record', record => {
      record.payload.predicted_cost = { status: 'unknown', value_usd: 0, basis_ref: null };
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /predicted_cost/);
  });
  await t.test('integration unknown zero', () => {
    const changed = changedFixture(fixture, 'integration_record', record => {
      record.payload.attributable_downstream_cost.value_usd = 0;
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /attributable_downstream_cost/);
  });
});

test('cross-record decomposition, artifact, and admission drift fail closed', async t => {
  const schemas = await loadCandidateTelemetrySchemas();
  const fixture = buildSyntheticCandidateTelemetry(commit);
  await t.test('cyclic decomposition', () => {
    const changed = changedFixture(fixture, 'decomposition_record', record => {
      record.payload.nodes[0].depends_on = ['integrate-evidence'];
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /decomposition cycle/);
  });
  await t.test('artifact identity drift', () => {
    const changed = changedFixture(fixture, 'integration_record', record => {
      record.payload.artifact_sha256 = 'e'.repeat(64);
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /artifact identity drift/);
  });
  await t.test('admitted artifact with failed provenance', () => {
    const changed = changedFixture(fixture, 'admission_trace', record => {
      record.payload.provenance_check = 'fail';
    });
    assert.match(validateCandidateTelemetryRecordSet(changed.records, changed.boundary, schemas).join('\n'), /cannot pass failed schema or provenance/);
  });
});
