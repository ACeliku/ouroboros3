import { canonical, hashObject, sha256 } from './canonical.mjs';

const REQUIRED_THRESHOLDS = ['maximum_context_ratio', 'minimum_accuracy_delta', 'minimum_candidate_accuracy', 'maximum_candidate_stale_atoms'];

export function thresholdsFromPreregistration(preregistration) {
  const declared = preregistration?.thresholds || {};
  const thresholds = {
    maximum_context_ratio: declared.maximum_candidate_context_ratio,
    minimum_accuracy_delta: declared.minimum_accuracy_delta,
    minimum_candidate_accuracy: declared.minimum_candidate_accuracy,
    maximum_candidate_stale_atoms: declared.maximum_candidate_stale_atoms,
  };
  for (const key of REQUIRED_THRESHOLDS) {
    if (!Number.isFinite(thresholds[key])) throw new Error(`preregistration threshold is missing or non-finite: ${key}`);
  }
  return thresholds;
}

export function stateHashFromEvaluated(evaluated) {
  return sha256(canonical({
    artifacts: evaluated.artifacts.map(item => ({ id: item.artifact_id, declared: item.declared_sha256, observed: item.observed_sha256, status: item.integrity_status })),
    atoms: evaluated.atoms.map(item => ({ id: item.atom_id, hash: item.content_hash, status: item.effective_status })),
  }));
}

export function createReplayCut(input) {
  const cut = {
    schema_version: 1,
    kind: 'gate-replay-cut',
    ...structuredClone(input),
    state_hash: stateHashFromEvaluated(input.evaluated_state),
    context_manifest_hash: sha256(canonical(input.context_manifest)),
    context_hash: sha256(input.rendered_context),
    cut_hash: '',
  };
  return resealReplayCut(cut);
}

export function resealReplayCut(cut) {
  cut.cut_hash = hashObject(cut, ['cut_hash']);
  return cut;
}

export function replayCut(cut, compiler) {
  const errors = [];
  if (cut.cut_hash !== hashObject(cut, ['cut_hash'])) errors.push('replay cut hash mismatch');
  if (!cut.evaluated_state || cut.state_hash !== stateHashFromEvaluated(cut.evaluated_state)) errors.push('recorded state hash mismatch');
  if (cut.context_manifest_hash !== sha256(canonical(cut.context_manifest))) errors.push('recorded manifest hash mismatch');
  if (cut.context_hash !== sha256(cut.rendered_context)) errors.push('recorded context hash mismatch');
  let output;
  try { output = compiler(structuredClone(cut)); } catch (error) { errors.push(`replay compiler failed: ${error.message}`); }
  const manifestHash = output ? sha256(canonical(output.manifest)) : null;
  const contextHash = output ? sha256(output.rendered) : null;
  if (output && manifestHash !== cut.context_manifest_hash) errors.push('replayed manifest differs');
  if (output && contextHash !== cut.context_hash) errors.push('replayed context differs');
  return { pass: errors.length === 0, errors, manifest_hash: manifestHash, context_hash: contextHash };
}

export function compareBranches(baseline, candidate, thresholds) {
  for (const key of REQUIRED_THRESHOLDS) {
    if (!Number.isFinite(thresholds?.[key])) throw new Error(`comparison threshold is missing or non-finite: ${key}`);
  }
  const contextComplete = Number.isFinite(baseline.context_tokens) && baseline.context_tokens > 0 && Number.isFinite(candidate.context_tokens) && candidate.context_tokens > 0;
  const contextRatio = contextComplete ? candidate.context_tokens / baseline.context_tokens : null;
  const accuracyDelta = candidate.accuracy - baseline.accuracy;
  const failures = [];
  if (accuracyDelta < thresholds.minimum_accuracy_delta) failures.push('accuracy floor failed');
  if (!Number.isFinite(candidate.accuracy) || candidate.accuracy < thresholds.minimum_candidate_accuracy) failures.push('candidate accuracy floor failed');
  if (!contextComplete) failures.push('context telemetry invalid');
  else if (contextRatio > thresholds.maximum_context_ratio) failures.push('context ratio failed');
  if (!Number.isFinite(candidate.stale_atoms) || candidate.stale_atoms > thresholds.maximum_candidate_stale_atoms) failures.push('candidate contains stale atoms');
  const providerCostComplete = baseline.telemetry_complete === true && candidate.telemetry_complete === true && Number.isFinite(baseline.total_cost) && baseline.total_cost > 0 && Number.isFinite(candidate.total_cost) && candidate.total_cost > 0;
  const totalTaskCostComplete = baseline.total_task_cost_complete === true && candidate.total_task_cost_complete === true;
  const disposition = failures.length ? 'FAILED' : providerCostComplete ? 'QUALIFIED' : 'INCONCLUSIVE';
  const providerCostClaim = disposition === 'QUALIFIED';
  const objectiveClaim = providerCostClaim && totalTaskCostComplete;
  return {
    schema_version: 1,
    disposition,
    failures,
    metrics: { context_ratio: contextRatio, accuracy_delta: accuracyDelta, baseline_cost: baseline.total_cost, candidate_cost: candidate.total_cost },
    provider_cost_claim_admissible: providerCostClaim,
    objective_claim_admissible: objectiveClaim,
    provider_accuracy_per_cost_delta: providerCostClaim ? candidate.accuracy / candidate.total_cost - baseline.accuracy / baseline.total_cost : null,
    objective_ratio_delta: objectiveClaim ? candidate.accuracy / candidate.total_cost - baseline.accuracy / baseline.total_cost : null,
  };
}
