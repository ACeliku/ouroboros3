import { canonical } from './canonical.mjs';
import {
  BENCHMARK_READINESS_PROTOCOL_HASH,
  BENCHMARK_READINESS_PROTOCOL_REF,
  assertExactKeys,
  assertString,
  sealRecord,
  validateBenchmarkReadinessProtocol,
} from './benchmark-readiness.mjs';

export const QOL_SURFACES = Object.freeze([
  'test_runtime',
  'schema_validation',
  'fixture_generation',
  'archive_handling',
  'docker_scheduling',
  'benchmark_adapters',
  'clone_durability',
  'structured_logs',
  'command_surface',
]);

export const QOL_DECISIONS = Object.freeze(['retain_native', 'owner_probe_candidate', 'reject', 'unknown']);

export function buildQolFrictionCensus({ protocol, metrics, rows }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`QoL census protocol rejected: ${errors.join('; ')}`);
  assertExactKeys(metrics, [
    'full_test_wall_ms', 'full_test_count', 'focused_coverage_wall_ms', 'test_file_count',
    'schema_file_count', 'hostile_assertion_count', 'npm_script_count', 'runner_file_count',
    'tracked_archive_count', 'git_pack_mib', 'dependency_count', 'infrastructure_exclusion_count',
  ], 'QoL metrics');
  for (const [key, value] of Object.entries(metrics)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new TypeError(`invalid QoL metric: ${key}`);
  }
  if (!Array.isArray(rows) || canonical(rows.map(row => row.surface)) !== canonical(QOL_SURFACES)) {
    throw new Error('QoL friction surfaces differ from the frozen protocol');
  }
  for (const row of rows) {
    assertExactKeys(row, ['surface', 'severity', 'observation', 'native_baseline', 'evidence_refs', 'measurement_status'], 'QoL friction row');
    if (!['low', 'medium', 'high'].includes(row.severity)) throw new Error(`invalid QoL severity: ${row.surface}`);
    assertString(row.observation, 'QoL observation');
    assertString(row.native_baseline, 'QoL native baseline');
    if (!Array.isArray(row.evidence_refs) || row.evidence_refs.some(ref => typeof ref !== 'string' || !ref)) {
      throw new TypeError(`invalid QoL evidence refs: ${row.surface}`);
    }
    if (!['measured', 'repository_observation', 'historical'].includes(row.measurement_status)) {
      throw new Error(`invalid QoL measurement status: ${row.surface}`);
    }
  }
  return sealRecord({
    schema_version: 1,
    kind: 'qol-friction-census-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    metrics,
    surfaces: rows,
    recurring_high_severity_surfaces: rows.filter(row => row.severity === 'high').map(row => row.surface),
    dependencies_currently_admitted: metrics.dependency_count,
    model_requests: 0,
    provider_requests: 0,
    docker_runs: 0,
    census_hash: '',
  }, 'census_hash');
}

