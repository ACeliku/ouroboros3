import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-005-campaign-benchmark/source-closure.json';

const EXPECTED_COUNTS = Object.freeze({
  charter_modules: 38,
  inherited_files: 13,
  admitted_runtime_modules: 37,
  admitted_js_scripts: 24,
  admitted_python_scripts: 5,
  admitted_protocol_configs: 25,
  admitted_fixtures: 4,
  admitted_files: 123,
  byte_targets: 101,
  adapted_targets: 22,
  donor_test_files: 28,
  donor_tests: 158,
  deferred_donor_test_files: 5,
  deferred_donor_tests: 48,
  excluded_donor_test_files: 1,
  excluded_donor_tests: 13,
  target_owned_test_files: 5,
  target_owned_tests: 25,
  source_control_test_files: 34,
  source_control_tests: 219,
  source_code_sha256_identifiers: 29,
  source_code_sha256_occurrences: 104,
  target_new_code_sha256_identifiers: 0,
});

const EXPECTED_LIBS = [
  'admitted-source-bootstrap', 'artifact-transfer-projection', 'artifact-transfer-simulation',
  'artifact-transfer-statistics', 'artifact-transfer-throughput', 'benchmark-readiness',
  'benchmark-readiness-adapter', 'benchmark-readiness-advisory', 'benchmark-readiness-omp',
  'benchmark-readiness-policy', 'benchmark-readiness-qol', 'controlled-egress-receipt',
  'controlled-egress-replay', 'delegation-campaign-simulation', 'delegation-task-substrate',
  'delegation-telemetry-candidate', 'durability-audit', 'executable-think-pair',
  'executable-think-replay', 'external-attempt-audit', 'external-attempt-audit-replay',
  'external-platform-receipt', 'external-platform-replay', 'external-task-admission',
  'external-task-admission-replay', 'external-task-source', 'git-object-store',
  'lift-tensor-simulation', 'lift-tensor-statistics', 'repository-policy',
  'swe-bench-calibration', 'swe-bench-calibration-replay', 'swe-bench-census',
  'swe-bench-model-adjudication', 'swe-bench-model-calibration',
  'swe-workspace-sanitization', 'verifier-owned-state',
].map(name => `lib/${name}.mjs`);

const EXPECTED_JS_SCRIPTS = [
  'adjudicate-swe-bench-model-calibration', 'audit-controlled-egress-probe',
  'audit-executable-think-task', 'audit-external-platform-probe',
  'audit-external-task-admission', 'bootstrap-admitted-source',
  'build-artifact-transfer-launch-package', 'build-artifact-transfer-throughput-bridge',
  'build-benchmark-readiness', 'build-delegation-instrumentation-candidate',
  'build-delegation-task-substrate', 'build-durability-audit',
  'census-swe-bench-source-data', 'probe-controlled-egress', 'probe-external-platform',
  'repack-git-object-store', 'replay-swe-bench-calibration', 'run-artifact-transfer-block',
  'run-executable-think-task', 'run-external-task-admission', 'run-lift-tensor-simulations',
  'run-swe-bench-calibration', 'run-swe-bench-model-calibration',
  'run-swe-workspace-sanitization',
].map(name => `scripts/${name}.mjs`);

const EXPECTED_PYTHON = [
  'scripts/controlled-egress-probe-client.py',
  'scripts/controlled-egress-proxy.py',
  'scripts/extract-swe-bench-calibration.py',
  'scripts/materialize-swe-task.py',
  'scripts/read-swe-bench-parquet.py',
];

