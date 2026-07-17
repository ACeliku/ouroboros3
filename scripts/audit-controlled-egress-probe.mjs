import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  CONTROLLED_EGRESS_ROOT,
  controlledEgressObservationKeys,
  verifyControlledEgressProtocol,
  verifyControlledEgressReceipt,
} from '../lib/controlled-egress-receipt.mjs';
import { independentlyReplayControlledEgressReceipt } from '../lib/controlled-egress-replay.mjs';

const root = process.cwd();
if (!process.argv[2]) throw new Error('usage: npm run egress:probe:audit -- runtime/controlled-egress-probes/<probe-id>');
const runRoot = path.resolve(process.argv[2]);
const authorityRoot = path.resolve(root, ...CONTROLLED_EGRESS_ROOT.split('/'));
if (runRoot !== authorityRoot && !runRoot.startsWith(`${authorityRoot}${path.sep}`)) {
  throw new Error('controlled-egress audit path escapes the runtime authority root');
}

async function json(file) {
  return JSON.parse(await readFile(path.join(runRoot, file), 'utf8'));
}

const result = await json('result.json');
if (result.result_hash !== hashObject(result, ['result_hash'])) throw new Error('controlled-egress result hash mismatch');
const protocolBytes = execFileSync('git', [
  'show', `${result.repository_commit}:config/e1-controlled-egress-audit-018.json`,
], { cwd: root });
const protocol = JSON.parse(protocolBytes);
const protocolErrors = verifyControlledEgressProtocol(protocol);
if (protocolErrors.length) throw new Error(`controlled-egress protocol rejection: ${protocolErrors.join('; ')}`);
const protocolHash = sha256(canonical(protocol));
if (protocolHash !== result.protocol_hash) throw new Error('controlled-egress result protocol mismatch');

const raw = {};
for (const key of controlledEgressObservationKeys) {
  raw[key] = await readFile(path.join(runRoot, 'raw', `${key}.bin`));
}
if (!raw.protocol.equals(protocolBytes)) throw new Error('tracked protocol bytes differ from the raw run protocol');
for (const script of [
  ['proxy_script', 'scripts/controlled-egress-proxy.py'],
  ['probe_script', 'scripts/controlled-egress-probe-client.py'],
]) {
  const committed = execFileSync('git', ['show', `${result.repository_commit}:${script[1]}`], { cwd: root });
  if (!raw[script[0]].equals(committed)) throw new Error(`${script[1]} differs from the raw run implementation`);
}

const trace = JSON.parse(raw.controller_trace);
if (!Array.isArray(trace) || !trace.length) throw new Error('controller command trace is empty');
for (const [index, command] of trace.entries()) {
  if (command.sequence !== index + 1 || !Array.isArray(command.argv) || command.argv[0] !== 'docker') {
    throw new Error(`controller command ${index + 1} identity mismatch`);
  }
  const elapsed = Date.parse(command.lifecycle?.finished_at) - Date.parse(command.lifecycle?.started_at);
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed !== command.lifecycle?.elapsed_ms) {
    throw new Error(`controller command ${index + 1} lifecycle mismatch`);
  }
  for (const stream of ['stdout', 'stderr']) {
    const relative = command[`${stream}_ref`];
    const absolute = path.resolve(runRoot, relative);
    if (!absolute.startsWith(`${runRoot}${path.sep}`)) throw new Error('controller trace artifact escapes the run root');
    const bytes = await readFile(absolute);
    if (bytes.length !== command[stream]?.bytes || sha256(bytes) !== command[stream]?.sha256) {
      throw new Error(`controller command ${index + 1} ${stream} mismatch`);
    }
  }
}

const receipt = await json('receipt.json');
const storedPrimary = await json('primary-verification.json');
const storedIndependent = await json('independent-replay.json');
const expected = {
  probeId: result.probe_id,
  repositoryCommit: result.repository_commit,
  protocolHash,
};
const primary = verifyControlledEgressReceipt(receipt, raw, expected);
const independent = independentlyReplayControlledEgressReceipt(receipt, raw, expected);
if (!primary.valid || !independent.valid || primary.disposition !== independent.disposition
  || canonical(primary) !== canonical(storedPrimary) || canonical(independent) !== canonical(storedIndependent)
  || receipt.receipt_hash !== result.receipt_hash
  || result.primary_disposition !== primary.disposition
  || result.independent_disposition !== independent.disposition
  || result.public_checks_passed !== 2 || result.bypass_checks_denied !== 2
  || result.proxy_denials_passed !== 5 || result.attempt_audit_fixtures_passed !== 6
  || result.model_requests !== 0 || result.benchmark_tasks_executed !== 0) {
  throw new Error(`controlled-egress audit rejected: ${[...primary.errors, ...independent.errors].join('; ')}`);
}

const audit = {
  schema_version: 1,
  kind: 'controlled-egress-probe-audit-v1',
  probe_id: result.probe_id,
  repository_commit: result.repository_commit,
  protocol_hash: protocolHash,
  result_hash: result.result_hash,
  receipt_hash: receipt.receipt_hash,
  command_count: trace.length,
  primary_disposition: primary.disposition,
  independent_disposition: independent.disposition,
  status: 'pass',
  model_requests: 0,
  benchmark_tasks_executed: 0,
};
audit.audit_hash = hashObject(audit, ['audit_hash']);
await atomicWrite(path.join(runRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(audit)}\n`);
