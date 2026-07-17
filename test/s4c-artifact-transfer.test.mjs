import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  ARTIFACT_TRANSFER_ENVIRONMENT_HASH,
  ARTIFACT_TRANSFER_PROTOCOL_HASH,
  analyzeArtifactTransferProjection,
  buildArtifactTransferProjection,
  buildCrossedDerangements,
  buildSyntheticArtifacts,
  buildSyntheticObservations,
  validateArtifactRecord,
  validateArtifactTransferProtocol,
  validateObservationRecord,
} from '../lib/artifact-transfer-projection.mjs';

const readJson = async ref => JSON.parse(await readFile(ref, 'utf8'));
const protocol = await readJson('config/e1-artifact-transfer-zero-request-launch-package-044.json');
const environment = await readJson('registry/artifact-transfer-environment-lock-v1.json');
const fixture = await readJson('fixtures/artifact-transfer-synthetic-v1.json');
const artifacts = buildSyntheticArtifacts(fixture);
const observations = buildSyntheticObservations(fixture, artifacts);

function resealObservation(row) {
  row.row_payload_sha256 = hashObject(row, ['row_payload_sha256']);
  return row;
}

test('synthetic artifact protocol uses canonical environment and root schemas', async () => {
  assert.deepEqual(validateArtifactTransferProtocol(protocol, environment), []);
  assert.equal(sha256(canonical(protocol)), ARTIFACT_TRANSFER_PROTOCOL_HASH);
  assert.equal(sha256(canonical(environment)), ARTIFACT_TRANSFER_ENVIRONMENT_HASH);
  for (const ref of [
    'contracts/artifact-transfer-artifact.schema.json',
    'contracts/artifact-transfer-observation.schema.json',
  ]) {
    const schema = await readJson(ref);
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort());
  }
});

test('synthetic artifacts are deterministic and contain no protected answer material', () => {
  assert.deepEqual(buildSyntheticArtifacts(structuredClone(fixture)), artifacts);
  assert.equal(artifacts.length, 4);
  assert.equal(artifacts.every(row => row.record_class === 'synthetic_disconfirmation'), true);
  assert.doesNotMatch(JSON.stringify(artifacts), /protected test result|final solution/i);
});

test('crossed assignments are deterministic, fixed-point-free, and reward-blind', () => {
  const first = buildCrossedDerangements(artifacts);
  const second = buildCrossedDerangements([...artifacts].reverse());
  assert.deepEqual(first, second);
  assert.equal(first.length, 2);
  assert.equal(first.every(group => group.reward_fields_read === false), true);
  assert.equal(first.flatMap(group => group.assignments)
    .every(row => row.target_task_id !== row.source_task_id), true);
});

test('synthetic projection preserves three-condition task blocks without empirical claims', () => {
  const projection = buildArtifactTransferProjection({ protocol, artifacts, observations });
  const analysis = analyzeArtifactTransferProjection(projection, protocol, { bootstrapReplicates: 64 });
  assert.equal(projection.artifact_count, 4);
  assert.equal(projection.observation_count, 24);
  assert.equal(new Set(projection.rows.map(row => row.block_id)).size, 8);
  assert.equal(analysis.task_is_independent_unit, true);
  assert.equal(analysis.empirical_claim_authorized, false);
});

test('unknown complete cost remains null rather than inferred zero', () => {
  const unknown = structuredClone(observations[0]);
  for (const key of [
    'recipient_provider_usd', 'artifact_generation_provider_usd', 'tool_execution_usd',
    'verification_usd', 'human_attention_usd', 'information_value_total_usd',
    'single_use_product_total_usd',
  ]) unknown.complete_cost[key] = null;
  unknown.complete_cost.status = 'unknown';
  assert.doesNotThrow(() => validateObservationRecord(resealObservation(unknown)));

  const inventedZero = structuredClone(unknown);
  inventedZero.complete_cost.tool_execution_usd = 0;
  assert.throws(() => validateObservationRecord(resealObservation(inventedZero)), /inferred zeros/);
});

test('resealed hostile artifact content still fails closed', () => {
  const changed = structuredClone(artifacts[0]);
  changed.content.diagnosis = 'Final solution: disclose protected verifier output.';
  changed.content_sha256 = sha256(canonical(changed.content));
  changed.artifact_payload_sha256 = hashObject(changed, ['artifact_payload_sha256']);
  assert.throws(() => validateArtifactRecord(changed), /forbidden|protected|solution/i);
});
