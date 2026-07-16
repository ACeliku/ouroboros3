import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonical, sha256 } from '../lib/canonical.mjs';
import { independentlyReplayCompleteCostVector } from '../lib/complete-cost-replay.mjs';
import { completeCostPolicyHash, verifyCompleteCostVector } from '../lib/complete-cost.mjs';
import { parseTaskCompleteCostInput } from '../lib/complete-cost-input.mjs';
import { buildCompleteCostVectorFromRunAudit } from '../lib/complete-cost-run-audit.mjs';
import { buildAuditedCompleteCostVector, sumToolCallLatency } from '../lib/complete-cost-vector.mjs';
import { createExecutionReceipt } from '../lib/execution-receipt.mjs';

const root = path.resolve(import.meta.dirname, '..');
const policyBytes = await readFile(path.join(root, 'registry', 'complete-cost-policy-014.json'));
const policy = JSON.parse(policyBytes);
const sourceBytes = await readFile(path.join(root, 'fixtures', 's4b-complete-cost', 'phase2-human-rate-sources.json'));

function receipt(id, cost, {
  profile = 'phoenix_scout',
  model = 'gpt-5.6-luna',
  thinking = 'medium',
} = {}) {
  return createExecutionReceipt({
    delegation_id: id,
    profile,
    provider: 'openai-codex',
    model,
    thinking,
    role_contract_hash: '1'.repeat(64),
    contract_hash: '2'.repeat(64),
    context_manifest_hash: '3'.repeat(64),
    context_hash: '4'.repeat(64),
    tools_hash: '5'.repeat(64),
    authority_hash: '6'.repeat(64),
    observed_tools: ['repo_read'],
    output_budget_chars: 4000,
    runtime: 'omp',
    runtime_version: '16.4.6',
    started_at: '2026-07-13T12:00:00.000Z',
    finished_at: '2026-07-13T12:00:01.000Z',
    start_observed: true,
    end_observed: true,
    exit_code: 0,
    interrupted: false,
    stop_reason: 'stop',
    runtime_error: null,
    result_bytes: '{"ok":true}',
    usage: {
      status: 'complete', input: 10, output: 5, cache_read: 2, cache_write: 0,
      reasoning: 1, total: 17, raw_event_count: 1,
      monetary_status: 'complete', monetary_total: cost, currency: 'USD',
      raw_cost_events: [{ total: cost }],
    },
    raw_events_hash: '7'.repeat(64),
    raw_event_count: 1,
    tool_calls: [{
      tool_call_id: `${id}-tool`, name: 'repo_read', arguments: {},
      arguments_hash: sha256(canonical({})), result: {}, result_hash: sha256(canonical({})),
      started_at: '2026-07-13T12:00:00.100Z', finished_at: '2026-07-13T12:00:00.104Z', status: 'completed',
    }],
  });
}

function taskInput(taskId = 'telemetry-task-1') {
  const human = {
    schema_version: 1,
    kind: 'human-attention-allocation-v1',
    cohort_id: 'telemetry-fixture-cohort',
    measurement_method: 'owner_measured_seconds',
    total_seconds: 20,
    allocations: [{ task_id: taskId, seconds: 20 }],
    owner_source_ref: 'owner-input/test',
    claim_boundary: 'Synthetic test input only.',
  };
  const humanBytes = Buffer.from(`${JSON.stringify(human, null, 2)}\n`);
  const task = {
    task_id: taskId,
    complete_cost: {
      policy_ref: 'config/complete-cost-policy-014.json',
      policy_sha256: completeCostPolicyHash(policy),
      human_input_ref: 'config/test-human-input.json',
      human_input_sha256: sha256(humanBytes),
    },
  };
  return {
    parsed: parseTaskCompleteCostInput({ task, policyBytes, sourceBytes, humanBytes }),
    task,
    humanBytes,
  };
}

function event(eventId, kind, timestamp, eventHash) {
  return { event_id: eventId, event_kind: kind, run_id: 'telemetry-run-1', timestamp, event_hash: eventHash };
}

