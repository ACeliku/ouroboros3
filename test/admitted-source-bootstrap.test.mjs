import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureAdmittedSourceCheckout,
  loadAdmittedSourceProtocol,
  validateAdmittedSourceProtocol,
} from '../lib/admitted-source-bootstrap.mjs';

test('source bootstrap reuses and verifies the exact admitted benchmark checkout', () => {
  const protocol = loadAdmittedSourceProtocol(process.cwd());
  const result = ensureAdmittedSourceCheckout(process.cwd(), { allowNetwork: false });
  assert.equal(result.action, 'verified_existing');
  assert.equal(result.commit, protocol.source.commit);
  assert.equal(result.candidate_count, 10);
  assert.equal(result.clean, true);
  assert.equal(result.detached_head, true);
  assert.equal(result.model_requests, 0);
  assert.equal(result.benchmark_runs, 0);
});

test('admitted source protocol rejects repository, commit, license, and candidate drift', () => {
  const protocol = loadAdmittedSourceProtocol(process.cwd());
  for (const mutate of [
    value => { value.source.repository = 'https://example.invalid/source.git'; },
    value => { value.source.commit = '0'.repeat(40); },
    value => { value.source.license_sha256 = '0'.repeat(64); },
    value => { value.candidates.pop(); },
  ]) {
    const changed = structuredClone(protocol);
    mutate(changed);
    assert.throws(() => validateAdmittedSourceProtocol(changed), /admitted source protocol rejected/);
  }
});