const EXPECTED_CONFIGS = [
  'config/e1-external-runtime-probe-016.json',
  'config/e1-executable-task-admission-017.json',
  'config/e1-controlled-egress-audit-018.json',
  'config/e1-executable-task-admission-019.json',
  'config/e1-artifact-transfer-documentation-successor-043.json',
  'config/e1-artifact-transfer-zero-request-launch-package-044.json',
  'config/e1-forward-only-durability-hardening-045.json',
  'config/e1-durability-known-fixture-allowlist-046.json',
  'config/e1-forward-only-durability-fixture-successor-046.json',
  'config/e1-artifact-package-manifest-replay-successor-047.json',
  'config/e1-git-object-repack-048.json',
  'config/e1-durability-replay-successor-051.json',
  'config/e1-logical-object-reconstruction-successor-052.json',
  'config/e1-artifact-transfer-throughput-bridge-053.json',
  'config/e1-benchmark-readiness-zero-request-055.json',
  'config/e1-swe-bench-source-data-census-056.json',
  'config/e1-swe-bench-calibration-probe-057.json',
  'config/e1-swe-bench-calibration-probe-057a.json',
  'config/e1-swe-bench-calibration-repair-058.json',
  'config/e1-swe-bench-calibration-repair-059.json',
  'config/e1-swe-bench-calibration-repair-060.json',
  'config/e1-swe-bench-model-calibration-061.json',
  'config/e1-swe-bench-model-calibration-062.json',
  'config/e1-swe-bench-model-adjudication-063.json',
  'config/paper-lift-tensor-analysis-v1.json',
];

const EXPECTED_FIXTURES = [
  'fixtures/artifact-transfer-synthetic-v1.json',
  'fixtures/benchmark-readiness-v1/benchmark-adapter-fixtures.json',
  'fixtures/benchmark-readiness-v1/qol-measurement.json',
  'fixtures/s4c-durability/large-artifact-policy-v1.json',
];

const EXPECTED_DONOR_TESTS = [
  'admitted-source-bootstrap', 'artifact-transfer-simulation', 'artifact-transfer-statistics',
  'artifact-transfer-throughput', 'benchmark-readiness-adapter',
  'benchmark-readiness-advisory', 'benchmark-readiness-build', 'benchmark-readiness-omp',
  'benchmark-readiness-policy', 'benchmark-readiness-qol', 'controlled-egress',
  'delegation-campaign-simulation', 'delegation-telemetry-candidate', 'durability-audit',
  'external-attempt-audit', 'external-platform-receipt', 'external-task-admission',
  'git-object-store', 'lift-tensor-simulation', 'lift-tensor-statistics',
  'repository-policy', 'swe-bench-calibration-replay', 'swe-bench-calibration-runner',
  'swe-bench-census-core', 'swe-bench-census-runner', 'swe-bench-model-adjudication',
  'swe-bench-model-calibration', 'swe-workspace-sanitization',
].map(name => `test/${name}.test.mjs`);

const EXPECTED_ADAPTED = [
  'lib/admitted-source-bootstrap.mjs',
  'lib/benchmark-readiness-omp.mjs',
  'lib/benchmark-readiness-policy.mjs',
  'lib/controlled-egress-receipt.mjs',
  'lib/delegation-telemetry-candidate.mjs',
  'lib/durability-audit.mjs',
  'lib/external-platform-receipt.mjs',
  'lib/external-task-admission.mjs',
  'lib/repository-policy.mjs',
  'lib/swe-bench-model-calibration.mjs',
  'scripts/build-artifact-transfer-launch-package.mjs',
  'scripts/build-benchmark-readiness.mjs',
  'scripts/census-swe-bench-source-data.mjs',
  'scripts/run-lift-tensor-simulations.mjs',
  'scripts/run-swe-bench-calibration.mjs',
  'scripts/run-swe-bench-model-calibration.mjs',
  'test/benchmark-readiness-adapter.test.mjs',
  'test/benchmark-readiness-advisory.test.mjs',
  'test/benchmark-readiness-policy.test.mjs',
  'test/durability-audit.test.mjs',
  'test/lift-tensor-simulation.test.mjs',
  'test/repository-policy.test.mjs',
];

const EXPECTED_INHERITED = [
  'lib/canonical.mjs', 'lib/complete-cost-replay.mjs', 'lib/complete-cost-vector.mjs',
  'lib/complete-cost.mjs', 'lib/context-authority.mjs', 'lib/evaluator.mjs',
  'lib/event-ledger.mjs', 'lib/execution-receipt.mjs', 'lib/execution-runtime.mjs',
  'lib/json-schema.mjs', 'lib/normalized-provider-cost.mjs', 'lib/omp-capacity.mjs',
  'lib/slice-orchestrator.mjs',
];

