import { readFile } from 'node:fs/promises';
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
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF,
  buildSyntheticArtifactTransferExecutionPlan,
  validateArtifactTransferThroughputProtocol,
} from '../lib/artifact-transfer-throughput.mjs';

const args = process.argv.slice(2);
if (args.includes('--live')) {
  throw new Error('E1-053 has no live runner; --live is rejected before output or external action');
}
if (args.some(arg => arg !== '--synthetic')) throw new Error(`unsupported arguments: ${args.join(' ')}`);

const root = process.cwd();
const protocolBytes = await readFile(path.resolve(root, ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_REF));
if (protocolBytes.length !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_BYTES
  || sha256(protocolBytes) !== ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256) {
  throw new Error('E1-053 protocol byte seal mismatch');
}
const protocol = JSON.parse(protocolBytes.toString('utf8'));
const protocolErrors = validateArtifactTransferThroughputProtocol(protocol);
if (protocolErrors.length) throw new Error(`E1-053 protocol rejected: ${protocolErrors.join('; ')}`);
const scientificBytes = await readFile(path.resolve(root, protocol.source_bindings.scientific_protocol.ref));
const scientificProtocol = JSON.parse(scientificBytes.toString('utf8'));
if (sha256(scientificBytes) !== protocol.source_bindings.scientific_protocol.raw_sha256
  || sha256(canonical(scientificProtocol)) !== ARTIFACT_TRANSFER_PROTOCOL_HASH) {
  throw new Error('E1-044 scientific protocol drift');
}
const fixtureBytes = await readFile(path.resolve(root, protocol.source_bindings.synthetic_fixture.ref));
if (sha256(fixtureBytes) !== protocol.source_bindings.synthetic_fixture.raw_sha256) {
  throw new Error('synthetic fixture drift');
}
const fixture = JSON.parse(fixtureBytes.toString('utf8'));
const artifacts = buildSyntheticArtifacts(fixture);
const plan = buildSyntheticArtifactTransferExecutionPlan({ protocol, scientificProtocol, fixture, artifacts });
process.stdout.write(`${JSON.stringify({
  status: plan.status,
  record_class: plan.record_class,
  independent_tasks: plan.independent_task_count,
  recipient_cells: plan.recipient_cell_count,
  donor_steps: plan.donor_step_count,
  recipient_executions: plan.recipient_execution_count,
  task_concurrency: plan.task_concurrency,
  container_concurrency: plan.container_concurrency,
  empirical_evidence: plan.empirical_evidence,
  ready_for_spend: plan.ready_for_spend,
  live_execution_authorized: plan.live_execution_authorized,
  model_requests: plan.model_requests,
  route_probes: plan.route_probes,
  benchmark_runs: plan.benchmark_runs,
  docker_runs: plan.docker_runs,
  plan_hash: plan.plan_hash,
}, null, 2)}\n`);
