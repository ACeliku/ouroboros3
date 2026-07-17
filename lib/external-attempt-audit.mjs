import { canonical, hashObject, sha256 } from './canonical.mjs';

const hashPattern = /^[a-f0-9]{64}$/;
const modes = new Set(['baseline', 'oracle', 'task']);
const candidateStates = new Set(['not_started', 'completed', 'failed']);
const verifierStates = new Set(['not_run', 'completed', 'failed']);
const receiptStates = new Set(['not_created', 'admitted', 'rejected']);
const networkStates = new Set(['not_observed', 'aggregate_only', 'observed']);

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function validArtifact(value) {
  return value && Number.isInteger(value.bytes) && value.bytes >= 0 && hashPattern.test(value.sha256 || '');
}

function validPhase(value) {
  if (!value || !Number.isInteger(value.exit_code) || !Number.isInteger(value.elapsed_ms) || value.elapsed_ms < 0) return false;
  const elapsed = Date.parse(value.finished_at) - Date.parse(value.started_at);
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed === value.elapsed_ms;
}

function validFinding(value) {
  return value && typeof value.valid === 'boolean' && typeof value.disposition === 'string'
    && Array.isArray(value.errors) && value.errors.every(error => typeof error === 'string');
}

function validateCandidate(candidate) {
  requireCondition(candidate && candidateStates.has(candidate.state), 'candidate state is invalid');
  if (candidate.state === 'not_started') {
    for (const key of ['input', 'command_provenance', 'stdout', 'stderr', 'lifecycle', 'artifact_delta']) {
      requireCondition(candidate[key] === null, `not_started candidate must not carry ${key}`);
    }
    return;
  }
  for (const key of ['input', 'command_provenance', 'stdout', 'stderr', 'artifact_delta']) {
    requireCondition(validArtifact(candidate[key]), `candidate ${key} artifact is invalid`);
  }
  requireCondition(validPhase(candidate.lifecycle), 'candidate lifecycle is invalid');
  requireCondition(candidate.state === 'completed'
    ? candidate.lifecycle.exit_code === 0
    : candidate.lifecycle.exit_code !== 0, 'candidate state and exit code disagree');
}

function validateVerifier(verifier) {
  requireCondition(verifier && verifierStates.has(verifier.state), 'verifier state is invalid');
  if (verifier.state === 'not_run') {
    for (const key of ['stdout', 'stderr', 'lifecycle', 'reward']) {
      requireCondition(verifier[key] === null, `not_run verifier must not carry ${key}`);
    }
    return;
  }
  requireCondition(validArtifact(verifier.stdout) && validArtifact(verifier.stderr), 'verifier output artifact is invalid');
  requireCondition(validPhase(verifier.lifecycle), 'verifier lifecycle is invalid');
  if (verifier.state === 'completed') {
    requireCondition(verifier.lifecycle.exit_code === 0, 'completed verifier must exit zero');
    requireCondition(Number.isFinite(verifier.reward) && verifier.reward >= 0 && verifier.reward <= 1, 'completed verifier reward is invalid');
  } else {
    requireCondition(verifier.lifecycle.exit_code !== 0 && verifier.reward === null, 'failed verifier must have nonzero exit and no reward');
  }
}

function validateReceipt(receipt) {
  requireCondition(receipt && receiptStates.has(receipt.state), 'receipt state is invalid');
  if (receipt.state === 'not_created') {
    requireCondition(receipt.receipt_hash === null && receipt.primary === null && receipt.independent === null,
      'not_created receipt must not carry findings');
    return;
  }
  requireCondition(hashPattern.test(receipt.receipt_hash || ''), 'receipt hash is invalid');
  requireCondition(validFinding(receipt.primary) && validFinding(receipt.independent), 'receipt finding is invalid');
  requireCondition(receipt.primary.disposition === receipt.independent.disposition, 'receipt replay dispositions disagree');
  if (receipt.state === 'admitted') {
    requireCondition(receipt.primary.valid && receipt.independent.valid, 'admitted receipt requires two valid findings');
  } else {
    requireCondition(!receipt.primary.valid || !receipt.independent.valid, 'rejected receipt must carry a replay rejection');
  }
}

