import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { canonical } from '../lib/canonical.mjs';
import { DEFAULT_REPOSITORY_POLICY, isAllowedTrackedPath, scanSecretText, verifyEol } from '../lib/repository-policy.mjs';

const root = process.cwd();
const errors = [];
const required = [
  '.agents/skills/phoenix-think/SKILL.md', '.gitattributes', '.github/workflows/ci.yml',
  '.gitignore', '.omp/config.yml', '.omp/extensions/delegation-gate.ts',
  '.omp/extensions/runtime-tool-wall.ts', 'AGENTS.md', 'LICENSE', 'MAP.md',
  'PORT-MANIFEST.json', 'README.md', 'SECURITY.md', 'STATE.json', 'archive.json',
  'constitution.md', 'package-lock.json', 'package.json', 'registry/large-artifact-policy.json',
  'registry/repository-policy.json', 'scripts/check-secrets.mjs', 'scripts/verify-clean-clone.mjs',
  'vocabulary.json',
];
const names = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root })
  .toString('utf8').split('\0').filter(Boolean);
const files = [...new Set(names.map(value => value.replace(/\\/g, '/')))].sort();
const lower = new Map();
const governedLarge = [];
const largePolicy = JSON.parse(await readFile(path.join(root, 'registry', 'large-artifact-policy.json'), 'utf8'));
if (largePolicy.schema_version !== 2 || largePolicy.policy_id !== 'ouroboros3-cas-lfs-v2'
    || largePolicy.content_address_algorithm !== 'sha256' || largePolicy.cas_root !== 'cas/'
    || largePolicy.ordinary_git_max_bytes_exclusive !== 1048576
    || largePolicy.archives_always_governed !== true || largePolicy.lfs_required !== true
    || largePolicy.manifest_required !== true || largePolicy.missing_object_disposition !== 'missing_evidence') {
  errors.push('canonical large-artifact policy differs');
}

for (const file of files) {
  if (!isAllowedTrackedPath(file)) errors.push(`${file}: outside tracked-file allow policy`);
  const folded = file.toLowerCase();
  if (lower.has(folded) && lower.get(folded) !== file) errors.push(`${file}: case-insensitive collision with ${lower.get(folded)}`);
  lower.set(folded, file);
  const full = path.join(root, file);
  let stat;
  try { stat = await lstat(full); } catch { errors.push(`${file}: missing from working tree`); continue; }
  if (!stat.isFile() || stat.isSymbolicLink()) { errors.push(`${file}: must be a regular non-symlink file`); continue; }
  const bytes = await readFile(full);
  errors.push(...verifyEol(file, bytes));
  if (!bytes.includes(0) && bytes.length <= 2 * 1024 * 1024) {
    for (const finding of scanSecretText(bytes.toString('utf8'))) errors.push(`${file}:${finding.index}: credential-like content`);
  }
  const governed = bytes.length >= largePolicy.ordinary_git_max_bytes_exclusive || file.toLowerCase().endsWith('.zip');
  if (governed) {
    governedLarge.push(file);
    if (!file.startsWith(largePolicy.cas_root)) {
      errors.push(`${file}: governed artifact is outside cas/`);
      continue;
    }
    const objectName = path.posix.basename(file);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (!/^[a-f0-9]{64}$/.test(objectName) || objectName !== digest) errors.push(`${file}: CAS path does not match content hash`);
    try {
      const indexBytes = execFileSync('git', ['show', `:${file}`], { cwd: root, encoding: 'utf8' });
      if (!indexBytes.startsWith('version https://git-lfs.github.com/spec/v1\n')) errors.push(`${file}: Git index does not contain an LFS pointer`);
    } catch {
      errors.push(`${file}: governed artifact is not tracked through LFS`);
    }
  }
}
for (const file of required) if (!files.includes(file)) errors.push(`${file}: required repository file is missing`);

const stage = execFileSync('git', ['ls-files', '--stage'], { cwd: root, encoding: 'utf8' });
for (const line of stage.split(/\r?\n/)) if (line.startsWith('120000 ')) errors.push(`${line.split(/\s+/).at(-1)}: Git symlink entries are forbidden`);
const ignoredTracked = execFileSync('git', ['ls-files', '--cached', '--ignored', '--exclude-standard', '-z'], { cwd: root })
  .toString('utf8').split('\0').filter(Boolean);
for (const file of ignoredTracked) errors.push(`${file}: tracked file is also ignored`);

const declared = JSON.parse(await readFile(path.join(root, 'registry', 'repository-policy.json'), 'utf8'));
if (canonical(declared) !== canonical(DEFAULT_REPOSITORY_POLICY)) errors.push('registry/repository-policy.json differs from executable allow policy');
for (const relative of ['SKILL.md', 'agents/openai.yaml', 'references/pipeline.md']) {
  const canonicalSkill = await readFile(path.join(root, '.agents', 'skills', 'phoenix-think', relative));
  const mirrorSkill = await readFile(path.join(root, '.omp', 'skills', 'phoenix-think', relative));
  if (!canonicalSkill.equals(mirrorSkill)) errors.push(`OMP skill mirror differs: ${relative}`);
}
const attributes = await readFile(path.join(root, '.gitattributes'), 'utf8');
for (const requiredRule of ['cas/** filter=lfs', '*.zip filter=lfs', '*.sqlite filter=lfs']) {
  if (!attributes.includes(requiredRule)) errors.push(`.gitattributes missing ${requiredRule}`);
}
const workflow = await readFile(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
for (const requiredStep of ['contents: read', 'npm ci', 'npm run source:bootstrap', 'npm run source:verify', 'npm test', 'npm run verify']) {
  if (!workflow.includes(requiredStep)) errors.push(`CI workflow missing ${requiredStep}`);
}

if (errors.length > 0) {
  for (const error of errors) process.stderr.write(`REPOSITORY_POLICY_ERROR ${error}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({
    status: 'pass',
    candidate_files: files.length,
    governed_large_files: governedLarge.length,
    default_policy: 'deny',
    symlinks: 'forbidden',
    text_eol: 'lf',
    ci_execution_claimed: false,
  })}\n`);
}
