import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sha256 } from '../lib/canonical.mjs';
import { sealPacket, verifyPacketSeal } from '../lib/kp-seal.mjs';

test('packet seal binds the root atom schema and detects post-closure metadata rewrites', async () => {
  const repositoryRoot = await mkdtemp(path.join(os.tmpdir(), 'mythipi-seal-test-'));
  try {
    const root = path.join(repositoryRoot, 'packets', 'kp-999-test');
    const schemaBytes = await readFile(new URL('../contracts/atom.schema.json', import.meta.url));
    await mkdir(path.join(repositoryRoot, 'contracts'), { recursive: true });
    await mkdir(path.join(root, 'atoms'), { recursive: true });
    await writeFile(path.join(repositoryRoot, 'contracts', 'atom.schema.json'), schemaBytes);
    await writeFile(path.join(root, 'packet.json'), `${JSON.stringify({
      kp_id: 'kp-999-test',
      status: 'complete',
      closure_sha256: null,
      atom_schema: {
        version: 1,
        ref: 'contracts/atom.schema.json',
        sha256: sha256(schemaBytes),
      },
    })}\n`);
    await writeFile(path.join(root, 'SUMMARY.md'), '# Summary\n');
    await writeFile(path.join(root, 'atoms', 'A.json'), '{"value":1}\n');
    const seal = await sealPacket(root);
    assert.deepEqual(seal.schema_binding, {
      version: 1,
      ref: 'contracts/atom.schema.json',
      sha256: sha256(schemaBytes),
    });
    assert.equal((await verifyPacketSeal(root)).ok, true);
    const packet = JSON.parse(await readFile(path.join(root, 'packet.json'), 'utf8'));
    packet.status = 'active';
    await writeFile(path.join(root, 'packet.json'), `${JSON.stringify(packet)}\n`);
    assert.equal((await verifyPacketSeal(root)).ok, false);
  } finally {
    await rm(repositoryRoot, { recursive: true, force: true });
  }
});