function inputs(topology) {
  const { parsed } = taskInput();
  const providerComponents = {
    delegated_worker_inference: {
      receipt: receipt('delegated-worker', 0.02),
      ref: 'scout/runtime/delegated-worker.receipt.json',
      artifact_sha256: '8'.repeat(64),
      admitted: true,
    },
  };
  const controllerComponents = {
    delegated_controller_tools: {
      ref: 'scout/runtime/delegated-worker.receipt.json#tool_calls',
      latency_ms: 4,
      measurement: { receipt_hash: providerComponents.delegated_worker_inference.receipt.receipt_hash },
    },
    delegated_verification: {
      ref: 'scout/evaluation.json',
      latency_ms: 3,
      measurement: { evaluation_hash: '9'.repeat(64) },
    },
  };
  if (topology === 'paired') {
    providerComponents.direct_driver_inference = {
      receipt: receipt('direct-driver', 0.01), ref: 'driver/direct.receipt.json',
      artifact_sha256: 'a'.repeat(64), admitted: true,
    };
    providerComponents.delegated_driver_integration = {
      receipt: receipt('delegated-review', 0.01), ref: 'driver/review.receipt.json',
      artifact_sha256: 'b'.repeat(64), admitted: true,
    };
    controllerComponents.direct_controller_tools = {
      ref: 'driver/direct.receipt.json#tool_calls', latency_ms: 4,
      measurement: { receipt_hash: providerComponents.direct_driver_inference.receipt.receipt_hash },
    };
    controllerComponents.direct_verification = {
      ref: 'driver/direct-evaluation.json', latency_ms: 2,
      measurement: { evaluation_hash: 'c'.repeat(64) },
    };
  }
  return {
    topology,
    runId: 'telemetry-run-1',
    taskId: 'telemetry-task-1',
    taskHash: 'd'.repeat(64),
    repositoryCommit: 'e'.repeat(40),
    runAuditHash: 'f'.repeat(64),
    policy,
    boundary: {
      startEvent: event('gate-opened', 'gate_opened', '2026-07-13T12:00:00.000Z', '1'.repeat(64)),
      endEvent: event('run-finished', 'run_finished', '2026-07-13T12:00:02.000Z', '2'.repeat(64)),
    },
    providerComponents,
    controllerComponents,
    humanInput: parsed.humanInput,
  };
}

function auditAdapterInputs(topology) {
  const { parsed } = taskInput();
  const worker = receipt('adapter-worker', 0.02);
  const scoutEvaluation = {
    evaluation_hash: '3'.repeat(64),
    controller_metrics: { verification_latency_ms: 3 },
  };
  const scoutEvaluationEvent = event('scout-evaluation', 'evaluation_recorded', '2026-07-13T12:00:01.500Z', '4'.repeat(64));
  const driverSources = new Map();
  if (topology === 'paired') {
    const direct = receipt('adapter-direct', 0.01);
    const review = receipt('adapter-review', 0.01);
    driverSources.set('direct:task_execution', {
      record: { receipt_artifact_ref: 'driver/direct.receipt.json' },
      receipt: direct,
      receipt_bytes: Buffer.from(`${JSON.stringify(direct, null, 2)}\n`),
      evaluation: { evaluation_hash: '5'.repeat(64), controller_metrics: { verification_latency_ms: 2 } },
      evaluation_event: event('direct-evaluation', 'evaluation_recorded', '2026-07-13T12:00:00.700Z', '6'.repeat(64)),
    });
    driverSources.set('delegated:verification_integration', {
      record: { receipt_artifact_ref: 'driver/review.receipt.json' },
      receipt: review,
      receipt_bytes: Buffer.from(`${JSON.stringify(review, null, 2)}\n`),
      evaluation: { evaluation_hash: '7'.repeat(64), controller_metrics: { verification_latency_ms: 1 } },
      evaluation_event: event('review-evaluation', 'evaluation_recorded', '2026-07-13T12:00:01.800Z', '8'.repeat(64)),
    });
  }
  return {
    report: {
      run_id: 'telemetry-run-1',
      task_hash: 'd'.repeat(64),
      repository_commit: 'e'.repeat(40),
      direct_comparator: topology === 'paired' ? { driver_execution_count: 2 } : null,
    },
    task: { task_id: 'telemetry-task-1' },
    auditHash: 'f'.repeat(64),
    ledgerEvents: [
      event('gate-opened', 'gate_opened', '2026-07-13T12:00:00.000Z', '1'.repeat(64)),
      scoutEvaluationEvent,
      event('run-finished', 'run_finished', '2026-07-13T12:00:02.000Z', '2'.repeat(64)),
    ],
    completeCostInput: parsed,
    scoutSource: {
      receipt: worker,
      receiptBytes: Buffer.from(`${JSON.stringify(worker, null, 2)}\n`),
      receiptRef: 'scout/runtime/adapter-worker.receipt.json',
      admitted: true,
      evaluation: scoutEvaluation,
      evaluationEvent: scoutEvaluationEvent,
    },
    driverSources,
  };
}

test('committed human allocation binds exact policy, source, task, and bytes', () => {
  const { parsed, task, humanBytes } = taskInput();
  assert.equal(parsed.humanInput.seconds, 20);
  assert.equal(parsed.policyHash, completeCostPolicyHash(policy));
  const changed = Buffer.concat([humanBytes, Buffer.from(' ')]);
  assert.throws(() => parseTaskCompleteCostInput({ task, policyBytes, sourceBytes, humanBytes: changed }), /human input hash mismatch/);
});

