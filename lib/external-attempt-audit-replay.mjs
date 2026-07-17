import { canonical, hashObject, sha256 } from './canonical.mjs';

const hashPattern = /^[a-f0-9]{64}$/;

function artifact(value) {
  return value && Number.isInteger(value.bytes) && value.bytes >= 0 && hashPattern.test(value.sha256 || '');
}

function phase(value) {
  const elapsed = Date.parse(value?.finished_at) - Date.parse(value?.started_at);
  return value && Number.isInteger(value.exit_code) && Number.isInteger(value.elapsed_ms)
    && value.elapsed_ms >= 0 && Number.isFinite(elapsed) && elapsed === value.elapsed_ms;
}

function factsValid(facts) {
  if (!facts || typeof facts.attempt_id !== 'string' || typeof facts.task_id !== 'string'
    || !['baseline', 'oracle', 'task'].includes(facts.mode)
    || !Number.isFinite(facts.expected_reward) || facts.expected_reward < 0 || facts.expected_reward > 1) return false;
  const candidate = facts.candidate;
  if (!candidate || !['not_started', 'completed', 'failed'].includes(candidate.state)) return false;
  if (candidate.state === 'not_started') {
    if (['input', 'command_provenance', 'stdout', 'stderr', 'lifecycle', 'artifact_delta']
      .some(key => candidate[key] !== null)) return false;
  } else if (!artifact(candidate.input) || !artifact(candidate.command_provenance)
    || !artifact(candidate.stdout) || !artifact(candidate.stderr) || !artifact(candidate.artifact_delta)
    || !phase(candidate.lifecycle)
    || (candidate.state === 'completed' ? candidate.lifecycle.exit_code !== 0 : candidate.lifecycle.exit_code === 0)) return false;

  const verifier = facts.verifier;
  if (!verifier || !['not_run', 'completed', 'failed'].includes(verifier.state)) return false;
  if (verifier.state === 'not_run') {
    if (['stdout', 'stderr', 'lifecycle', 'reward'].some(key => verifier[key] !== null)) return false;
  } else if (!artifact(verifier.stdout) || !artifact(verifier.stderr) || !phase(verifier.lifecycle)) return false;
  else if (verifier.state === 'completed') {
    if (verifier.lifecycle.exit_code !== 0 || !Number.isFinite(verifier.reward)
      || verifier.reward < 0 || verifier.reward > 1) return false;
  } else if (verifier.lifecycle.exit_code === 0 || verifier.reward !== null) return false;

  const receipt = facts.receipt;
  if (!receipt || !['not_created', 'admitted', 'rejected'].includes(receipt.state)) return false;
  if (receipt.state === 'not_created') {
    if (receipt.receipt_hash !== null || receipt.primary !== null || receipt.independent !== null) return false;
  } else {
    const findings = [receipt.primary, receipt.independent];
    if (!hashPattern.test(receipt.receipt_hash || '') || findings.some(finding => !finding
      || typeof finding.valid !== 'boolean' || typeof finding.disposition !== 'string'
      || !Array.isArray(finding.errors) || finding.errors.some(error => typeof error !== 'string'))
      || receipt.primary.disposition !== receipt.independent.disposition) return false;
    if (receipt.state === 'admitted' && findings.some(finding => !finding.valid)) return false;
    if (receipt.state === 'rejected' && findings.every(finding => finding.valid)) return false;
  }
  const network = facts.network;
  if (!network || !['not_observed', 'aggregate_only', 'observed'].includes(network.state)) return false;
  if (network.state === 'not_observed') return network.policy === null && network.requests === null;
  if (network.state === 'aggregate_only') {
    return artifact(network.policy) && artifact(network.aggregate) && network.requests === null
      && network.destination_observability === 'unknown';
  }
  return artifact(network.policy) && artifact(network.requests);
}

function classify(facts) {
  if (facts.candidate.state === 'not_started') return 'infra_excluded';
  if (facts.verifier.state === 'not_run') return facts.candidate.state === 'failed' ? 'candidate_failed' : 'infra_excluded';
  if (facts.verifier.state === 'failed') return 'verifier_failed';
  return facts.receipt.state === 'admitted' ? 'execution_completed' : 'receipt_rejected';
}

function disposition(facts) {
  if (facts.verifier.state !== 'completed') return 'no_verdict';
  const passed = facts.verifier.reward === facts.expected_reward;
  return facts.mode === 'task'
    ? (passed ? 'task_passed' : 'task_failed')
    : (passed ? 'self_test_passed' : 'self_test_failed');
}

export function independentlyReplayExternalAttemptAudit(audit, input) {
  const errors = [];
  if (audit?.schema_version !== 1 || audit?.kind !== 'external-attempt-audit-v1') errors.push('audit identity mismatch');
  if (audit?.audit_hash !== hashObject(audit, ['audit_hash'])) errors.push('audit seal mismatch');
  const facts = structuredClone(input);
  if (!factsValid(facts)) {
    errors.push('attempt facts are invalid');
  } else {
    if (audit?.facts_hash !== sha256(canonical(facts))) errors.push('attempt facts seal mismatch');
    for (const key of ['attempt_id', 'task_id', 'mode', 'expected_reward', 'candidate', 'verifier', 'receipt', 'network']) {
      if (canonical(audit?.[key]) !== canonical(facts[key])) errors.push(`${key} replay mismatch`);
    }
    if (audit?.execution_classification !== classify(facts)) errors.push('execution classification replay mismatch');
    if (audit?.benchmark_disposition !== disposition(facts)) errors.push('benchmark disposition replay mismatch');
    if (audit?.causal_prose_inferred !== false) errors.push('causal prose boundary mismatch');
  }
  const unique = [...new Set(errors)];
  return {
    valid: unique.length === 0,
    disposition: unique.length === 0 ? 'attempt_audit_admitted' : 'attempt_audit_rejected',
    errors: unique,
    audit_hash: audit?.audit_hash || null,
  };
}
