import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { atomicWrite, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  buildSyntheticCandidateTelemetry,
  loadCandidateTelemetrySchemas,
  replayCandidateTelemetry,
} from '../lib/delegation-telemetry-candidate.mjs';
import { simulateSequentialJointCampaign } from '../lib/delegation-campaign-simulation.mjs';

if (process.argv.length !== 2) throw new Error('candidate instrumentation builder accepts no arguments');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packetRoot = path.join(root, 'knowledge-packets', 'kp-007-delegation-instrumentation');
const outputRoot = path.join(packetRoot, 'evidence', 'synthetic-replay-v1');
const packet = JSON.parse(await readFile(path.join(packetRoot, 'packet.json'), 'utf8'));
const schemas = await loadCandidateTelemetrySchemas();
const fixture = buildSyntheticCandidateTelemetry(packet.source_commit);
const replay = replayCandidateTelemetry(fixture.records, fixture.boundary, schemas);
const simulation = simulateSequentialJointCampaign({
  seed: 0x64006400,
  replicates: 256,
  design: {
    calibration_tasks: 8,
    confirmation_tasks: 16,
    sentinel_tasks: 8,
    sentinel_interval: 2,
    calibration_accuracy_floor: -0.05,
    confirmation_accuracy_floor: -0.05,
    maximum_cost_ratio: 1,
  },
  scenarios: [
    {
      id: 'sparse-economics-screen',
      baseline: { id: 'baseline', success_probability: 0.7, mean_complete_cost: 1 },
      candidates: [
        { id: 'cheap-harmful', success_probability: 0.5, mean_complete_cost: 0.7 },
        { id: 'cheap-neutral', success_probability: 0.7, mean_complete_cost: 0.8 },
        { id: 'accurate-expensive', success_probability: 0.85, mean_complete_cost: 1.2 },
      ],
      sentinel_overrides: [],
    },
    {
      id: 'interaction-regression',
      baseline: { id: 'baseline', success_probability: 0.7, mean_complete_cost: 1 },
      candidates: [
        { id: 'joint-a', success_probability: 0.75, mean_complete_cost: 0.9 },
        { id: 'joint-b', success_probability: 0.8, mean_complete_cost: 0.8 },
        { id: 'joint-c', success_probability: 0.82, mean_complete_cost: 0.75 },
      ],
      sentinel_overrides: [{ after_accepted_count: 2, success_probability: 0.45 }],
    },
  ],
});

const recordsDocument = {
  schema_version: 1,
  kind: 'delegation-telemetry-candidate-fixture-v1',
  boundary: fixture.boundary,
  records: fixture.records,
};
const files = {
  'records.json': Buffer.from(`${JSON.stringify(recordsDocument, null, 2)}\n`),
  'replay.json': Buffer.from(`${JSON.stringify(replay, null, 2)}\n`),
  'simulation.json': Buffer.from(`${JSON.stringify(simulation, null, 2)}\n`),
};
for (const [name, bytes] of Object.entries(files)) await atomicWrite(path.join(outputRoot, name), bytes);
const manifest = {
  schema_version: 1,
  kind: 'delegation-instrumentation-candidate-manifest-v1',
  packet_id: packet.kp_id,
  source_commit: packet.source_commit,
  record_types: fixture.records.map(record => record.record_type),
  files: Object.entries(files).map(([name, bytes]) => ({ path: name, sha256: sha256(bytes) })),
  model_requests: 0,
  benchmark_runs: 0,
  candidate_only: true,
  manifest_sha256: '',
};
manifest.manifest_sha256 = hashObject(manifest, ['manifest_sha256']);
await atomicWrite(path.join(outputRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({
  status: 'pass',
  packet_id: packet.kp_id,
  record_count: fixture.records.length,
  replay_sha256: replay.replay_sha256,
  simulation_sha256: simulation.simulation_sha256,
  manifest_sha256: manifest.manifest_sha256,
  model_requests: 0,
})}\n`);
