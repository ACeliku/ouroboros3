import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { atomicWrite, canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  ARTIFACT_TRANSFER_ENVIRONMENT_HASH,
  ARTIFACT_TRANSFER_PROTOCOL_BYTES,
  ARTIFACT_TRANSFER_PROTOCOL_FILE_SHA256,
  ARTIFACT_TRANSFER_PROTOCOL_HASH,
  ARTIFACT_TRANSFER_PROTOCOL_REF,
  analyzeArtifactTransferProjection,
  buildArtifactTransferCostProjection,
  buildArtifactTransferProjection,
  buildCrossedDerangements,
  buildRouteCensus,
  buildSyntheticArtifacts,
  buildSyntheticObservations,
  parseBoundProfileDefinition,
  renderArtifactTransferManuscriptTable,
  renderArtifactTransferSyntheticFigure,
  validateArtifactTransferProtocol,
  verifyFrozenProfileBundles,
} from '../lib/artifact-transfer-projection.mjs';
import { runArtifactTransferSimulation } from '../lib/artifact-transfer-simulation.mjs';

if (process.argv.includes('--live')) {
  throw new Error('artifact-transfer launch package is zero-request; --live is forbidden');
}

const root = process.cwd();
const PILOT_ROOT = 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1';
const PILOT_ROWS_REF = `${PILOT_ROOT}/paired-observations.jsonl`;
const DELEGATION_REF = `${PILOT_ROOT}/delegation-summary.json`;
const MANIFEST_REPLAY_PROTOCOL_REF = 'config/e1-artifact-package-manifest-replay-successor-047.json';
const MANIFEST_REPLAY_PROTOCOL_RAW_SHA256 = '41d998fdacc67847f118685307a81bb1001646b074d5c6cc6707a6a6033d1422';
const MANIFEST_REPLAY_PROTOCOL_CANONICAL_SHA256 = '4878a62e2aecb6f16dac4e78c30d08b64822e263f4b62165c6addf2cf5421cd6';
const IMPLEMENTATION_REFS = [
  'fixtures/artifact-transfer-synthetic-v1.json',
  'contracts/artifact-transfer-artifact.schema.json',
  'contracts/artifact-transfer-observation.schema.json',
  'lib/artifact-transfer-statistics.mjs',
  'lib/artifact-transfer-simulation.mjs',
  'lib/artifact-transfer-projection.mjs',
  'scripts/build-artifact-transfer-launch-package.mjs',
  'test/artifact-transfer-statistics.test.mjs',
  'test/artifact-transfer-simulation.test.mjs',
  'test/artifact-transfer-projection.test.mjs',
  'package.json',
];

function currentRef(ref) {
  return ref === 'config/artifact-transfer-environment-lock-v1.json'
    ? 'registry/artifact-transfer-environment-lock-v1.json'
    : ref;
}

const implementationStatus = execFileSync('git', ['status', '--porcelain', '--',
  ...IMPLEMENTATION_REFS, MANIFEST_REPLAY_PROTOCOL_REF], {
  cwd: root,
  encoding: 'utf8',
}).trim();
if (implementationStatus) throw new Error(`implementation must be committed before output:\n${implementationStatus}`);
const verificationCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();

async function load(ref) {
  const bytes = await readFile(path.resolve(root, currentRef(ref)));
  return { ref, bytes, value: JSON.parse(bytes.toString('utf8')) };
}

async function loadBound(ref) {
  const bytes = await readFile(path.resolve(root, currentRef(ref)));
  return {
    ref,
    bytes,
    value: ref.endsWith('.json') ? JSON.parse(bytes.toString('utf8')) : bytes.toString('utf8'),
  };
}

async function writeOrVerify(ref, bytes) {
  const file = path.resolve(root, ref);
  try {
    const existing = await readFile(file);
    if (!existing.equals(bytes)) throw new Error(`generated artifact drift: ${ref}`);
    return 'verified';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await atomicWrite(file, bytes);
    return 'written';
  }
}

