import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BoundedFixture, BoundedTree, createExecutionSandbox, listSandboxFiles } from '../lib/context-authority.mjs';

async function withRoot(fn) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-context-test-'));
  try { await fn(root); } finally { await rm(root, { recursive: true, force: true }); }
}

test('bounded fixture tools reject path, absolute-path, and symlink/junction escape', async () => withRoot(async root => {
  const fixture = path.join(root, 'fixture');
  const outside = path.join(root, 'outside');
  await mkdir(fixture); await mkdir(outside);
  await writeFile(path.join(fixture, 'visible.txt'), 'VISIBLE\n');
  await writeFile(path.join(outside, 'secret.txt'), 'SECRET\n');
  await symlink(outside, path.join(fixture, 'escape'), 'junction');
  const bounded = new BoundedFixture(fixture);
  assert.equal(await bounded.read('visible.txt'), 'VISIBLE\n');
  await assert.rejects(bounded.read('../outside/secret.txt'), /escapes bounded root/);
  await assert.rejects(bounded.read(path.join(outside, 'secret.txt')), /root-relative/);
  await assert.rejects(bounded.read('escape/secret.txt'), /symlink|reparse/);
}));

test('bounded tree grep remains available for generic repository excerpts', async () => withRoot(async root => {
  await writeFile(path.join(root, 'notes.md'), 'alpha\nbeta\ngamma\n');
  const bounded = new BoundedTree(root);
  assert.deepEqual(await bounded.grep('notes.md', 'beta'), [{ line: 2, text: 'beta' }]);
}));

test('execution sandbox contains only manifest-bound controller inputs', async () => withRoot(async root => {
  const sandbox = await createExecutionSandbox(path.join(root, 'sandbox'), {
    'context.md': 'BOUND CONTEXT\n',
    'task.json': '{"objective":"bounded"}\n',
  });
  assert.deepEqual(await listSandboxFiles(sandbox), ['context.md', 'task.json']);
}));
