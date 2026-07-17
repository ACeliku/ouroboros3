import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = process.cwd();

function run(relative, args = []) {
  return spawnSync(process.execPath, [relative, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1', OMP_BIN: 'must-not-be-invoked' },
  });
}

test('S4d governed runners are non-live by default', () => {
  for (const relative of [
    'scripts/run-governed-scout.mjs',
    'scripts/run-governed-think.mjs',
    'scripts/run-governed-slice.mjs',
  ]) {
    const result = run(relative);
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).status, 'not-run');
    assert.equal(result.stderr, '');
  }
});

test('S4d scout runner requires an explicit task before its lane gate', () => {
  const result = run('scripts/run-governed-scout.mjs', ['--live']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--task requires an explicit repository-relative task file/);
  assert.doesNotMatch(result.stderr, /must-not-be-invoked/);
});

test('S4d scout runner blocks explicit work at the signed measurement lane', () => {
  const result = run('scripts/run-governed-scout.mjs', [
    '--live', '--task', 'config/e1-scout-task-002.json',
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /SIGNED_MEASUREMENT_LANE_REQUIRED/);
  assert.doesNotMatch(result.stderr, /must-not-be-invoked/);
});

test('S4d THINK runner requires an explicit protocol and then stops at the lane', () => {
  const missing = run('scripts/run-governed-think.mjs', ['--live']);
  const explicit = run('scripts/run-governed-think.mjs', [
    '--live', '--protocol', 'config/not-executed.json',
  ]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--protocol requires an explicit repository-relative file/);
  assert.equal(explicit.status, 1);
  assert.match(explicit.stderr, /SIGNED_MEASUREMENT_LANE_REQUIRED/);
  assert.doesNotMatch(explicit.stderr, /must-not-be-invoked/);
});

test('S4d slice runner requires a preregistration and then stops at the lane', () => {
  const missing = run('scripts/run-governed-slice.mjs', ['--live']);
  const explicit = run('scripts/run-governed-slice.mjs', [
    '--live', '--preregistration', 'config/not-executed.json',
  ]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--preregistration requires an explicit repository-relative file/);
  assert.equal(explicit.status, 1);
  assert.match(explicit.stderr, /SIGNED_MEASUREMENT_LANE_REQUIRED/);
  assert.doesNotMatch(explicit.stderr, /must-not-be-invoked/);
});

test('S4d auditors require explicit run-local evidence and canonical law paths', () => {
  const audits = [
    'scripts/audit-governed-run.mjs',
    'scripts/audit-governed-scout-run.mjs',
    'scripts/audit-governed-think.mjs',
  ];
  for (const relative of audits) {
    const result = run(relative);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /usage:/);
    const source = readFileSync(relative, 'utf8');
    assert.doesNotMatch(source, /path\.join\(root, 'config', '(?:runtime|driver-runtime)-policy\.json'/);
  }
  assert.match(readFileSync('scripts/audit-governed-run.mjs', 'utf8'), /run preregistration is required/);
  for (const relative of audits.slice(1)) {
    const source = readFileSync(relative, 'utf8');
    assert.match(source, /\.omp\/extensions\/runtime-tool-wall\.ts/);
    assert.doesNotMatch(source, /scripts\/runtime-tool-wall\.ts/);
  }
});
