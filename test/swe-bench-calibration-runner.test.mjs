import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

const script = 'scripts/run-swe-bench-calibration.mjs';

test('E1-057 runner rejects missing, extra, and unknown modes before side effects', () => {
  for (const arguments_ of [[], ['--static', '--verify'], ['--live']]) {
    const before = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout;
    const result = spawnSync(process.execPath, [script, ...arguments_], {
      encoding: 'utf8',
      env: { ...process.env, DOCKER_BIN: 'forbidden-e1-057-docker', PYTHON_BIN: 'forbidden-e1-057-python' },
    });
    const after = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout;
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /accepts exactly one of .* before side effects/);
    assert.equal(after, before);
  }
});

test('E1-057 frozen commands expose only staged zero-model operations', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  assert.equal(scripts['benchmark:swe-probe:test'],
    'node --test test/swe-bench-calibration-core.test.mjs test/swe-bench-calibration-replay.test.mjs test/swe-bench-calibration-runner.test.mjs');
  assert.equal(scripts['benchmark:swe-probe:static'], `node ${script} --static`);
  assert.equal(scripts['benchmark:swe-probe:resolve'], `node ${script} --resolve`);
  assert.equal(scripts['benchmark:swe-probe:run'], `node ${script} --run`);
  assert.equal(scripts['benchmark:swe-probe:verify'], 'node scripts/replay-swe-bench-calibration.mjs');
  assert.equal(scripts['benchmark:swe-probe-058:static'], `node ${script} --static-058`);
  assert.equal(scripts['benchmark:swe-probe-058:resolve'], `node ${script} --resolve-058`);
  assert.equal(scripts['benchmark:swe-probe-058:run'], `node ${script} --run-058`);
  assert.equal(scripts['benchmark:swe-probe-058:verify'], `node ${script} --verify-058`);
  assert.equal(scripts['benchmark:swe-probe-059:static'], `node ${script} --static-059`);
  assert.equal(scripts['benchmark:swe-probe-059:resolve'], `node ${script} --resolve-059`);
  assert.equal(scripts['benchmark:swe-probe-059:run'], `node ${script} --run-059`);
  assert.equal(scripts['benchmark:swe-probe-059:verify'], `node ${script} --verify-059`);
  assert.equal(scripts['benchmark:swe-probe-060:static'], `node ${script} --static-060`);
  assert.equal(scripts['benchmark:swe-probe-060:resolve'], `node ${script} --resolve-060`);
  assert.equal(scripts['benchmark:swe-probe-060:run'], `node ${script} --run-060`);
  assert.equal(scripts['benchmark:swe-probe-060:verify'], `node ${script} --verify-060`);
});

test('candidate extraction is arm-specific and Docker files cross without bind mounts', () => {
  const runner = readFileSync(script, 'utf8');
  const extractor = readFileSync('scripts/extract-swe-bench-calibration.py', 'utf8');
  const core = readFileSync('lib/swe-bench-calibration.mjs', 'utf8');
  assert.match(runner, /'--mode', 'candidates', '--arm', arm/);
  assert.match(runner, /dockerOk\(\['cp', candidateFile/);
  assert.match(runner, /dockerOk\(\['cp', path\.join\(protectedRoot, 'eval\.sh'\)/);
  assert.doesNotMatch(core, /['"]--mount['"]|['"]--volume['"]|['"]-v['"]/);
  assert.match(extractor, /candidate mode requires one explicit arm/);
  assert.match(extractor, /if args\.arm != "base":\s+columns\.append\("patch"\)/);
  assert.match(extractor, /verifier mode forbids an arm/);
  assert.match(extractor, /getattr\(os, "O_BINARY", 0\)/);
  assert.doesNotMatch(extractor, /sha256\(patch\)|len\(patch\)/);
});

test('real extractor preserves binary bytes and rejects replacement writes', () => {
  const parent = mkdtempSync(path.join(tmpdir(), 'swe-extractor-'));
  const output = path.join(parent, 'output');
  try {
    const first = spawnSync('python', [
      'scripts/extract-swe-bench-calibration.py', '--mode', 'self_test', '--out-dir', output,
    ], { encoding: 'utf8' });
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(readFileSync(path.join(output, 'binary-witness.bin')),
      Buffer.from([0x61, 0x6c, 0x70, 0x68, 0x61, 0x0a, 0x62, 0x65, 0x74, 0x61, 0x0a, 0x00, 0xff]));
    const seal = JSON.parse(readFileSync(path.join(output, 'self-test-seal.json'), 'utf8'));
    assert.equal(seal.exclusive_rewrite_rejected, true);
    assert.equal(seal.canonical_test_hash_verified, true);
    assert.equal(seal.lf_count, 2);
    assert.equal(seal.payload_bytes, 13);
    const second = spawnSync('python', [
      'scripts/extract-swe-bench-calibration.py', '--mode', 'self_test', '--out-dir', output,
    ], { encoding: 'utf8' });
    assert.notEqual(second.status, 0);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('rejected staged gates set a failing process status after retaining evidence', () => {
  const runner = readFileSync(script, 'utf8');
  assert.match(runner, /record\.disposition !== 'STATIC_ADMITTED'\) process\.exitCode = 1/);
  assert.match(runner, /record\.disposition !== 'RESOLVED'\) process\.exitCode = 1/);
  assert.match(runner, /manifest\.disposition !== 'VALID_ZERO_MODEL_PLUMBING'\) process\.exitCode = 1/);
  assert.match(runner, /saveCommandResult\(armRoot, 'container-create', create\)/);
  assert.match(runner, /create\.lifecycle\.exit_code !== 0\) throw new Error\('Docker create failed'\)/);
});
