import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  BENCHMARK_READINESS_BASELINE_COMMIT,
  BENCHMARK_READINESS_PROTOCOL_BYTES,
  BENCHMARK_READINESS_PROTOCOL_FILE_SHA256,
  BENCHMARK_READINESS_PROTOCOL_HASH,
  BENCHMARK_READINESS_PROTOCOL_REF,
  buildBenchmarkReadinessManifest,
  validateBenchmarkReadinessProtocol,
} from '../lib/benchmark-readiness.mjs';
import {
  buildBenchmarkAdapterConformance,
  seededSampleFrame,
} from '../lib/benchmark-readiness-adapter.mjs';
import { simulateSharedControlAdvisoryDesign } from '../lib/benchmark-readiness-advisory.mjs';
import {
  buildOmpCapabilityMatrix,
  defaultOmpCapabilityRows,
  safeOmpConformanceCommands,
} from '../lib/benchmark-readiness-omp.mjs';
import {
  buildPiPolicyExample,
  buildPolicyJointRegistry,
  defaultPolicyJoints,
} from '../lib/benchmark-readiness-policy.mjs';
import {
  buildQolDecisionMatrix,
  buildQolFrictionCensus,
  defaultQolCandidates,
  defaultQolFrictionRows,
} from '../lib/benchmark-readiness-qol.mjs';

const args = process.argv.slice(2);
if (args.length) throw new Error(`E1-055 rejects all arguments before output: ${args.join(' ')}`);

const root = process.cwd();
const outputRoot = 'knowledge-packets/kp-002-delegation-economics/evidence/benchmark-readiness-v1';