const EXPECTED_DEFERRED = [
  'config/e1-admitted-source-bootstrap-successor-050.json',
  'config/e1-clean-clone-byte-fidelity-successor-049.json',
  'config/e1-executable-think-pair-020-v2.json',
  'config/e1-executable-think-pair-020.json',
  'scripts/runtime-tool-wall.ts',
  'test/artifact-transfer-projection.test.mjs',
  'test/delegation-task-substrate.test.mjs',
  'test/durability-replay.test.mjs',
  'test/executable-think-pair.test.mjs',
  'test/swe-bench-calibration-core.test.mjs',
];

const EXPECTED_EXCLUDED = [
  'lib/adaptive-omp-calibration.mjs',
  'scripts/audit-adaptive-omp-calibration.mjs',
  'scripts/run-adaptive-omp-calibration.mjs',
  'test/adaptive-omp-calibration.test.mjs',
];

const EXPECTED_TARGET_TESTS = [
  'test/s4c-artifact-transfer.test.mjs',
  'test/s4c-boundaries.test.mjs',
  'test/s4c-delegation-substrate.test.mjs',
  'test/s4c-executable-think.test.mjs',
  'test/s4c-swe-calibration.test.mjs',
];

const EXPECTED_PRIMARY_SOURCES = [
  ['https://docs.docker.com/engine/security/protect-access/', 'adapt'],
  ['https://git-scm.com/docs/git-fsck', 'adopt'],
  ['https://github.com/laude-institute/terminal-bench-2', 'adopt'],
  ['https://github.com/SWE-bench/SWE-bench', 'adapt'],
  ['https://openreview.net/pdf?id=VTF8yNQM66', 'adopt'],
];

const EXPECTED_PIN_IDENTIFIERS = [
  'ADMITTED_SOURCE_PROTOCOL_CANONICAL_SHA256', 'ADMITTED_SOURCE_PROTOCOL_RAW_SHA256',
  'ARTIFACT_TRANSFER_PROTOCOL_FILE_SHA256', 'ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256',
  'BENCHMARK_READINESS_PROTOCOL_FILE_SHA256', 'DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256',
  'DURABILITY_FIXTURE_ALLOWLIST_RAW_SHA256', 'DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256',
  'DURABILITY_FIXTURE_SUCCESSOR_RAW_SHA256', 'DURABILITY_PROTOCOL_CANONICAL_SHA256',
  'DURABILITY_PROTOCOL_RAW_SHA256', 'DURABILITY_RETAINED_MANIFEST_RAW_SHA256',
  'EMPTY_SHA256', 'EXPECTED_LICENSE_SHA256', 'F2P_SHA256',
  'LARGE_ARTIFACT_POLICY_CANONICAL_SHA256', 'LARGE_ARTIFACT_POLICY_RAW_SHA256',
  'MANIFEST_REPLAY_PROTOCOL_CANONICAL_SHA256', 'MANIFEST_REPLAY_PROTOCOL_RAW_SHA256',
  'P2P_SHA256', 'PARQUET_SHA256', 'PATCH_SHA256', 'PROBLEM_STATEMENT_SHA256',
  'SWE_CENSUS_PROTOCOL_FILE_SHA256', 'SWE_MODEL_ADJUDICATION_PROTOCOL_FILE_SHA256',
  'SWE_MODEL_PROBLEM_SHA256', 'SWE_PROBE_PROTOCOL_FILE_SHA256',
  'SWE_PROBE_SUCCESSOR_FILE_SHA256', 'TEST_PATCH_SHA256',
];

