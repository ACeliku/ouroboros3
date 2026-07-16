import { canonical, hashObject, sha256 } from './canonical.mjs';
import { independentlyReplayCompleteCostVector } from './complete-cost-replay.mjs';
import {
  completeCostPolicyHash,
  humanUsdPerSecond,
  verifyCompleteCostVector,
} from './complete-cost.mjs';
import { verifyExecutionReceipt } from './execution-receipt.mjs';

const categories = {
  single_delegated: {
    provider: ['delegated_worker_inference'],
    controller: ['delegated_controller_tools', 'delegated_verification'],
  },
  paired: {
    provider: ['direct_driver_inference', 'delegated_worker_inference', 'delegated_driver_integration'],
    controller: ['direct_controller_tools', 'direct_verification', 'delegated_controller_tools', 'delegated_verification'],
  },
};

const branch = new Map([
  ['direct_driver_inference', 'direct'],
  ['direct_controller_tools', 'direct'],
  ['direct_verification', 'direct'],
  ['delegated_worker_inference', 'delegated'],
  ['delegated_driver_integration', 'delegated'],
  ['delegated_controller_tools', 'delegated'],
  ['delegated_verification', 'delegated'],
]);

function exactKeys(value, expected, label) {
  const observed = Object.keys(value || {}).sort();
  const admitted = [...expected].sort();
  if (canonical(observed) !== canonical(admitted)) {
    throw new Error(`${label} categories mismatch: expected ${admitted.join(', ')}, observed ${observed.join(', ')}`);
  }
}

export function sumToolCallLatency(toolCalls) {
  if (!Array.isArray(toolCalls)) throw new Error('tool calls must be an array');
  return toolCalls.reduce((total, call) => {
    const started = Date.parse(call?.started_at);
    const finished = Date.parse(call?.finished_at);
    if (!Number.isFinite(started) || !Number.isFinite(finished) || finished < started) {
      throw new Error('tool call timestamp is invalid');
    }
    return total + finished - started;
  }, 0);
}

function source(kind, ref, evidence) {
  return { kind, ref, evidence, evidence_sha256: sha256(canonical(evidence)) };
}

function admittedReceipt(category, input) {
  if (input?.admitted !== true) throw new Error(`${category}: receipt is not admitted`);
  if (!/^[a-f0-9]{64}$/.test(input?.artifact_sha256 || '')) throw new Error(`${category}: receipt artifact hash is missing`);
  if (typeof input?.ref !== 'string' || !input.ref) throw new Error(`${category}: receipt ref is missing`);
  const receiptCheck = verifyExecutionReceipt(input.receipt);
  if (!receiptCheck.ok) throw new Error(`${category}: invalid receipt (${receiptCheck.errors.join('; ')})`);
  const usage = input.receipt.usage;
  if (usage?.monetary_status !== 'complete' || usage?.currency !== 'USD'
    || !Array.isArray(usage.raw_cost_events) || usage.raw_cost_events.length === 0) {
    throw new Error(`${category}: receipt monetary evidence is incomplete`);
  }
  const rawCostEvents = usage.raw_cost_events.map(event => ({ ...event, currency: 'USD' }));
  return {
    stage_id: input.stage_id || null,
    profile: input.receipt.route.profile,
    receipt_hash: input.receipt.receipt_hash,
    receipt_artifact_sha256: input.artifact_sha256,
    receipt_ref: input.ref,
    raw_events_sha256: input.receipt.raw_events.sha256,
    receipt_admitted: true,
    monetary_status: usage.monetary_status,
    total_reported_tokens: usage.total,
    raw_cost_events: rawCostEvents,
  };
}

function providerComponent(category, input) {
  if (Array.isArray(input?.receipts)) {
    if (category !== 'delegated_worker_inference' || input.receipts.length !== 3
      || typeof input.ref !== 'string' || !input.ref) {
      throw new Error(`${category}: receipt bundle must bind exactly three THINK workers`);
    }
    const receipts = input.receipts.map(item => admittedReceipt(category, item));
    const expected = [
      ['think_scout', 'phoenix_scout'],
      ['think_falsifier', 'phoenix_falsifier'],
      ['think_test_adversary', 'phoenix_test_adversary'],
    ];
    if (canonical(receipts.map(item => [item.stage_id, item.profile])) !== canonical(expected)
      || new Set(receipts.map(item => item.receipt_hash)).size !== receipts.length) {
      throw new Error(`${category}: THINK receipt bundle order or identity mismatch`);
    }
    const rawCostEvents = receipts.flatMap((receipt, receiptOrdinal) => receipt.raw_cost_events.map((event, eventOrdinal) => ({
      ...event,
      receipt_hash: receipt.receipt_hash,
      receipt_ordinal: receiptOrdinal,
      event_ordinal: eventOrdinal,
    })));
    const evidence = {
      receipt_count: receipts.length,
      receipts,
      receipt_bundle_sha256: sha256(canonical(receipts)),
      monetary_status: 'complete',
      total_reported_tokens: receipts.reduce((sum, receipt) => sum + receipt.total_reported_tokens, 0),
      raw_cost_events: rawCostEvents,
    };
    return {
      component_id: category,
      category,
      branch: branch.get(category),
      source: source('execution_receipt', input.ref, evidence),
      quantity: { unit: 'reported_tokens', value: evidence.total_reported_tokens },
      monetary: {
        currency: 'USD',
        amount: rawCostEvents.reduce((sum, event) => sum + event.total, 0),
        derivation: 'provider_reported_raw_events',
      },
    };
  }
  const evidence = admittedReceipt(category, input);
  const rawCostEvents = evidence.raw_cost_events;
  return {
    component_id: category,
    category,
    branch: branch.get(category),
    source: source('execution_receipt', input.ref, evidence),
    quantity: { unit: 'reported_tokens', value: evidence.total_reported_tokens },
    monetary: {
      currency: 'USD',
      amount: rawCostEvents.reduce((sum, event) => sum + event.total, 0),
      derivation: 'provider_reported_raw_events',
    },
  };
}

