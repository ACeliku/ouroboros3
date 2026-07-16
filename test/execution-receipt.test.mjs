import test from 'node:test';
import assert from 'node:assert/strict';
import { createExecutionReceipt, resealReceipt, verifyExecutionReceipt } from '../lib/execution-receipt.mjs';

const expected = {
  delegation_id: 'delegation-1',
  profile: 'phoenix_scout',
  provider: 'openai-codex',
  model: 'gpt-5.6-luna',
  thinking: 'medium',
  role_contract_hash: '1'.repeat(64),
  contract_hash: 'a'.repeat(64),
  context_manifest_hash: 'b'.repeat(64),
  context_hash: 'c'.repeat(64),
  tools_hash: 'd'.repeat(64),
  authority_hash: '2'.repeat(64),
  observed_tools: [],
  output_budget_chars: 4000,
};

function validReceipt(overrides = {}) {
  return createExecutionReceipt({
    ...expected,
    runtime: 'omp', runtime_version: '16.4.6',
    started_at: '2026-07-12T17:00:00.000Z', finished_at: '2026-07-12T17:00:01.000Z',
    start_observed: true, end_observed: true, exit_code: 0, interrupted: false, stop_reason: 'stop', runtime_error: null,
    result_bytes: Buffer.from('{"ok":true}\n'),
    usage: { status: 'complete', input: 10, output: 5, cache_read: 2, cache_write: 0, reasoning: 1, total: 17, raw_event_count: 1, monetary_status: 'complete', monetary_total: 0.01, currency: 'USD', raw_cost_events: [{ total: 0.01 }] },
    raw_events_hash: 'e'.repeat(64), raw_event_count: 4,
    tool_calls: [],
    ...overrides,
  });
}

test('complete controller-owned receipt verifies against frozen bindings', () => {
  const receipt = validReceipt();
  assert.equal(verifyExecutionReceipt(receipt, expected).ok, true);
});

test('tampering every governed binding fails closed', () => {
  const mutations = [
    receipt => { receipt.route.model = 'gpt-5.6-sol'; },
    receipt => { receipt.route.thinking = 'low'; },
    receipt => { receipt.role_contract_hash = 'f'.repeat(64); },
    receipt => { receipt.contract_hash = 'f'.repeat(64); },
    receipt => { receipt.context_hash = 'f'.repeat(64); },
    receipt => { receipt.tools_hash = 'f'.repeat(64); },
    receipt => { receipt.authority_hash = 'f'.repeat(64); },
    receipt => { receipt.result.hash = 'f'.repeat(64); },
    receipt => { receipt.lifecycle.end_observed = false; },
    receipt => { receipt.lifecycle.stop_reason = 'error'; receipt.lifecycle.runtime_error = 'usage_limit_reached'; },
    receipt => { receipt.usage.status = 'unknown'; },
  ];
  for (const mutate of mutations) {
    const receipt = structuredClone(validReceipt());
    mutate(receipt);
    resealReceipt(receipt);
    assert.equal(verifyExecutionReceipt(receipt, expected).ok, false);
  }
});

test('over-budget output and interrupted lifecycle cannot be admitted', () => {
  const over = validReceipt({ result_bytes: Buffer.alloc(4001, 65) });
  assert.equal(verifyExecutionReceipt(over, expected).ok, false);
  const interrupted = validReceipt({ end_observed: false, interrupted: true, exit_code: null });
  assert.equal(verifyExecutionReceipt(interrupted, expected).ok, false);
});
