import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  SWE_MODEL_ADJUDICATION_PROTOCOL_BYTES,
  SWE_MODEL_ADJUDICATION_PROTOCOL_FILE_SHA256,
  SWE_MODEL_ADJUDICATION_PROTOCOL_HASH,
  SWE_MODEL_ADJUDICATION_PROTOCOL_REF,
  validateSweModelAdjudicationProtocol,
} from '../lib/swe-bench-model-adjudication.mjs';
import {
  parseGitDiffSections, parsePorcelainStatus, verifyVerifierOwnedStateTransition,
} from '../lib/verifier-owned-state.mjs';

const protocolBytes = readFileSync(SWE_MODEL_ADJUDICATION_PROTOCOL_REF);
const protocol = JSON.parse(protocolBytes);

function section(ref, before = 'old', after = 'new') {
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

test('E1-063 freezes post-hoc zero-request adjudication without changing the reward rule', () => {
  assert.equal(protocolBytes.length, SWE_MODEL_ADJUDICATION_PROTOCOL_BYTES);
  assert.equal(sha256(protocolBytes), SWE_MODEL_ADJUDICATION_PROTOCOL_FILE_SHA256);
  assert.equal(sha256(canonical(protocol)), SWE_MODEL_ADJUDICATION_PROTOCOL_HASH);
  assert.deepEqual(validateSweModelAdjudicationProtocol(protocol), []);
  assert.equal(protocol.hard_boundary.model_requests, 0);
  assert.equal(protocol.hard_boundary.verifier_executions, 0);
  assert.equal(protocol.hard_boundary.docker_commands, 0);
  assert.equal(protocol.hard_boundary.network_requests, 0);
  assert.equal(protocol.hard_boundary.reward_rule_change, false);
  assert.equal(protocol.interpretation_limits.capability_claim_forbidden, true);
});

test('verifier-owned normalization accepts only the declared test-file reset', () => {
  const source = section('src/feature.py');
  const testEdit = section('tests/test_feature.py');
  const result = verifyVerifierOwnedStateTransition({
    candidateDiff: Buffer.concat([source, testEdit]),
    candidateStatus: Buffer.from(' M src/feature.py\n M tests/test_feature.py\n'),
    postDiff: source,
    postStatus: Buffer.from(' M src/feature.py\n'),
    verifierOwnedPaths: ['tests/test_feature.py'],
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.verifier_owned_paths_present_in_candidate, ['tests/test_feature.py']);
  assert.deepEqual(result.evaluated_candidate_paths, ['src/feature.py']);
});

test('verifier-owned normalization rejects non-owned mutation or retained owned state', () => {
  const source = section('src/feature.py');
  const changedSource = section('src/feature.py', 'old', 'different');
  const testEdit = section('tests/test_feature.py');
  const common = {
    candidateDiff: Buffer.concat([source, testEdit]),
    candidateStatus: Buffer.from(' M src/feature.py\n M tests/test_feature.py\n'),
    verifierOwnedPaths: ['tests/test_feature.py'],
  };
  assert.throws(() => verifyVerifierOwnedStateTransition({
    ...common, postDiff: changedSource, postStatus: Buffer.from(' M src/feature.py\n'),
  }), /non-owned candidate state changed/);
  assert.throws(() => verifyVerifierOwnedStateTransition({
    ...common, postDiff: Buffer.concat([source, testEdit]),
    postStatus: Buffer.from(' M src/feature.py\n M tests/test_feature.py\n'),
  }), /still contains a verifier-owned path/);
});

test('state parsers reject untracked, duplicate, renamed, and diff/status-disagreeing paths', () => {
  assert.throws(() => parsePorcelainStatus(Buffer.from('?? untracked.py\n')), /unsupported git status state/);
  assert.throws(() => parsePorcelainStatus(Buffer.from(' M a.py\n M a.py\n')), /duplicate git status path/);
  assert.throws(() => parseGitDiffSections(Buffer.from('diff --git a/a.py b/b.py\n--- a/a.py\n+++ b/b.py\n')), /rename or path disagreement/);
  assert.throws(() => verifyVerifierOwnedStateTransition({
    candidateDiff: section('src/feature.py'),
    candidateStatus: Buffer.from(' M src/other.py\n'),
    postDiff: section('src/feature.py'),
    postStatus: Buffer.from(' M src/feature.py\n'),
    verifierOwnedPaths: ['tests/test_feature.py'],
  }), /diff\/status path disagreement/);
});

test('E1-063 rejects broader ownership and interpretation boundaries', () => {
  for (const mutate of [
    value => { value.adjudication_rule.verifier_owned_paths_count = 2; },
    value => { value.adjudication_rule.expected_reward = 0; },
    value => { value.hard_boundary.model_requests = 1; },
    value => { value.hard_boundary.reward_rule_change = true; },
    value => { value.interpretation_limits.capability_claim_forbidden = false; },
    value => { value.predecessor.outcome_retries = 1; },
  ]) {
    const candidate = structuredClone(protocol);
    mutate(candidate);
    assert.notDeepEqual(validateSweModelAdjudicationProtocol(candidate), []);
  }
});

test('adjudication command has no model, Docker, verifier, or network execution surface', () => {
  const source = readFileSync('scripts/adjudicate-swe-bench-model-calibration.mjs', 'utf8');
  assert.doesNotMatch(source, /ExecutionRuntime|buildOmpRpcLaunch|docker(?:\.exe)?|fetch\(|https?:\/\//);
  assert.match(source, /adjudication_model_requests:\s*0/);
  assert.match(source, /--run/);
  assert.match(source, /--verify/);
});
