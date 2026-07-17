import assert from 'node:assert/strict';
import test from 'node:test';

import {
  loadS6TargetDocuments,
  validateS6TargetDocuments,
} from '../scripts/verify-s6-target.mjs';

function current() {
  return loadS6TargetDocuments(process.cwd());
}

test('S6 target follows the frozen absent-or-admitted lifecycle', () => {
  const documents = current();
  const result = validateS6TargetDocuments(documents);
  if (documents.state.verification?.s6?.status === 'target-frozen') {
    assert.ok(result.errors.length > 0);
    const joined = result.errors.join('\n');
    for (const required of [
      'S6 port target is missing',
      'S6 PORT row count differs',
      'S6 successor adaptation differs',
      'S6 fresh static admission differs',
      'S6 imported sanitizer identity differs',
    ]) assert.match(joined, new RegExp(required));
  } else assert.deepEqual(result.errors, []);
});

test('S6 target rejects provenance, implementation, evidence, atom, and gate drift', async t => {
  const baseline = current();
  const baselineResult = validateS6TargetDocuments(baseline);
  if (baseline.state.verification?.s6?.status === 'target-frozen') {
    assert.ok(baselineResult.errors.length >= 10);
    assert.equal(baseline.fresh.receiptNames.length, 0);
    assert.equal(baseline.packetManifest.atoms.length, 4);
    assert.equal(baseline.artifacts.artifacts.length, 0);
    return;
  }
  assert.deepEqual(baselineResult.errors, []);
  const mutations = [
    ['port seal', value => { value.portManifest.files.find(row => row.closure_sha256).closure_sha256 = '0'.repeat(64); }],
    ['byte target', value => { const key = value.closure.admitted_files[0].target_path; value.targetBytes.set(key, Buffer.from('changed')); }],
    ['successor reason', value => { value.portManifest.files.find(row => row.target_path === 'lib/swe-workspace-sanitization.mjs').reason = 'changed'; }],
    ['builder write', value => { value.implementation['scripts/build-delegation-task-substrate.mjs'] += '\nwriteFile'; }],
    ['sanitizer network', value => { value.implementation['scripts/run-swe-workspace-sanitization.mjs'] = value.implementation['scripts/run-swe-workspace-sanitization.mjs'].replace("'--network', 'none'", "'--network', 'bridge'"); }],
    ['control atom', value => { value.atoms.get('GOAL-007-001').details.required_admitted_receipts = 9; }],
    ['result evidence', value => { value.atoms.get('OBSERVATION-007-001').details.admitted_receipts = 9; }],
    ['artifact binding', value => { value.artifacts.artifacts[0].sha256 = '0'.repeat(64); }],
    ['measurement gate', value => { value.state.owner_gates.e1_064_measurement_lane = 'approved'; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = current();
      mutate(changed);
      assert.notDeepEqual(validateS6TargetDocuments(changed).errors, []);
    });
  }
});
