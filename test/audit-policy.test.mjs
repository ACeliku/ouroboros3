import test from 'node:test';
import assert from 'node:assert/strict';
import { auditEarlyStopEvaluation, deriveInfrastructureFailure, planBranchAudit } from '../lib/audit-policy.mjs';

function report(overrides = {}) {
  return {
    order: ['candidate', 'baseline'],
    branch_metrics: { candidate: {} },
    branch_receipt_hashes: { candidate: 'a' },
    branch_evaluation_hashes: { candidate: 'b' },
    comparison: {
      disposition: 'INCONCLUSIVE',
      failures: ['paired execution stopped after infrastructure failure'],
    },
    ...overrides,
  };
}

test('audit plan admits exactly the randomized first branch for an intentional early stop', () => {
  assert.deepEqual(planBranchAudit(report()), {
    earlyStop: true,
    failedMode: 'candidate',
    requiredModes: ['candidate'],
    errors: [],
  });
});

test('audit plan rejects omitted, extra, or reordered branch records', () => {
  assert.ok(planBranchAudit(report({ branch_receipt_hashes: {} })).errors.length > 0);
  assert.ok(planBranchAudit(report({ branch_metrics: { candidate: {}, baseline: {} } })).errors.length > 0);
  assert.ok(planBranchAudit(report({ order: ['candidate', 'candidate'] })).errors.length > 0);
});

test('early-stop audit derives ambient tool authority from raw RPC state', () => {
  const rawRows = [{
    direction: 'in',
    frame: {
      type: 'response', command: 'get_state', success: true,
      data: { dumpTools: [{ name: 'generate_image' }] },
    },
  }];
  const cause = 'ambient OMP tools are present before controller registration: generate_image';
  assert.equal(deriveInfrastructureFailure(rawRows, { lifecycle: { interrupted: true } }), cause);
  assert.deepEqual(auditEarlyStopEvaluation({
    evaluation: { failure_class: 'infrastructure', accepted: false, verifier_executed: false, errors: [cause] },
    receiptCheck: { ok: false, errors: ['lifecycle is incomplete or interrupted', 'result is empty'] },
    rawRows,
    receipt: { lifecycle: { interrupted: true } },
  }), []);
});

test('early-stop audit rejects a clean receipt or falsely accepted evaluation', () => {
  const errors = auditEarlyStopEvaluation({
    evaluation: { failure_class: null, accepted: true, verifier_executed: true, errors: [] },
    receiptCheck: { ok: true, errors: [] },
    rawRows: [],
    receipt: { lifecycle: { interrupted: false } },
  });
  assert.ok(errors.length >= 3);
});

test('early-stop audit still rejects receipt binding or integrity errors', () => {
  const cause = 'runtime receipt was interrupted before admissible completion';
  const errors = auditEarlyStopEvaluation({
    evaluation: { failure_class: 'infrastructure', accepted: false, verifier_executed: false, errors: [cause] },
    receiptCheck: { ok: false, errors: ['lifecycle is incomplete or interrupted', 'context_hash binding mismatch'] },
    rawRows: [],
    receipt: { lifecycle: { interrupted: true } },
  });
  assert.deepEqual(errors, ['receipt context_hash binding mismatch']);
});
