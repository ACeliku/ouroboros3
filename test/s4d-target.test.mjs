import assert from 'node:assert/strict';
import test from 'node:test';
import {
  loadS4dTargetDocuments,
  validateS4dTargetDocuments,
} from '../scripts/verify-s4d-target.mjs';

test('S4d target materializes the frozen verify-chain and OMP boundary', () => {
  const documents = loadS4dTargetDocuments(process.cwd());
  const result = validateS4dTargetDocuments(documents);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.counts, {
    source_targets: 34,
    byte_targets: 17,
    adapted_targets: 17,
    target_owned_test_files: 4,
    target_owned_tests: 25,
    port_rows: 301,
    port_byte_rows: 220,
    port_adapted_rows: 81,
    local_imports: 90,
    unique_local_imports: 32,
    code_hash_pins: 0,
    omp_profiles: 6,
    deferred_targets: 0,
    excluded_targets: 0,
    whole_s4_admitted: documents.state.verification.s4.s4d.status === 'pass',
  });
});

test('S4d target verifier rejects provenance, authority, replay, and admission drift', () => {
  const documents = loadS4dTargetDocuments(process.cwd());
  const hostiles = [
    value => { value.targetFiles['.agents/skills/phoenix-think/SKILL.md'] += '\nDrift.\n'; },
    value => { value.targetFiles['scripts/verify-foundation.mjs'] += '\n// drift\n'; },
    value => { value.manifest.files.find(row => row.target_path === '.omp/config.yml').v1_sha256 = '0'.repeat(64); },
    value => { value.manifest.files.find(row => row.target_path === 'registry/contract-registry.json').class = 'byte'; },
    value => { value.targetFiles['scripts/run-governed-scout.mjs'] = `import '../lib/adaptive-omp-calibration.mjs';\n${value.targetFiles['scripts/run-governed-scout.mjs']}`; },
    value => { value.targetFiles['scripts/verify-repository.mjs'] += '\nconst NEW_CODE_SHA256 = true;\n'; },
    value => { value.package.scripts.verify += ' && npm run projection:verify'; },
    value => { value.targetFiles['scripts/run-governed-think.mjs'] = value.targetFiles['scripts/run-governed-think.mjs'].replace('SIGNED_MEASUREMENT_LANE_REQUIRED', 'LANE_REMOVED'); },
    value => { value.targetFiles['scripts/run-executable-think-task.mjs'] = value.targetFiles['scripts/run-executable-think-task.mjs'].replace('.omp/extensions/runtime-tool-wall.ts', 'scripts/runtime-tool-wall.ts'); },
    value => { value.contractRegistry.templates[0].verifier.output_schema_ref = 'knowledge-packets/contracts/output.json'; },
    value => { value.targetFiles['test/s4d-boundaries.test.mjs'] = ''; },
    value => { value.excludedPresent.push('lib/adaptive-omp-calibration.mjs'); },
    value => { value.currentPresent.push('CURRENT'); },
    value => { value.targetFiles['.omp/skills/phoenix-think/SKILL.md'] += '\nmirror drift\n'; },
    value => { value.state.verification.s4.s4d.whole_s4_admitted = !value.state.verification.s4.s4d.whole_s4_admitted; },
    value => { value.state.verification.s4.s4d.remote_ci_claimed = true; },
  ];
  for (const mutate of hostiles) {
    const hostile = structuredClone(documents);
    mutate(hostile);
    assert.notDeepEqual(validateS4dTargetDocuments(hostile).errors, []);
  }
});
