import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { gradeDjangoOutput } from '../lib/swe-bench-calibration.mjs';
import {
  independentlyGradeDjangoFixture,
  independentlyVerifySweProbeArchive,
} from '../lib/swe-bench-calibration-replay.mjs';

test('independent Django parser agrees on pass, fail, error, skip, and missing identities', () => {
  const grading = {
    FAIL_TO_PASS: ['test_fix (suite.Case)', 'test_second (suite.Case)'],
    PASS_TO_PASS: ['test_keep (suite.Case)', 'test_missing (suite.Case)'],
  };
  const output = [
    "+ : '>>>>> Start Test Output'",
    'test_fix (suite.Case) ... ok',
    'test_second (suite.Case) ... FAIL',
    'test_keep (suite.Case) ... OK',
    'test_irrelevant (suite.Case) ... skipped',
    "+ : '>>>>> End Test Output'",
  ].join('\n');
  assert.deepEqual(independentlyGradeDjangoFixture(output, grading), gradeDjangoOutput(output, grading));
});

test('independent parser fails closed without ordered output markers', () => {
  assert.throws(() => independentlyGradeDjangoFixture('test_x ... ok', { FAIL_TO_PASS: ['test_x'], PASS_TO_PASS: [] }), /markers/);
});

test('independent archive replay rejects mutation, extras, and cleanup drift', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'e1-057-replay-'));
  try {
    const payload = Buffer.from('retained evidence');
    await writeFile(path.join(root, 'payload.bin'), payload);
    const manifest = {
      schema_version: 1,
      kind: 'fixture',
      files: [{ ref: 'payload.bin', bytes: payload.length, sha256: sha256(payload) }],
      archive_manifest_hash: '',
    };
    manifest.archive_manifest_hash = hashObject(manifest, ['archive_manifest_hash']);
    const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
    const cleanup = { containers_removed: true, errors: [] };
    await writeFile(path.join(root, 'pre-cleanup-manifest.json'), manifestBytes);
    await writeFile(path.join(root, 'cleanup.json'), `${JSON.stringify(cleanup, null, 2)}\n`);
    const observation = {
      archive: {
        pre_cleanup_manifest_sha256: sha256(manifestBytes),
        pre_cleanup_manifest_bytes: manifestBytes.length,
        pre_cleanup_manifest_hash: manifest.archive_manifest_hash,
      },
      cleanup,
    };
    const verified = await independentlyVerifySweProbeArchive({ archiveRoot: root, observation });
    assert.equal(verified.file_count, 1);
    await writeFile(path.join(root, 'extra.bin'), 'unsealed');
    await assert.rejects(
      independentlyVerifySweProbeArchive({ archiveRoot: root, observation }),
      /omitted or extra/,
    );
    await rm(path.join(root, 'extra.bin'));
    const changed = structuredClone(observation);
    changed.cleanup = { containers_removed: false, errors: [] };
    await assert.rejects(
      independentlyVerifySweProbeArchive({ archiveRoot: root, observation: changed }),
      /cleanup binding/,
    );
    assert.notEqual(canonical(changed.cleanup), canonical(cleanup));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