const EXPECTED_REPOSITORY_POLICY = Object.freeze({
  schema_version: 2,
  policy_id: 'ouroboros3-repository-surface-v2',
  default: 'deny',
  root_files: [
    '.gitattributes', '.gitignore', 'AGENTS.md', 'archive.json', 'constitution.md',
    'i-think-the-repository-typed-harbor.md', 'LICENSE', 'MAP.md', 'package-lock.json',
    'package.json', 'PORT-MANIFEST.json', 'QUESTIONS.md', 'README.md', 'SECURITY.md',
    'STATE.json', 'vocabulary.json',
  ],
  allowed_roots: [
    '.agents/', '.github/', '.omp/', 'cas/', 'config/', 'contracts/', 'docs/',
    'draft papers/', 'experiments/', 'fixtures/', 'knowledge/', 'lib/', 'packets/',
    'registry/', 'scripts/', 'test/',
  ],
  forbidden_surfaces: [
    '.env*', '*.local.*', 'auth/', 'credentials*', 'id_ed25519', 'id_rsa',
    'knowledge-packets/', 'private/', 'runs/', 'runtime/', 'secrets*',
  ],
  symlinks: 'forbidden',
  text_eol: 'lf',
  windows_launcher_eol: 'lf',
});

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function hashFile(file) {
  return digest(readFileSync(file));
}

function hasS8Successor(state) {
  const s8 = state.verification?.s8;
  const admitted = s8?.status === 'pass';
  return ['candidate-pass', 'pass'].includes(s8?.status)
    && state.current_slice === 'S8' && state.slice_status === s8.status
    && state.active_packet === 'packets/kp-009-cutover'
    && s8.canonical_packet === 'packets/kp-009-cutover'
    && s8.source_closure_ref === 'packets/kp-009-cutover/source-closure.json'
    && s8.s8_admitted === admitted && state.admitted_slices?.includes('S8') === admitted
    && state.verification?.s7?.status === 'pass' && state.verification?.s7?.s7_admitted === true
    && state.admitted_slices?.includes('S7');
}

