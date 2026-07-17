import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256, hashObject } from '../lib/canonical.mjs';
import {
  createExternalAttemptAudit,
  verifyExternalAttemptAudit,
} from '../lib/external-attempt-audit.mjs';
import { independentlyReplayExternalAttemptAudit } from '../lib/external-attempt-audit-replay.mjs';

function artifact(value) {
  const bytes = Buffer.from(value);
  return { bytes: bytes.length, sha256: sha256(bytes) };
}

function phase(exitCode = 0) {
  return {
    started_at: '2026-07-13T18:10:00.000Z',
    finished_at: '2026-07-13T18:10:01.000Z',
    elapsed_ms: 1000,
    exit_code: exitCode,
  };
}

function baseFacts() {
  return {
    attempt_id: 'attempt-001',
    task_id: 'fixture-task',
    mode: 'task',
    expected_reward: 1,
    candidate: {
      state: 'completed',
      input: artifact('instruction'),
      command_provenance: artifact('command'),
      stdout: artifact('candidate stdout'),
      stderr: artifact(''),
      lifecycle: phase(0),
      artifact_delta: artifact('patch'),
    },
    verifier: {
      state: 'completed',
      stdout: artifact('verifier stdout'),
      stderr: artifact(''),
      lifecycle: phase(0),
      reward: 1,
    },
    receipt: {
      state: 'admitted',
      receipt_hash: 'a'.repeat(64),
      primary: {
        valid: true,
        disposition: 'admission_threshold_passed',
        errors: [],
      },
      independent: {
        valid: true,
        disposition: 'admission_threshold_passed',
        errors: [],
      },
    },
    network: {
      state: 'observed',
      policy: artifact('controlled-egress-v1'),
      requests: artifact('{"decision":"allowed"}\n'),
    },
  };
}

function verifyBoth(audit, facts) {
  const primary = verifyExternalAttemptAudit(audit, facts);
  const independent = independentlyReplayExternalAttemptAudit(audit, facts);
  assert.equal(primary.valid, true, primary.errors.join('; '));
  assert.equal(independent.valid, true, independent.errors.join('; '));
  assert.equal(primary.disposition, independent.disposition);
}

test('layered audit keeps an executed task verdict separate from receipt admission', () => {
  const facts = baseFacts();
  facts.receipt = {
    state: 'rejected',
    receipt_hash: 'a'.repeat(64),
    primary: {
      valid: false,
      disposition: 'admission_receipt_rejected',
      errors: ['source order mismatch'],
    },
    independent: {
      valid: false,
      disposition: 'admission_receipt_rejected',
      errors: ['source order mismatch'],
    },
  };
  const audit = createExternalAttemptAudit(facts);
  assert.equal(audit.execution_classification, 'receipt_rejected');
  assert.equal(audit.benchmark_disposition, 'task_passed');
  verifyBoth(audit, facts);
});

test('candidate failure before verification remains no-verdict and not infrastructure', () => {
  const facts = baseFacts();
  facts.candidate.state = 'failed';
  facts.candidate.lifecycle = phase(17);
  facts.verifier = {
    state: 'not_run',
    stdout: null,
    stderr: null,
    lifecycle: null,
    reward: null,
  };
  facts.receipt = {
    state: 'not_created',
    receipt_hash: null,
    primary: null,
    independent: null,
  };
  const audit = createExternalAttemptAudit(facts);
  assert.equal(audit.execution_classification, 'candidate_failed');
  assert.equal(audit.benchmark_disposition, 'no_verdict');
  verifyBoth(audit, facts);
});

test('baseline reward zero is a passing self-test rather than candidate failure', () => {
  const facts = baseFacts();
  facts.mode = 'baseline';
  facts.expected_reward = 0;
  facts.verifier.reward = 0;
  const audit = createExternalAttemptAudit(facts);
  assert.equal(audit.execution_classification, 'execution_completed');
  assert.equal(audit.benchmark_disposition, 'self_test_passed');
  verifyBoth(audit, facts);
});

test('aggregate-only network evidence cannot claim observed destinations', () => {
  const facts = baseFacts();
  facts.network = {
    state: 'aggregate_only',
    policy: artifact('owner-ratified-direct-bridge-v1'),
    aggregate: artifact('{"NetIO":"5kB / 7kB"}\n'),
    requests: null,
    destination_observability: 'unknown',
  };
  const audit = createExternalAttemptAudit(facts);
  assert.equal(audit.network.state, 'aggregate_only');
  assert.equal(audit.network.destination_observability, 'unknown');
  verifyBoth(audit, facts);

  const overclaim = structuredClone(facts);
  overclaim.network.destination_observability = 'complete';
  assert.throws(() => createExternalAttemptAudit(overclaim), /destination/);
});

test('primary and independent replay reject resealed layer mutations', () => {
  const facts = baseFacts();
  const original = createExternalAttemptAudit(facts);
  const mutations = [
    audit => { audit.candidate.stdout.sha256 = 'b'.repeat(64); },
    audit => { audit.verifier.reward = 0; },
    audit => { audit.receipt.primary.valid = false; },
    audit => { audit.network.requests.sha256 = 'c'.repeat(64); },
    audit => { audit.execution_classification = 'infra_excluded'; },
    audit => { audit.benchmark_disposition = 'task_failed'; },
  ];
  for (const mutate of mutations) {
    const audit = structuredClone(original);
    mutate(audit);
    audit.audit_hash = hashObject(audit, ['audit_hash']);
    assert.equal(verifyExternalAttemptAudit(audit, facts).valid, false);
    assert.equal(independentlyReplayExternalAttemptAudit(audit, facts).valid, false);
  }
});

test('inconsistent missing-verifier and receipt facts fail before audit emission', () => {
  const facts = baseFacts();
  facts.verifier.state = 'not_run';
  assert.throws(() => createExternalAttemptAudit(facts), /not_run/);
});
