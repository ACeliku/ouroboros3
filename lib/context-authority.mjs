import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';

function withinOrEqual(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

export function safeRelativePath(value, { allowEmpty = false } = {}) {
  if (value === '' && allowEmpty) return '';
  if (typeof value !== 'string' || !value || path.isAbsolute(value) || /^[A-Za-z]:/.test(value)) throw new Error('path must be root-relative');
  const normalized = value.replace(/\\/g, '/');
  if (normalized.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('path escapes bounded root');
  return normalized;
}

async function boundedFile(root, relative) {
  const safe = safeRelativePath(relative);
  const absoluteRoot = path.resolve(root);
  const target = path.resolve(absoluteRoot, safe);
  if (!withinOrEqual(absoluteRoot, target)) throw new Error('path escapes bounded root');
  let current = absoluteRoot;
  for (const part of safe.split('/')) {
    current = path.join(current, part);
    const stat = await lstat(current);
    if (stat.isSymbolicLink()) throw new Error('symlink or reparse-point access is forbidden');
  }
  const stat = await lstat(target);
  if (!stat.isFile()) throw new Error('bounded path is not a regular file');
  const realRoot = await realpath(absoluteRoot);
  const realTarget = await realpath(target);
  if (!withinOrEqual(realRoot, realTarget)) throw new Error('real path escapes bounded root');
  return { target: realTarget, size: stat.size, relative: safe };
}

export class BoundedTree {
  constructor(root, { maxBytes = 64 * 1024 } = {}) { this.root = path.resolve(root); this.maxBytes = maxBytes; }
  async read(relative) {
    const file = await boundedFile(this.root, relative);
    if (file.size > this.maxBytes) throw new Error('bounded file exceeds byte limit');
    return readFile(file.target, 'utf8');
  }
  async grep(relative, pattern) {
    const text = await this.read(relative);
    const expression = typeof pattern === 'string' ? new RegExp(pattern, 'i') : pattern;
    return text.split(/\r?\n/).map((line, index) => ({ line: index + 1, text: line })).filter(item => expression.test(item.text));
  }
}

export class BoundedFixture extends BoundedTree {}

export async function createExecutionSandbox(root, files) {
  const sandbox = path.resolve(root);
  await mkdir(sandbox, { recursive: true });
  if ((await readdir(sandbox)).length) throw new Error('execution sandbox must start empty');
  for (const [relative, content] of Object.entries(files)) {
    const safe = safeRelativePath(relative);
    const target = path.resolve(sandbox, safe);
    if (!withinOrEqual(sandbox, target) || target === sandbox) throw new Error('sandbox file escapes root');
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, { flag: 'wx' });
  }
  return sandbox;
}

export async function listSandboxFiles(root) {
  const output = [];
  async function walk(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) throw new Error(`sandbox contains symlink: ${relative}`);
      if (entry.isDirectory()) await walk(path.join(directory, entry.name), relative);
      else if (entry.isFile()) output.push(relative);
      else throw new Error(`sandbox contains non-regular entry: ${relative}`);
    }
  }
  await walk(path.resolve(root));
  return output.sort();
}