function hasS6Successor(state) {
  const s6 = state.verification?.s6;
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const expectedBlocker = s6?.status === 'target-frozen' ? 'repair-in-progress'
    : s6?.status === 'candidate-pass' ? 'candidate-pass'
      : s6?.status === 'pass' ? 'pass' : null;
  const admitted = s6?.status === 'pass';
  const currentS6 = state.current_slice === 'S6' && state.slice_status === s6?.status
    && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair';
  return (currentS6 || hasS8Successor(state))
    && s6?.canonical_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.source_closure_ref === 'packets/kp-007-phase-c-sanitizer-repair/source-closure.json'
    && expectedBlocker !== null && s6?.s6_admitted === admitted
    && state.admitted_slices?.includes('S6') === admitted
    && state.verification?.s5?.status === 'pass' && state.verification?.s5?.s5_admitted === true
    && state.admitted_slices?.includes('S4') && state.admitted_slices?.includes('S5')
    && state.owner_gates?.phase_c_blocked_port === 'approved'
    && blocker?.earliest_slice === 'S6' && blocker?.status === expectedBlocker;
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameStrings(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function importTargets(relative, source) {
  const targets = [];
  const pattern = /(?:\bfrom\s+|\bimport\s*\()\s*['"](\.[^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    if (!match[1].endsWith('.mjs')) continue;
    targets.push(path.posix.normalize(path.posix.join(path.posix.dirname(relative), match[1])));
  }
  return targets;
}

function gitBlob(sourceRoot, commit, relative) {
  return execFileSync('git', ['-C', sourceRoot, 'show', `${commit}:${relative}`], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function expectedAdmitted() {
  return [...EXPECTED_LIBS, ...EXPECTED_JS_SCRIPTS, ...EXPECTED_PYTHON, ...EXPECTED_CONFIGS,
    ...EXPECTED_FIXTURES, ...EXPECTED_DONOR_TESTS];
}

export function validateS4cClosureDocument(archive, closure) {
  const errors = [];
  if (closure.schema_version !== 1 || closure.kind !== 's4c-source-closure') errors.push('S4c closure identity differs');
  if (closure.archive_commit !== archive.archive_commit) errors.push('S4c archive commit differs');
  if (closure.captured_on !== '2026-07-17') errors.push('S4c capture date differs');
  if (!sameJson(closure.counts, EXPECTED_COUNTS)) errors.push('S4c closure counts differ');

  const inherited = closure.inherited_files || [];
  if (!sameStrings(inherited.map(row => row.target_path), EXPECTED_INHERITED)) errors.push('S4c inherited file set differs');
  for (const row of inherited) {
    if (!validHash(row.v1_sha256) || !validHash(row.target_sha256)
        || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0
        || !['S2', 'S4a', 'S4b'].includes(row.admitted_by)) {
      errors.push(`S4c inherited provenance differs: ${row.target_path}`);
    }
  }

  const admitted = closure.admitted_files || [];
  const admittedPaths = admitted.map(row => row.target_path);
  if (!sameStrings(admittedPaths, expectedAdmitted())) errors.push('S4c admitted file set differs');
  if (new Set(admittedPaths).size !== admittedPaths.length) errors.push('S4c admitted file set has duplicates');
  if (!sameStrings(admitted.filter(row => row.class === 'adapted').map(row => row.target_path), EXPECTED_ADAPTED)) {
    errors.push('S4c adapted target set differs');
  }
  for (const row of admitted) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0) {
      errors.push(`S4c source provenance differs: ${row.target_path}`);
    }
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`S4c port class differs: ${row.target_path}`);
    if (row.class === 'adapted' && !row.reason) errors.push(`S4c adaptation lacks reason: ${row.target_path}`);
  }
  const historicalPolicy = admitted.find(row => row.target_path === 'fixtures/s4c-durability/large-artifact-policy-v1.json');
  if (historicalPolicy?.v1_path !== 'config/large-artifact-policy-v1.json' || historicalPolicy?.class !== 'byte') {
    errors.push('S4c historical durability-policy relocation differs');
  }

  if (!sameStrings(closure.donor_test_files || [], EXPECTED_DONOR_TESTS)) errors.push('S4c donor test set differs');
  if ((closure.donor_test_files || []).some(relative => !admittedPaths.includes(relative))) errors.push('S4c donor test is not admitted');

  const deferred = closure.deferred_sources || [];
  if (!sameStrings(deferred.map(row => row.v1_path), EXPECTED_DEFERRED)) errors.push('S4c deferred source set differs');
  if (deferred.filter(row => row.v1_path.endsWith('.test.mjs')).reduce((sum, row) => sum + row.tests, 0) !== 48) {
    errors.push('S4c deferred test count differs');
  }
  for (const row of deferred) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0
        || !row.boundary || !row.reason) errors.push(`S4c deferred provenance differs: ${row.v1_path}`);
  }

  const excluded = closure.excluded_sources || [];
  if (!sameStrings(excluded.map(row => row.v1_path), EXPECTED_EXCLUDED)) errors.push('S4c excluded source set differs');
  if (excluded.filter(row => row.v1_path.endsWith('.test.mjs')).reduce((sum, row) => sum + row.tests, 0) !== 13) {
    errors.push('S4c excluded test count differs');
  }
  for (const row of excluded) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0
        || !row.boundary || !row.reason) errors.push(`S4c excluded provenance differs: ${row.v1_path}`);
  }
  if (admittedPaths.some(relative => /(?:native-codex|product-cohort|adaptive-omp-calibration)/.test(relative))) {
    errors.push('S4c admits an excluded native, product, or adaptive family path');
  }

  const targetOwned = closure.target_owned_verifiers || [];
  if (!sameStrings(targetOwned.map(row => row.path), EXPECTED_TARGET_TESTS)) errors.push('S4c target-owned verifier set differs');
  if (targetOwned.reduce((sum, row) => sum + row.cases, 0) !== 25 || targetOwned.some(row => !row.scope)) {
    errors.push('S4c target-owned verifier contract differs');
  }

  const adaptations = closure.adaptation_contract || {};
  if (adaptations.import_escapes?.length !== 2) errors.push('S4c import-escape correction count differs');
  const product = adaptations.import_escapes?.find(row => row.excluded_import === 'lib/product-cohort.mjs');
  if (product?.admitted_dependency !== 'lib/external-task-source.mjs#parseExternalTaskConfig'
      || !sameJson(product?.source_line_spans, [[184, 251]]) || product?.deviation_grade !== 'L2') {
    errors.push('S4c product helper extraction differs');
  }
  const adaptive = adaptations.import_escapes?.find(row => row.excluded_import === 'lib/adaptive-omp-calibration.mjs');
  if (adaptive?.replacement !== 'lib/structured-worker-output.mjs'
      || !sameStrings(adaptive?.admitted_exports || [], ['buildAdaptivePrompt', 'evaluateAdaptiveOutput'])
      || !sameJson(adaptive?.source_line_spans, [[70, 75], [501, 565]])
      || adaptive?.deviation_grade !== 'L2') errors.push('S4c adaptive helper extraction differs');
  if (adaptations.root_schema_paths?.length !== 7 || adaptations.registry_aliases?.length !== 8) {
    errors.push('S4c path adaptation counts differ');
  }

  const repository = adaptations.repository_policy_successor || {};
  if (repository.predecessor_v1_path !== 'config/repository-policy.json'
      || repository.source_record_sha256 !== '4076ab0975346bf2fef811ac446dad6a929bf9141a33d14a6e00c0439ac612b3'
      || repository.target_sha256 !== repository.source_record_sha256
      || repository.target_path !== 'registry/repository-policy.json'
      || repository.source_manifest_class_after_s4c !== 'adapted'
      || repository.deviation_grade !== 'L2'
      || !sameJson(repository.target_document, EXPECTED_REPOSITORY_POLICY)) {
    errors.push('S4c repository-policy successor differs');
  }
  if (!sameJson(adaptations.predecessor_verifier_transition, {
    verifier: 'scripts/verify-s4b-freeze.mjs',
    later_active_packet: 'packets/kp-005-campaign-benchmark',
    required_s4b_status: 'pass',
    required_completed_sub_slice: 'S4b',
    whole_s4_admitted: false,
  })) errors.push('S4c predecessor-verifier transition differs');
  const durability = adaptations.durability_policy || {};
  if (durability.historical_target_ref !== 'fixtures/s4c-durability/large-artifact-policy-v1.json'
      || durability.current_law_ref !== 'registry/large-artifact-policy.json'
      || durability.current_law_superseded !== false || durability.retained_replay_ported !== false) {
    errors.push('S4c durability boundary differs');
  }
  const sanitizer = adaptations.sanitizer_boundary || {};
  if (sanitizer.module_and_synthetic_test_ported !== true || sanitizer.runner_ported_but_not_executed !== true
      || sanitizer.docker_runs !== 0 || sanitizer.fresh_sanitization_evidence !== false
      || sanitizer.repair_earliest_slice !== 'S6'
      || sanitizer.blocked_repair_id !== 'phase-c-swe-workspace-sanitizer') {
    errors.push('S4c sanitizer boundary differs');
  }
  if (!sameStrings(adaptations.code_pin_policy?.source_identifiers || [], EXPECTED_PIN_IDENTIFIERS)
      || adaptations.code_pin_policy?.new_identifier_allowed !== false
      || adaptations.code_pin_policy?.frozen_ledger_ref !== 'registry/frozen.json') {
    errors.push('S4c code-pin boundary differs');
  }

  const sources = (closure.external_primary_sources || []).map(row => [row.url, row.disposition])
    .sort((left, right) => left[0].localeCompare(right[0]));
  if (!sameJson(sources, EXPECTED_PRIMARY_SOURCES)
      || (closure.external_primary_sources || []).some(row => !row.use)) {
    errors.push('S4c primary-source dispositions differ');
  }

  const control = closure.source_control || {};
  if (control.head !== archive.archive_commit || control.no_local_object_reuse !== true
      || control.alternates_file_absent !== true
      || control.initial_runtime_absent_run?.tests !== 219
      || control.initial_runtime_absent_run?.pass !== 218
      || control.initial_runtime_absent_run?.fail !== 1
      || !control.initial_runtime_absent_run?.expected_failure
      || control.source_bootstrap?.commit !== '2fd12b88aafdd04a52c298e3940bcb189f9766d6'
      || control.source_bootstrap?.model_requests !== 0 || control.source_bootstrap?.benchmark_runs !== 0
      || control.source_verify?.status !== 'pass' || control.source_verify?.clean !== true
      || control.selected_test_files !== 34 || control.selected_tests !== 219
      || control.selected_pass !== 219 || control.selected_fail !== 0
      || control.disposable_transplant?.registered_tests !== 121
      || control.disposable_transplant?.pass !== 100 || control.disposable_transplant?.fail !== 21
      || control.reconstruction_setup_retries !== 0 || control.source_unchanged !== true) {
    errors.push('S4c source control evidence differs');
  }

  const requests = closure.request_boundary || {};
  for (const key of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests',
    'experiment_requests', 'live_omp_requests']) {
    if (requests[key] !== 0) errors.push(`S4c request boundary differs: ${key}`);
  }
  if (requests.web_tool_calls !== 4 || requests.git_remote_probes !== 1
      || requests.source_bootstrap_git_clones !== 1 || requests.underlying_http_requests !== 'unknown'
      || requests.driver_resource_telemetry !== 'unknown'
      || requests.helper_command_resource_telemetry !== 'unknown') {
    errors.push('S4c raw external/helper telemetry boundary differs');
  }
  return { errors: [...new Set(errors)], counts: closure.counts };
}

