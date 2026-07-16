import { canonical, hashObject, sha256 } from './canonical.mjs';

const topologyCategories = new Map([
  ['single_delegated', new Set([
    'delegated_worker_inference',
    'delegated_controller_tools',
    'delegated_verification',
    'human_attention',
  ])],
  ['paired', new Set([
    'direct_driver_inference',
    'direct_controller_tools',
    'direct_verification',
    'delegated_worker_inference',
    'delegated_driver_integration',
    'delegated_controller_tools',
    'delegated_verification',
    'human_attention',
  ])],
]);

const expectedBranch = new Map([
  ['direct_driver_inference', 'direct'],
  ['direct_controller_tools', 'direct'],
  ['direct_verification', 'direct'],
  ['delegated_worker_inference', 'delegated'],
  ['delegated_driver_integration', 'delegated'],
  ['delegated_controller_tools', 'delegated'],
  ['delegated_verification', 'delegated'],
  ['human_attention', 'shared'],
]);

function close(left, right) {
  return Number.isFinite(left) && Number.isFinite(right)
    && Math.abs(left - right) <= Math.max(1e-12, Math.abs(right) * 1e-10);
}

function replayHumanRate(policy) {
  const value = policy?.human_rate;
  if (!value) return null;
  const rate = value.monthly_wage_mkd
    / (value.hours_per_week * value.weeks_per_year / value.months_per_year)
    / value.usd_mkd_middle_rate
    / 3600;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

export function independentlyReplayCompleteCostVector(vector, policy, expected = {}) {
  if (!vector || typeof vector !== 'object' || Array.isArray(vector)) {
    return {
      valid: false,
      errors: ['complete cost vector missing'],
      vector_id: null,
      direct_usd: null,
      delegated_usd: null,
    };
  }
  const errors = [];
  const admitted = topologyCategories.get(vector?.topology);
  if (!admitted) errors.push('unknown topology');
  if (vector?.kind !== 'phase2-complete-cost-vector-v1' || vector?.schema_version !== 1) errors.push('identity mismatch');
  if (vector?.bindings?.cost_policy_hash !== sha256(canonical(policy))) errors.push('policy mismatch');
  if (vector?.audit?.status !== 'valid' || vector?.audit?.verifier !== 'independent-complete-cost-replay-v1') errors.push('audit disposition mismatch');
  if (vector?.audit?.vector_payload_hash !== hashObject(vector || {}, ['audit'])) errors.push('payload hash mismatch');
  for (const [field, expectedValue] of Object.entries({
    run_id: expected.runId,
    task_id: expected.taskId,
  })) {
    if (expectedValue && vector?.[field] !== expectedValue) errors.push(`${field} mismatch`);
  }
  for (const [field, expectedValue] of Object.entries({
    task_hash: expected.taskHash,
    repository_commit: expected.repositoryCommit,
    run_audit_hash: expected.runAuditHash,
  })) {
    if (expectedValue && vector?.bindings?.[field] !== expectedValue) errors.push(`${field} mismatch`);
  }

  const components = Array.isArray(vector?.components) ? vector.components : [];
  const categories = components.map(component => component.category);
  const componentIds = components.map(component => component.component_id);
  if (new Set(categories).size !== categories.length) errors.push('duplicate category');
  if (new Set(componentIds).size !== componentIds.length) errors.push('duplicate component id');
  if (admitted && (categories.length !== admitted.size || categories.some(category => !admitted.has(category)))) errors.push('required category mismatch');
  const humanRate = replayHumanRate(policy);
  for (const component of components) {
    const evidence = component.source?.evidence || {};
    if (component.branch !== expectedBranch.get(component.category)) errors.push(`${component.category}: branch`);
    if (component.source?.evidence_sha256 !== sha256(canonical(evidence))) errors.push(`${component.category}: source hash`);
    if (component.category.endsWith('_inference') || component.category === 'delegated_driver_integration') {
      const events = evidence.raw_cost_events;
      const eventTotal = Array.isArray(events) && events.length > 0 && events.every(event => Number.isFinite(event.total) && event.total >= 0 && event.currency === 'USD')
        ? events.reduce((sum, event) => sum + event.total, 0)
        : null;
      let receiptEvidence = component.source?.kind === 'execution_receipt'
        && evidence.receipt_admitted === true
        && /^[a-f0-9]{64}$/.test(evidence.receipt_hash || '');
      if (component.source?.kind === 'execution_receipt' && Array.isArray(evidence.receipts)) {
        const receipts = evidence.receipts;
        const identities = Array.isArray(receipts) ? receipts.map(item => [item.stage_id, item.profile]) : [];
        const expected = [
          ['think_scout', 'phoenix_scout'],
          ['think_falsifier', 'phoenix_falsifier'],
          ['think_test_adversary', 'phoenix_test_adversary'],
        ];
        const flattened = Array.isArray(receipts) ? receipts.flatMap((receipt, receiptOrdinal) => (receipt.raw_cost_events || []).map((event, eventOrdinal) => ({
          ...event,
          receipt_hash: receipt.receipt_hash,
          receipt_ordinal: receiptOrdinal,
          event_ordinal: eventOrdinal,
        }))) : [];
        receiptEvidence = component.category === 'delegated_worker_inference'
          && evidence.receipt_count === 3
          && Array.isArray(receipts)
          && receipts.length === 3
          && canonical(identities) === canonical(expected)
          && evidence.receipt_bundle_sha256 === sha256(canonical(receipts))
          && new Set(receipts.map(item => item.receipt_hash)).size === 3
          && receipts.every(item => /^[a-f0-9]{64}$/.test(item.receipt_hash || '')
            && /^[a-f0-9]{64}$/.test(item.receipt_artifact_sha256 || '')
            && /^[a-f0-9]{64}$/.test(item.raw_events_sha256 || '')
            && item.receipt_admitted === true
            && item.monetary_status === 'complete'
            && Number.isFinite(item.total_reported_tokens)
            && item.total_reported_tokens >= 0
            && Array.isArray(item.raw_cost_events)
            && item.raw_cost_events.length > 0)
          && canonical(flattened) === canonical(events)
          && close(receipts.reduce((sum, item) => sum + item.total_reported_tokens, 0), evidence.total_reported_tokens);
      }
      if (!receiptEvidence
        || evidence.monetary_status !== 'complete'
        || eventTotal === null || !close(component.monetary?.amount, eventTotal)
        || component.quantity?.unit !== 'reported_tokens'
        || component.monetary?.currency !== 'USD'
        || component.monetary?.derivation !== 'provider_reported_raw_events'
        || !close(component.quantity?.value, evidence.total_reported_tokens)) errors.push(`${component.category}: receipt evidence`);
    } else if (component.category === 'human_attention') {
      if (component.source?.kind !== 'owner_input' || !/^[a-f0-9]{64}$/.test(evidence.input_hash || '')
        || component.quantity?.unit !== 'seconds' || !close(component.quantity?.value, evidence.human_seconds)
        || component.monetary?.currency !== 'USD' || component.monetary?.derivation !== 'human_wage_rate'
        || humanRate === null || !close(component.monetary?.amount, evidence.human_seconds * humanRate)) errors.push('human evidence');
    } else if (component.source?.kind !== 'controller_measurement'
      || !/^[a-f0-9]{64}$/.test(evidence.event_hash || '')
      || component.quantity?.unit !== 'milliseconds'
      || !close(component.quantity?.value, evidence.latency_ms)
      || component.monetary?.currency !== 'USD'
      || component.monetary?.derivation !== 'frozen_zero_marginal_policy'
      || !close(component.monetary?.amount, policy?.local_marginal_monetary_cost)) {
      errors.push(`${component.category}: controller evidence`);
    }
  }

  const total = branch => components.filter(component => component.branch === branch)
    .reduce((sum, component) => sum + component.monetary.amount, 0);
  const shared = total('shared');
  const direct = vector?.topology === 'paired' ? total('direct') + shared : null;
  const delegated = total('delegated') + shared;
  if (!close(vector?.totals?.shared_usd, shared)) errors.push('shared total');
  if (direct === null ? vector?.totals?.direct_usd !== null : !close(vector?.totals?.direct_usd, direct)) errors.push('direct total');
  if (!close(vector?.totals?.delegated_usd, delegated)) errors.push('delegated total');

  return {
    valid: errors.length === 0,
    errors: [...new Set(errors)],
    vector_id: vector?.vector_id || null,
    direct_usd: errors.length ? null : direct,
    delegated_usd: errors.length ? null : delegated,
  };
}
