import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  externalTaskObservationKeys,
  externalTaskObservationKeysFor,
  verifyExternalTaskAdmissionReceipt,
} from '../lib/external-task-admission.mjs';
import { independentlyReplayExternalTaskAdmissionReceipt } from '../lib/external-task-admission-replay.mjs';
import { createExternalAttemptAudit, verifyExternalAttemptAudit } from '../lib/external-attempt-audit.mjs';
import { independentlyReplayExternalAttemptAudit } from '../lib/external-attempt-audit-replay.mjs';
import { resolveExternalTaskAdmissionProtocol } from '../lib/external-task-source.mjs';

if (!process.argv[2]) throw new Error('usage: npm run task:admit:audit -- runtime/task-admissions/<admission-id>');
const root = process.cwd();
const runRoot = path.resolve(process.argv[2]);

async function json(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

function insideRun(relative) {
  if (typeof relative !== 'string' || path.isAbsolute(relative)) throw new Error('attempt root must be relative');
  const resolved = path.resolve(runRoot, ...relative.split('/'));
  const prefix = `${runRoot}${path.sep}`;
  if (!resolved.startsWith(prefix)) throw new Error('attempt root escapes admission bundle');
  return resolved;
}

const cohort = await json(path.join(runRoot, 'cohort.json'));
const preflight = await json(path.join(runRoot, 'preflight.json'));
const protocolRef = cohort.protocol_ref || 'config/e1-executable-task-admission-017.json';
if (!['config/e1-executable-task-admission-017.json', 'config/e1-executable-task-admission-019.json'].includes(protocolRef)) {
  throw new Error('unsupported admission protocol reference');
}
const protocolBytes = execFileSync('git', [
  'show', `${cohort.repository_commit}:${protocolRef}`,
], { cwd: root });
const protocolDocument = JSON.parse(protocolBytes.toString('utf8'));
let inheritedProtocol = null;
if (protocolDocument.frozen_cohort?.protocol_ref) {
  inheritedProtocol = JSON.parse(execFileSync('git', [
    'show', `${cohort.repository_commit}:${protocolDocument.frozen_cohort.protocol_ref}`,
  ], { cwd: root }).toString('utf8'));
}
const resolvedProtocol = resolveExternalTaskAdmissionProtocol(protocolDocument, inheritedProtocol);
const protocol = resolvedProtocol.protocol;
const receiptVersion = resolvedProtocol.receipt_version;
const protocolHash = sha256(canonical(protocolDocument));
const errors = resolvedProtocol.errors.map(error => `protocol: ${error}`);
if (cohort.cohort_hash !== hashObject(cohort, ['cohort_hash'])) errors.push('cohort hash mismatch');
if (preflight.preflight_hash !== hashObject(preflight, ['preflight_hash'])) errors.push('preflight hash mismatch');
if (cohort.protocol_hash !== protocolHash || preflight.protocol_hash !== protocolHash) errors.push('protocol binding mismatch');
if ((cohort.protocol_ref || protocolRef) !== protocolRef || (preflight.protocol_ref || protocolRef) !== protocolRef
  || (cohort.receipt_version || 1) !== receiptVersion || (preflight.receipt_version || 1) !== receiptVersion) {
  errors.push('protocol reference or receipt version mismatch');
}
if (cohort.repository_commit !== preflight.repository_commit
  || cohort.source_commit !== preflight.source_commit
  || cohort.preflight_hash !== preflight.preflight_hash) errors.push('cohort preflight binding mismatch');
if (cohort.status !== 'admitted' || cohort.tasks_admitted !== 10 || cohort.model_requests !== 0
  || !Array.isArray(cohort.tasks) || cohort.tasks.length !== protocol.candidates.length) errors.push('cohort completion mismatch');

const replays = [];

function artifact(bytes) {
  const value = Buffer.from(bytes);
  return { bytes: value.length, sha256: sha256(value) };
}

function auditFinding(finding) {
  return { valid: finding.valid, disposition: finding.disposition, errors: [...finding.errors] };
}

function layeredFacts({ candidate, mode, raw, receipt, primary, independent }) {
  const candidateLifecycle = JSON.parse(raw.candidate_lifecycle.toString('utf8'));
  const verifierLifecycle = JSON.parse(raw.verifier_lifecycle.toString('utf8'));
  return {
    attempt_id: receipt.attempt_id,
    task_id: candidate.task_id,
    mode,
    expected_reward: mode === 'baseline' ? 0 : 1,
    candidate: {
      state: candidateLifecycle.exit_code === 0 ? 'completed' : 'failed',
      input: artifact(raw.candidate_input),
      command_provenance: artifact(raw.candidate_command),
      stdout: artifact(raw.candidate_stdout),
      stderr: artifact(raw.candidate_stderr),
      lifecycle: candidateLifecycle,
      artifact_delta: artifact(raw.candidate_diff),
    },
    verifier: {
      state: verifierLifecycle.exit_code === 0 ? 'completed' : 'failed',
      stdout: artifact(raw.verifier_stdout),
      stderr: artifact(raw.verifier_stderr),
      lifecycle: verifierLifecycle,
      reward: verifierLifecycle.exit_code === 0 ? Number(raw.reward.toString('utf8').trim()) : null,
    },
    receipt: {
      state: primary.valid && independent.valid ? 'admitted' : 'rejected',
      receipt_hash: receipt.receipt_hash,
      primary: auditFinding(primary),
      independent: auditFinding(independent),
    },
    network: {
      state: 'aggregate_only',
      policy: artifact(protocolBytes),
      aggregate: artifact(raw.candidate_stats),
      requests: null,
      destination_observability: 'unknown',
    },
  };
}

for (const candidate of protocol.candidates) {
  const taskRecord = await json(path.join(runRoot, candidate.task_id, 'task-admission.json'));
  if (taskRecord.task_record_hash !== hashObject(taskRecord, ['task_record_hash'])) errors.push(`${candidate.task_id}: task record hash mismatch`);
  if (taskRecord.task_id !== candidate.task_id || taskRecord.ordinal !== candidate.ordinal
    || cohort.tasks[candidate.ordinal - 1]?.task_record_hash !== taskRecord.task_record_hash) {
    errors.push(`${candidate.task_id}: cohort task binding mismatch`);
  }
  if (!Array.isArray(taskRecord.infrastructure_failures) || taskRecord.infrastructure_failures.length > 2
    || taskRecord.infrastructure_failures.some(failure => failure.classification !== 'infra_excluded')) {
    errors.push(`${candidate.task_id}: infrastructure retry record mismatch`);
  }
  const taskReplay = { task_id: candidate.task_id, modes: [] };
  for (const mode of ['baseline', 'oracle']) {
    const result = taskRecord[mode];
    const attemptRoot = insideRun(result.relative_root);
    const receipt = await json(path.join(attemptRoot, 'receipt.json'));
    const observationKeys = receipt.schema_version === 2
      ? externalTaskObservationKeysFor(2)
      : externalTaskObservationKeys;
    const raw = Object.fromEntries(await Promise.all(observationKeys.map(async key => [
      key,
      await readFile(path.join(attemptRoot, 'raw', `${key}.bin`)),
    ])));
    const expected = {
      admissionId: cohort.admission_id,
      attemptId: result.attempt_id,
      repositoryCommit: cohort.repository_commit,
      protocolHash,
      sourceCommit: protocol.source.commit,
      sourceRepository: protocol.source.repository,
      licenseId: protocol.source.license,
      licenseHash: protocol.source.license_sha256,
      task: candidate,
      mode,
      receiptVersion,
      candidateNetwork: protocol.execution_contract.candidate_network,
      allowInternet: receiptVersion === 2 ? true : undefined,
      candidateCommand: receiptVersion === 2 ? JSON.parse(raw.candidate_command.toString('utf8')) : undefined,
      networkTransition: JSON.parse(raw.network_transition.toString('utf8')),
      networkDestinationObservability: receiptVersion === 2 ? 'unknown' : undefined,
    };
    const primary = verifyExternalTaskAdmissionReceipt(receipt, raw, expected);
    const independent = independentlyReplayExternalTaskAdmissionReceipt(receipt, raw, expected);
    if (!primary.valid || !independent.valid || !primary.threshold_met || !independent.threshold_met
      || primary.disposition !== independent.disposition || result.receipt_hash !== receipt.receipt_hash
      || result.reward !== (mode === 'baseline' ? 0 : 1)) {
      errors.push(...primary.errors.map(error => `${candidate.task_id}/${mode}/primary: ${error}`));
      errors.push(...independent.errors.map(error => `${candidate.task_id}/${mode}/independent: ${error}`));
      errors.push(`${candidate.task_id}/${mode}: admission result mismatch`);
    }
    let attemptAudit = null;
    if (receiptVersion === 2) {
      const facts = layeredFacts({ candidate, mode, raw, receipt, primary, independent });
      attemptAudit = await json(path.join(attemptRoot, 'attempt-audit.json'));
      const auditPrimary = verifyExternalAttemptAudit(attemptAudit, facts);
      const auditIndependent = independentlyReplayExternalAttemptAudit(attemptAudit, facts);
      if (!auditPrimary.valid || !auditIndependent.valid || result.attempt_audit_hash !== attemptAudit.audit_hash) {
        errors.push(...auditPrimary.errors.map(error => `${candidate.task_id}/${mode}/attempt-primary: ${error}`));
        errors.push(...auditIndependent.errors.map(error => `${candidate.task_id}/${mode}/attempt-independent: ${error}`));
        errors.push(`${candidate.task_id}/${mode}: layered attempt audit mismatch`);
      }
    }
    taskReplay.modes.push({
      mode,
      receipt_hash: receipt.receipt_hash,
      reward: receipt.verifier.observed_reward,
      primary: primary.disposition,
      independent: independent.disposition,
      attempt_audit_hash: attemptAudit?.audit_hash || null,
    });
  }
  replays.push(taskReplay);
}

const audit = {
  schema_version: 1,
  kind: 'external-task-admission-audit-v1',
  admission_id: cohort.admission_id,
  repository_commit: cohort.repository_commit,
  protocol_hash: protocolHash,
  source_commit: cohort.source_commit,
  cohort_hash: cohort.cohort_hash,
  tasks_replayed: replays.length,
  replays,
  status: errors.length ? 'invalid' : 'valid',
  errors: [...new Set(errors)],
  model_requests: 0,
};
audit.audit_hash = hashObject(audit, ['audit_hash']);
await atomicWrite(path.join(runRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(audit)}\n`);
if (audit.status !== 'valid') process.exitCode = 2;
