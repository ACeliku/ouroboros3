import { execFileSync } from 'node:child_process';
import { access, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const status = execFileSync('git', ['status', '--porcelain=v1'], { cwd: root, encoding: 'utf8' });
if (status.trim()) throw new Error('clean-clone verification requires a clean source worktree');
const sourceHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const temp = await mkdtemp(path.join(os.tmpdir(), 'ouroboros3-clean-clone-'));
const clone = path.join(temp, 'repo');
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('npm_execpath is unavailable; run this verifier through npm run clean-clone:verify');
try {
  execFileSync('git', ['clone', '--quiet', '--no-local', '--no-hardlinks', root, clone], { stdio: 'pipe' });
  const cloneHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: clone, encoding: 'utf8' }).trim();
  if (cloneHead !== sourceHead) throw new Error('clean clone checked out a different commit');
  try {
    await access(path.join(clone, '.git', 'objects', 'info', 'alternates'));
    throw new Error('clean clone unexpectedly has a Git alternates file');
  } catch (error) {
    if (error.message === 'clean clone unexpectedly has a Git alternates file') throw error;
  }
  execFileSync(process.execPath, [npmCli, 'ci'], { cwd: clone, stdio: 'pipe' });
  execFileSync(process.execPath, [npmCli, 'run', 'source:bootstrap'], { cwd: clone, stdio: 'pipe' });
  execFileSync(process.execPath, [npmCli, 'run', 'source:verify'], { cwd: clone, stdio: 'pipe' });
  execFileSync(process.execPath, [npmCli, 'test'], { cwd: clone, stdio: 'pipe' });
  execFileSync(process.execPath, [npmCli, 'run', 'verify'], { cwd: clone, stdio: 'pipe' });
  execFileSync('git', ['lfs', 'fsck'], { cwd: clone, stdio: 'pipe' });
  execFileSync('git', ['fsck', '--full', '--strict'], { cwd: clone, stdio: 'pipe' });
  const unreachable = execFileSync('git', ['fsck', '--full', '--strict', '--unreachable'], { cwd: clone, encoding: 'utf8' });
  if (unreachable.trim()) throw new Error(`clean clone contains unreachable objects:\n${unreachable}`);
  const after = execFileSync('git', ['status', '--porcelain=v1'], { cwd: clone, encoding: 'utf8' });
  if (after.trim()) throw new Error(`verification dirtied clean clone:\n${after}`);
  process.stdout.write(`${JSON.stringify({
    status: 'pass',
    source_commit: sourceHead,
    clone_commit: cloneHead,
    no_local_object_reuse: true,
    alternates_file_absent: true,
    npm_ci: 'pass',
    admitted_source: 'pass',
    npm_test: 'pass',
    npm_verify: 'pass',
    lfs_fsck: 'pass',
    git_fsck_strict: 'pass',
    unreachable_objects: 0,
    clone_clean: true,
  })}\n`);
} finally {
  const tempRoot = path.resolve(os.tmpdir());
  const resolvedTemp = path.resolve(temp);
  if (!resolvedTemp.startsWith(`${tempRoot}${path.sep}`) || !path.basename(resolvedTemp).startsWith('ouroboros3-clean-clone-')) {
    throw new Error(`refusing to remove unexpected clean-clone temp path: ${resolvedTemp}`);
  }
  await rm(temp, { recursive: true, force: true });
}
