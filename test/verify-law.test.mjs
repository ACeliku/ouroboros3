import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  allRelationTypes,
  lintJsonDocument,
  parseQuestionRows,
  SOURCE_VOCABULARY_PREFLIGHT,
  validateConstitution,
  validateQuestions,
  validateS1Authority,
  validateVocabulary,
  verifyVocabularyRepository,
} from '../scripts/verify-vocabulary.mjs';
import { parseMapPaths, validateMapPaths, verifyMapRepository } from '../scripts/verify-map.mjs';

const vocabulary = JSON.parse(readFileSync('vocabulary.json', 'utf8'));
const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
const questions = readFileSync('QUESTIONS.md', 'utf8');
const constitution = readFileSync('constitution.md', 'utf8');

test('canonical vocabulary is internally coherent', () => {
  assert.deepEqual(validateVocabulary(vocabulary), []);
  assert.deepEqual(vocabulary.relation_types.added_by_charter, ['measured_under', 'binds_evidence']);
  assert.ok(vocabulary.relation_types.inherited.includes('supersedes'));
  assert.equal(allRelationTypes(vocabulary).filter(value => value === 'supersedes').length, 1);
  assert.deepEqual(
    vocabulary.source_bindings.hash_alias_evidence.map(item => item.alias),
    Object.values(vocabulary.hash_fields.aliases).flat(),
  );
});

test('hostile governed labels fail closed', () => {
  const hostile = JSON.parse(readFileSync('test/fixtures/vocabulary-drift.json', 'utf8'));
  assert.match(lintJsonDocument(hostile, vocabulary).join('\n'), /unknown joint D10_context/);
  assert.match(lintJsonDocument({ profile_name: 'phoenix_reviewer' }, vocabulary).join('\n'), /unknown profile/);
  assert.match(lintJsonDocument({ effort: 'ultra' }, vocabulary).join('\n'), /unknown effort/);
  assert.match(lintJsonDocument({ record_type: 'routing_summary' }, vocabulary).join('\n'), /unknown record_type/);
  assert.match(lintJsonDocument({ mystery_sha256: '0'.repeat(64) }, vocabulary).join('\n'), /unknown hash field/);
  assert.match(lintJsonDocument({ human_cost_policy_hash: '0'.repeat(64) }, vocabulary).join('\n'), /unknown hash field/);
});

test('known governed labels pass the same linter', () => {
  const candidate = {
    joint_id: 'D1_context',
    decision_gate: 'context_compilation',
    gate_type: 'problem_representation',
    event_kind: 'gate_opened',
    profile_name: 'phoenix_scout',
    effort: 'medium',
    record_type: 'routing_record',
    payload_sha256: '0'.repeat(64),
    tariff_source_sha256: '0'.repeat(64),
    source_record_sha256: '0'.repeat(64),
  };
  assert.deepEqual(lintJsonDocument(candidate, vocabulary), []);
  assert.deepEqual(lintJsonDocument({ profile: 'driver' }, vocabulary), []);
});

test('downstream vocabulary preflight preserves the charter closure', () => {
  assert.equal(SOURCE_VOCABULARY_PREFLIGHT.s2_kp002_schemas.length, 25);
  assert.equal(SOURCE_VOCABULARY_PREFLIGHT.s2_kp007_schemas.length, 10);
  assert.equal(SOURCE_VOCABULARY_PREFLIGHT.s2_excluded_schemas.length, 2);
  assert.equal(SOURCE_VOCABULARY_PREFLIGHT.s3_json.length, 14);
  assert.equal(SOURCE_VOCABULARY_PREFLIGHT.s3_markdown.length, 2);
  assert.ok(SOURCE_VOCABULARY_PREFLIGHT.s2_excluded_schemas.some(value => value.endsWith('product-comparison-cost-vector.schema.json')));
  assert.ok(!SOURCE_VOCABULARY_PREFLIGHT.s2_kp002_schemas.includes('product-comparison-cost-vector.schema.json'));
});

