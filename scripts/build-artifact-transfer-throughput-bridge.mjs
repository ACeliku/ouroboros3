import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  ARTIFACT_TRANSFER_PROTOCOL_HASH,
  buildSyntheticArtifacts,
} from '../lib/artifact-transfer-projection.mjs';
import {
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_BYTES,
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256,
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
  buildPreSpendBattery,
  buildSyntheticArtifactTransferExecutionPlan,
  buildThroughputCensus,
  buildThroughputManifest,
  validateArtifactTransferThroughputProtocol,
} from '../lib/artifact-transfer-throughput.mjs';

if (process.argv.slice(2).includes('--live')) {
  throw new Error('E1-053 is zero-request; --live is rejected before output or external action');
}
if (process.argv.length > 2) throw new Error(`unsupported arguments: ${process.argv.slice(2).join(' ')}`);

const root = process.cwd();
const protocolBytes = await readFile(path.resolve(root, ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF));
if (protocolBytes.length !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_BYTES
  || sha256(protocolBytes) !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256) {
  throw new Error('E1-053 protocol byte seal mismatch');
}
const protocol = JSON.parse(protocolBytes.toString('utf8'));
const protocolErrors = validateArtifactTransferThroughputProtocol(protocol);
if (protocolErrors.length) throw new Error(`E1-053 protocol rejected: ${protocolErrors.join('; ')}`);

async function loadBound(binding) {
  const bytes = await readFile(path.resolve(root, binding.ref));
  if (sha256(bytes) !== binding.raw_sha256) throw new Error(`source binding drift: ${binding.ref}`);
  return {
    ref: binding.ref,
    bytes,
    value: binding.ref.endsWith('.json') ? JSON.parse(bytes.toString('utf8')) : null,
  };
}

