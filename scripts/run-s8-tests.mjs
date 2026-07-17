import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const state = JSON.parse(readFileSync(path.join(root, 'STATE.json'), 'utf8'));
const lifecycleSuites = [
  {
    slice: 'S6',
    commit: state.verification?.s6?.closure?.closure_transition_commit,
    verifier: state.verification?.s6?.target_verifier,
    test: state.verification?.s6?.target_test,
  },
  {
    slice: 'S7',
    commit: state.verification?.s7?.closure?.closure_transition_commit,
    verifier: state.verification?.s7?.target_verifier,
    test: state.verification?.s7?.target_test,
  },
  {
    slice: 'S8',
    commit: state.verification?.s8?.target_freeze_commit,
    verifier: state.verification?.s8?.target_verifier,
    test: state.verification?.s8?.target_test,
  },
];
const commitPattern = /^[a-f0-9]{40}$/;
const hashPattern = /^[a-f0-9]{64}$/;

function hashFile(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function verifyFrozenFile(base, record, label) {
  if (!record || typeof record.path !== 'string' || !hashPattern.test(record.sha256 || '')) {
    throw new Error(`${label} binding is invalid`);
  }
  const observed = hashFile(path.join(base, ...record.path.split('/')));
  if (observed !== record.sha256) throw new Error(`${label} bytes differ`);
}

function runTests(cwd, files) {
  execFileSync(process.execPath, ['--test', ...files], {
    cwd,
    stdio: 'inherit',
    windowsHide: true,
  });
}

for (const suite of lifecycleSuites) {
  if (!commitPattern.test(suite.commit || '')) throw new Error(`${suite.slice} historical commit is invalid`);
  verifyFrozenFile(root, suite.verifier, `${suite.slice} current verifier`);
  verifyFrozenFile(root, suite.test, `${suite.slice} current test`);
  execFileSync('git', ['merge-base', '--is-ancestor', suite.commit, 'HEAD'], { cwd: root, stdio: 'ignore' });
}

const historicalTests = new Set(lifecycleSuites.map(suite => path.basename(suite.test.path)));
const currentTests = readdirSync(path.join(root, 'test'))
  .filter(name => name.endsWith('.test.mjs') && !historicalTests.has(name))
  .sort()
  .map(name => `test/${name}`);
if (currentTests.length === 0) throw new Error('current test inventory is empty');
runTests(root, currentTests);

const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'phoenix-s8-tests-'));
const added = [];
try {
  for (const suite of lifecycleSuites) {
    const worktree = path.join(temporaryRoot, suite.slice.toLowerCase());
    execFileSync('git', ['worktree', 'add', '--detach', worktree, suite.commit], {
      cwd: root,
      stdio: 'inherit',
    });
    added.push(worktree);
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: worktree, encoding: 'utf8' }).trim();
    if (head !== suite.commit) throw new Error(`${suite.slice} historical worktree differs`);
    verifyFrozenFile(worktree, suite.verifier, `${suite.slice} historical verifier`);
    verifyFrozenFile(worktree, suite.test, `${suite.slice} historical test`);
    runTests(worktree, [suite.test.path]);
  }
} finally {
  for (const worktree of added.reverse()) {
    execFileSync('git', ['worktree', 'remove', '--force', worktree], { cwd: root, stdio: 'inherit' });
  }
  rmSync(temporaryRoot, { recursive: true, force: true });
}
