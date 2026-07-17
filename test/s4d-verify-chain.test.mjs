import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = process.cwd();
const state = JSON.parse(readFileSync('STATE.json', 'utf8'));

function runJson(relative, args = []) {
  const output = execFileSync(process.execPath, [relative, ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  return JSON.parse(output.trim().split(/\r?\n/).at(-1));
}

function hasS6Successor() {
  const s6 = state.verification?.s6;
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const expectedBlocker = s6?.status === 'target-frozen' ? 'repair-in-progress'
    : s6?.status === 'candidate-pass' ? 'candidate-pass'
      : s6?.status === 'pass' ? 'pass' : null;
  const admitted = s6?.status === 'pass';
  return state.current_slice === 'S6' && state.slice_status === s6?.status
    && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && expectedBlocker !== null && s6?.s6_admitted === admitted
    && state.admitted_slices?.includes('S6') === admitted
    && state.verification?.s5?.status === 'pass' && state.verification?.s5?.s5_admitted === true
    && state.admitted_slices?.includes('S4') && state.admitted_slices?.includes('S5')
    && blocker?.earliest_slice === 'S6' && blocker?.status === expectedBlocker;
}

function hasS7Overlay() {
  const s7 = state.verification?.s7;
  const admitted = s7?.status === 'pass';
  return hasS6Successor() && state.verification?.s6?.status === 'pass'
    && s7?.canonical_packet === 'packets/kp-008-e1-064-campaign-rebind'
    && s7?.source_closure_ref === 'packets/kp-008-e1-064-campaign-rebind/source-closure.json'
    && ['target-frozen', 'candidate-pass', 'pass'].includes(s7?.status)
    && s7?.s7_admitted === admitted
    && state.admitted_slices?.includes('S7') === admitted
    && state.owner_gates?.s7_campaign_rebind_review === 'approved'
    && state.owner_gates?.e1_064_measurement_lane === 'pending';
}

function hasS8Overlay() {
  const s8 = state.verification?.s8;
  const admitted = s8?.status === 'pass';
  const frozenOverlay = s8?.status === 'target-frozen' && hasS7Overlay();
  const activeCutover = ['candidate-pass', 'pass'].includes(s8?.status)
    && state.current_slice === 'S8' && state.slice_status === s8.status
    && state.active_packet === 'packets/kp-009-cutover'
    && state.verification?.s7?.status === 'pass'
    && state.verification?.s7?.s7_admitted === true
    && state.admitted_slices?.includes('S7');
  return (frozenOverlay || activeCutover)
    && s8?.canonical_packet === 'packets/kp-009-cutover'
    && s8?.source_closure_ref === 'packets/kp-009-cutover/source-closure.json'
    && s8?.s8_admitted === admitted
    && state.admitted_slices?.includes('S8') === admitted;
}

test('S4d default verify chain has the frozen v2 order and exclusions', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  const expected = [
    'npm run verify:vocabulary',
    'npm run verify:schema-subset',
    'npm run verify:map',
    'npm run verify:port-manifest',
    'npm run verify:s2-freeze',
    'npm run verify:s3-freeze',
    'npm run verify:s4a-freeze',
    'npm run verify:s4b-freeze',
    'npm run verify:s4c-freeze',
    'npm run verify:s4d-freeze',
    'npm run verify:s5-freeze',
    'npm run verify:s5-target',
    'npm run verify:s2-target',
    'npm run verify:s3-target',
    'npm run verify:s4a-target',
    'npm run verify:s4b-target',
    'npm run verify:s4c-target',
    'npm run verify:s4d-target',
    'npm run foundation:verify',
    'npm run corpus:verify',
    'node --no-warnings scripts/verify-slice-contract.mjs',
    'npm run contracts:verify',
    'npm run omp:verify',
    'npm run repository:verify',
  ];
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const s6Preopen = state.current_slice === 'S5' && state.slice_status === 'pass'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && state.verification?.s5?.status === 'pass' && state.verification?.s5?.s5_admitted === true
    && state.verification?.s6?.status === 'source-frozen'
    && state.verification?.s6?.s6_admitted === false && !state.admitted_slices?.includes('S6')
    && blocker?.earliest_slice === 'S6' && blocker?.status === 'blocked-until-s6';
  const s6Successor = hasS6Successor();
  const s8Overlay = hasS8Overlay();
  if (s6Preopen || s6Successor) {
    expected.splice(expected.indexOf('npm run verify:s5-target') + 1, 0, 'npm run verify:s6-freeze');
  }
  if (s6Successor && ['candidate-pass', 'pass'].includes(state.verification.s6.status)) {
    expected.splice(expected.indexOf('npm run verify:s6-freeze') + 1, 0, 'npm run verify:s6-target');
  }
  if (hasS7Overlay() && ['candidate-pass', 'pass'].includes(state.verification.s7.status)) {
    expected.splice(expected.indexOf('npm run verify:s6-target') + 1, 0, 'npm run verify:s7-target');
  }
  if (s8Overlay && ['candidate-pass', 'pass'].includes(state.verification.s8.status)) {
    expected.splice(expected.indexOf('npm run verify:s5-target') + 1, 0, 'npm run verify:s8-target');
  }
  assert.deepEqual(scripts.verify.split(' && '), expected);
  assert.doesNotMatch(scripts.verify, /replay-(?:semantic-rubric|complete-cost)|projection:verify|verify-data-pipeline/);
});

test('S4d foundation verifier binds current packets, registries, and DDL', () => {
  const result = runJson('scripts/verify-foundation.mjs');
  const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
  assert.equal(result.status, 'pass');
  assert.equal(result.active_packet, state.active_packet);
  assert.equal(result.sql_tables, 16);
  assert.equal(result.sql_views, 1);
  assert.ok(result.registry_bindings >= 20);
});

test('S4d living corpus verifier advances only at exact atomized successors', () => {
  const result = runJson('scripts/verify-living-corpus.mjs');
  assert.equal(result.status, 'pass');
  const s6Successor = hasS6Successor();
  const s6Materialized = s6Successor
    && ['candidate-pass', 'pass'].includes(state.verification.s6.status);
  const s7Overlay = hasS7Overlay();
  const s8Overlay = hasS8Overlay();
  const s7Materialized = s7Overlay
    && ['candidate-pass', 'pass'].includes(state.verification.s7.status);
  const expectedCorpus = s8Overlay
    ? {
      atomized_packets: 4,
      atoms: ['candidate-pass', 'pass'].includes(state.verification.s8.status) ? 24 : 22,
      artifacts: ['candidate-pass', 'pass'].includes(state.verification.s8.status) ? 11 : 8,
    }
    : s7Overlay
    ? { atomized_packets: 3, atoms: s7Materialized ? 18 : 16, artifacts: s7Materialized ? 7 : 4 }
    : s6Successor
    ? { atomized_packets: 2, atoms: s6Materialized ? 12 : 10, artifacts: s6Materialized ? 4 : 0 }
    : ['candidate-pass', 'pass'].includes(state.verification?.s5?.status)
      ? { atomized_packets: 1, atoms: 6, artifacts: 0 }
      : { atomized_packets: 0, atoms: 0, artifacts: 0 };
  assert.deepEqual(result.corpus, expectedCorpus);
  assert.equal(result.clean_rebuild.byte_identical, true);
  assert.deepEqual(result.preserved_runs, {
    required: false,
    runs: 0,
    events: 0,
    receipts: 0,
    known_cost_receipts: 0,
    reconciled_receipts: 0,
    admitted_receipts: 0,
    unadmitted_receipts: 0,
  });
});

test('S4d slice and delegation verifiers use synthetic current witnesses', () => {
  const slice = runJson('scripts/verify-slice-contract.mjs');
  const delegation = runJson('scripts/verify-delegation-contracts.mjs');
  assert.equal(slice.status, 'valid');
  assert.equal(delegation.status, 'pass');
  assert.equal(delegation.historical_evidence_replays, 0);
  assert.equal(delegation.static_protocols, 3);
  assert.equal(delegation.verifier_self_test, 'pass');
});

test('S4d projection rebuild is deterministic and on demand only', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  assert.equal(scripts['projection:verify'], 'node --no-warnings scripts/verify-data-pipeline.mjs');
  assert.doesNotMatch(scripts.verify, /projection:verify|verify-data-pipeline/);
  const result = runJson('scripts/verify-data-pipeline.mjs');
  assert.equal(result.status, 'pass');
  assert.equal(result.rebuilds_identical, true);
  assert.equal(result.imported_atoms, 2);
});

test('S4d repository verifier enforces prospective law without a CI claim', () => {
  const result = runJson('scripts/verify-repository.mjs');
  assert.equal(result.status, 'pass');
  assert.equal(result.default_policy, 'deny');
  assert.equal(result.symlinks, 'forbidden');
  assert.equal(result.text_eol, 'lf');
  assert.equal(result.ci_execution_claimed, false);
});
