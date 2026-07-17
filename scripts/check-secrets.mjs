import { execFileSync } from 'node:child_process';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { scanSecretText } from '../lib/repository-policy.mjs';

const root = process.cwd();
const output = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root });
const files = [...new Set(output.toString('utf8').split('\0').filter(Boolean))].sort();
const findings = [];
for (const relative of files) {
  const full = path.join(root, relative);
  const stat = await lstat(full);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 2 * 1024 * 1024) continue;
  const bytes = await readFile(full);
  if (bytes.includes(0)) continue;
  for (const finding of scanSecretText(bytes.toString('utf8'))) findings.push({ path: relative.replace(/\\/g, '/'), ...finding });
}
if (findings.length) {
  for (const finding of findings) process.stderr.write(`SECRET_POLICY_ERROR ${finding.path}:${finding.index} ${finding.pattern}\n`);
  process.exitCode = 1;
} else process.stdout.write(`${JSON.stringify({ status: 'pass', scanned_files: files.length })}\n`);
