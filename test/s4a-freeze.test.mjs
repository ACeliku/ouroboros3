import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  validateS4aClosure,
  validateS4aClosureDocument,
} from '../scripts/verify-s4a-freeze.mjs';

const archive = JSON.parse(readFileSync('archive.json', 'utf8'));
const closure = JSON.parse(readFileSync(
  'packets/kp-003-core-execution-harness/source-closure.json',
  'utf8',
));

test('S4a source closure freezes harness provenance and dependency corrections', () => {
  const result = validateS4aClosure(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.new_admitted_files, 35);
  assert.equal(result.counts.byte_targets, 28);
  assert.equal(result.counts.adapted_targets, 7);
  assert.equal(result.counts.donor_tests, 55);
  assert.equal(result.counts.code_hash_pins, 0);
});

test('S4a closure rejects broadened adaptations, requests, and concealed exclusions', () => {
  const mutations = [
    value => { value.admitted_files = value.admitted_files.filter(row => row.target_path !== 'lib/bounded-repair.mjs'); },
    value => { value.admitted_files = value.admitted_files.filter(row => row.target_path !== 'test/fixtures/fake-omp-rpc.mjs'); },
    value => { value.deferred_tests.find(row => row.v1_path === 'test/run-projection.test.mjs').earliest_slice = 'S4'; },
    value => { value.admitted_files.push({ ...value.deferred_tests[0], target_path: value.deferred_tests[0].v1_path, class: 'byte' }); },
    value => { value.adaptation_contract.schema_urls[0].to = '../knowledge-packets/context-manifest.schema.json'; },
    value => { value.adaptation_contract.contract_registry.reject_other_prefixes = false; },
    value => { value.adaptation_contract.relational_projection.target_insert_values = 16; },
    value => { value.adaptation_contract.relational_projection.target_dump_relation = 'atom'; },
    value => { value.request_boundary.provider_requests = 1; },
    value => { value.counts.code_hash_pins = 1; },
    value => { value.source_control.selected_tests = 54; },
  ];

  for (const mutate of mutations) {
    const hostile = structuredClone(closure);
    mutate(hostile);
    assert.notDeepEqual(validateS4aClosureDocument(archive, hostile).errors, []);
  }
});
