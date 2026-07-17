import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const script = 'scripts/build-benchmark-readiness.mjs';
const retainedManifest = 'knowledge-packets/kp-002-delegation-economics/evidence/benchmark-readiness-v1/manifest.json';

function retainedState() {
  return existsSync(retainedManifest) ? readFileSync(retainedManifest).toString('hex') : null;
}

test('benchmark-readiness builder rejects every argument before retained output', () => {
  for (const argument of ['--live', '--docker', '--provider', '--install', '--benchmark']) {
    const before = retainedState();
    const result = spawnSync(process.execPath, [script, argument], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /rejects all arguments before output/);
    assert.equal(retainedState(), before);
  }
});

test('package exposes one zero-request readiness command', () => {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(packageJson.scripts['benchmark:readiness:test'], 'node --test "test/benchmark-readiness-*.test.mjs"');
  assert.equal(packageJson.scripts['benchmark:readiness:regenerate'], 'node scripts/build-benchmark-readiness.mjs');
  assert.doesNotMatch(packageJson.scripts['benchmark:readiness:regenerate'], /live|docker|provider/i);
});
