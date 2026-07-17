import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH,
  LIFT_TENSOR_ANALYSIS_PROTOCOL_REF,
  runLiftTensorSimulation,
  validateLiftTensorAnalysisProtocol,
} from '../lib/lift-tensor-simulation.mjs';

const root = process.cwd();

function currentRef(ref) {
  return ref === 'config/paper-lift-tensor-environment-lock-v1.json'
    ? 'registry/paper-lift-tensor-environment-lock-v1.json'
    : ref;
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1] || null;
}

async function load(file) {
  const bytes = await readFile(path.resolve(root, currentRef(file)));
  return { bytes, value: JSON.parse(bytes.toString('utf8')) };
}

function relativeRef(file) {
  return path.relative(root, file).replaceAll('\\', '/');
}

async function sourceRecord(ref) {
  const bytes = await readFile(path.resolve(root, currentRef(ref)));
  return { ref, sha256: sha256(bytes), bytes: bytes.length };
}

async function writeOrVerify(file, bytes) {
  try {
    const existing = await readFile(file);
    if (!existing.equals(bytes)) throw new Error(`generated artifact drift: ${relativeRef(file)}`);
    return 'verified';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await atomicWrite(file, bytes);
    return 'written';
  }
}

const protocolLoaded = await load(LIFT_TENSOR_ANALYSIS_PROTOCOL_REF);
const environmentLoaded = await load(protocolLoaded.value.environment_lock.ref);
const errors = validateLiftTensorAnalysisProtocol(protocolLoaded.value, environmentLoaded.value);
if (sha256(protocolLoaded.bytes) !== 'd082741651073975bf3564e8db6e52c0c1f471a1157627eddc8657c1a68b5334'
  || protocolLoaded.bytes.length !== 10983) errors.push('lift-tensor protocol byte seal mismatch');
if (sha256(environmentLoaded.bytes) !== protocolLoaded.value.environment_lock.file_sha256
  || environmentLoaded.bytes.length !== protocolLoaded.value.environment_lock.bytes) {
  errors.push('lift-tensor environment byte seal mismatch');
}
if (process.version !== environmentLoaded.value.runtime.node
  || process.versions.v8 !== environmentLoaded.value.runtime.v8) {
  errors.push(`runtime differs from lock: observed ${process.version}/${process.versions.v8}`);
}
if (errors.length) throw new Error(`lift-tensor analysis rejection: ${[...new Set(errors)].join('; ')}`);

const outputArgument = argument('--output-root');
const outputRoot = outputArgument
  ? path.resolve(root, outputArgument)
  : path.resolve(root, protocolLoaded.value.raw_outputs.root);
const result = runLiftTensorSimulation(protocolLoaded.value);
if (result.tables.result_hash !== hashObject(result.tables, ['result_hash'])) {
  throw new Error('lift-tensor table result hash mismatch');
}
const rawBytes = Buffer.from(`${result.raw.map(record => canonical(record)).join('\n')}\n`);
const tableBytes = Buffer.from(`${JSON.stringify(result.tables, null, 2)}\n`);
const markdownBytes = Buffer.from(result.markdown);
const outputSpecs = [
  [protocolLoaded.value.raw_outputs.replicate_metrics, 'simulation_replicates', rawBytes],
  [protocolLoaded.value.raw_outputs.tables_json, 'appendix_tables', tableBytes],
  [protocolLoaded.value.raw_outputs.appendix_markdown, 'manuscript_table_projection', markdownBytes],
];
const artifacts = outputSpecs.map(([name, kind, bytes]) => ({
  ref: relativeRef(path.join(outputRoot, name)),
  kind,
  sha256: sha256(bytes),
  bytes: bytes.length,
}));
const sources = await Promise.all([
  sourceRecord(LIFT_TENSOR_ANALYSIS_PROTOCOL_REF),
  sourceRecord(protocolLoaded.value.environment_lock.ref),
  sourceRecord('lib/lift-tensor-statistics.mjs'),
  sourceRecord('lib/lift-tensor-simulation.mjs'),
  sourceRecord('scripts/run-lift-tensor-simulations.mjs'),
]);
const manifest = {
  schema_version: 1,
  kind: 'lift-tensor-simulation-manifest-v1',
  experiment_id: protocolLoaded.value.experiment_id,
  protocol_ref: LIFT_TENSOR_ANALYSIS_PROTOCOL_REF,
  protocol_canonical_sha256: LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH,
  environment_ref: protocolLoaded.value.environment_lock.ref,
  environment_canonical_sha256: protocolLoaded.value.environment_lock.canonical_sha256,
  runtime: {
    node: process.version,
    v8: process.versions.v8,
    platform: process.platform,
    arch: process.arch,
  },
  seed: protocolLoaded.value.appendix_tables.A3.seed,
  rng: protocolLoaded.value.appendix_tables.A3.rng,
  replicate_count_per_design: protocolLoaded.value.appendix_tables.A3.replicates,
  design_count: protocolLoaded.value.appendix_tables.A3.designs.length,
  model_requests: 0,
  benchmark_runs: 0,
  sources,
  artifacts,
  table_result_hash: result.tables.result_hash,
  claim_boundary: protocolLoaded.value.claim_boundary,
  manifest_hash: '',
};
manifest.manifest_hash = hashObject(manifest, ['manifest_hash']);
const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
const dispositions = [];
for (const [name, , bytes] of outputSpecs) {
  dispositions.push({ ref: relativeRef(path.join(outputRoot, name)), status: await writeOrVerify(path.join(outputRoot, name), bytes) });
}
dispositions.push({
  ref: relativeRef(path.join(outputRoot, protocolLoaded.value.raw_outputs.manifest)),
  status: await writeOrVerify(path.join(outputRoot, protocolLoaded.value.raw_outputs.manifest), manifestBytes),
});
process.stdout.write(`${JSON.stringify({
  status: 'valid',
  protocol_canonical_sha256: LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH,
  manifest_hash: manifest.manifest_hash,
  table_result_hash: result.tables.result_hash,
  adequate_designs: result.tables.A3.rows
    .filter(row => row.adequate_for_scenario_screening).map(row => row.id),
  dispositions,
}, null, 2)}\n`);