const bound = new Map();
for (const binding of Object.values(protocol.source_bindings)) {
  const loaded = await loadBound(binding);
  bound.set(binding.ref, loaded);
}
const scientific = bound.get(protocol.source_bindings.scientific_protocol.ref).value;
if (sha256(canonical(scientific)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) {
  throw new Error('E1-044 scientific protocol canonical drift');
}
const routeCensus = bound.get(protocol.source_bindings.route_census.ref).value;
if (routeCensus.admitted_common_recipient_cells !== 0
  || !Array.isArray(routeCensus.rows)
  || routeCensus.rows.some(row => row.live_route_probe_performed !== false)) {
  throw new Error('route census no longer matches the frozen zero-admission boundary');
}
const exclusionRows = bound.get(protocol.source_bindings.excluded_attempts.ref).bytes.toString('utf8')
  .trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: options.encoding || 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function baselinePaths(prefix) {
  return git(['ls-tree', '-r', '--name-only', protocol.baseline_commit, '--', prefix])
    .split(/\r?\n/).filter(Boolean).sort();
}

function baselineBytes(ref) {
  return git(['show', `${protocol.baseline_commit}:${ref}`], { encoding: 'buffer' });
}

function fileRows(refs) {
  return refs.map(ref => {
    const bytes = baselineBytes(ref);
    return {
      ref,
      lines: bytes.toString('utf8').split(/\r?\n/).length - (bytes.at(-1) === 10 ? 1 : 0),
      bytes: bytes.length,
    };
  });
}

const runRefs = baselinePaths('scripts').filter(ref => /^scripts\/run-.*\.mjs$/.test(ref));
const successorRefs = baselinePaths('lib').filter(ref => /successor.*\.mjs$/.test(ref));
const successorReferenceFiles = [
  ...baselinePaths('lib'),
  ...baselinePaths('scripts'),
  ...baselinePaths('test'),
].filter(ref => baselineBytes(ref).toString('utf8').includes('successor'));
const baselinePackage = JSON.parse(baselineBytes('package.json').toString('utf8'));
const census = buildThroughputCensus({
  protocol,
  runFiles: fileRows(runRefs),
  successorFiles: fileRows(successorRefs),
  successorReferenceFiles,
  packageScriptNames: Object.keys(baselinePackage.scripts || {}),
  exclusionRows,
});

const implementationRefs = [
  'lib/artifact-transfer-throughput.mjs',
  'scripts/build-artifact-transfer-throughput-bridge.mjs',
  'scripts/run-artifact-transfer-block.mjs',
  'test/artifact-transfer-throughput.test.mjs',
  'package.json',
];
const dependencyRefs = [
  'lib/artifact-transfer-projection.mjs',
  'lib/canonical.mjs',
];
const implementationCommit = git(['log', '-1', '--format=%H', '--', ...implementationRefs]).trim();
if (!/^[a-f0-9]{40}$/.test(implementationCommit)) throw new Error('E1-053 implementation commit is unavailable');
const clean = git(['status', '--porcelain']).trim().length === 0;
if (!clean) throw new Error('E1-053 generation requires a clean committed implementation');

const battery = buildPreSpendBattery({
  protocol,
  repositoryCommit: implementationCommit,
  checks: [
    {
      check_id: 'repository_protocol_bindings',
      status: 'pass',
      evidence_scope: 'current',
      evidence_refs: [ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF, ...Object.values(protocol.source_bindings).map(item => item.ref)],
      detail: 'The clean committed implementation and every frozen source byte binding are present.',
    },
    {
      check_id: 'task_image_verifier_viability',
      status: 'blocked',
      evidence_scope: 'none',
      evidence_refs: [protocol.source_bindings.scientific_protocol.ref],
      detail: 'No artifact-transfer task cohort or second benchmark is selected or admitted.',
    },
    {
      check_id: 'local_container_resources',
      status: 'not_run',
      evidence_scope: 'none',
      evidence_refs: [],
      detail: 'No Docker or resource probe is authorized in E1-053.',
    },
    {
      check_id: 'dns_provider_readiness',
      status: 'unknown',
      evidence_scope: 'historical',
      evidence_refs: ['knowledge-packets/kp-002-delegation-economics/evidence/e1-040-provider-readiness-witness.json'],
      detail: 'The retained E1-040 witness is historical and cannot establish current provider readiness.',
    },
    {
      check_id: 'quota_capacity',
      status: 'not_run',
      evidence_scope: 'none',
      evidence_refs: [],
      detail: 'No current exact-account capacity query is authorized in E1-053.',
    },
    {
      check_id: 'route_effort_identity',
      status: 'blocked',
      evidence_scope: 'current',
      evidence_refs: [protocol.source_bindings.route_census.ref],
      detail: 'The frozen route census admits zero common recipient cells; syntax and role-specific receipts are insufficient.',
    },
    {
      check_id: 'tool_schema_lifecycle_fixtures',
      status: 'pass',
      evidence_scope: 'synthetic',
      evidence_refs: [protocol.source_bindings.artifact_schema.ref, protocol.source_bindings.observation_schema.ref, protocol.source_bindings.synthetic_fixture.ref],
      detail: 'Local schemas and hostile fixtures pass synthetically, but no current recipient lifecycle has executed.',
    },
    {
      check_id: 'complete_cost_readiness',
      status: 'unknown',
      evidence_scope: 'historical',
      evidence_refs: ['knowledge-packets/kp-002-delegation-economics/evidence/artifact-transfer-launch-package-v1/cost-projection.json'],
      detail: 'Historical usage supports proxies only; unsupported recipient cells and actual subscription spend remain unknown.',
    },
  ],
});

const fixture = bound.get(protocol.source_bindings.synthetic_fixture.ref).value;
const artifacts = buildSyntheticArtifacts(fixture);
const plan = buildSyntheticArtifactTransferExecutionPlan({ protocol, scientificProtocol: scientific, fixture, artifacts });

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

const retained = protocol.retained_outputs;
if (!Array.isArray(retained) || retained.length !== 4) throw new Error('E1-053 retained output contract drift');
const outputValues = new Map([
  [retained[0], jsonBytes(census)],
  [retained[1], jsonBytes(battery)],
  [retained[2], jsonBytes(plan)],
]);
const sourceRefs = [...new Set([
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
  ...Object.values(protocol.source_bindings).map(binding => binding.ref),
  ...implementationRefs,
  ...dependencyRefs,
])].sort();
const sources = [];
for (const ref of sourceRefs) {
  const bytes = await readFile(path.resolve(root, ref));
  sources.push({ ref, sha256: sha256(bytes), bytes: bytes.length });
}
const outputArtifacts = [...outputValues.entries()].map(([ref, bytes]) => ({ ref, sha256: sha256(bytes), bytes: bytes.length }));
const manifest = buildThroughputManifest({
  protocol,
  repositoryCommit: implementationCommit,
  sources,
  artifacts: outputArtifacts,
  census,
  battery,
  plan,
});
outputValues.set(retained[3], jsonBytes(manifest));

async function writeOrVerify(ref, bytes) {
  const absolute = path.resolve(root, ref);
  try {
    const existing = await readFile(absolute);
    if (!existing.equals(bytes)) throw new Error(`retained E1-053 output drift: ${ref}`);
    return 'verified';
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, bytes, { flag: 'wx' });
  return 'written';
}

const dispositions = [];
for (const ref of retained) dispositions.push({ ref, status: await writeOrVerify(ref, outputValues.get(ref)) });
process.stdout.write(`${JSON.stringify({
  status: 'valid_zero_request_throughput_bridge',
  protocol_canonical_sha256: ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
  repository_commit: implementationCommit,
  census_hash: census.census_hash,
  pre_spend_status: battery.readiness_status,
  current_pass_count: battery.current_pass_count,
  required_check_count: battery.required_check_count,
  synthetic_plan_hash: plan.plan_hash,
  donor_steps: plan.donor_step_count,
  recipient_executions: plan.recipient_execution_count,
  live_execution_authorized: false,
  model_requests: 0,
  route_probes: 0,
  benchmark_runs: 0,
  docker_runs: 0,
  manifest_hash: manifest.manifest_hash,
  dispositions,
}, null, 2)}\n`);