test('auditor builder reconstructs independently accepted single and paired vectors', () => {
  for (const topology of ['single_delegated', 'paired']) {
    const buildInputs = inputs(topology);
    const vector = buildAuditedCompleteCostVector(buildInputs);
    const expected = {
      runId: buildInputs.runId, taskId: buildInputs.taskId, taskHash: buildInputs.taskHash,
      repositoryCommit: buildInputs.repositoryCommit, runAuditHash: buildInputs.runAuditHash,
    };
    assert.equal(verifyCompleteCostVector(vector, policy, expected).valid, true);
    assert.equal(independentlyReplayCompleteCostVector(vector, policy, expected).valid, true);
  }
});

test('paired vector binds all fixed THINK worker receipts as one replayed component', () => {
  const buildInputs = inputs('paired');
  const bundleInputs = [
    ['think_scout', receipt('think-scout', 0.02)],
    ['think_falsifier', receipt('think-falsifier', 0.03, { profile: 'phoenix_falsifier', model: 'gpt-5.6-terra', thinking: 'high' })],
    ['think_test_adversary', receipt('think-test-adversary', 0.04, { profile: 'phoenix_test_adversary', model: 'gpt-5.6-terra', thinking: 'high' })],
  ].map(([stage_id, value], index) => ({
    stage_id,
    receipt: value,
    ref: `think/${stage_id}.receipt.json`,
    artifact_sha256: String(index + 1).repeat(64),
    admitted: true,
  }));
  buildInputs.providerComponents.delegated_worker_inference = {
    ref: 'think/worker-receipt-bundle.json',
    receipts: bundleInputs,
  };
  const vector = buildAuditedCompleteCostVector(buildInputs);
  const component = vector.components.find(item => item.category === 'delegated_worker_inference');
  assert.equal(component.source.kind, 'execution_receipt');
  assert.equal(component.source.evidence.receipt_count, 3);
  assert.equal(component.monetary.amount, 0.09);
  const expected = {
    runId: buildInputs.runId, taskId: buildInputs.taskId, taskHash: buildInputs.taskHash,
    repositoryCommit: buildInputs.repositoryCommit, runAuditHash: buildInputs.runAuditHash,
  };
  assert.equal(verifyCompleteCostVector(vector, policy, expected).valid, true);
  assert.equal(independentlyReplayCompleteCostVector(vector, policy, expected).valid, true);

  component.source.evidence.receipts[1].receipt_hash = '0'.repeat(64);
  component.source.evidence_sha256 = sha256(canonical(component.source.evidence));
  vector.audit.vector_payload_hash = sha256(canonical(Object.fromEntries(Object.entries(vector).filter(([key]) => key !== 'audit'))));
  assert.equal(verifyCompleteCostVector(vector, policy, expected).valid, false);
  assert.equal(independentlyReplayCompleteCostVector(vector, policy, expected).valid, false);
});

test('run-audit adapter maps admitted single and paired sources into complete vectors', () => {
  for (const topology of ['single_delegated', 'paired']) {
    const adapterInputs = auditAdapterInputs(topology);
    const vector = buildCompleteCostVectorFromRunAudit(adapterInputs);
    assert.equal(vector.topology, topology);
    assert.equal(verifyCompleteCostVector(vector, policy, {
      runId: adapterInputs.report.run_id,
      taskId: adapterInputs.task.task_id,
      taskHash: adapterInputs.report.task_hash,
      repositoryCommit: adapterInputs.report.repository_commit,
      runAuditHash: adapterInputs.auditHash,
    }).valid, true);
  }
});

test('run-audit adapter rejects a paired report without both Driver sources', () => {
  const adapterInputs = auditAdapterInputs('paired');
  adapterInputs.driverSources.delete('delegated:verification_integration');
  assert.throws(() => buildCompleteCostVectorFromRunAudit(adapterInputs), /Driver cost sources/);
});

test('builder rejects incomplete or unattested sources before vector emission', () => {
  const mutations = [
    value => { delete value.controllerComponents.delegated_verification; },
    value => { value.providerComponents.delegated_worker_inference.admitted = false; },
    value => { value.providerComponents.delegated_worker_inference.receipt.receipt_hash = '0'.repeat(64); },
    value => { value.boundary.endEvent.event_kind = 'evaluation_recorded'; },
    value => { value.humanInput.seconds = -1; },
  ];
  for (const mutate of mutations) {
    const value = inputs('single_delegated');
    mutate(value);
    assert.throws(() => buildAuditedCompleteCostVector(value));
  }
});

test('tool latency is reconstructed from receipt call timestamps', () => {
  const worker = receipt('tool-latency-worker', 0.02);
  assert.equal(sumToolCallLatency(worker.tool_calls), 4);
  worker.tool_calls[0].finished_at = '2026-07-13T11:59:59.000Z';
  assert.throws(() => sumToolCallLatency(worker.tool_calls), /tool call timestamp/);
});
