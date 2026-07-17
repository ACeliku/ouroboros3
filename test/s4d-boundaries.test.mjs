import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = process.cwd();
const closure = JSON.parse(readFileSync('packets/kp-006-verify-chain-omp/source-closure.json', 'utf8'));

function run(relative, args = []) {
  return spawnSync(process.execPath, [relative, ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

test('S4d historical semantic and cost replays remain deferred', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  for (const row of closure.deferred_v1_replays) {
    assert.equal(existsSync(row.v1_path), false);
    assert.doesNotMatch(scripts.verify, new RegExp(row.v1_path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('S4d OMP reference snapshot and canonical projection remain deferred to S5', () => {
  assert.equal(existsSync('knowledge/omp-v16.4.6/manifest.json'), false);
  assert.equal(closure.adaptation_contract.omp_surface.s5_snapshot_available, false);
  assert.equal(closure.adaptation_contract.projection.canonical_projection, false);
  assert.equal(closure.adaptation_contract.projection.in_default_verify, false);
});

test('S4d packet verification reports pre-S5 authoring as unavailable', () => {
  const result = run('scripts/kp.mjs', ['verify']);
  const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
  assert.equal(result.status, 2);
  assert.deepEqual(JSON.parse(result.stdout), {
    status: 'unavailable',
    kp_id: state.active_packet.split('/').at(-1),
    reason: 'S5 must establish atom manifests and active/complete lifecycle compatibility',
  });
});

test('S4d atom authoring fails closed before reading an input fixture', () => {
  const result = run('scripts/author-atom.mjs', ['not-read-before-s5.json']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /atom authoring is unavailable until S5 establishes an active atomized packet/);
});

test('S4d CI is static and cannot be reported as remotely executed', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  for (const required of [
    'permissions:',
    'contents: read',
    'npm ci',
    'npm run source:bootstrap',
    'npm run source:verify',
    'npm test',
    'npm run verify',
  ]) assert.ok(workflow.includes(required));
  const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
  assert.equal(state.owner_gates.github_remote_and_first_push, 'pending');
  assert.equal(state.verification.s4.s4d.remote_ci_claimed, false);
});

test('S4d preserves zero requests, the S6 repair block, and exact S4 admission', () => {
  const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
  for (const name of [
    'model_requests', 'provider_requests', 'worker_requests', 'docker_requests',
    'experiment_requests', 'benchmark_requests', 'live_omp_requests',
  ]) assert.equal(closure.request_boundary[name], 0);
  assert.equal(state.owner_gates.e1_064_measurement_lane, 'pending');
  const s4Closed = state.verification.s4.s4d.status === 'pass';
  assert.equal(state.admitted_slices.includes('S4'), s4Closed);
  assert.equal(state.verification.s4.s4d.whole_s4_admitted, s4Closed);
  if (s4Closed) {
    assert.equal(state.verification.s4.status, 'pass');
    assert.ok(state.verification.s4.completed_sub_slices.includes('S4d'));
  }
  assert.deepEqual(state.blocked_repairs.find(row => row.id === 'phase-c-swe-workspace-sanitizer'), {
    id: 'phase-c-swe-workspace-sanitizer',
    source_packet: 'kp-008-task-substrate',
    repair_volume: 'ouroboros3',
    earliest_slice: 'S6',
    status: 'blocked-until-s6',
  });
});
