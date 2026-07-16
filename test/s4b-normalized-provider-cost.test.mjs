import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  NORMALIZED_PROVIDER_COST_POLICY_HASH,
  NORMALIZED_PROVIDER_COST_POLICY_REF,
  projectNativeCodexUsage,
  projectNormalizedProviderCost,
  projectOmpReceiptUsage,
  projectOmpReceipts,
  validateNormalizedProviderCostPolicy,
} from '../lib/normalized-provider-cost.mjs';

const policy = JSON.parse(await readFile(new URL('../registry/routes.json', import.meta.url), 'utf8'));

test('normalized provider cost derives its identity from the canonical routes registry', () => {
  assert.equal(NORMALIZED_PROVIDER_COST_POLICY_REF, 'registry/routes.json');
  assert.equal(NORMALIZED_PROVIDER_COST_POLICY_HASH, sha256(canonical(policy)));
  assert.deepEqual(validateNormalizedProviderCostPolicy(policy), []);
  const changed = structuredClone(policy);
  changed.routes[0].rates.input += 0.01;
  assert.match(validateNormalizedProviderCostPolicy(changed).join('; '), /hash mismatch|rate mismatch/);
});

test('all three admitted routes project their exact per-million component rates', () => {
  const expected = new Map([
    ['gpt-5.6-luna', 8.35],
    ['gpt-5.6-terra', 20.875],
    ['gpt-5.6-sol', 41.75],
  ]);
  for (const [model, total] of expected) {
    const projection = projectNormalizedProviderCost(policy, {
      model, input: 1_000_000, output: 1_000_000, cache_read: 1_000_000, cache_write: 1_000_000,
    });
    assert.equal(projection.status, 'complete');
    assert.equal(projection.total_usd, total);
    assert.equal(projection.policy_canonical_sha256, NORMALIZED_PROVIDER_COST_POLICY_HASH);
  }
});

test('native Codex usage separates cached input before projection', () => {
  const projection = projectNativeCodexUsage(policy, 'gpt-5.6-luna', {
    input_tokens: 1000,
    cached_input_tokens: 400,
    output_tokens: 200,
  });
  assert.equal(projection.status, 'complete');
  assert.equal(projection.components.input.tokens, 600);
  assert.equal(projection.components.cache_read.tokens, 400);
  assert.equal(projection.components.cache_write.tokens, 0);
  assert.equal(projection.total_usd, 0.00184);
});

test('complete OMP receipt usage projects per request and as a receipt bundle', () => {
  const receipt = {
    receipt_hash: 'a'.repeat(64),
    route: { model: 'gpt-5.6-terra' },
    usage: { status: 'complete', input: 100, output: 50, cache_read: 20, cache_write: 10 },
  };
  const request = projectOmpReceiptUsage(policy, receipt);
  const bundle = projectOmpReceipts(policy, [receipt, { ...receipt, receipt_hash: 'b'.repeat(64) }]);
  assert.equal(request.status, 'complete');
  assert.equal(bundle.status, 'complete');
  assert.equal(bundle.requests.length, 2);
  assert.equal(bundle.total_usd, request.total_usd * 2);
  assert.equal(bundle.actual_subscription_spend_status, 'unknown');
});

test('missing, incomplete, invalid, and unpriced usage remains unknown rather than zero', () => {
  const incomplete = projectOmpReceiptUsage(policy, { route: { model: 'gpt-5.6-luna' }, usage: { status: 'unknown' } });
  const invalid = projectNativeCodexUsage(policy, 'gpt-5.6-luna', {
    input_tokens: 10, cached_input_tokens: 11, output_tokens: 1,
  });
  const unpriced = projectNormalizedProviderCost(policy, {
    model: 'gpt-5.6-unadmitted', input: 1, output: 1, cache_read: 0, cache_write: 0,
  });
  const missing = projectOmpReceipts(policy, []);
  const malformedPolicy = projectNormalizedProviderCost(undefined, {
    model: 'gpt-5.6-luna', input: 1, output: 1, cache_read: 0, cache_write: 0,
  });
  for (const result of [incomplete, invalid, unpriced, missing, malformedPolicy]) {
    assert.equal(result.status, 'unknown');
    assert.equal(result.total_usd, null);
    assert.notEqual(result.errors.length, 0);
  }
});