test('schema type keywords stay distinct from governed atom and relation types', () => {
  assert.deepEqual(lintJsonDocument({ type: 'object', properties: { value: { type: 'string' } } }, vocabulary), []);
  assert.match(lintJsonDocument({ atom_id: 'CLAIM-000-001', kp_id: 'kp-000-test', type: 'rumor' }, vocabulary).join('\n'), /unknown atom type/);
  assert.match(lintJsonDocument({ type: 'causes', target: 'CLAIM-000-001' }, vocabulary).join('\n'), /unknown relation type/);
  assert.deepEqual(lintJsonDocument({ type: 'supports', target: 'CLAIM-000-001' }, vocabulary), []);
});

test('question registry contains exact Q0-Q8 rows with evidence fields', () => {
  assert.deepEqual(validateQuestions(questions, vocabulary), []);
  const rows = parseQuestionRows(questions);
  assert.equal(rows.length, 9);
  assert.deepEqual(rows.map(row => row[0]), Array.from({ length: 9 }, (_, index) => `Q${index}`));
  assert.ok(rows.every(row => row[4] === 'open' && row[5].length > 0));
});

test('ratified constitution preserves ten sections, A1-A8, and owner authority', () => {
  assert.deepEqual(validateConstitution(constitution, vocabulary), []);
  const drifted = constitution.replace('`human_attention`', '`human_focus`');
  assert.match(validateConstitution(drifted, vocabulary).join('\n'), /complete-cost vector differs/);
  const hollowAmendment = constitution.replace('An owner signature pre-authorizes', 'An owner note describes');
  assert.match(validateConstitution(hollowAmendment, vocabulary).join('\n'), /missing A1 boundary/);
  const lostInheritance = constitution.replace('proposer is never its final verifier.', 'proposer needs review.');
  assert.match(validateConstitution(lostInheritance, vocabulary).join('\n'), /missing inherited section 6 anchor/);
});

test('S1 authority state fails closed on split or unbound ratification', () => {
  assert.deepEqual(validateS1Authority(state, vocabulary, constitution), []);
  const splitState = structuredClone(state);
  splitState.owner_gates.s1_constitution = 'pending';
  const errors = validateS1Authority(splitState, vocabulary, constitution).join('\n');
  assert.match(errors, /candidate S1 state/);
  assert.match(errors, /candidate vocabulary status/);
  assert.match(errors, /candidate constitution status/);

  const unboundState = structuredClone(state);
  unboundState.verification.s1.ratification.sha256 = '0'.repeat(64);
  assert.match(validateS1Authority(unboundState, vocabulary, constitution).join('\n'), /matching candidate hash and commit evidence/);
});

test('repository vocabulary verifier proves positive tree and hostile self-test', () => {
  assert.deepEqual(verifyVocabularyRepository(process.cwd()).errors, []);
});

