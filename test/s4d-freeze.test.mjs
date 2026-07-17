import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { validateS4dClosureDocument } from '../scripts/verify-s4d-freeze.mjs';

const archive = JSON.parse(readFileSync(new URL('../archive.json', import.meta.url), 'utf8'));
const closure = JSON.parse(readFileSync(
  new URL('../packets/kp-006-verify-chain-omp/source-closure.json', import.meta.url),
  'utf8',
));

test('S4d source closure freezes the exact verify-chain and OMP boundary', () => {
  const result = validateS4dClosureDocument(archive, closure);
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.admitted_files, 34);
  assert.equal(result.counts.byte_targets, 17);
  assert.equal(result.counts.adapted_targets, 17);
  assert.equal(result.counts.source_local_import_occurrences, 92);
  assert.equal(result.counts.target_new_code_sha256_identifiers, 0);
});

test('S4d closure rejects provenance, stage, authority, deferral, and request drift', async t => {
  const mutations = [
    ['count', value => { value.counts.admitted_files += 1; }],
    ['source hash', value => { value.admitted_files[0].v1_sha256 = '0'.repeat(64); }],
    ['port class', value => { value.admitted_files[0].class = 'byte'; }],
    ['adaptation reason', value => { delete value.admitted_files[0].reason; }],
    ['inherited import', value => { value.inherited_local_imports.pop(); }],
    ['deferred replay', value => { value.deferred_v1_replays[0].v1_bytes += 1; }],
    ['S5 snapshot', value => { value.deferred_s5_snapshot.pop(); }],
    ['archive-only protocol', value => { value.archive_only_protocols[0].reason = ''; }],
    ['excluded source', value => { value.excluded_sources[0].v1_path = 'lib/admitted.mjs'; }],
    ['excluded family', value => { value.excluded_families.pop(); }],
    ['target verifier', value => { value.target_owned_verifiers[0].cases += 1; }],
    ['source stage path', value => { value.adaptation_contract.source_stage_dispositions[0].path = 'scripts/other.mjs'; }],
    ['source stage mode', value => { value.adaptation_contract.source_stage_dispositions[6].target_mode = 'default-adapted'; }],
    ['target preflight', value => { value.adaptation_contract.new_default_preflight.pop(); }],
    ['packet root', value => { value.adaptation_contract.canonical_paths.packet_root = 'knowledge-packets/'; }],
    ['default projection', value => { value.adaptation_contract.projection.in_default_verify = true; }],
    ['skill mirror', value => { value.adaptation_contract.omp_surface.mirror_rule = 'best-effort'; }],
    ['tool wall reference', value => { value.adaptation_contract.tool_wall_reference_updates.pop(); }],
    ['live runtime', value => { value.adaptation_contract.governed_runtime.live_requests = 1; }],
    ['implicit protocol', value => { value.adaptation_contract.governed_runtime.explicit_think_protocol_required = false; }],
    ['authoring before S5', value => { value.adaptation_contract.packet_authoring.authoring_admitted = true; }],
    ['local clone', value => { value.adaptation_contract.clean_clone.clone_flags.shift(); }],
    ['new code pin', value => { value.adaptation_contract.code_pin_policy.source_identifiers.push('NEW_CODE_SHA256'); }],
    ['whole S4 admission', value => { value.adaptation_contract.whole_s4_admitted = true; }],
    ['primary source', value => { value.external_primary_sources[0].disposition = 'reject'; }],
    ['source failure hidden', value => { value.source_control.disposable_transplant.fail = 0; }],
    ['source stage hidden', value => { value.source_control.stages.pop(); }],
    ['model request', value => { value.request_boundary.model_requests = 1; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = structuredClone(closure);
      mutate(changed);
      assert.notDeepEqual(validateS4dClosureDocument(archive, changed).errors, []);
    });
  }
});
