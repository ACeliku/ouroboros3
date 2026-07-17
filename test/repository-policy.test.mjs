import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REPOSITORY_POLICY,
  isAllowedTrackedPath,
  scanSecretText,
  verifyEol,
} from '../lib/repository-policy.mjs';

test('tracked-file policy is explicit and default-deny', () => {
  assert.equal(DEFAULT_REPOSITORY_POLICY.policy_id, 'ouroboros3-repository-surface-v2');
  assert.equal(isAllowedTrackedPath('STATE.json'), true);
  assert.equal(isAllowedTrackedPath('lib/event-ledger.mjs'), true);
  assert.equal(isAllowedTrackedPath('.github/workflows/ci.yml'), true);
  assert.equal(isAllowedTrackedPath('packets/kp-005-campaign-benchmark/packet.json'), true);
  assert.equal(isAllowedTrackedPath('registry/routes.json'), true);
  assert.equal(isAllowedTrackedPath('contracts/event.schema.json'), true);
  assert.equal(isAllowedTrackedPath('knowledge-packets/kp-002/file.json'), false);
  assert.equal(isAllowedTrackedPath('private/runtime/receipt.json'), false);
  assert.equal(isAllowedTrackedPath('.env.production'), false);
  assert.equal(isAllowedTrackedPath('surprise-root.bin'), false);
});

test('secret scanner finds credentials without treating placeholders as secrets', () => {
  const keyName = ['OPENAI', 'API', 'KEY'].join('_');
  const secretValue = ['sk', 'live-secret-value-123456789'].join('-');
  assert.equal(scanSecretText(`${keyName}=${secretValue}`).length > 0, true);
  assert.equal(scanSecretText('OPENAI_API_KEY=<redacted>').length, 0);
});

test('EOL policy requires LF for every tracked text file', () => {
  assert.deepEqual(verifyEol('lib/a.mjs', Buffer.from('a\nb\n')), []);
  assert.match(verifyEol('lib/a.mjs', Buffer.from('a\r\nb\r\n'))[0], /CRLF/);
  assert.deepEqual(verifyEol('scripts/run.cmd', Buffer.from('a\nb\n')), []);
  assert.match(verifyEol('scripts/run.cmd', Buffer.from('a\r\nb\r\n'))[0], /CRLF/);
});
