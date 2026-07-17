import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const script = 'scripts/census-swe-bench-source-data.mjs';
const retainedManifest = 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/manifest.json';

function retainedState() {
  return existsSync(retainedManifest) ? readFileSync(retainedManifest).toString('hex') : null;
}

test('E1-056 runner rejects absent, extra, and dangerous modes before output', () => {
  for (const arguments_ of [[], ['--docker'], ['--model'], ['--install'], ['--fetch', '--live']]) {
    const before = retainedState();
    const result = spawnSync(process.execPath, [script, ...arguments_], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /accepts exactly --fetch or --verify before side effects/);
    assert.equal(retainedState(), before);
  }
});

test('package exposes guarded census commands only', () => {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(packageJson.scripts['benchmark:swe-census:fetch'],
    'node scripts/census-swe-bench-source-data.mjs --fetch');
  assert.equal(packageJson.scripts['benchmark:swe-census:verify'],
    'node scripts/census-swe-bench-source-data.mjs --verify');
  assert.doesNotMatch(packageJson.scripts['benchmark:swe-census:fetch'], /docker|model|provider|install/i);
});