export function validateS4cClosure(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const errors = [];
  const archive = readJson(path.join(root, 'archive.json'));
  const closure = readJson(path.join(root, CLOSURE_PATH));
  errors.push(...validateS4cClosureDocument(archive, closure).errors);

  const state = readJson(path.join(root, 'STATE.json'));
  const binding = state.registry_hashes?.s4c_source_closure;
  if (binding?.path !== CLOSURE_PATH) errors.push('STATE S4c closure path differs');
  else if (binding.sha256 !== hashFile(path.join(root, CLOSURE_PATH))) errors.push('STATE S4c closure hash differs');
  const s4cActive = state.active_packet === 'packets/kp-005-campaign-benchmark'
    && state.verification?.s4?.active_sub_slice === 'S4c'
    && state.verification?.s4?.s4c?.status === 'source-frozen';
  const s4cSucceeded = state.verification?.s4?.s4c?.status === 'pass'
    && state.verification?.s4?.completed_sub_slices?.includes('S4c');
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && state.verification?.s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  if ((state.current_slice !== 'S4' && !s5Successor && !hasS6Successor(state)) || (!s4cActive && !s4cSucceeded)) {
    errors.push('STATE identifies neither active nor completed S4c');
  }
  const wholeS4Closed = state.admitted_slices?.includes('S4')
    && state.verification?.s4?.status === 'pass'
    && state.verification?.s4?.completed_sub_slices?.includes('S4d')
    && state.verification?.s4?.s4d?.whole_s4_admitted === true;
  if (!state.verification?.s4?.completed_sub_slices?.includes('S4a')
      || !state.verification?.s4?.completed_sub_slices?.includes('S4b')
      || state.verification?.s4?.s4c?.whole_s4_admitted !== false
      || (state.admitted_slices?.includes('S4') && !wholeS4Closed)) {
    errors.push('STATE S4c boundary loses completed predecessors or has an invalid whole-S4 successor');
  }
  const blocked = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockedStatus = hasS6Successor(state)
    ? (state.verification.s6.status === 'target-frozen' ? 'repair-in-progress'
      : state.verification.s6.status === 'candidate-pass' ? 'candidate-pass' : 'pass')
    : 'blocked-until-s6';
  if (blocked?.earliest_slice !== 'S6' || blocked?.status !== blockedStatus) {
    errors.push('STATE loses the S6 sanitizer repair boundary');
  }
  const packet = readJson(path.join(root, 'packets/kp-005-campaign-benchmark/packet.json'));
  const packetLifecycleValid = packet.status === 'open'
    || (packet.status === 'closed' && packet.completed_sub_slices?.includes('S4c'));
  if (!packetLifecycleValid || packet.active_slice !== 'S4'
      || packet.next_sub_slice !== 'S4d' || packet.source_closure_ref !== 'source-closure.json') {
    errors.push('S4c packet state differs');
  }

  let localImports = 0;
  let pinOccurrences = 0;
  const pinIdentifiers = new Set();
  if (sourceBound) {
    const sourceRoot = archive.local_path;
    let sourceHead = null;
    let sourceStatus = null;
    try {
      sourceHead = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      sourceStatus = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
    } catch (error) {
      errors.push(`S4c source Git check failed: ${error.message}`);
    }
    if (sourceHead !== archive.archive_commit) errors.push('S4c source HEAD differs');
    if (sourceStatus !== '') errors.push('S4c source worktree is not clean');

    const rows = [...closure.inherited_files, ...closure.admitted_files,
      ...closure.deferred_sources, ...closure.excluded_sources];
    for (const row of rows) {
      try {
        const bytes = gitBlob(sourceRoot, closure.archive_commit, row.v1_path);
        if (digest(bytes) !== row.v1_sha256) errors.push(`S4c source hash differs: ${row.v1_path}`);
        if (bytes.length !== row.v1_bytes) errors.push(`S4c source byte count differs: ${row.v1_path}`);
      } catch (error) {
        errors.push(`S4c source blob unavailable: ${row.v1_path} (${error.message})`);
      }
    }

    const allowed = new Set([
      ...closure.inherited_files.map(row => row.target_path),
      ...closure.admitted_files.map(row => row.target_path),
    ]);
    const expectedEscapes = new Set([
      'lib/admitted-source-bootstrap.mjs -> lib/product-cohort.mjs',
      'lib/swe-bench-model-calibration.mjs -> lib/adaptive-omp-calibration.mjs',
      'scripts/run-swe-bench-model-calibration.mjs -> lib/adaptive-omp-calibration.mjs',
    ]);
    const observedEscapes = new Set();
    for (const row of closure.admitted_files) {
      if (!row.v1_path.endsWith('.mjs')) continue;
      const source = gitBlob(sourceRoot, closure.archive_commit, row.v1_path).toString('utf8');
      const targets = importTargets(row.target_path, source);
      localImports += targets.length;
      for (const target of targets) {
        const edge = `${row.target_path} -> ${target}`;
        if (expectedEscapes.has(edge)) observedEscapes.add(edge);
        else if (!allowed.has(target)) errors.push(`S4c local import escapes closure: ${edge}`);
      }
    }
    if (!sameStrings(observedEscapes, expectedEscapes)) errors.push('S4c source import-escape set differs');

    for (const row of closure.admitted_files.filter(item => /^(?:lib|scripts)\//.test(item.target_path)
      && /\.(?:mjs|py)$/.test(item.target_path))) {
      const source = gitBlob(sourceRoot, closure.archive_commit, row.v1_path).toString('utf8');
      for (const match of source.matchAll(/\b[A-Z][A-Z0-9_]*_SHA256\b/g)) {
        pinOccurrences += 1;
        pinIdentifiers.add(match[0]);
      }
    }
    if (pinOccurrences !== EXPECTED_COUNTS.source_code_sha256_occurrences
        || !sameStrings(pinIdentifiers, EXPECTED_PIN_IDENTIFIERS)) {
      errors.push('S4c source code-pin inventory differs');
    }
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      ...closure.counts,
      local_imports: localImports,
      source_pin_identifiers: pinIdentifiers.size,
      source_pin_occurrences: pinOccurrences,
      source_bound: sourceBound,
    },
  };
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = validateS4cClosure(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