export function defaultQolFrictionRows() {
  return [
    {
      surface: 'test_runtime',
      severity: 'low',
      observation: 'The full suite is seconds, while focused native coverage is sub-second.',
      native_baseline: 'node:test supports focused files, coverage, mocking, reporters, seeds, and shards.',
      evidence_refs: ['package.json', 'https://nodejs.org/download/release/v22.17.0/docs/api/test.html'],
      measurement_status: 'measured',
    },
    {
      surface: 'schema_validation',
      severity: 'medium',
      observation: 'The dependency-free validator intentionally implements a narrow JSON Schema subset across many tracked schemas.',
      native_baseline: 'lib/json-schema.mjs fails closed for the subset currently used.',
      evidence_refs: ['lib/json-schema.mjs', 'knowledge-packets'],
      measurement_status: 'repository_observation',
    },
    {
      surface: 'fixture_generation',
      severity: 'medium',
      observation: 'Hostile mutations are explicit and deterministic but manually enumerated.',
      native_baseline: 'node:test plus structuredClone and seeded project generators.',
      evidence_refs: ['test', 'lib/canonical.mjs'],
      measurement_status: 'measured',
    },
    {
      surface: 'archive_handling',
      severity: 'medium',
      observation: 'Retained archives are large and immutable; ordinary history has already paid their Git cost.',
      native_baseline: 'Forward-only content-addressed storage policy and logical object verification.',
      evidence_refs: ['docs/large-artifact-storage.md', 'lib/git-object-store.mjs'],
      measurement_status: 'measured',
    },
    {
      surface: 'docker_scheduling',
      severity: 'high',
      observation: 'Lifecycle, timeout, resource, and cleanup failures are preserved, and future SWE evaluation is resource intensive.',
      native_baseline: 'Strict serial scheduling and project-owned lifecycle receipts.',
      evidence_refs: ['lib/artifact-transfer-throughput.mjs', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/excluded-attempts.jsonl'],
      measurement_status: 'historical',
    },
    {
      surface: 'benchmark_adapters',
      severity: 'high',
      observation: 'TB2.1 mechanics are embedded in historical runners and no SWE adapter exists.',
      native_baseline: 'Project-owned neutral adapter plus benchmark-specific thin implementations.',
      evidence_refs: ['scripts/run-product-cohort-pair.mjs', 'lib/external-task-source.mjs'],
      measurement_status: 'repository_observation',
    },
    {
      surface: 'clone_durability',
      severity: 'low',
      observation: 'E1-048 through E1-052 repaired packing, LF fidelity, source bootstrap, and logical object reconstruction.',
      native_baseline: 'Git packing plus retained and logical durability verification.',
      evidence_refs: ['lib/durability-audit.mjs', 'lib/git-object-store.mjs'],
      measurement_status: 'historical',
    },
    {
      surface: 'structured_logs',
      severity: 'low',
      observation: 'Canonical JSONL, schemas, hashes, and independent replay already provide structured evidence.',
      native_baseline: 'Append-only JSONL and project-owned canonical serialization.',
      evidence_refs: ['lib/event-ledger.mjs', 'lib/canonical.mjs'],
      measurement_status: 'repository_observation',
    },
    {
      surface: 'command_surface',
      severity: 'medium',
      observation: 'One-shot historical commands remain numerous, but they preserve protocol discoverability and do not dominate runtime.',
      native_baseline: 'Keep historical aliases; add one generic command only for new benchmark-readiness work.',
      evidence_refs: ['package.json', 'config/e1-artifact-transfer-throughput-bridge-053.json'],
      measurement_status: 'measured',
    },
  ];
}

function candidate(input) {
  return {
    measured_savings: 'not_measured_no_dependency_probe_authorized',
    admitted: false,
    ...input,
  };
}

export function defaultQolCandidates() {
  return [
    candidate({
      id: 'node-test-native', name: 'Node.js test runner and coverage', category: 'native_runtime',
      primary_source: 'https://nodejs.org/download/release/v22.17.0/docs/api/test.html', license: 'Node.js license',
      maintenance: 'Part of the pinned Node 22 runtime; source checked 2026-07-15.', dependency_security_cost: 'No package dependency.',
      cross_platform: 'Native on the project Windows/Node runtime.', migration_cost: 'None.', observed_friction_ids: ['test_runtime'],
      acceptance_test: 'Focused and full tests retain exit semantics; native coverage reports line, branch, and function data.',
      decision: 'retain_native', rationale: 'Current measured runtime is acceptable and native coverage removes the c8 requirement.'
    }),
    candidate({
      id: 'ajv', name: 'Ajv', category: 'schema_validation', primary_source: 'https://github.com/ajv-validator/ajv', license: 'MIT',
      maintenance: 'Primary repository active and reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Runtime/dev dependency with generated validator code and a larger supported dialect.',
      cross_platform: 'Node/browser JavaScript.', migration_cost: 'Replace or dual-run a project-owned validator and reconcile error semantics.', observed_friction_ids: ['schema_validation'],
      acceptance_test: 'A future isolated probe must demonstrate a required schema keyword the native validator cannot safely implement and byte-stable fail-closed errors.',
      decision: 'reject', rationale: 'No current schema contract requires Ajv-only behavior; adding it now increases permanent surface without measured retention.'
    }),
    candidate({
      id: 'fast-check', name: 'fast-check', category: 'property_testing', primary_source: 'https://github.com/dubzzz/fast-check', license: 'MIT',
      maintenance: 'Primary repository active and reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Dev dependency plus generator/shrinker semantics that become part of replay.',
      cross_platform: 'Node JavaScript/TypeScript.', migration_cost: 'Add seeded generators while retaining explicit regression fixtures.', observed_friction_ids: ['fixture_generation'],
      acceptance_test: 'An isolated owner-gated probe must find a deterministic counterexample absent from explicit fixtures, retain its seed/path, cut generator test LOC by at least 25%, and stay below two seconds.',
      decision: 'owner_probe_candidate', rationale: 'Permutation, sampling, and schema invariants are broad enough to justify one bounded probe, but not admission.'
    }),
    candidate({
      id: 'vitest', name: 'Vitest', category: 'test_runner', primary_source: 'https://vitest.dev/guide/', license: 'MIT',
      maintenance: 'Official documentation reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Adds Vitest/Vite transform and configuration dependencies.',
      cross_platform: 'Node; optimized for Vite projects.', migration_cost: 'Migrate 50 node:test files and duplicate native functionality.', observed_friction_ids: ['test_runtime'],
      acceptance_test: 'Would need a measured material runtime or correctness gain over node:test.', decision: 'reject',
      rationale: 'Phoenix is not a Vite application and the native suite is already fast, ESM-native, and dependency-free.'
    }),
    candidate({
      id: 'testcontainers-node', name: 'Testcontainers for Node.js', category: 'docker_lifecycle', primary_source: 'https://node.testcontainers.org/', license: 'MIT',
      maintenance: 'Official documentation reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Dev dependency controlling privileged Docker lifecycle and image/network behavior.',
      cross_platform: 'Docker-dependent; Windows Docker Desktop behavior requires direct validation.', migration_cost: 'Wrap, not replace, benchmark-owned containers and receipt hooks.', observed_friction_ids: ['docker_scheduling', 'benchmark_adapters'],
      acceptance_test: 'An owner-gated no-model probe must prove forced-timeout cleanup, max concurrency one, protected-verifier isolation, exact image identity, and at least 20% less project lifecycle code with under 10% overhead.',
      decision: 'owner_probe_candidate', rationale: 'Historical lifecycle failures and SWE resource cost justify a bounded probe only after benchmark admission.'
    }),
    candidate({
      id: 'p-limit', name: 'p-limit', category: 'concurrency', primary_source: 'https://github.com/sindresorhus/p-limit', license: 'MIT',
      maintenance: 'Primary repository reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Small dependency but another scheduler authority.',
      cross_platform: 'Node/browser JavaScript.', migration_cost: 'Replace trivial serial loops.', observed_friction_ids: ['docker_scheduling'],
      acceptance_test: 'Would need a permitted concurrency greater than one and cancellation semantics missing from native loops.', decision: 'reject',
      rationale: 'The frozen RAM/Docker safety policy requires serial execution, so concurrency convenience is counterproductive.'
    }),
    candidate({
      id: 'execa', name: 'Execa', category: 'process_execution', primary_source: 'https://github.com/sindresorhus/execa', license: 'MIT',
      maintenance: 'Primary repository reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Process-wrapper dependency in a security-sensitive execution boundary.',
      cross_platform: 'Node with Windows support.', migration_cost: 'Rewrite existing child_process boundaries and revalidate quoting.', observed_friction_ids: ['benchmark_adapters'],
      acceptance_test: 'Would need a reproduced process-control defect not fixable with execFile/spawn.', decision: 'reject',
      rationale: 'Project-owned execFile/spawn paths are already receipt-tested; wrapper migration creates risk without a localized defect.'
    }),
    candidate({
      id: 'pino', name: 'Pino', category: 'structured_logging', primary_source: 'https://github.com/pinojs/pino', license: 'MIT',
      maintenance: 'Primary repository reachable 2026-07-15; no version admitted.', dependency_security_cost: 'Logging dependency and serializers outside canonical evidence rules.',
      cross_platform: 'Node JavaScript.', migration_cost: 'Reconcile log levels/serialization with canonical JSONL and hashes.', observed_friction_ids: ['structured_logs'],
      acceptance_test: 'Would need a measured logging throughput or integrity failure.', decision: 'reject',
      rationale: 'Evidence logging is integrity-bound, not throughput-bound, and the native canonical path is already the required behavior.'
    }),
    candidate({
      id: 'omp-native-extension-rpc', name: 'OMP extension and RPC host-tool APIs', category: 'harness_native', primary_source: 'https://github.com/can1357/oh-my-pi/tree/20c0a2e4101d8507e7cbbaf547baa4f9f2340b73', license: 'MIT',
      maintenance: 'Exact admitted source commit and local documentation snapshot.', dependency_security_cost: 'Already admitted runtime; extensions remain project-owned and least privilege.',
      cross_platform: 'Installed Windows binary attested as 16.4.6.', migration_cost: 'None for existing governed RPC boundary.', observed_friction_ids: ['benchmark_adapters', 'structured_logs'],
      acceptance_test: 'Continue exact-version, no-session, no-fallback, receipt, host-tool, and extension-gate conformance.', decision: 'retain_native',
      rationale: 'The existing RPC host-tool wall is the correct neutral model-execution boundary; plugin expansion is unnecessary.'
    }),
    candidate({
      id: 'swe-bench-harness', name: 'Official SWE-bench harness', category: 'benchmark_donor', primary_source: 'https://github.com/SWE-bench/SWE-bench', license: 'MIT',
      maintenance: 'Primary benchmark repository reachable 2026-07-15; exact version not admitted.', dependency_security_cost: 'Python, dataset, Docker images, large disk/RAM, and benchmark-specific lifecycle.',
      cross_platform: 'Official docs emphasize Linux/x86_64; Windows Docker requires project validation.', migration_cost: 'Thin adapter around official gold/base evaluation, never a replacement for Phoenix receipts.', observed_friction_ids: ['docker_scheduling', 'benchmark_adapters'],
      acceptance_test: 'Owner-gated admission must pin source/data/images, pass one base/reference/oracle task at max_workers=1, prove verifier isolation/reset/replay, and project disk/RAM/cost.',
      decision: 'owner_probe_candidate', rationale: 'Use the official harness as benchmark mechanics behind the neutral adapter; do not reimplement SWE verification.'
    }),
  ];
}

export function buildQolDecisionMatrix({ protocol, census, candidates }) {
  const errors = validateBenchmarkReadinessProtocol(protocol);
  if (errors.length) throw new Error(`QoL matrix protocol rejected: ${errors.join('; ')}`);
  if (census?.kind !== 'qol-friction-census-v1' || !Array.isArray(census.surfaces)) throw new Error('QoL census is invalid');
  const frictionIds = new Set(census.surfaces.map(row => row.surface));
  if (!Array.isArray(candidates) || candidates.length === 0) throw new Error('QoL candidates are absent');
  for (const row of candidates) {
    assertExactKeys(row, [
      'id', 'name', 'category', 'primary_source', 'license', 'maintenance', 'dependency_security_cost',
      'cross_platform', 'migration_cost', 'observed_friction_ids', 'measured_savings', 'acceptance_test',
      'decision', 'rationale', 'admitted',
    ], 'QoL candidate');
    for (const key of ['id', 'name', 'category', 'primary_source', 'license', 'maintenance', 'dependency_security_cost', 'cross_platform', 'migration_cost', 'measured_savings', 'acceptance_test', 'rationale']) {
      assertString(row[key], `QoL candidate ${key}`);
    }
    if (!/^https:\/\//.test(row.primary_source)) throw new Error(`QoL source is not primary URL: ${row.id}`);
    if (!QOL_DECISIONS.includes(row.decision)) throw new Error(`invalid QoL decision: ${row.id}`);
    if (row.admitted !== false) throw new Error(`E1-055 cannot admit QoL candidate: ${row.id}`);
    if (!Array.isArray(row.observed_friction_ids) || row.observed_friction_ids.length === 0
      || row.observed_friction_ids.some(id => !frictionIds.has(id))) throw new Error(`QoL candidate lacks localized friction: ${row.id}`);
    if (row.decision === 'owner_probe_candidate' && !/(must|requires)/i.test(row.acceptance_test)) {
      throw new Error(`QoL probe lacks measurable gate: ${row.id}`);
    }
  }
  if (new Set(candidates.map(row => row.id)).size !== candidates.length) throw new Error('duplicate QoL candidate id');
  return sealRecord({
    schema_version: 1,
    kind: 'qol-decision-matrix-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    census_hash: census.census_hash,
    candidates: [...candidates].sort((a, b) => a.id.localeCompare(b.id)),
    owner_probe_candidates: candidates.filter(row => row.decision === 'owner_probe_candidate').map(row => row.id).sort(),
    admitted_dependencies: [],
    package_manifest_changed: false,
    decision_summary: 'Retain native Node and OMP boundaries; defer fast-check, Testcontainers, and official SWE harness to separate owner-gated probes.',
    matrix_hash: '',
  }, 'matrix_hash');
}
