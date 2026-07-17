import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  loadS5SourceEvidence,
  validateS5ClosureDocument,
  verifyS5Freeze,
} from '../scripts/verify-s5-freeze.mjs';

const archive = JSON.parse(readFileSync(new URL('../archive.json', import.meta.url), 'utf8'));
const closure = JSON.parse(readFileSync(
  new URL('../packets/kp-000-ouroboros-foundation/s5-source-closure.json', import.meta.url),
  'utf8',
));
const sourceEvidence = loadS5SourceEvidence(archive, closure);

test('S5 source closure freezes the exact knowledge-seed boundary', () => {
  const result = validateS5ClosureDocument(archive, closure, { sourceEvidence });
  assert.deepEqual(result.errors, []);
  const importedSource = { ...sourceEvidence, head: archive.archive_commit };
  assert.deepEqual(validateS5ClosureDocument(archive, closure, { sourceEvidence: importedSource }).errors, []);
  const wrongSource = { ...sourceEvidence, head: '0'.repeat(40) };
  assert.match(validateS5ClosureDocument(archive, closure, { sourceEvidence: wrongSource }).errors.join(';'), /source Git boundary/);
  assert.deepEqual(result.counts, {
    admitted_files: 22,
    byte_targets: 18,
    adapted_targets: 4,
    design_documents: 4,
    omp_snapshot_files: 12,
    draft_papers: 3,
    restored_test_files: 3,
    restored_source_tests: 11,
    founding_atoms: 6,
    external_primary_sources: 5,
  });
});

test('S5 freeze rejects provenance, lifecycle, corpus, projection, gate, and request drift', async t => {
  const mutations = [
    ['count', value => { value.counts.admitted_files += 1; }],
    ['target path', value => { value.admitted_files[0].target_path = 'docs/design/other.md'; }],
    ['source hash', value => { value.admitted_files[0].v1_sha256 = '0'.repeat(64); }],
    ['port class', value => { value.admitted_files[3].class = 'byte'; }],
    ['adaptation reason', value => { value.admitted_files[3].reason = ''; }],
    ['source test count', value => { value.admitted_files.at(-1).source_tests += 1; }],
    ['atom identity', value => { value.founding_atoms[0].atom_id = 'GOAL-000-002'; }],
    ['atom archive hash', value => { value.founding_atoms[0].v1_sha256 = '0'.repeat(64); }],
    ['packet migration', value => { value.adaptation_contract.legacy_packet_migration.creates_second_packet = true; }],
    ['schema version', value => { value.adaptation_contract.atom_schema.version = 2; }],
    ['ghost archive atom', value => { value.adaptation_contract.archive_relation_policy.ghost_atoms_allowed = true; }],
    ['experiment counter', value => { value.adaptation_contract.experiments.next_experiment_id = 'E1-065'; }],
    ['vault authority', value => { value.adaptation_contract.vault_projection.vault_is_canonical = true; }],
    ['S6 gate', value => { value.adaptation_contract.downstream_gates.s6_sanitizer_repair = 'pass'; }],
    ['primary source', value => { value.external_primary_sources[0].disposition = 'reject'; }],
    ['model request', value => { value.request_boundary.model_requests = 1; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = structuredClone(closure);
      mutate(changed);
      assert.notDeepEqual(validateS5ClosureDocument(archive, changed, { sourceEvidence }).errors, []);
    });
  }
});

test('S5 repository preserves the frozen source boundary through its exact target successor', () => {
  assert.deepEqual(verifyS5Freeze(process.cwd(), { sourceBound: true }).errors, []);
});
