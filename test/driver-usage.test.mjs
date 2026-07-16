import test from 'node:test';
import assert from 'node:assert/strict';
import { canonical, sha256 } from '../lib/canonical.mjs';
import { createExecutionReceipt } from '../lib/execution-receipt.mjs';
import { buildDriverExecutionRecord, verifyDriverExecutionRecord } from '../lib/driver-usage.mjs';

const expected = {
  delegation_id: 'run-driver-direct',
  profile: 'driver',
  provider: 'openai-codex',
  model: 'gpt-5.6-sol',
  thinking: 'medium',
  role_contract_hash: '1'.repeat(64),
  contract_hash: '2'.repeat(64),
  context_manifest_hash: '3'.repeat(64),
  context_hash: '4'.repeat(64),
  tools_hash: '5'.repeat(64),
  authority_hash: '6'.repeat(64),
  observed_tools: [],
  output_budget_chars: 4000,
};
const bindings = {
  taskHash: '7'.repeat(64), snapshotHash: '8'.repeat(64), pairedContractHash: expected.contract_hash,
  evaluatorKind: 'controller-evaluation', evaluatorVersion: 'repo-scout-evidence-ref-v2',
};

function rawRows({ input = 10, cost = { total: 0.02 } } = {}) {
  return [{
    direction: 'in',
    captured_at: '2026-07-13T00:00:01.000Z',
    frame: {
      type: 'message_end',
      message: {
        role: 'assistant', timestamp: 1783900801000, provider: 'openai-codex', model: 'gpt-5.6-sol', stopReason: 'stop',
        content: [{ type: 'text', text: '{"task_status":"completed"}' }],
        usage: { input, output: 5, cacheRead: 2, cacheWrite: 0, totalTokens: input + 7, reasoningTokens: 1, ...(cost === null ? {} : { cost }) },
      },
    },
  }];
}

function rawBytes(rows) {
  return Buffer.from(`${rows.map(canonical).join('\n')}\n`);
}

function receipt(rows, monetary = 0.02) {
  const raw = rawBytes(rows);
  return createExecutionReceipt({
    ...expected,
    runtime: 'omp', runtime_version: '16.4.6',
    started_at: '2026-07-13T00:00:00.000Z', finished_at: '2026-07-13T00:00:02.000Z',
    start_observed: true, end_observed: true, exit_code: 0, interrupted: false, stop_reason: 'stop', runtime_error: null,
    result_bytes: '{"task_status":"completed"}',
    usage: {
      status: 'complete', input: 10, output: 5, cache_read: 2, cache_write: 0, reasoning: 1, total: 17,
      raw_event_count: 1,
      monetary_status: monetary === null ? 'unknown' : 'complete',
      monetary_total: monetary,
      currency: monetary === null ? null : 'USD',
      raw_cost_events: [monetary === null ? null : { total: monetary }],
    },
    raw_events_hash: sha256(raw), raw_event_count: rows.length,
  });
}

test('Driver execution record binds branch, receipt, and independently normalized raw usage', () => {
  const rows = rawRows();
  const driverReceipt = receipt(rows);
  const record = buildDriverExecutionRecord({
    executionId: 'driver-direct', pairedBranch: 'direct', stage: 'task_execution',
    usageEventId: 'run-event-003', receipt: driverReceipt,
    receiptArtifactRef: 'driver/direct.receipt.json', rawEventsArtifactRef: 'driver/direct.events.jsonl',
    ...bindings,
  });
  const usageEvent = {
    event_id: 'run-event-003', event_kind: 'model_usage_recorded',
    payload: { mode: 'driver', paired_branch: 'direct', stage: 'task_execution', receipt_hash: driverReceipt.receipt_hash },
  };
  const verified = verifyDriverExecutionRecord({ record, receipt: driverReceipt, rawEventBytes: rawBytes(rows), expectedReceipt: expected, usageEvent });
  assert.deepEqual(verified.errors, []);
  assert.equal(record.usage.monetary_total, 0.02);
});

test('Driver usage verification rejects raw-frame and branch attribution tampering', () => {
  const rows = rawRows();
  const driverReceipt = receipt(rows);
  const record = buildDriverExecutionRecord({
    executionId: 'driver-delegated', pairedBranch: 'delegated', stage: 'verification_integration',
    usageEventId: 'run-event-009', receipt: driverReceipt,
    receiptArtifactRef: 'driver/delegated.receipt.json', rawEventsArtifactRef: 'driver/delegated.events.jsonl',
    ...bindings,
  });
  const changedRaw = rawBytes(rawRows({ input: 11 }));
  const usageEvent = {
    event_id: 'run-event-009', event_kind: 'model_usage_recorded',
    payload: { mode: 'driver', paired_branch: 'direct', stage: 'verification_integration', receipt_hash: driverReceipt.receipt_hash },
  };
  const verified = verifyDriverExecutionRecord({ record, receipt: driverReceipt, rawEventBytes: changedRaw, expectedReceipt: expected, usageEvent });
  assert.match(verified.errors.join('\n'), /raw event hash mismatch/);
  assert.match(verified.errors.join('\n'), /normalized usage differs from receipt/);
  assert.match(verified.errors.join('\n'), /usage event branch mismatch/);
});

test('missing provider monetary telemetry remains unknown rather than zero', () => {
  const rows = rawRows({ cost: null });
  const driverReceipt = receipt(rows, null);
  const record = buildDriverExecutionRecord({
    executionId: 'driver-direct', pairedBranch: 'direct', stage: 'task_execution',
    usageEventId: 'run-event-003', receipt: driverReceipt,
    receiptArtifactRef: 'driver/direct.receipt.json', rawEventsArtifactRef: 'driver/direct.events.jsonl',
    ...bindings,
  });
  const usageEvent = {
    event_id: 'run-event-003', event_kind: 'model_usage_recorded',
    payload: { mode: 'driver', paired_branch: 'direct', stage: 'task_execution', receipt_hash: driverReceipt.receipt_hash },
  };
  const verified = verifyDriverExecutionRecord({ record, receipt: driverReceipt, rawEventBytes: rawBytes(rows), expectedReceipt: expected, usageEvent });
  assert.deepEqual(verified.errors, []);
  assert.equal(record.usage.monetary_status, 'unknown');
  assert.equal(record.usage.monetary_total, null);
});
