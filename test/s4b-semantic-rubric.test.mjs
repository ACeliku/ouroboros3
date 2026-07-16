import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../lib/canonical.mjs';
import {
  evaluateSemanticRubric,
  parseBoundSemanticRubric,
  parseSemanticRubric,
  verifySemanticWitnesses,
} from '../lib/semantic-rubric.mjs';

const witnessKinds = [
  'phase2_unknown_kind_exclusion_v1',
  'phase2_nested_audit_alias_v1',
  'phase2_completion_alias_v1',
  'phase2_cost_alias_v1',
  'phase2_verified_outcome_coupling_v1',
  'phase2_cost_vector_coupling_v1',
  'phase2_maximum_task_nonmonotonicity_v1',
];

const v1Rubric = {
  schema_version: 1,
  rubric_id: 'synthetic-semantic-v1',
  task_id: 'synthetic-semantic-task',
  evaluator_version: 'repo-scout-semantic-rubric-v1',
  minimum_accuracy: 1,
  criteria: [{
    criterion_id: 'C001',
    gold_claim: 'Canonical routes are authoritative.',
    expected_disposition: 'supported',
    claim_term_groups: [['canonical'], ['routes'], ['authoritative']],
    evidence_anchors: [{ path: 'lib/synthetic.mjs', line: 7, max_span: 3 }],
  }],
};

const v2Claim = 'Canonical routes remain authoritative.';
const v2Rubric = {
  schema_version: 2,
  rubric_id: 'synthetic-semantic-v2',
  task_id: 'synthetic-semantic-task',
  evaluator_version: 'repo-scout-semantic-rubric-v2',
  minimum_accuracy: 1,
  witnesses: witnessKinds.map((kind, index) => ({
    witness_id: `W-SYNTHETIC-${String(index + 1).padStart(2, '0')}`,
    kind,
  })),
  criteria: [{
    criterion_id: 'C001',
    gold_claim: v2Claim,
    expected_disposition: 'supported',
    evidence_anchors: [{ path: 'lib/synthetic.mjs', line: 7 }],
    properties: [{
      property_id: 'C001-P01',
      description: 'The canonical route registry remains the tariff authority.',
      accepted_claim_sha256: [sha256(v2Claim)],
      witness_ids: witnessKinds.map((_, index) => `W-SYNTHETIC-${String(index + 1).padStart(2, '0')}`),
    }],
  }],
};

function boundTask(rubric, bytes) {
  return {
    task_id: rubric.task_id,
    snapshot_paths: ['lib/synthetic.mjs'],
    acceptance: { min_findings: 1, max_findings: 2 },
    semantic_rubric: { ref: `config/${rubric.rubric_id}.json`, sha256: sha256(bytes) },
  };
}

test('synthetic v1 rubric binds exact bytes, task identity, and snapshot anchors', () => {
  const bytes = Buffer.from(`${JSON.stringify(v1Rubric, null, 2)}\n`);
  const task = boundTask(v1Rubric, bytes);
  assert.equal(parseBoundSemanticRubric({ task, bytes }).rubric_id, v1Rubric.rubric_id);
  assert.throws(() => parseBoundSemanticRubric({ task, bytes: Buffer.from('{}') }), /hash mismatch/);
  const outside = structuredClone(v1Rubric);
  outside.criteria[0].evidence_anchors[0].path = 'protected/rubric.json';
  const outsideBytes = Buffer.from(JSON.stringify(outside));
  assert.throws(() => parseBoundSemanticRubric({
    task: { ...task, semantic_rubric: { ...task.semantic_rubric, sha256: sha256(outsideBytes) } },
    bytes: outsideBytes,
  }), /outside task snapshot/);
});

test('synthetic v2 rubric binds atomic properties to declared witnesses', () => {
  const bytes = Buffer.from(`${JSON.stringify(v2Rubric, null, 2)}\n`);
  assert.equal(parseBoundSemanticRubric({ task: boundTask(v2Rubric, bytes), bytes }).schema_version, 2);
  const bad = structuredClone(v2Rubric);
  bad.criteria[0].properties[0].witness_ids = ['W-UNDECLARED'];
  assert.throws(() => parseSemanticRubric({ bytes: Buffer.from(JSON.stringify(bad)) }), /unknown semantic witness/);
});

test('all seven legacy semantic witnesses execute without importing the excluded gate', () => {
  const verification = verifySemanticWitnesses({ rubric: v2Rubric });
  assert.equal(verification.executed, true);
  assert.equal(verification.pass, true);
  assert.equal(verification.results.length, 7);
  assert.ok(verification.results.every(result => result.passed));
});

test('v1 and v2 grading require matching semantics, disposition, and provenance', () => {
  const evidence = [{
    kind: 'repo_excerpt_v1', path: 'lib/synthetic.mjs', line_start: 6, line_end: 8, excerpt_sha256: 'a'.repeat(64),
  }];
  const v1 = evaluateSemanticRubric({
    rubric: v1Rubric,
    output: { findings: [{ finding_id: 'F001', claim: v1Rubric.criteria[0].gold_claim, disposition: 'supported', evidence }] },
  });
  const v2 = evaluateSemanticRubric({
    rubric: v2Rubric,
    output: { findings: [{ finding_id: 'F001', claim: v2Claim, disposition: 'supported', evidence }] },
  });
  assert.equal(v1.accepted, true);
  assert.equal(v1.accuracy_score, 1);
  assert.equal(v2.accepted, true);
  assert.equal(v2.atomic_properties_passed, 1);
  assert.equal(v2.verdict_disposition, 'accepted');
});

test('v2 grading fails closed when witness or evidence verification is not admissible', () => {
  const output = { findings: [{
    finding_id: 'F001', claim: v2Claim, disposition: 'supported',
    evidence: [{ kind: 'repo_excerpt_v1', path: 'lib/synthetic.mjs', line_start: 7, line_end: 7 }],
  }] };
  const witnessFailure = evaluateSemanticRubric({
    rubric: v2Rubric,
    output,
    witnessVerification: { executed: true, pass: false, results: [] },
  });
  const evidenceFailure = evaluateSemanticRubric({
    rubric: v2Rubric,
    output,
    evidenceVerification: { executed: true, passed: false },
  });
  assert.equal(witnessFailure.accepted, false);
  assert.equal(witnessFailure.accuracy_score, null);
  assert.equal(witnessFailure.verdict_disposition, 'infra_excluded');
  assert.equal(evidenceFailure.verdict_disposition, 'valid_candidate_failure');
});
