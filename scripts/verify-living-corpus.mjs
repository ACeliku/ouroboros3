import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { loadKnowledgeCorpus, rebuildCorpusProjection, sha256 } from '../lib/relational-foundation.mjs';
import { ingestPreservedRuns, queryRunReconciliation } from '../lib/run-projection.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packetsRoot = path.join(root, 'packets');
const ddl = path.join(root, 'contracts', 'sqlite-v1.sql');
const requireRuns = process.argv.includes('--require-runs');
const temp = await mkdtemp(path.join(os.tmpdir(), 'ouroboros3-living-corpus-'));

try {
  const packetDirectories = (await readdir(packetsRoot, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && /^kp-[0-9]{3}-/.test(entry.name));
  const corpus = await loadKnowledgeCorpus(packetsRoot);
  const first = path.join(temp, 'first.sqlite');
  const second = path.join(temp, 'second.sqlite');
  await rebuildCorpusProjection(first, ddl, corpus);
  await rebuildCorpusProjection(second, ddl, corpus);
  const firstHash = sha256(await readFile(first));
  const secondHash = sha256(await readFile(second));
  if (firstHash !== secondHash) throw new Error('whole-corpus rebuilds are not byte-identical');

  const runsRoot = path.join(root, 'runs');
  const runDb = path.join(temp, 'runs.sqlite');
  await rebuildCorpusProjection(runDb, ddl, corpus);
  const runs = existsSync(runsRoot) ? await ingestPreservedRuns(runDb, runsRoot) : [];
  if (requireRuns && runs.length === 0) throw new Error('preserved runs are required but unavailable');
  const reconciliation = queryRunReconciliation(runDb);
  const known = reconciliation.filter(row => row.receipt_total !== null);
  const mismatches = known.filter(row => Math.abs(row.receipt_total - row.raw_cost_total) > 1e-12);
  if (mismatches.length > 0) throw new Error(`raw receipt cost mismatch: ${mismatches.map(row => row.delegation_id).join(', ')}`);

  process.stdout.write(`${JSON.stringify({
    status: 'pass',
    build_packets: packetDirectories.length,
    corpus: {
      atomized_packets: corpus.packets.length,
      atoms: corpus.atoms.length,
      artifacts: corpus.artifacts.length,
    },
    clean_rebuild: { byte_identical: true, sqlite_sha256: firstHash },
    preserved_runs: {
      required: requireRuns,
      runs: runs.length,
      events: runs.reduce((total, run) => total + run.events, 0),
      receipts: reconciliation.length,
      known_cost_receipts: known.length,
      reconciled_receipts: known.length - mismatches.length,
      admitted_receipts: reconciliation.filter(row => row.receipt_admitted === 1).length,
      unadmitted_receipts: reconciliation.filter(row => row.receipt_admitted !== 1).length,
    },
  })}\n`);
} finally {
  await rm(temp, { recursive: true, force: true });
}