function verifyBinding(loaded, binding, label) {
  if (sha256(loaded.bytes) !== binding.raw_sha256) throw new Error(`${label} raw SHA-256 drift`);
  if (binding.bytes !== undefined && loaded.bytes.length !== binding.bytes) throw new Error(`${label} byte length drift`);
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

const protocolLoaded = await load(ARTIFACT_TRANSFER_PROTOCOL_REF);
const environmentLoaded = await load(protocolLoaded.value.source_bindings.environment_lock.ref);
const manifestReplayLoaded = await load(MANIFEST_REPLAY_PROTOCOL_REF);
if (sha256(manifestReplayLoaded.bytes) !== MANIFEST_REPLAY_PROTOCOL_RAW_SHA256
  || sha256(canonical(manifestReplayLoaded.value)) !== MANIFEST_REPLAY_PROTOCOL_CANONICAL_SHA256) {
  throw new Error('E1-047 manifest-replay protocol seal drift');
}
const generationCommit = manifestReplayLoaded.value.frozen_generation_identity.repository_commit;
execFileSync('git', ['cat-file', '-e', `${generationCommit}^{commit}`], {
  cwd: root,
  stdio: ['ignore', 'ignore', 'pipe'],
});

function sourceRecordAtGeneration(ref) {
  let bytes;
  try {
    bytes = execFileSync('git', ['show', `${generationCommit}:${ref}`], {
      cwd: root,
      encoding: 'buffer',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    throw new Error(`historical generation source unavailable: ${ref}`, { cause: error });
  }
  return { ref, sha256: sha256(bytes), bytes: bytes.length };
}

const errors = validateArtifactTransferProtocol(protocolLoaded.value, environmentLoaded.value);
if (sha256(protocolLoaded.bytes) !== ARTIFACT_TRANSFER_PROTOCOL_FILE_SHA256
  || protocolLoaded.bytes.length !== ARTIFACT_TRANSFER_PROTOCOL_BYTES) {
  errors.push('artifact-transfer protocol byte seal mismatch');
}
verifyBinding(environmentLoaded, protocolLoaded.value.source_bindings.environment_lock, 'environment lock');
if (sha256(canonical(environmentLoaded.value)) !== ARTIFACT_TRANSFER_ENVIRONMENT_HASH) {
  errors.push('artifact-transfer environment canonical seal mismatch');
}
if (process.version !== environmentLoaded.value.runtime.node
  || process.versions.v8 !== environmentLoaded.value.runtime.v8
  || process.platform !== environmentLoaded.value.runtime.platform
  || process.arch !== environmentLoaded.value.runtime.architecture) {
  errors.push(`runtime differs from lock: ${process.version}/${process.versions.v8}/${process.platform}/${process.arch}`);
}
if (errors.length) throw new Error(`artifact-transfer package rejection: ${[...new Set(errors)].join('; ')}`);

const bindingEntries = [
  ['canonical design', protocolLoaded.value.source_bindings.canonical_design],
  ['driver policy', protocolLoaded.value.source_bindings.driver_policy],
  ['normalized tariff', protocolLoaded.value.source_bindings.normalized_tariff],
  ['OMP thinking documentation', protocolLoaded.value.source_bindings.omp_thinking_documentation],
  ['final product manifest', protocolLoaded.value.source_bindings.final_product_manifest],
  ['delegation summary', protocolLoaded.value.source_bindings.delegation_summary],
];
const boundDocuments = new Map();
for (const [label, binding] of bindingEntries) {
  const loaded = await loadBound(binding.ref);
  verifyBinding(loaded, binding, label);
  boundDocuments.set(binding.ref, loaded);
}
const profileDefinitions = [];
for (const binding of protocolLoaded.value.source_bindings.profile_files) {
  const bytes = await readFile(path.resolve(root, binding.ref));
  if (sha256(bytes) !== binding.raw_sha256) throw new Error(`profile bytes drift: ${binding.ref}`);
  profileDefinitions.push(parseBoundProfileDefinition(binding.ref, bytes.toString('utf8'), protocolLoaded.value));
}
verifyFrozenProfileBundles(protocolLoaded.value, profileDefinitions);
const finalManifest = boundDocuments.get(protocolLoaded.value.source_bindings.final_product_manifest.ref).value;
if (finalManifest.projection_hash !== protocolLoaded.value.source_bindings.final_product_manifest.projection_hash
  || finalManifest.manifest_hash !== protocolLoaded.value.source_bindings.final_product_manifest.manifest_hash) {
  throw new Error('final product manifest identity drift');
}
const delegationSummary = boundDocuments.get(DELEGATION_REF).value;
if (canonical(Object.keys(delegationSummary.route_counts).sort())
  !== canonical([...protocolLoaded.value.source_bindings.delegation_summary.attested_routes].sort())) {
  throw new Error('delegation route set drift');
}

const pilotBytes = await readFile(path.resolve(root, PILOT_ROWS_REF));
const pilotRows = pilotBytes.toString('utf8').trim().split(/\r?\n/).map(JSON.parse);
const resultRecords = new Map();
for (const ref of [...new Set(pilotRows.map(row => row.source_evidence_ref))].sort()) {
  const bytes = await readFile(path.resolve(root, ref));
  resultRecords.set(ref, { record: JSON.parse(bytes.toString('utf8')), file_sha256: sha256(bytes), bytes });
}
const tariff = boundDocuments.get(protocolLoaded.value.source_bindings.normalized_tariff.ref).value;
const simulation = runArtifactTransferSimulation(protocolLoaded.value);
if (simulation.summary.summary_hash !== hashObject(simulation.summary, ['summary_hash'])
  || simulation.recommendation.recommendation_hash
    !== hashObject(simulation.recommendation, ['recommendation_hash'])) {
  throw new Error('simulation output hash drift');
}
const costProjection = buildArtifactTransferCostProjection({
  protocol: protocolLoaded.value,
  pilotRows,
  resultRecords,
  normalizedCostPolicy: tariff,
  simulationSummary: simulation.summary,
});
const routeCensus = buildRouteCensus({
  protocol: protocolLoaded.value,
  profileDefinitions,
  delegationSummary,
  solReceiptCount: costProjection.sol_medium_receipt_count,
});

const fixtureLoaded = await load('fixtures/artifact-transfer-synthetic-v1.json');
const artifacts = buildSyntheticArtifacts(fixtureLoaded.value);
const observations = buildSyntheticObservations(fixtureLoaded.value, artifacts);
const projection = buildArtifactTransferProjection({
  protocol: protocolLoaded.value,
  artifacts,
  observations,
});
const analysis = analyzeArtifactTransferProjection(projection, protocolLoaded.value, {
  bootstrapReplicates: protocolLoaded.value.analysis_contract.bootstrap.replicates,
  bootstrapSeed: protocolLoaded.value.analysis_contract.bootstrap.seed,
});
const derangementFixture = {
  schema_version: 1,
  kind: 'artifact-transfer-crossed-derangement-fixture-v1',
  evidence_class: 'synthetic_disconfirmation',
  protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
  artifact_bindings: artifacts.map(artifact => ({
    artifact_id: artifact.artifact_id,
    task_binding: artifact.task_binding,
    content_sha256: artifact.content_sha256,
    artifact_payload_sha256: artifact.artifact_payload_sha256,
  })),
  partitions: buildCrossedDerangements(artifacts),
  reward_fields_read: false,
  empirical_evidence: false,
  fixture_hash: '',
};
derangementFixture.fixture_hash = hashObject(derangementFixture, ['fixture_hash']);

const rawSimulationBytes = Buffer.from(`${simulation.raw.map(canonical).join('\n')}\n`);
const syntheticObservationBytes = Buffer.from(`${observations.map(canonical).join('\n')}\n`);
const outputValues = new Map([
  ['route-census.json', jsonBytes(routeCensus)],
  ['design-simulation-raw.jsonl', rawSimulationBytes],
  ['design-simulation-summary.json', jsonBytes(simulation.summary)],
  ['design-recommendation.json', jsonBytes(simulation.recommendation)],
  ['cost-projection.json', jsonBytes(costProjection)],
  ['crossed-derangement-fixture.json', jsonBytes(derangementFixture)],
  ['synthetic-observations.jsonl', syntheticObservationBytes],
  ['synthetic-analysis.json', jsonBytes(analysis)],
  ['headline-figure-synthetic.svg', Buffer.from(renderArtifactTransferSyntheticFigure(analysis))],
  ['manuscript-table.md', Buffer.from(renderArtifactTransferManuscriptTable({
    analysis, routeCensus, recommendation: simulation.recommendation,
  }))],
]);
const retained = protocolLoaded.value.retained_outputs;
if (retained.length !== 11 || path.basename(retained[0]) !== 'manifest.json'
  || retained.slice(1).some(ref => !outputValues.has(path.basename(ref)))) {
  throw new Error('retained output contract differs from builder');
}
const outputSpecs = retained.slice(1).map(ref => ({
  ref,
  kind: path.basename(ref).replace(/\.[^.]+$/, '').replaceAll('-', '_'),
  bytes: outputValues.get(path.basename(ref)),
}));
const artifactsManifest = outputSpecs.map(item => ({
  ref: item.ref,
  kind: item.kind,
  sha256: sha256(item.bytes),
  bytes: item.bytes.length,
}));

const sourceRefs = [...new Set([
  ARTIFACT_TRANSFER_PROTOCOL_REF,
  protocolLoaded.value.source_bindings.environment_lock.ref,
  ...bindingEntries.map(([, binding]) => binding.ref),
  ...protocolLoaded.value.source_bindings.profile_files.map(binding => binding.ref),
  PILOT_ROWS_REF,
  ...resultRecords.keys(),
  ...IMPLEMENTATION_REFS,
])].sort();
const sources = [];
for (const ref of sourceRefs) sources.push(sourceRecordAtGeneration(ref));
const manifest = {
  schema_version: 1,
  kind: 'artifact-transfer-launch-package-manifest-v1',
  protocol_ref: ARTIFACT_TRANSFER_PROTOCOL_REF,
  protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
  environment_ref: protocolLoaded.value.source_bindings.environment_lock.ref,
  environment_canonical_sha256: ARTIFACT_TRANSFER_ENVIRONMENT_HASH,
  repository_commit: generationCommit,
  runtime: {
    node: process.version,
    v8: process.versions.v8,
    platform: process.platform,
    architecture: process.arch,
  },
  model_requests: 0,
  benchmark_runs: 0,
  network_requests: 0,
  docker_runs: 0,
  route_probes: 0,
  simulation_replicates_per_design_scenario: protocolLoaded.value.simulation_contract.replicates_per_design_scenario,
  simulation_summary_hash: simulation.summary.summary_hash,
  recommendation_hash: simulation.recommendation.recommendation_hash,
  route_census_hash: routeCensus.result_hash,
  cost_projection_hash: costProjection.result_hash,
  synthetic_projection_hash: projection.projection_hash,
  synthetic_analysis_hash: analysis.analysis_hash,
  derangement_fixture_hash: derangementFixture.fixture_hash,
  empirical_artifact_evidence: false,
  live_execution_authorized: false,
  sources,
  artifacts: artifactsManifest,
  claim_boundary: protocolLoaded.value.claim_boundary,
  manifest_hash: '',
};
manifest.manifest_hash = hashObject(manifest, ['manifest_hash']);
const manifestBytes = jsonBytes(manifest);
const frozenManifest = manifestReplayLoaded.value.frozen_generation_identity;
if (manifest.repository_commit !== frozenManifest.repository_commit
  || manifest.sources.length !== frozenManifest.source_count
  || manifest.artifacts.length !== frozenManifest.artifact_count
  || manifest.manifest_hash !== frozenManifest.manifest_hash
  || manifestBytes.length !== frozenManifest.manifest_bytes
  || sha256(manifestBytes) !== frozenManifest.manifest_raw_sha256) {
  throw new Error('historical artifact-transfer manifest reconstruction drift');
}
const dispositions = [];
for (const item of outputSpecs) dispositions.push({ ref: item.ref, status: await writeOrVerify(item.ref, item.bytes) });
dispositions.push({ ref: retained[0], status: await writeOrVerify(retained[0], manifestBytes) });

process.stdout.write(`${JSON.stringify({
  status: 'valid_zero_request_package',
  protocol_canonical_sha256: ARTIFACT_TRANSFER_PROTOCOL_HASH,
  repository_commit: generationCommit,
  verification_commit: verificationCommit,
  manifest_hash: manifest.manifest_hash,
  simulation_recommendation: simulation.recommendation.status,
  selected_design_id: simulation.recommendation.selected_design_id,
  admitted_common_recipient_cells: routeCensus.admitted_common_recipient_cells,
  empirical_artifact_evidence: false,
  live_execution_authorized: false,
  dispositions,
}, null, 2)}\n`);
