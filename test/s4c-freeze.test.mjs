import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { validateS4cClosureDocument } from '../scripts/verify-s4c-freeze.mjs';

const archive = JSON.parse(readFileSync(new URL('../archive.json', import.meta.url), 'utf8'));
const closure = JSON.parse(readFileSync(
  new URL('../packets/kp-005-campaign-benchmark/source-closure.json', import.meta.url),
  'utf8',
));

test('S4c source closure freezes the exact campaign and benchmark boundary', () => {
  const result = validateS4cClosureDocument(archive, closure);
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.admitted_files, 123);
  assert.equal(result.counts.donor_tests, 158);
  assert.equal(result.counts.source_control_tests, 219);
  assert.equal(result.counts.target_new_code_sha256_identifiers, 0);
});

test('S4c closure rejects admission, provenance, policy, deferral, and request drift', async t => {
  const mutations = [
    ['count', value => { value.counts.admitted_files += 1; }],
    ['adaptive admission', value => {
      value.admitted_files.push({ ...value.excluded_sources[0], target_path: value.excluded_sources[0].v1_path, class: 'byte' });
    }],
    ['adaptation reason', value => {
      delete value.admitted_files.find(row => row.target_path === 'lib/repository-policy.mjs').reason;
    }],
    ['deferred evidence', value => { value.deferred_sources.find(row => row.tests === 27).tests = 0; }],
    ['product extraction', value => { value.adaptation_contract.import_escapes[0].source_line_spans = [[184, 250]]; }],
    ['repository root', value => {
      value.adaptation_contract.repository_policy_successor.target_document.allowed_roots =
        value.adaptation_contract.repository_policy_successor.target_document.allowed_roots.filter(root => root !== 'packets/');
    }],
    ['sanitizer execution', value => { value.adaptation_contract.sanitizer_boundary.docker_runs = 1; }],
    ['new code pin', value => { value.adaptation_contract.code_pin_policy.source_identifiers.push('NEW_CODE_SHA256'); }],
    ['primary source', value => { value.external_primary_sources[0].disposition = 'reject'; }],
    ['source failure hidden', value => { value.source_control.initial_runtime_absent_run.fail = 0; }],
    ['model request', value => { value.request_boundary.model_requests = 1; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = structuredClone(closure);
      mutate(changed);
      assert.notDeepEqual(validateS4cClosureDocument(archive, changed).errors, []);
    });
  }
});