function validateNetwork(network) {
  requireCondition(network && networkStates.has(network.state), 'network state is invalid');
  if (network.state === 'not_observed') {
    requireCondition(network.policy === null && network.requests === null, 'unobserved network must not carry artifacts');
    return;
  }
  if (network.state === 'aggregate_only') {
    requireCondition(validArtifact(network.policy) && validArtifact(network.aggregate),
      'aggregate-only network evidence is invalid');
    requireCondition(network.requests === null, 'aggregate-only network must not claim request records');
    requireCondition(network.destination_observability === 'unknown',
      'aggregate-only network destination observability must remain unknown');
    return;
  }
  requireCondition(validArtifact(network.policy) && validArtifact(network.requests), 'network observation artifact is invalid');
}

function normalizeFacts(input) {
  const facts = structuredClone(input);
  requireCondition(facts && typeof facts === 'object', 'attempt facts are required');
  requireCondition(typeof facts.attempt_id === 'string' && facts.attempt_id.length > 0, 'attempt identity is invalid');
  requireCondition(typeof facts.task_id === 'string' && facts.task_id.length > 0, 'task identity is invalid');
  requireCondition(modes.has(facts.mode), 'attempt mode is invalid');
  requireCondition(Number.isFinite(facts.expected_reward)
    && facts.expected_reward >= 0 && facts.expected_reward <= 1, 'expected reward is invalid');
  validateCandidate(facts.candidate);
  validateVerifier(facts.verifier);
  validateReceipt(facts.receipt);
  validateNetwork(facts.network);
  return facts;
}

function executionClassification(facts) {
  if (facts.candidate.state === 'not_started') return 'infra_excluded';
  if (facts.verifier.state === 'not_run') {
    return facts.candidate.state === 'failed' ? 'candidate_failed' : 'infra_excluded';
  }
  if (facts.verifier.state === 'failed') return 'verifier_failed';
  if (facts.receipt.state !== 'admitted') return 'receipt_rejected';
  return 'execution_completed';
}

function benchmarkDisposition(facts) {
  if (facts.verifier.state !== 'completed') return 'no_verdict';
  const passed = facts.verifier.reward === facts.expected_reward;
  if (facts.mode === 'task') return passed ? 'task_passed' : 'task_failed';
  return passed ? 'self_test_passed' : 'self_test_failed';
}

export function createExternalAttemptAudit(input) {
  const facts = normalizeFacts(input);
  const audit = {
    schema_version: 1,
    kind: 'external-attempt-audit-v1',
    attempt_id: facts.attempt_id,
    task_id: facts.task_id,
    mode: facts.mode,
    expected_reward: facts.expected_reward,
    candidate: facts.candidate,
    verifier: facts.verifier,
    receipt: facts.receipt,
    network: facts.network,
    facts_hash: sha256(canonical(facts)),
    execution_classification: executionClassification(facts),
    benchmark_disposition: benchmarkDisposition(facts),
    causal_prose_inferred: false,
  };
  audit.audit_hash = hashObject(audit, ['audit_hash']);
  return audit;
}

export function verifyExternalAttemptAudit(audit, input) {
  const errors = [];
  if (audit?.schema_version !== 1 || audit?.kind !== 'external-attempt-audit-v1') errors.push('audit identity mismatch');
  if (audit?.audit_hash !== hashObject(audit, ['audit_hash'])) errors.push('audit hash mismatch');
  try {
    const expected = createExternalAttemptAudit(input);
    if (audit?.facts_hash !== expected.facts_hash) errors.push('attempt facts hash mismatch');
    for (const key of [
      'attempt_id', 'task_id', 'mode', 'expected_reward', 'candidate', 'verifier',
      'receipt', 'network', 'execution_classification', 'benchmark_disposition',
      'causal_prose_inferred',
    ]) {
      if (canonical(audit?.[key]) !== canonical(expected[key])) errors.push(`${key} reconstruction mismatch`);
    }
  } catch (error) {
    errors.push(`attempt fact validation failed (${error.message})`);
  }
  const unique = [...new Set(errors)];
  return {
    valid: unique.length === 0,
    disposition: unique.length === 0 ? 'attempt_audit_admitted' : 'attempt_audit_rejected',
    errors: unique,
    audit_hash: audit?.audit_hash || null,
  };
}