function controllerComponent(category, input, policy) {
  if (!Number.isInteger(input?.latency_ms) || input.latency_ms < 0) {
    throw new Error(`${category}: controller latency must be a non-negative integer`);
  }
  if (typeof input?.ref !== 'string' || !input.ref || !input.measurement || typeof input.measurement !== 'object') {
    throw new Error(`${category}: controller measurement is incomplete`);
  }
  const evidence = {
    event_hash: sha256(canonical(input.measurement)),
    latency_ms: input.latency_ms,
    measurement: structuredClone(input.measurement),
  };
  return {
    component_id: category,
    category,
    branch: branch.get(category),
    source: source('controller_measurement', input.ref, evidence),
    quantity: { unit: 'milliseconds', value: input.latency_ms },
    monetary: {
      currency: 'USD',
      amount: policy.local_marginal_monetary_cost,
      derivation: 'frozen_zero_marginal_policy',
    },
  };
}

function validateBoundary(boundary, runId) {
  const start = boundary?.startEvent;
  const end = boundary?.endEvent;
  if (start?.event_kind !== 'gate_opened' || end?.event_kind !== 'run_finished'
    || start?.run_id !== runId || end?.run_id !== runId
    || !/^[a-f0-9]{64}$/.test(start?.event_hash || '')
    || !/^[a-f0-9]{64}$/.test(end?.event_hash || '')) {
    throw new Error('complete-cost event boundary is invalid');
  }
  const started = Date.parse(start.timestamp);
  const finished = Date.parse(end.timestamp);
  if (!Number.isFinite(started) || !Number.isFinite(finished) || finished < started) {
    throw new Error('complete-cost event boundary timestamps are invalid');
  }
  return {
    start_event_id: start.event_id,
    end_event_id: end.event_id,
    elapsed_ms: finished - started,
  };
}

export function buildAuditedCompleteCostVector({
  topology,
  runId,
  taskId,
  taskHash,
  repositoryCommit,
  runAuditHash,
  policy,
  boundary,
  providerComponents,
  controllerComponents,
  humanInput,
}) {
  const admitted = categories[topology];
  if (!admitted) throw new Error(`unsupported complete-cost topology ${topology}`);
  if (!/^[a-f0-9]{64}$/.test(runAuditHash || '')) throw new Error('run audit hash is missing');
  exactKeys(providerComponents, admitted.provider, 'provider');
  exactKeys(controllerComponents, admitted.controller, 'controller');
  if (!Number.isFinite(humanInput?.seconds) || humanInput.seconds < 0
    || !/^[a-f0-9]{64}$/.test(humanInput?.inputHash || '')
    || typeof humanInput?.ref !== 'string' || !humanInput.ref) {
    throw new Error('human attention input is incomplete');
  }
  const components = [
    ...admitted.provider.map(category => providerComponent(category, providerComponents[category])),
    ...admitted.controller.map(category => controllerComponent(category, controllerComponents[category], policy)),
  ];
  const humanEvidence = {
    input_hash: humanInput.inputHash,
    human_seconds: humanInput.seconds,
    allocation: humanInput.allocation,
    cohort_id: humanInput.cohortId,
    owner_source_ref: humanInput.ownerSourceRef,
  };
  components.push({
    component_id: 'human_attention',
    category: 'human_attention',
    branch: 'shared',
    source: source('owner_input', humanInput.ref, humanEvidence),
    quantity: { unit: 'seconds', value: humanInput.seconds },
    monetary: {
      currency: 'USD',
      amount: humanInput.seconds * humanUsdPerSecond(policy),
      derivation: 'human_wage_rate',
    },
  });
  const total = selectedBranch => components
    .filter(component => component.branch === selectedBranch)
    .reduce((sum, component) => sum + component.monetary.amount, 0);
  const shared = total('shared');
  const vector = {
    schema_version: 1,
    kind: 'phase2-complete-cost-vector-v1',
    vector_id: `${runId}-complete-cost-v1`,
    run_id: runId,
    task_id: taskId,
    topology,
    bindings: {
      task_hash: taskHash,
      repository_commit: repositoryCommit,
      run_audit_hash: runAuditHash,
      cost_policy_hash: completeCostPolicyHash(policy),
    },
    boundary: validateBoundary(boundary, runId),
    components,
    totals: {
      shared_usd: shared,
      direct_usd: topology === 'paired' ? total('direct') + shared : null,
      delegated_usd: total('delegated') + shared,
    },
  };
  vector.audit = {
    status: 'valid',
    verifier: 'independent-complete-cost-replay-v1',
    vector_payload_hash: hashObject(vector, ['audit']),
  };
  const expected = { runId, taskId, taskHash, repositoryCommit, runAuditHash };
  const primary = verifyCompleteCostVector(vector, policy, expected);
  const independent = independentlyReplayCompleteCostVector(vector, policy, expected);
  if (!primary.valid || !independent.valid
    || primary.direct_usd !== independent.direct_usd
    || primary.delegated_usd !== independent.delegated_usd) {
    throw new Error(`constructed complete-cost vector failed replay: ${canonical({ primary, independent })}`);
  }
  return vector;
}
