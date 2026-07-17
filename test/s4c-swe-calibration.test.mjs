import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { hashObject, sha256 } from '../lib/canonical.mjs';
import {
  SWE_PROBE_INSTANCE_ID,
  validateSweProbeProtocol,
  validateSweProbeSuccessor,
  verifyRetainedSweCensus,
} from '../lib/swe-bench-calibration.mjs';
import { evaluateAdaptiveOutput } from '../lib/structured-worker-output.mjs';
import { verifyVerifierOwnedStateTransition } from '../lib/verifier-owned-state.mjs';

const protocolBytes = await readFile('config/e1-swe-bench-calibration-probe-057.json');
const protocol = JSON.parse(protocolBytes);
const successorBytes = await readFile('config/e1-swe-bench-calibration-probe-057a.json');
const successor = JSON.parse(successorBytes);
const workerSchema = JSON.parse(await readFile('contracts/worker-result.schema.json', 'utf8'));

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function retainedFixture() {
  const syntheticProtocol = structuredClone(protocol);
  const selectionRef = 'synthetic://s4c/calibration-selection.json';
  const resourceRef = 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/resource-census.json';
  const selection = {
    selected_instance_id: SWE_PROBE_INSTANCE_ID,
    selected_rank: protocol.frozen_e1_056.selected_rank,
    selection_hash: '',
  };
  selection.selection_hash = hashObject(selection, ['selection_hash']);
  const resource = { host: { free_memory_bytes_observed: 1 }, resource_census_hash: '' };
  resource.resource_census_hash = hashObject(resource, ['resource_census_hash']);
  const artifacts = new Map([
    [selectionRef, jsonBytes(selection)],
    [resourceRef, jsonBytes(resource)],
  ]);
  for (let index = 0; index < 7; index += 1) {
    artifacts.set(`synthetic://s4c/artifact-${index}.json`, Buffer.from(`synthetic-${index}\n`));
  }
  const manifest = {
    summary: {
      selected_instance_id: SWE_PROBE_INSTANCE_ID,
      dataset_revision: protocol.frozen_e1_056.dataset_revision,
      harness_commit: protocol.frozen_e1_056.harness_commit,
    },
    artifacts: [...artifacts].map(([ref, bytes]) => ({ ref, bytes: bytes.length, sha256: sha256(bytes) })),
    manifest_hash: '',
  };
  manifest.manifest_hash = hashObject(manifest, ['manifest_hash']);
  syntheticProtocol.frozen_e1_056.manifest_hash = manifest.manifest_hash;
  syntheticProtocol.frozen_e1_056.selection_ref = selectionRef;
  syntheticProtocol.frozen_e1_056.selection_hash = selection.selection_hash;
  return { protocol: syntheticProtocol, manifest, artifacts };
}

function diffSection(ref, before = 'old', after = 'new') {
  return Buffer.from([
    `diff --git a/${ref} b/${ref}`,
    'index 1111111..2222222 100644',
    `--- a/${ref}`,
    `+++ b/${ref}`,
    '@@ -1 +1 @@',
    `-${before}`,
    `+${after}`,
    '',
  ].join('\n'));
}

test('SWE probe protocols preserve their zero-model staged authority boundaries', () => {
  assert.deepEqual(validateSweProbeProtocol(protocol, protocolBytes), []);
  assert.deepEqual(validateSweProbeSuccessor(successor, successorBytes), []);
  const changed = structuredClone(successor);
  changed.replacement_freshness_contract.initial_untracked_files_must_be_empty = false;
  assert.notDeepEqual(validateSweProbeSuccessor(changed), []);
});

test('synthetic retained census manifest verifies without v1 artifact bytes', () => {
  const fixture = retainedFixture();
  assert.deepEqual(verifyRetainedSweCensus({
    protocol: fixture.protocol,
    manifest: fixture.manifest,
    artifactBytes: fixture.artifacts,
  }), []);
  assert.equal(fixture.manifest.artifacts.length, 9);
});

test('synthetic retained census mutation fails the independent byte replay', () => {
  const fixture = retainedFixture();
  const changed = new Map(fixture.artifacts);
  const ref = fixture.protocol.frozen_e1_056.selection_ref;
  const selection = JSON.parse(changed.get(ref));
  selection.selected_rank += 1;
  changed.set(ref, jsonBytes(selection));
  assert.match(verifyRetainedSweCensus({
    protocol: fixture.protocol,
    manifest: fixture.manifest,
    artifactBytes: changed,
  }).join('; '), /artifact drift|selection drift/);
});

test('structured worker output accepts exact bindings and rejects surrounding prose', () => {
  const delegationId = 's4c-synthetic-calibration';
  const contractHash = sha256('contract');
  const contextHash = sha256('context');
  const result = {
    schema_version: 1,
    delegation_id: delegationId,
    contract_hash: contractHash,
    context_hash: contextHash,
    status: 'completed',
    summary: 'Synthetic calibration output.',
    outputs: [{ result: 'bounded' }],
    claims: [],
    evidence: [],
    uncertainties: [],
    requested_escalation: null,
  };
  const input = { workerSchema, nodeId: 'synthetic-node', delegationId, contractHash, contextHash, outputBudgetChars: 2000 };
  assert.equal(evaluateAdaptiveOutput({ ...input, text: JSON.stringify(result) }).evaluation.accepted, true);
  assert.equal(evaluateAdaptiveOutput({ ...input, text: `prose ${JSON.stringify(result)}` }).evaluation.accepted, false);
});

test('verifier-owned state replay removes only the declared synthetic test path', () => {
  const source = diffSection('src/feature.py');
  const testEdit = diffSection('tests/test_feature.py');
  const replay = verifyVerifierOwnedStateTransition({
    candidateDiff: Buffer.concat([source, testEdit]),
    candidateStatus: Buffer.from(' M src/feature.py\n M tests/test_feature.py\n'),
    postDiff: source,
    postStatus: Buffer.from(' M src/feature.py\n'),
    verifierOwnedPaths: ['tests/test_feature.py'],
  });
  assert.equal(replay.valid, true);
  assert.deepEqual(replay.evaluated_candidate_paths, ['src/feature.py']);
  assert.throws(() => verifyVerifierOwnedStateTransition({
    candidateDiff: Buffer.concat([source, testEdit]),
    candidateStatus: Buffer.from(' M src/feature.py\n M tests/test_feature.py\n'),
    postDiff: diffSection('src/feature.py', 'old', 'drift'),
    postStatus: Buffer.from(' M src/feature.py\n'),
    verifierOwnedPaths: ['tests/test_feature.py'],
  }), /non-owned candidate state changed/);
});
