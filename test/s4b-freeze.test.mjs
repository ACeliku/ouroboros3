import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  validateS4bClosure,
  validateS4bClosureDocument,
} from '../scripts/verify-s4b-freeze.mjs';

const archive = JSON.parse(readFileSync('archive.json', 'utf8'));
const closure = JSON.parse(readFileSync(
  'packets/kp-004-governance-cost-knowledge/source-closure.json',
  'utf8',
));

test('S4b freezes exact governance, cost, semantic, and knowledge provenance', () => {
  const result = validateS4bClosure(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.new_admitted_files, 25);
  assert.equal(result.counts.donor_tests, 20);
  assert.equal(result.counts.deferred_donor_tests, 22);
  assert.equal(result.counts.target_owned_tests, 17);
  assert.equal(result.counts.target_code_sha256_pins, 0);
});

test('S4b freeze rejects hidden evidence imports, weakened D6, and request drift', () => {
  const mutations = [
    value => { value.admitted_files.push({ ...value.deferred_sources[0], target_path: value.deferred_sources[0].v1_path, class: 'byte' }); },
    value => { value.excluded_paths = value.excluded_paths.filter(item => item !== 'lib/phase2-gate.mjs'); },
    value => { value.adaptation_contract.semantic_witness_classifier.source_line_spans = [[1, 400]]; },
    value => { value.adaptation_contract.packet_schema_binding.reject_schema_hash_drift = false; },
    value => { value.adaptation_contract.complete_cost_source.excluded_tree_ported = true; },
    value => { value.adaptation_contract.normalized_provider_cost.policy_ref = 'config/normalized-provider-cost-v1.json'; },
    value => { value.adaptation_contract.normalized_provider_cost.code_sha256_pin_allowed = true; },
    value => { value.source_control.selected_pass = 45; },
    value => { value.request_boundary.provider_requests = 1; },
    value => { value.external_primary_sources[0].disposition = 'reject'; },
  ];

  for (const mutate of mutations) {
    const hostile = structuredClone(closure);
    mutate(hostile);
    assert.notDeepEqual(validateS4bClosureDocument(archive, hostile).errors, []);
  }
});
