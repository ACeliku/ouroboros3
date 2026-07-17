import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  buildSweModelAdjudication, SWE_MODEL_ADJUDICATION_PROTOCOL_REF,
} from '../lib/swe-bench-model-adjudication.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2];
if (!['--run', '--verify'].includes(mode)) throw new Error('expected --run or --verify');

const implementationRefs = [
  'lib/verifier-owned-state.mjs',
  'lib/swe-bench-model-calibration.mjs',
  'lib/swe-bench-model-adjudication.mjs',
  'scripts/adjudicate-swe-bench-model-calibration.mjs',
  'test/swe-bench-model-adjudication.test.mjs',
  'package.json',
];
const implementationCommit = execFileSync('git', [
  'log', '-1', '--format=%H', '--', ...implementationRefs,
], { cwd: root, encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(implementationCommit)) throw new Error('implementation commit unavailable');

const built = await buildSweModelAdjudication({ root, implementationCommit });
const evidenceRoot = path.join(root, built.protocol.output.evidence_root);
const values = {
  'adjudication.json': built.adjudication,
  'independent-replay.json': built.replay,
};
const bytesByName = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, Buffer.from(`${JSON.stringify(value, null, 2)}\n`)]));
const artifacts = Object.entries(bytesByName).sort(([a], [b]) => a.localeCompare(b)).map(([name, bytes]) => ({
  ref: `${built.protocol.output.evidence_root}/${name}`,
  bytes: bytes.length,
  sha256: sha256(bytes),
}));
const manifest = {
  schema_version: 1,
  kind: 'swe-bench-single-model-adjudication-manifest-v1',
  experiment_id: built.protocol.experiment_id,
  implementation_commit: implementationCommit,
  protocol_ref: SWE_MODEL_ADJUDICATION_PROTOCOL_REF,
  protocol_hash: sha256(canonical(built.protocol)),
  disposition: built.adjudication.disposition,
  source_observation_hash: built.adjudication.source.observation_hash,
  reward: built.adjudication.verifier.reward,
  adjudication_model_requests: 0,
  artifacts,
  manifest_hash: '',
};
manifest.manifest_hash = hashObject(manifest, ['manifest_hash']);
const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);

if (mode === '--run') {
  await mkdir(evidenceRoot, { recursive: false });
  for (const [name, bytes] of Object.entries(bytesByName)) {
    await writeFile(path.join(evidenceRoot, name), bytes, { flag: 'wx' });
  }
  await writeFile(path.join(evidenceRoot, 'manifest.json'), manifestBytes, { flag: 'wx' });
} else {
  for (const [name, bytes] of Object.entries({ ...bytesByName, 'manifest.json': manifestBytes })) {
    const retained = await readFile(path.join(evidenceRoot, name));
    if (!retained.equals(bytes)) throw new Error(`retained E1-063 evidence drift: ${name}`);
  }
}

console.log(JSON.stringify({
  mode: mode.slice(2),
  disposition: manifest.disposition,
  reward: manifest.reward,
  model_requests: manifest.adjudication_model_requests,
  source_model_requests: built.adjudication.execution.retained_model_requests,
  route: built.adjudication.execution.actual_route,
  git_history_exposed: built.adjudication.interpretation_limits.git_history_exposed,
  replay_hash: built.replay.replay_hash,
  manifest_hash: manifest.manifest_hash,
}));
