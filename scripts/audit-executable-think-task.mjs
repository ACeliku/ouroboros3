import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { canonical } from '../lib/canonical.mjs';
import { auditExecutableThinkRun, verifyExecutablePairEvidence } from '../lib/executable-think-replay.mjs';

const root = process.cwd();
const runArg = process.argv[2];
if (!runArg) throw new Error('usage: npm.cmd run task:pair:audit -- runs/<e1-020-run-id>');
const runRoot = path.resolve(runArg);
const workerSchema = JSON.parse(await readFile(path.join(runRoot, 'worker-result.schema.json'), 'utf8'));
const replay = await auditExecutableThinkRun({ root, runRoot, workerSchema });
if (!replay.audit.valid || !replay.record || !replay.vector) {
  process.stdout.write(`${JSON.stringify({ status: 'invalid', errors: replay.audit.errors })}\n`);
  process.exitCode = 2;
} else {
  const storedAudit = JSON.parse(await readFile(path.join(runRoot, 'audit.json'), 'utf8'));
  const storedRecord = JSON.parse(await readFile(path.join(runRoot, 'result.json'), 'utf8'));
  const policy = JSON.parse(await readFile(path.join(runRoot, 'cost-policy.json'), 'utf8'));
  const evidenceCheck = verifyExecutablePairEvidence({ record: storedRecord, audit: storedAudit, policy });
  const identical = canonical(storedAudit) === canonical(replay.audit)
    && canonical(storedRecord) === canonical(replay.record);
  const valid = identical && evidenceCheck.valid;
  process.stdout.write(`${JSON.stringify({
    status: valid ? 'valid' : 'invalid',
    run_id: replay.record.run_id,
    task_id: replay.record.task_id,
    audit_hash: replay.audit.audit_hash,
    raw_replay_identical: identical,
    errors: evidenceCheck.errors,
  })}\n`);
  if (!valid) process.exitCode = 2;
}
