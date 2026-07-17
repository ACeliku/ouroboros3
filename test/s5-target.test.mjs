import assert from 'node:assert/strict';
import test from 'node:test';

import {
  loadS5TargetDocuments,
  validateS5TargetDocuments,
  verifyS5Target,
} from '../scripts/verify-s5-target.mjs';

test('S5 target materializes the frozen knowledge seed and packet lifecycle', async () => {
  const result = await verifyS5Target(process.cwd(), { sourceBound: true });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.counts, {
    source_targets: 22,
    byte_targets: 18,
    adapted_targets: 4,
    restored_test_files: 3,
    restored_source_tests: 11,
    founding_atoms: 6,
    port_rows: 301,
    port_byte_rows: 220,
    port_adapted_rows: 81,
    packet_complete: false,
  });
});

test('S5 target verifier rejects provenance, corpus, vault, and gate drift', () => {
  const documents = loadS5TargetDocuments(process.cwd());
  assert.ok(documents.manifest && documents.atomFiles['GOAL-000-001'], 'S5 target is not materialized');
  const hostiles = [
    value => { value.targetFiles['docs/design/artifact-transfer.md'] = Buffer.from('drift'); },
    value => { value.portManifest.files.find(row => row.target_path === 'docs/roadmap.md').v1_sha256 = '0'.repeat(64); },
    value => { value.packet.atom_schema.sha256 = '0'.repeat(64); },
    value => { value.manifest.atoms[0].content_hash = '0'.repeat(64); },
    value => { value.atomFiles['GOAL-000-001'].logical_key = 'goal.drift'; },
    value => { value.atomFiles['DECISION-000-001'].relations[0].target = 'GOAL-999-999'; },
    value => { value.atomFiles['INVARIANT-000-001'].details.archive_predecessor.sha256 = '0'.repeat(64); },
    value => { value.artifacts.artifacts.push({ artifact_id: 'ART-000-001' }); },
    value => { value.experiments.push('E1-064.json'); },
    value => { value.state.next_experiment_id = 'E1-065'; },
    value => { value.state.verification.s5.vault_projection.rendered_atoms = 5; },
    value => { value.state.verification.s4.s4d.live_execution_admitted = true; },
    value => { value.state.owner_gates.e1_064_measurement_lane = 'approved'; },
    value => { value.package.scripts.verify += ' && npm run projection:verify'; },
    value => { value.rootReadme = value.rootReadme.replace('S5 knowledge seed', 'S0 bootstrap'); },
  ];
  for (const mutate of hostiles) {
    const hostile = structuredClone(documents);
    mutate(hostile);
    assert.notDeepEqual(validateS5TargetDocuments(hostile).errors, []);
  }
});