function git(arguments_, encoding = 'utf8') {
  return execFileSync('git', arguments_, {
    cwd: root,
    encoding,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function command(file, arguments_) {
  return execFileSync(file, arguments_, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function baselineBytes(ref) {
  return git(['show', `${BENCHMARK_READINESS_BASELINE_COMMIT}:${ref}`], 'buffer');
}

async function readJson(ref) {
  return JSON.parse((await readFile(path.resolve(root, ref))).toString('utf8'));
}

const protocolBytes = await readFile(path.resolve(root, BENCHMARK_READINESS_PROTOCOL_REF));
if (protocolBytes.length !== BENCHMARK_READINESS_PROTOCOL_BYTES
  || sha256(protocolBytes) !== BENCHMARK_READINESS_PROTOCOL_FILE_SHA256) {
  throw new Error('E1-055 protocol byte seal mismatch');
}
const protocol = JSON.parse(protocolBytes.toString('utf8'));
const protocolErrors = validateBenchmarkReadinessProtocol(protocol);
if (protocolErrors.length) throw new Error(`E1-055 protocol rejected: ${protocolErrors.join('; ')}`);

for (const binding of Object.values(protocol.source_bindings)) {
  if (!binding?.ref) continue;
  const bytes = baselineBytes(binding.ref);
  if (bytes.length !== binding.bytes || sha256(bytes) !== binding.raw_sha256) {
    throw new Error(`frozen source binding drift: ${binding.ref}`);
  }
}

const implementationRefs = [
  'registry/benchmark-readiness-environment-lock-v1.json',
  'fixtures/benchmark-readiness-v1/benchmark-adapter-fixtures.json',
  'fixtures/benchmark-readiness-v1/qol-measurement.json',
  'contracts/benchmark-adapter-observation.schema.json',
  'contracts/pi-policy-artifact.schema.json',
  'contracts/policy-joint-registry.schema.json',
  'knowledge-packets/kp-002-delegation-economics/design/e1-055-benchmark-readiness.md',
  'lib/benchmark-readiness.mjs',
  'lib/benchmark-readiness-adapter.mjs',
  'lib/benchmark-readiness-advisory.mjs',
  'lib/benchmark-readiness-omp.mjs',
  'lib/benchmark-readiness-policy.mjs',
  'lib/benchmark-readiness-qol.mjs',
  'scripts/build-benchmark-readiness.mjs',
  'test/benchmark-readiness-adapter.test.mjs',
  'test/benchmark-readiness-advisory.test.mjs',
  'test/benchmark-readiness-build.test.mjs',
  'test/benchmark-readiness-omp.test.mjs',
  'test/benchmark-readiness-policy.test.mjs',
  'test/benchmark-readiness-qol.test.mjs',
  'package.json',
];
const implementationCommit = git(['log', '-1', '--format=%H', '--', ...implementationRefs]).trim();
if (!/^[a-f0-9]{40}$/.test(implementationCommit)) throw new Error('E1-055 implementation commit unavailable');
if (git(['status', '--porcelain']).trim()) throw new Error('E1-055 generation requires a clean committed implementation');

const lock = await readJson('registry/benchmark-readiness-environment-lock-v1.json');
const npmPackage = JSON.parse((await readFile(path.resolve(path.dirname(process.execPath), 'node_modules/npm/package.json'))).toString('utf8'));
const installed = {
  node: process.version.replace(/^v/, ''),
  npm: npmPackage.version,
  git: command('git', ['--version']).trim().replace(/^git version /, ''),
  omp: command('omp', ['--version']).trim().replace(/^omp\//, ''),
  docker_cli: command('docker', ['--version']).match(/Docker version ([^,]+)/)?.[1] || 'unknown',
};
for (const key of ['node', 'npm', 'git', 'omp', 'docker_cli']) {
  if (installed[key] !== lock[key]) throw new Error(`environment lock mismatch: ${key}=${installed[key]}`);
}
if (Object.keys(lock.dependencies).length !== 0) throw new Error('E1-055 dependency lock is not empty');

const ompMatrix = buildOmpCapabilityMatrix({
  protocol,
  installedVersion: `omp/${installed.omp}`,
  installedHelp: command('omp', ['--help']),
  rows: defaultOmpCapabilityRows(),
  commands: safeOmpConformanceCommands(),
  upstreamTag: { tag: 'v16.4.6', commit: '20c0a2e4101d8507e7cbbaf547baa4f9f2340b73' },
});

const measurement = await readJson('fixtures/benchmark-readiness-v1/qol-measurement.json');
if (measurement.kind !== 'benchmark-readiness-qol-measurement-v1') throw new Error('QoL measurement identity mismatch');
const qolCensus = buildQolFrictionCensus({ protocol, metrics: measurement.metrics, rows: defaultQolFrictionRows() });
const qolMatrix = buildQolDecisionMatrix({ protocol, census: qolCensus, candidates: defaultQolCandidates() });

function syntheticFrame(benchmarkId) {
  return Array.from({ length: 8 }, (_, index) => ({
    task_id: `${benchmarkId}-synthetic-${String(index + 1).padStart(2, '0')}`,
    task_digest: sha256(Buffer.from(`${benchmarkId}:synthetic:${index + 1}`)),
    native_metadata: { source_order: index + 1, stratum: index % 2 === 0 ? 'a' : 'b' },
  }));
}

const adapterSchema = await readJson('contracts/benchmark-adapter-observation.schema.json');
const adapterFixtures = await readJson('fixtures/benchmark-readiness-v1/benchmark-adapter-fixtures.json');
const adapterConformance = buildBenchmarkAdapterConformance({
  protocol,
  schema: adapterSchema,
  fixtureSet: adapterFixtures,
  samples: [
    seededSampleFrame({ benchmarkId: 'terminal-bench-2.1', eligibleTasks: syntheticFrame('tb21'), sampleSize: 4, seed: lock.simulation_seed }),
    seededSampleFrame({ benchmarkId: 'swe-bench-verified', eligibleTasks: syntheticFrame('swe'), sampleSize: 4, seed: lock.simulation_seed }),
  ],
});

const registrySchema = await readJson('contracts/policy-joint-registry.schema.json');
const piSchema = await readJson('contracts/pi-policy-artifact.schema.json');
const registry = buildPolicyJointRegistry({ protocol, schema: registrySchema, joints: defaultPolicyJoints() });
const piPolicy = buildPiPolicyExample({ protocol, schema: piSchema, registry });
for (const binding of [...piPolicy.routes, ...piPolicy.contracts]) {
  const bytes = await readFile(path.resolve(root, binding.binding_ref || binding.ref));
  if (sha256(bytes) !== (binding.binding_sha256 || binding.sha256)) throw new Error(`Pi policy source binding drift: ${binding.binding_ref || binding.ref}`);
}

const simulationSeed = Number.parseInt(sha256(Buffer.from(lock.simulation_seed)).slice(0, 8), 16);
function independentJointOutcomes(nullRate, candidateARate, candidateBRate) {
  const probabilities = {};
  for (const nullReward of [0, 1]) for (const candidateAReward of [0, 1]) for (const candidateBReward of [0, 1]) {
    probabilities[`${nullReward}${candidateAReward}${candidateBReward}`]
      = (nullReward ? nullRate : 1 - nullRate)
      * (candidateAReward ? candidateARate : 1 - candidateARate)
      * (candidateBReward ? candidateBRate : 1 - candidateBRate);
  }
  return probabilities;
}

function designScenario(id, calibrationTasks, confirmationTasks, rates, costs, criticalRegressionProbability = 0) {
  return {
    id,
    calibration_tasks: calibrationTasks,
    confirmation_tasks: confirmationTasks,
    joint_outcome_probabilities: independentJointOutcomes(...rates),
    policy_costs: {
      candidate_a: { mean_cost_ratio: costs[0], log_cost_sd: costs[2] },
      candidate_b: { mean_cost_ratio: costs[1], log_cost_sd: costs[2] },
    },
    critical_regression_probability: criticalRegressionProbability,
  };
}

const advisorySimulation = simulateSharedControlAdvisoryDesign({
  protocol,
  seed: simulationSeed,
  replicates: lock.advisory_thresholds.simulation_replicates,
  thresholds: lock.advisory_thresholds,
  scenarios: [
    designScenario('screen-cost-safe', 8, 16, [0.5, 0.6, 0.55], [0.8, 0.9, 0.2]),
    designScenario('screen-harm', 8, 16, [0.6, 0.4, 0.45], [0.75, 0.9, 0.2]),
    designScenario('screen-zero-discordance', 8, 16, [1, 1, 1], [0.9, 0.9, 0.2]),
    designScenario('confirmation-cost-safe', 8, 40, [0.5, 0.6, 0.55], [0.8, 0.9, 0.2]),
    designScenario('confirmation-cost-uncertain', 8, 40, [0.5, 0.6, 0.55], [0.95, 1.02, 0.5]),
    designScenario('confirmation-futile', 8, 40, [0.6, 0.55, 0.55], [1.1, 1.05, 0.2]),
    designScenario('confirmation-critical-risk', 8, 40, [0.5, 0.6, 0.55], [0.8, 0.9, 0.2], 0.05),
  ],
});

function ownerRequest() {
  return `# E1-056 Owner Request: SWE-bench Verified Source/Data Admission Census\n\nStatus: PROPOSED; NOT AUTHORIZED.\n\nAuthorize one zero-model, zero-Docker admission census with these immutable upstream identities:\n\n- Official harness: SWE-bench/SWE-bench tag v4.1.0, commit 726c5461e2ef52d83cf1ea2107870a8bb3328d57, MIT.\n- Official dataset: princeton-nlp/SWE-bench_Verified revision c104f840cc67f8b6eec6f759ebc8b2693d585d4a, 500 test rows.\n- Phoenix implementation: ${implementationCommit}.\n- E1-055 protocol: ${BENCHMARK_READINESS_PROTOCOL_HASH}.\n\nThe census may fetch only the pinned Git source and pinned dataset metadata/data bytes into an isolated, content-addressed cache; verify hashes/licenses/schema; inventory repository, image-tag, architecture, disk, RAM, and verifier requirements; and compute one reward-blind calibration candidate by minimum SHA-256 rank over (frozen seed || instance_id). It may prepare, but not execute, the thin SWE adapter plan.\n\nIt does not authorize package installation, Docker daemon use, image pull/build/run, model/provider request, task solution, benchmark score, profile/route change, dependency admission, empirical cohort, or publication. Stop with UNKNOWN if source, license, task, image, verifier, architecture, reset, or resource identity cannot be frozen. Return an exact follow-on request naming the selected instance, container tag and digest, max_workers=1, resource ceiling, base/reference/oracle commands, cleanup rule, archive contract, and hostile tests.\n\nApproval text: \"Approve E1-056 exactly as scoped in the retained E1-055 owner request.\"\n\n## Claims\n\n- E1-055 proves synthetic adapter-shape parity only.\n- SWE-bench Verified is not currently admitted or executed.\n- This request is the smallest next gate that can freeze real benchmark mechanics without model spend.\n\n## Evidence\n\n- OMP matrix: ${ompMatrix.matrix_hash}.\n- Adapter conformance: ${adapterConformance.conformance_hash}.\n- QoL matrix: ${qolMatrix.matrix_hash}.\n- Joint registry: ${registry.registry_hash}.\n- Advisory simulation: ${advisorySimulation.simulation_hash}.\n- Pi shadow artifact: ${piPolicy.artifact_hash}.\n`;
}

const names = protocol.retained_outputs;
const expectedNames = [
  'omp-capability-matrix.json', 'qol-friction-census.json', 'qol-decision-matrix.json',
  'benchmark-adapter-conformance.json', 'policy-joint-registry.json', 'advisory-design-simulation.json',
  'pi-policy-example.json', 'owner-request.md', 'manifest.json',
];
if (canonical(names) !== canonical(expectedNames)) throw new Error('E1-055 retained output contract drift');
const outputValues = new Map([
  [names[0], jsonBytes(ompMatrix)],
  [names[1], jsonBytes(qolCensus)],
  [names[2], jsonBytes(qolMatrix)],
  [names[3], jsonBytes(adapterConformance)],
  [names[4], jsonBytes(registry)],
  [names[5], jsonBytes(advisorySimulation)],
  [names[6], jsonBytes(piPolicy)],
  [names[7], Buffer.from(ownerRequest())],
]);

const sourceRows = [];
for (const ref of [BENCHMARK_READINESS_PROTOCOL_REF, ...implementationRefs]) {
  const bytes = await readFile(path.resolve(root, ref));
  sourceRows.push({ ref, sha256: sha256(bytes), bytes: bytes.length });
}
for (const binding of Object.values(protocol.source_bindings)) {
  if (!binding?.ref) continue;
  sourceRows.push({ ref: `git:${BENCHMARK_READINESS_BASELINE_COMMIT}:${binding.ref}`, sha256: binding.raw_sha256, bytes: binding.bytes });
}
const artifactRows = [...outputValues.entries()].map(([name, bytes]) => ({ ref: `${outputRoot}/${name}`, sha256: sha256(bytes), bytes: bytes.length }));
const manifest = buildBenchmarkReadinessManifest({
  protocol,
  repositoryCommit: implementationCommit,
  sources: sourceRows,
  artifacts: artifactRows,
  summary: {
    installed,
    omp_matrix_hash: ompMatrix.matrix_hash,
    qol_census_hash: qolCensus.census_hash,
    qol_matrix_hash: qolMatrix.matrix_hash,
    adapter_conformance_hash: adapterConformance.conformance_hash,
    registry_hash: registry.registry_hash,
    advisory_simulation_hash: advisorySimulation.simulation_hash,
    pi_policy_hash: piPolicy.artifact_hash,
    owner_probe_candidates: qolMatrix.owner_probe_candidates,
    admitted_common_recipient_cells: ompMatrix.admitted_common_recipient_cells,
    swe_bench_verified_admitted: adapterConformance.swe_bench_verified_admitted,
    empirical_results: false,
  },
});
outputValues.set(names[8], jsonBytes(manifest));

async function writeOrVerify(name, bytes) {
  const absolute = path.resolve(root, outputRoot, name);
  try {
    const existing = await readFile(absolute);
    if (!existing.equals(bytes)) throw new Error(`retained E1-055 output drift: ${name}`);
    return 'verified';
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, bytes, { flag: 'wx' });
  return 'written';
}

const dispositions = [];
for (const name of names) dispositions.push({ name, status: await writeOrVerify(name, outputValues.get(name)) });
process.stdout.write(`${JSON.stringify({
  status: 'valid_zero_request_benchmark_readiness',
  protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
  repository_commit: implementationCommit,
  manifest_hash: manifest.manifest_hash,
  model_requests: 0,
  provider_requests: 0,
  docker_runs: 0,
  benchmark_runs: 0,
  dependencies_admitted: 0,
  swe_bench_verified_admitted: false,
  dispositions,
}, null, 2)}\n`);
