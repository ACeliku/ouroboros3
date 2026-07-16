import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOmpAccountCapacityJson, parseOmpCapacity } from '../lib/omp-capacity.mjs';

test('capacity preflight rejects any exhausted active quota window', () => {
  const result = parseOmpCapacity(`Openai Codex — 1 account\n  5 hours  100.0% used · resets in 3h37m\n  7 days 73.0% used · resets in 5d19h\ncapacity: 5h → 1.00/1 account used (0.00× quota left) · 7d → 0.73/1 account used (0.27× quota left)\n`);
  assert.equal(result.available, false);
  assert.equal(result.used_percent, 100);
  assert.equal(result.resets_in, '3h37m');
  assert.equal(result.active_windows.length, 2);
});

test('capacity preflight admits complete positive multi-window quota', () => {
  const available = parseOmpCapacity(`Openai Codex — 1 account\n  5 hours  42.0% used · resets in 2h\n  7 days  71.0% used · resets in 4d\ncapacity: 5h → 0.42/1 account used (0.58× quota left) · 7d → 0.71/1 account used (0.29× quota left)\n`);
  assert.equal(available.available, true);
  assert.equal(available.limiting_window, '7d');
});

test('capacity preflight admits the provider current seven-day-only quota', () => {
  const available = parseOmpCapacity(`Usage · fetched 16.3s ago\n\nOpenai Codex — 1 account\n  ● account@example.com · plan: plus\n      ● 7 days  1.0% used · resets in 6d23h\n  capacity: 7d → 0.01/1 account used (0.99× quota left)\n`);
  assert.equal(available.available, true);
  assert.deepEqual(available.active_windows, [{
    window: '7d',
    used_percent: 1,
    resets_in: '6d23h',
    quota_left_fraction: 0.99,
  }]);
});

test('capacity preflight fails incomplete or unknown output closed', () => {
  const incomplete = parseOmpCapacity(`Openai Codex — 1 account\n  7 days  1.0% used · resets in 6d23h\ncapacity: 5h → 0.01/1 account used (0.99× quota left)\n`);
  assert.equal(incomplete.available, false);
  assert.equal(incomplete.status, 'unknown');
  assert.equal(parseOmpCapacity('unexpected output').available, false);
});

function usageFixture(overrides = {}) {
  const report = {
    provider: 'openai-codex',
    fetchedAt: 1_000_000,
    limits: [{
      id: 'openai-codex:primary',
      status: 'ok',
      amount: { usedFraction: 0.25, remainingFraction: 0.75 },
    }],
    resetCredits: { availableCount: 1 },
    metadata: {
      allowed: true,
      limitReached: false,
      email: 'must-not-survive@example.com',
      accountId: 'secret-account-id',
    },
    ...overrides,
  };
  return { reports: [{ ...report, fetchedAt: 100 }, report] };
}

test('exact-account JSON capacity selects ordinal and strips identity', () => {
  const result = parseOmpAccountCapacityJson(usageFixture(), {
    accountOrdinal: 2,
    nowMs: 1_020_000,
    maxAgeSeconds: 30,
  });
  assert.equal(result.available, true);
  assert.equal(result.account_ordinal, 2);
  assert.equal(result.remaining_fraction, 0.75);
  assert.equal(result.report_age_seconds, 20);
  assert.equal(result.account_identity_retained, false);
  assert.equal(JSON.stringify(result).includes('must-not-survive'), false);
  assert.equal(JSON.stringify(result).includes('secret-account-id'), false);
});

test('exact-account JSON capacity fails stale, exhausted, wrong-ordinal, and malformed reports closed', () => {
  assert.equal(parseOmpAccountCapacityJson(usageFixture(), {
    accountOrdinal: 2, nowMs: 1_400_001, maxAgeSeconds: 300,
  }).available, false);
  assert.equal(parseOmpAccountCapacityJson(usageFixture({
    limits: [{
      id: 'openai-codex:primary', status: 'ok',
      amount: { usedFraction: 1, remainingFraction: 0 },
    }],
    metadata: { allowed: true, limitReached: true },
  }), { accountOrdinal: 2, nowMs: 1_020_000 }).available, false);
  assert.equal(parseOmpAccountCapacityJson(usageFixture(), {
    accountOrdinal: 3, nowMs: 1_020_000,
  }).available, false);
  assert.equal(parseOmpAccountCapacityJson('{', {
    accountOrdinal: 2, nowMs: 1_020_000,
  }).available, false);
});
