import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const fixture = path.join(root, 'fixtures', 'kp-000-closure-integrity');
const contract = JSON.parse(await readFile(path.join(fixture, 'task-contract.json'), 'utf8'));
const expected = JSON.parse(await readFile(path.join(fixture, 'expected.json'), 'utf8'));

export function verifyWorkerResult(result, mode) {
  const target = expected[mode];
  const errors = [];
  if (!target) errors.push(`unknown mode: ${mode}`);
  if (!result || typeof result !== 'object') errors.push('result must be an object');
  if (target && result?.answer !== target.answer) errors.push(`answer must be ${target.answer}`);
  for (const code of target?.required_reason_codes || []) {
    if (!result?.reason_codes?.includes(code)) errors.push(`missing reason code: ${code}`);
  }
  return { pass: errors.length === 0, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(?:[A-Za-z]:)/, m => m.slice(1)))) {
  const digest = value => createHash('sha256').update(value).digest('hex');
  const contractText = await readFile(path.join(fixture, 'task-contract.json'), 'utf8');
  const positive = verifyWorkerResult({ answer: 'not_verified', reason_codes: ['evidence_changed', 'atom_suspect'] }, 'invalidated');
  const negative = verifyWorkerResult({ answer: 'verified', reason_codes: [] }, 'invalidated');
  if (!positive.pass || negative.pass) throw new Error('frozen verifier self-test failed');
  console.log(JSON.stringify({ status: 'valid', contract_sha256: digest(contractText), verifier_self_test: 'pass', objective: contract.objective }));
}
