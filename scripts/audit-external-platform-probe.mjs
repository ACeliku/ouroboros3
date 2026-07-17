import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { verifyExternalPlatformReceipt } from '../lib/external-platform-receipt.mjs';
import { independentlyReplayExternalPlatformReceipt } from '../lib/external-platform-replay.mjs';

const runRoot = path.resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('usage: npm run platform:probe:audit -- runtime/platform-probes/<probe-id>');
const root = process.cwd();
const receipt = JSON.parse(await readFile(path.join(runRoot, 'receipt.json'), 'utf8'));
const raw = Object.fromEntries(await Promise.all(
  ['context', 'version', 'image', 'stdout', 'stderr', 'inspect', 'stats'].map(async key => [
    key,
    await readFile(path.join(runRoot, 'raw', `${key}.bin`)),
  ]),
));
const protocolBytes = execFileSync('git', [
  'show', `${receipt.bindings.repository_commit}:config/e1-external-runtime-probe-016.json`,
], { cwd: root });
const protocol = JSON.parse(protocolBytes.toString('utf8'));
const protocolHash = sha256(canonical(protocol));
const expected = {
  probeId: receipt.probe_id,
  repositoryCommit: receipt.bindings.repository_commit,
  protocolHash,
};
const primary = verifyExternalPlatformReceipt(receipt, raw, expected);
const independent = independentlyReplayExternalPlatformReceipt(receipt, raw, expected);
const errors = [
  ...(protocol.experiment_id === 'e1-016-external-runtime-probe' && protocol.model_requests === 0
    ? [] : ['committed protocol identity is invalid']),
  ...primary.errors.map(error => `primary: ${error}`),
  ...independent.errors.map(error => `independent: ${error}`),
];
if (primary.valid !== independent.valid || primary.disposition !== independent.disposition) {
  errors.push('platform verifier disposition mismatch');
}
const audit = {
  schema_version: 1,
  kind: 'external-platform-probe-audit-v1',
  probe_id: receipt.probe_id,
  repository_commit: receipt.bindings.repository_commit,
  protocol_hash: protocolHash,
  receipt_hash: receipt.receipt_hash,
  primary,
  independent,
  status: errors.length ? 'invalid' : 'valid',
  errors: [...new Set(errors)],
  model_requests: 0,
};
audit.audit_hash = hashObject(audit, ['audit_hash']);
await atomicWrite(path.join(runRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(audit)}\n`);
if (audit.status !== 'valid') process.exitCode = 2;
