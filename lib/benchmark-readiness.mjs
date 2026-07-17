import { canonical, hashObject, sha256 } from './canonical.mjs';

export const BENCHMARK_READINESS_PROTOCOL_REF = 'config/e1-benchmark-readiness-zero-request-055.json';
export const BENCHMARK_READINESS_PROTOCOL_BYTES = 12549;
export const BENCHMARK_READINESS_PROTOCOL_FILE_SHA256 = 'aff030bce1e9d2efa10dc993a882ff396fc2c0baa6b981106e44f5b3eda527ae';
export const BENCHMARK_READINESS_PROTOCOL_HASH = '7a6c5cc34e9d2dd3b3b543b72346fb506dc1135324acfc182ff3fdc0fed5c71e';
export const BENCHMARK_READINESS_BASELINE_COMMIT = '33645700e349e66d06f91b14ce05d2c9554ebd0d';

export function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

export function assertExactKeys(value, keys, label) {
  assertObject(value, label);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (canonical(actual) !== canonical(expected)) {
    throw new Error(`${label} fields differ: ${actual.join(',')}`);
  }
}

export function assertString(value, label) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty string`);
  }
}

export function assertHash(value, label) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) {
    throw new TypeError(`${label} must be SHA-256`);
  }
}

export function assertCommit(value, label) {
  if (typeof value !== 'string' || !/^[a-f0-9]{40}$/.test(value)) {
    throw new TypeError(`${label} must be a Git commit`);
  }
}

export function validateBenchmarkReadinessProtocol(protocol) {
  const errors = [];
  if (sha256(canonical(protocol)) !== BENCHMARK_READINESS_PROTOCOL_HASH
    || protocol?.experiment_id !== 'e1-055-benchmark-readiness-zero-request'
    || protocol?.baseline_commit !== BENCHMARK_READINESS_BASELINE_COMMIT) {
    errors.push('benchmark-readiness protocol identity mismatch');
  }
  if (protocol?.source_bindings?.omp_reference_manifest?.source_commit
      !== '20c0a2e4101d8507e7cbbaf547baa4f9f2340b73') {
    errors.push('OMP source commit mismatch');
  }
  if (protocol?.workstreams?.benchmark_adapter?.sampling?.includes('Reward, model output') !== true
    || protocol?.workstreams?.advisory_design?.task_is_independent_unit !== true
    || protocol?.workstreams?.pi_policy_artifact?.deployment_boundary?.includes('hidden chain of thought') !== true) {
    errors.push('scientific boundary mismatch');
  }
  return [...new Set(errors)];
}

export function sealRecord(value, hashField) {
  const result = structuredClone(value);
  result[hashField] = '';
  result[hashField] = hashObject(result, [hashField]);
  return result;
}

export function buildBenchmarkReadinessManifest({
  protocol,
  repositoryCommit,
  sources,
  artifacts,
  summary,
}) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`manifest protocol rejected: ${errors.join('; ')}`);
  assertCommit(repositoryCommit, 'manifest repository commit');
  for (const [label, rows] of [['sources', sources], ['artifacts', artifacts]]) {
    if (!Array.isArray(rows) || rows.some(row => !row?.ref || !/^[a-f0-9]{64}$/.test(row.sha256)
      || !Number.isInteger(row.bytes) || row.bytes < 1)) {
      throw new TypeError(`manifest ${label} are invalid`);
    }
    if (new Set(rows.map(row => row.ref)).size !== rows.length) throw new Error(`manifest ${label} contain duplicate refs`);
  }
  assertObject(summary, 'manifest summary');
  return sealRecord({
    schema_version: 1,
    kind: 'benchmark-readiness-manifest-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    repository_commit: repositoryCommit,
    sources: [...sources].sort((a, b) => a.ref.localeCompare(b.ref)),
    artifacts: [...artifacts].sort((a, b) => a.ref.localeCompare(b.ref)),
    summary,
    model_requests: 0,
    provider_requests: 0,
    route_probes: 0,
    benchmark_runs: 0,
    docker_runs: 0,
    dependencies_admitted: 0,
    live_execution_authorized: false,
    manifest_hash: '',
  }, 'manifest_hash');
}
