import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRepoExcerpt, verifyRepoScoutOutput } from '../lib/repo-scout-verifier.mjs';

test('repo scout verifier accepts valid excerpt handles and rejects tampering', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-repo-scout-'));
  try {
    await writeFile(path.join(root, 'README.md'), 'one\ntwo\nthree\n');
    const evidence = await createRepoExcerpt(root, 'README.md', 2, 3);
    const accepted = await verifyRepoScoutOutput({
      snapshotRoot: root,
      output: {
        task_status: 'completed',
        findings: [
          {
            finding_id: 'F001',
            disposition: 'supported',
            claim: 'The snapshot contains the second and third lines.',
            evidence: [evidence],
          },
        ],
        requested_escalation_reason: null,
      },
    });
    assert.equal(accepted.pass, true);
    assert.equal(accepted.verified_handles, 1);

    const rejected = await verifyRepoScoutOutput({
      snapshotRoot: root,
      output: {
        task_status: 'completed',
        findings: [
          {
            finding_id: 'F001',
            disposition: 'supported',
            claim: 'The snapshot contains the second and third lines.',
            evidence: [{ ...evidence, excerpt_sha256: '0'.repeat(64) }],
          },
        ],
        requested_escalation_reason: null,
      },
    });
    assert.equal(rejected.pass, false);
    assert.match(rejected.errors[0], /excerpt hash mismatch/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