test('repository vocabulary CLI fails closed on governed tree drift', () => {
  const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'ouroboros3-s1-drift-'));
  try {
    cpSync(process.cwd(), temporaryRoot, {
      recursive: true,
      filter: source => path.basename(source) !== '.git',
    });
    const statePath = path.join(temporaryRoot, 'STATE.json');
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    state.s1_hostile_probe = { joint_id: 'D10_context' };
    writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);

    const result = spawnSync(process.execPath, [
      'scripts/verify-vocabulary.mjs',
      '--root',
      temporaryRoot,
    ], { cwd: process.cwd(), encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /STATE\.json\.s1_hostile_probe\.joint_id: unknown joint D10_context/);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test('MAP parser and repository verifier fail closed on structural drift', () => {
  const map = readFileSync('MAP.md', 'utf8');
  const paths = parseMapPaths(map);
  assert.equal(new Set(paths).size, paths.length);
  assert.match(validateMapPaths(process.cwd(), [...paths, paths[0]]).join('\n'), /MAP duplicates/);
  assert.match(validateMapPaths(process.cwd(), [...paths, 'missing-path']).join('\n'), /MAP path is missing/);
  assert.deepEqual(verifyMapRepository(process.cwd()).errors, []);
});

test('packet summary law recognizes only exact atomized lifecycle extensions', () => {
  const packet = JSON.parse(readFileSync(path.join(state.active_packet, 'packet.json'), 'utf8'));
  const s5Atomized = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ((packet.status === 'active' && state.verification?.s5?.status === 'candidate-pass')
      || (packet.status === 'complete' && state.verification?.s5?.status === 'pass'));
  const s6Atomized = state.current_slice === 'S6'
    && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && ((packet.status === 'active'
      && ['target-frozen', 'candidate-pass'].includes(state.verification?.s6?.status))
      || (packet.status === 'complete' && state.verification?.s6?.status === 'pass'));
  const s8Atomized = state.current_slice === 'S8'
    && state.active_packet === 'packets/kp-009-cutover'
    && ((packet.status === 'active' && state.verification?.s8?.status === 'candidate-pass')
      || (packet.status === 'complete' && state.verification?.s8?.status === 'pass'));
  assert.ok(['open', 'closed'].includes(packet.status) || s5Atomized || s6Atomized || s8Atomized);
  if (packet.status === 'closed') {
    const activeSubSlice = state.verification?.[state.current_slice.toLowerCase()]?.active_sub_slice;
    assert.ok(packet.completed_slices.includes(state.current_slice)
      || packet.completed_sub_slices?.includes(activeSubSlice));
  }
  assert.deepEqual(verifyMapRepository(process.cwd()).errors, []);

  const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'ouroboros3-open-packet-'));
  try {
    cpSync(process.cwd(), temporaryRoot, {
      recursive: true,
      filter: source => path.basename(source) !== '.git',
    });
    const temporaryPacketPath = path.join(temporaryRoot, state.active_packet, 'packet.json');
    const temporaryPacket = JSON.parse(readFileSync(temporaryPacketPath, 'utf8'));
    const temporarySummaryPath = path.join(temporaryRoot, state.active_packet, temporaryPacket.summary_ref);
    const temporaryMapPath = path.join(temporaryRoot, 'MAP.md');
    const summaryRelative = `${state.active_packet}/${temporaryPacket.summary_ref}`;

    temporaryPacket.status = 'closed';
    temporaryPacket.completed_slices = [];
    temporaryPacket.completed_sub_slices = [];
    writeFileSync(temporaryPacketPath, `${JSON.stringify(temporaryPacket, null, 2)}\n`);
    assert.match(verifyMapRepository(temporaryRoot).errors.join('\n'), /current slice or active sub-slice/);

    temporaryPacket.status = 'open';
    temporaryPacket.completed_slices = [];
    temporaryPacket.completed_sub_slices = [];
    writeFileSync(temporaryPacketPath, `${JSON.stringify(temporaryPacket, null, 2)}\n`);
    rmSync(temporarySummaryPath, { force: true });
    const mapWithoutSummary = readFileSync(temporaryMapPath, 'utf8')
      .split(/\r?\n/)
      .filter(line => !line.includes(`\`${summaryRelative}\``))
      .join('\n');
    writeFileSync(temporaryMapPath, mapWithoutSummary);
    assert.deepEqual(verifyMapRepository(temporaryRoot).errors, []);

    temporaryPacket.status = 'closed';
    temporaryPacket.completed_slices = [];
    temporaryPacket.completed_sub_slices = [state.verification.s4.active_sub_slice];
    writeFileSync(temporaryPacketPath, `${JSON.stringify(temporaryPacket, null, 2)}\n`);
    assert.match(verifyMapRepository(temporaryRoot).errors.join('\n'), /active packet summary is missing/);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
