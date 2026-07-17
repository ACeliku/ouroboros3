import assert from 'node:assert/strict';
import test from 'node:test';

import { hashObject } from '../lib/canonical.mjs';
import {
  loadS8TargetDocuments,
  syntheticCutoverReceipt,
  validateArchiveFinalAnchor,
  validateCutoverReceipt,
  validateS8Preflight,
  validateS8SourceDocuments,
  validateS8TargetDocuments,
} from '../scripts/verify-s8-target.mjs';

const documents = loadS8TargetDocuments(process.cwd());
const expected = {
  firstPushCommit: 'a'.repeat(40),
  v1AnchorParent: 'a2e4c1950aaf0a1f302c891ae292d18ef8d517f5',
  v1AnchorCommit: 'b'.repeat(40),
  corpus: { packets: 4, atoms: 24, artifacts: 11 },
};

function receiptFixture() {
  return syntheticCutoverReceipt();
}

function reseal(receipt) {
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  return receipt;
}

test('S8 source closure and immutable preflight pass before external action', () => {
  assert.deepEqual(validateS8SourceDocuments(documents), []);
  assert.deepEqual(validateS8Preflight(documents.preflight), []);
});

test('S8 target rejects the observed pre-cutover repository', () => {
  const errors = validateS8TargetDocuments(documents).join('; ');
  assert.match(errors, /target lifecycle differs/);
  assert.match(errors, /cutover receipt is missing/);
  assert.match(errors, /cutover declaration is missing/);
});

test('synthetic complete cutover receipt passes the frozen pure validator', () => {
  assert.deepEqual(validateCutoverReceipt(receiptFixture(), expected), []);
});

for (const [label, mutate, pattern] of [
  ['public Ouroboros3', value => { value.ouroboros3.visibility = 'PUBLIC'; }, /first-push/],
  ['archived Ouroboros3', value => { value.ouroboros3.archived = true; }, /first-push/],
  ['wrong remote', value => { value.ouroboros3.remote = 'upstream'; }, /first-push/],
  ['wrong refspec', value => { value.ouroboros3.first_push_refspec = '--all'; }, /first-push/],
  ['force push', value => { value.ouroboros3.force = true; }, /first-push/],
  ['delete push', value => { value.ouroboros3.delete = true; }, /first-push/],
  ['mirror push', value => { value.ouroboros3.mirror = true; }, /first-push/],
  ['wrong remote head', value => { value.ouroboros3.first_push_remote_main = 'f'.repeat(40); }, /first-push/],
  ['queued CI', value => { value.ouroboros3.first_push_ci.status = 'queued'; }, /CI/],
  ['failed CI', value => { value.ouroboros3.first_push_ci.conclusion = 'failure'; }, /CI/],
  ['wrong CI head', value => { value.ouroboros3.first_push_ci.head_sha = 'f'.repeat(40); }, /CI/],
  ['unarchived v1', value => { value.v1.archived = false; }, /v1 anchor/],
  ['public v1', value => { value.v1.visibility = 'PUBLIC'; }, /v1 anchor/],
  ['wrong anchor parent', value => { value.v1.anchor_parent = 'f'.repeat(40); }, /v1 anchor/],
  ['wrong anchor remote', value => { value.v1.remote_main = 'f'.repeat(40); }, /v1 anchor/],
  ['old vault default', value => { value.vault.default_repo = 'B:/MythiPiPhonenix'; }, /PhoenixVault/],
  ['wrong vault census', value => { value.vault.projection.atom_notes = 23; }, /PhoenixVault/],
  ['model request', value => { value.request_boundary.model_requests = 1; }, /model_requests/],
  ['known-zero HTTP', value => { value.request_boundary.raw_http_requests = 0; }, /raw HTTP/],
]) {
  test(`S8 receipt rejects ${label}`, () => {
    const receipt = receiptFixture();
    mutate(receipt);
    reseal(receipt);
    assert.match(validateCutoverReceipt(receipt, expected).join('; '), pattern);
  });
}

test('S8 receipt rejects a stale hash independently of field semantics', () => {
  const receipt = receiptFixture();
  receipt.recorded_at = '2026-07-17T14:00:00+02:00';
  assert.match(validateCutoverReceipt(receipt, expected).join('; '), /receipt hash/);
});

test('archive final anchor retains imported source commit and binds the receipt', () => {
  const receipt = receiptFixture();
  const archive = {
    archive_commit: expected.v1AnchorParent,
    declared_read_only: true,
    history_rewrite_forbidden: true,
    final_anchor: {
      remote_url: receipt.v1.remote_url,
      commit: receipt.v1.anchor_commit,
      notice: {
        path: receipt.v1.notice.path,
        sha256: receipt.v1.notice.sha256,
      },
      remote_visibility: 'PRIVATE',
      remote_archived: true,
      receipt: {
        ref: 'packets/kp-009-cutover/evidence/cutover-receipt.json',
        sha256: receipt.receipt_hash,
      },
    },
  };
  assert.deepEqual(validateArchiveFinalAnchor(archive, receipt), []);
  archive.archive_commit = receipt.v1.anchor_commit;
  assert.match(validateArchiveFinalAnchor(archive, receipt).join('; '), /imported v1 archive/);
});

test('archive final anchor rejects notice and receipt drift', () => {
  const receipt = receiptFixture();
  const archive = {
    archive_commit: expected.v1AnchorParent,
    declared_read_only: true,
    history_rewrite_forbidden: true,
    final_anchor: {
      remote_url: receipt.v1.remote_url,
      commit: receipt.v1.anchor_commit,
      notice: {
        path: 'ARCHIVE-OLD.md',
        sha256: receipt.v1.notice.sha256,
      },
      remote_visibility: 'PRIVATE',
      remote_archived: true,
      receipt: {
        ref: 'packets/kp-009-cutover/evidence/cutover-receipt.json',
        sha256: receipt.receipt_hash,
      },
    },
  };
  assert.match(validateArchiveFinalAnchor(archive, receipt).join('; '), /final-anchor/);
});

test('S8 preflight rejects a pre-existing target repository', () => {
  const preflight = structuredClone(documents.preflight);
  preflight.github.ouroboros3_exists = true;
  preflight.receipt_hash = hashObject(preflight, ['receipt_hash']);
  assert.match(validateS8Preflight(preflight).join('; '), /GitHub boundary/);
});

test('S8 preflight rejects a changed v1 or vault boundary', () => {
  const preflight = structuredClone(documents.preflight);
  preflight.local.v1_ahead = 0;
  preflight.local.vault_default_repo = 'B:/ouroboros3';
  preflight.receipt_hash = hashObject(preflight, ['receipt_hash']);
  assert.match(validateS8Preflight(preflight).join('; '), /local boundary/);
});
