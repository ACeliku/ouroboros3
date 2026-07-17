import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  loadS6SourceEvidence,
  validateS6ClosureDocument,
  verifyS6Freeze,
} from '../scripts/verify-s6-freeze.mjs';

const archive = JSON.parse(readFileSync(new URL('../archive.json', import.meta.url), 'utf8'));
const closure = JSON.parse(readFileSync(
  new URL('../packets/kp-007-phase-c-sanitizer-repair/source-closure.json', import.meta.url),
  'utf8',
));
const sourceEvidence = loadS6SourceEvidence(archive, closure);

test('S6 source closure freezes the sealed blocked Phase-C boundary', () => {
  const result = validateS6ClosureDocument(archive, closure, { sourceEvidence });
  assert.deepEqual(result.errors, []);
  const importedSource = { ...sourceEvidence, head: archive.archive_commit };
  assert.deepEqual(validateS6ClosureDocument(archive, closure, { sourceEvidence: importedSource }).errors, []);
  const wrongSource = { ...sourceEvidence, head: '0'.repeat(40) };
  assert.match(validateS6ClosureDocument(archive, closure, { sourceEvidence: wrongSource }).errors.join(';'), /source Git boundary/);
  assert.deepEqual(result.counts, {
    admitted_files: 11,
    byte_targets: 10,
    adapted_targets: 1,
    task_substrate_files: 6,
    blocked_archive_records: 2,
    registry_files: 2,
    restored_test_files: 1,
    restored_source_tests: 6,
    external_primary_sources: 5,
  });
});

test('S6 freeze rejects archive, substrate, execution, gate, and request drift', async t => {
  const mutations = [
    ['archive disposition', value => { value.archive_packet.disposition = 'complete-success'; }],
    ['seal binding', value => { value.archive_packet.closure_sha256 = '0'.repeat(64); }],
    ['retroactive success', value => { value.owner_amendment.retroactive_success_allowed = true; }],
    ['fresh execution', value => { value.owner_amendment.fresh_execution_required = false; }],
    ['target path', value => { value.admitted_files[0].target_path = 'other.json'; }],
    ['source hash', value => { value.admitted_files[0].v1_sha256 = '0'.repeat(64); }],
    ['port class', value => { value.admitted_files.at(-1).class = 'byte'; }],
    ['port seal', value => { value.admitted_files[0].closure_sha256 = '0'.repeat(64); }],
    ['adaptation reason', value => { value.admitted_files.at(-1).reason = ''; }],
    ['source test count', value => { value.admitted_files.at(-1).source_tests = 5; }],
    ['closure count', value => { value.counts.admitted_files += 1; }],
    ['builder regeneration', value => { value.adaptation_contract.builder.regenerates_seed_or_slice_content = true; }],
    ['recipient census', value => { value.adaptation_contract.builder.required_recipient_cells = 3; }],
    ['one-task gate', value => { value.adaptation_contract.sanitizer.one_task_disconfirmation_first = false; }],
    ['receipt count', value => { value.adaptation_contract.sanitizer.required_admitted_receipts = 9; }],
    ['container network', value => { value.adaptation_contract.sanitizer.container_network = 'bridge'; }],
    ['archive receipt reuse', value => { value.adaptation_contract.sanitizer.archive_receipts_count_as_fresh = true; }],
    ['result atom', value => { value.adaptation_contract.planned_result_atoms[0] = 'OBSERVATION-007-002'; }],
    ['measurement gate', value => { value.adaptation_contract.downstream_gates.s7_measurement_lane = 'approved'; }],
    ['primary source', value => { value.external_primary_sources[0].disposition = 'reject'; }],
    ['model request', value => { value.request_boundary_at_freeze.model_requests = 1; }],
    ['unknown network cost', value => { value.request_boundary_at_freeze.raw_http_requests = 0; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = structuredClone(closure);
      mutate(changed);
      assert.notDeepEqual(validateS6ClosureDocument(archive, changed, { sourceEvidence }).errors, []);
    });
  }
});

test('S6 repository preserves the pre-open freeze and exact source evidence', () => {
  assert.deepEqual(verifyS6Freeze(process.cwd(), { sourceBound: true }).errors, []);
});
