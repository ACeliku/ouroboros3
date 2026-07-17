import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-004-governance-cost-knowledge/source-closure.json';

const EXPECTED_COUNTS = {
  charter_surface_files: 18,
  inherited_files: 9,
  new_runtime_modules: 16,
  new_admitted_files: 25,
  byte_targets: 12,
  adapted_targets: 13,
  donor_test_files: 7,
  donor_tests: 20,
  deferred_donor_test_files: 5,
  deferred_donor_tests: 22,
  deferred_replay_scripts: 2,
  target_owned_test_files: 4,
  target_owned_tests: 17,
  source_code_sha256_pins_removed: 1,
  target_code_sha256_pins: 0,
};

const EXPECTED_ADMITTED = [
  'config/e1-scout-task-002.json',
  'fixtures/s4b-complete-cost/phase2-human-rate-sources.json',
  'lib/audit-policy.mjs',
  'lib/complete-cost-input.mjs',
  'lib/complete-cost-replay.mjs',
  'lib/complete-cost-run-audit.mjs',
  'lib/complete-cost-vector.mjs',
  'lib/complete-cost.mjs',
  'lib/direct-comparator.mjs',
  'lib/knowledge-authoring.mjs',
  'lib/kp-seal.mjs',
  'lib/normalized-provider-cost.mjs',
  'lib/paired-driver.mjs',
  'lib/repo-scout-runner.mjs',
  'lib/repo-scout-verifier.mjs',
  'lib/semantic-rubric.mjs',
  'lib/semantic-witnesses.mjs',
  'lib/think-pipeline.mjs',
  'test/audit-policy.test.mjs',
  'test/complete-cost-vector.test.mjs',
  'test/direct-comparator.test.mjs',
  'test/kp-seal.test.mjs',
  'test/paired-driver.test.mjs',
  'test/repo-scout-runner.test.mjs',
  'test/repo-scout-verifier.test.mjs',
];

const EXPECTED_ADAPTED = [
  'lib/complete-cost-input.mjs',
  'lib/complete-cost.mjs',
  'lib/knowledge-authoring.mjs',
  'lib/kp-seal.mjs',
  'lib/normalized-provider-cost.mjs',
  'lib/paired-driver.mjs',
  'lib/repo-scout-runner.mjs',
  'lib/repo-scout-verifier.mjs',
  'lib/semantic-rubric.mjs',
  'lib/semantic-witnesses.mjs',
  'lib/think-pipeline.mjs',
  'test/complete-cost-vector.test.mjs',
  'test/kp-seal.test.mjs',
];

const EXPECTED_DONOR_TESTS = [
  'test/audit-policy.test.mjs',
  'test/complete-cost-vector.test.mjs',
  'test/direct-comparator.test.mjs',
  'test/kp-seal.test.mjs',
  'test/paired-driver.test.mjs',
  'test/repo-scout-runner.test.mjs',
  'test/repo-scout-verifier.test.mjs',
];

const EXPECTED_DEFERRED = [
  'config/e1-pair-rubric-011.json',
  'config/e1-pair-task-011.json',
  'config/e1-semantic-replay-013.json',
  'config/e1-semantic-rubric-013.json',
  'config/e1-think-protocol-012.json',
  'scripts/replay-complete-cost.mjs',
  'scripts/replay-semantic-rubric.mjs',
  'test/fixtures/e1-013-preserved-findings.json',
  'test/knowledge-authoring.test.mjs',
  'test/normalized-provider-cost.test.mjs',
  'test/semantic-rubric.test.mjs',
  'test/semantic-witness-replay.test.mjs',
  'test/think-pipeline.test.mjs',
];

const EXPECTED_TARGET_TESTS = [
  'test/s4b-knowledge-authoring.test.mjs',
  'test/s4b-normalized-provider-cost.test.mjs',
  'test/s4b-semantic-rubric.test.mjs',
  'test/s4b-think-pipeline.test.mjs',
];

const EXPECTED_EXCLUDED = [
  'knowledge-packets/kp-002-delegation-economics',
  'lib/phase2-gate.mjs',
  'lib/product-comparison-cost-replay.mjs',
  'lib/product-comparison-cost.mjs',
];

const EXPECTED_PRIMARY_SOURCES = [
  ['https://json-schema.org/draft/2020-12/json-schema-core', 'adapt'],
  ['https://nodejs.org/docs/latest-v22.x/api/crypto.html', 'adopt'],
  ['https://nodejs.org/docs/latest-v22.x/api/fs.html', 'adapt'],
  ['https://nodejs.org/docs/latest-v22.x/api/sqlite.html', 'adapt'],
  ['https://nodejs.org/docs/latest-v22.x/api/test.html', 'adopt'],
];

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function hashFile(file) {
  return hash(readFileSync(file));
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

export function validateS4bClosureDocument(archive, closure) {
  const errors = [];
  if (closure.schema_version !== 1 || closure.kind !== 's4b-source-closure') errors.push('S4b closure identity differs');
  if (closure.archive_commit !== archive.archive_commit) errors.push('S4b archive commit differs');
  if (closure.captured_on !== '2026-07-17') errors.push('S4b capture date differs');
  if (!sameJson(closure.counts, EXPECTED_COUNTS)) errors.push('S4b closure counts differ');

  const inherited = closure.inherited_files || [];
  if (inherited.length !== EXPECTED_COUNTS.inherited_files) errors.push('S4b inherited file count differs');
  if (!sameStrings(inherited.map(row => row.target_path), [
    'lib/bounded-repair.mjs', 'test/bounded-repair.test.mjs', 'lib/canonical.mjs',
    'lib/json-schema.mjs', 'lib/evaluator.mjs', 'lib/context-authority.mjs',
    'lib/contract-registry.mjs', 'lib/relational-foundation.mjs', 'lib/execution-receipt.mjs',
  ])) errors.push('S4b inherited file set differs');
  for (const row of inherited) {
    if (!validHash(row.v1_sha256) || !validHash(row.target_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0) {
      errors.push(`S4b inherited provenance differs: ${row.target_path}`);
    }
    if (!['S2', 'S4a'].includes(row.admitted_by)) errors.push(`S4b inherited admission differs: ${row.target_path}`);
  }

  const admitted = closure.admitted_files || [];
  const admittedPaths = admitted.map(row => row.target_path);
  if (!sameStrings(admittedPaths, EXPECTED_ADMITTED)) errors.push('S4b admitted file set differs');
  if (new Set(admittedPaths).size !== admittedPaths.length) errors.push('S4b admitted file set has duplicates');
  if (!sameStrings(admitted.filter(row => row.class === 'adapted').map(row => row.target_path), EXPECTED_ADAPTED)) {
    errors.push('S4b adapted target set differs');
  }
  for (const row of admitted) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0) errors.push(`S4b source provenance differs: ${row.target_path}`);
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`S4b port class differs: ${row.target_path}`);
    if (row.class === 'adapted' && !row.reason) errors.push(`S4b adaptation lacks reason: ${row.target_path}`);
  }
  const relocated = admitted.find(row => row.target_path === 'fixtures/s4b-complete-cost/phase2-human-rate-sources.json');
  if (relocated?.v1_path !== 'knowledge-packets/kp-002-delegation-economics/evidence/phase2-human-rate-sources.json'
      || relocated?.v1_sha256 !== '483b0ffc9803b3ef416b2d33d5506751556207a44bfd273c7018b5f8b8789847') {
    errors.push('S4b complete-cost source relocation differs');
  }

  if (!sameStrings(closure.donor_test_files || [], EXPECTED_DONOR_TESTS)) errors.push('S4b donor test set differs');
  if ((closure.donor_test_files || []).some(relative => !admittedPaths.includes(relative))) errors.push('S4b donor test is not admitted');
  const deferred = closure.deferred_sources || [];
  if (!sameStrings(deferred.map(row => row.v1_path), EXPECTED_DEFERRED)) errors.push('S4b deferred source set differs');
  if (deferred.filter(row => row.v1_path.endsWith('.test.mjs')).reduce((total, row) => total + row.tests, 0) !== 22) {
    errors.push('S4b deferred test count differs');
  }
  for (const row of deferred) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0 || !row.boundary || !row.reason) {
      errors.push(`S4b deferred provenance differs: ${row.v1_path}`);
    }
    if (admittedPaths.includes(row.v1_path)) errors.push(`S4b deferred source was admitted: ${row.v1_path}`);
  }

  const targetOwned = closure.target_owned_verifiers || [];
  if (!sameStrings(targetOwned.map(row => row.path), EXPECTED_TARGET_TESTS)) errors.push('S4b target-owned verifier set differs');
  if (targetOwned.reduce((total, row) => total + row.cases, 0) !== 17 || targetOwned.some(row => !row.scope)) {
    errors.push('S4b target-owned verifier contract differs');
  }

  const adaptations = closure.adaptation_contract || {};
  if (adaptations.root_schema_paths?.length !== 7) errors.push('S4b root schema adaptation count differs');
  if (!sameJson(adaptations.semantic_witness_classifier, {
    excluded_module: 'lib/phase2-gate.mjs',
    source_line_spans: [[18, 21], [36, 115], [197, 252]],
    admitted_export: null,
    required_function: 'classifyPhase2RecordsV1',
    differential_witnesses: 7,
    deviation_grade: 'L2',
  })) errors.push('S4b semantic witness correction differs');
  const packet = adaptations.packet_schema_binding || {};
  if (packet.decision !== 'D6' || packet.packet_field !== 'atom_schema'
      || !sameStrings(packet.required_keys || [], ['version', 'ref', 'sha256'])
      || packet.required_ref !== 'contracts/atom.schema.json'
      || !sameStrings(packet.root_hash_payload || [], ['schema_binding', 'entries'])
      || packet.reject_schema_escape !== true || packet.reject_schema_hash_drift !== true
      || packet.reject_symlinks !== true) errors.push('S4b D6 packet schema binding differs');
  const cost = adaptations.complete_cost_source || {};
  if (cost.policy_ref !== 'registry/complete-cost-policy-014.json'
      || cost.target_source_ref !== 'fixtures/s4b-complete-cost/phase2-human-rate-sources.json'
      || cost.excluded_tree_ported !== false || !validHash(cost.sha256)) errors.push('S4b complete-cost adaptation differs');
  const normalized = adaptations.normalized_provider_cost || {};
  if (normalized.policy_ref !== 'registry/routes.json'
      || normalized.source_policy_ref !== 'config/normalized-provider-cost-v1.json'
      || normalized.source_record_sha256 !== 'ccd03b619440a72dcfc8729db4dfd08cd9dd25593953c0ac0ca77a7f3b77e344'
      || normalized.code_sha256_pin_allowed !== false || normalized.excluded_evidence_allowed !== false) {
    errors.push('S4b normalized provider-cost adaptation differs');
  }

  if (!sameStrings(closure.excluded_paths || [], EXPECTED_EXCLUDED)) errors.push('S4b excluded path set differs');
  if ((closure.excluded_paths || []).some(excluded => admittedPaths.some(target => target === excluded || target.startsWith(`${excluded}/`)))) {
    errors.push('S4b admitted file enters an excluded path');
  }
  const sources = (closure.external_primary_sources || []).map(row => [row.url, row.disposition])
    .sort((left, right) => left[0].localeCompare(right[0]));
  if (!sameJson(sources, EXPECTED_PRIMARY_SOURCES) || (closure.external_primary_sources || []).some(row => !row.use)) {
    errors.push('S4b primary-source dispositions differ');
  }

  const control = closure.source_control || {};
  if (control.head !== archive.archive_commit || control.no_local_object_reuse !== true
      || control.alternates_file_absent !== true || control.selected_test_files !== 13
      || control.selected_tests !== 46 || control.selected_pass !== 46 || control.selected_fail !== 0
      || control.non_corpus_tests !== 44 || control.corpus_copy_tests !== 2
      || control.reconstruction_setup_retries !== 1 || control.source_unchanged !== true) {
    errors.push('S4b source reconstruction evidence differs');
  }
  const requests = closure.request_boundary || {};
  for (const key of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests', 'experiment_requests', 'live_omp_requests']) {
    if (requests[key] !== 0) errors.push(`S4b request boundary differs: ${key}`);
  }
  if (requests.external_source_tool_calls !== 3 || requests.underlying_http_requests !== 'unknown'
      || requests.driver_resource_telemetry !== 'unknown' || requests.helper_command_resource_telemetry !== 'unknown') {
    errors.push('S4b raw external/helper telemetry boundary differs');
  }
  return { errors: [...new Set(errors)], counts: closure.counts };
}

export function validateS4bClosure(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const errors = [];
  const archive = readJson(path.join(root, 'archive.json'));
  const closure = readJson(path.join(root, CLOSURE_PATH));
  errors.push(...validateS4bClosureDocument(archive, closure).errors);

  const state = readJson(path.join(root, 'STATE.json'));
  const binding = state.registry_hashes?.s4b_source_closure;
  if (binding?.path !== CLOSURE_PATH) errors.push('STATE S4b closure path differs');
  else if (binding.sha256 !== hashFile(path.join(root, CLOSURE_PATH))) errors.push('STATE S4b closure hash differs');
  const s4bActive = state.active_packet === 'packets/kp-004-governance-cost-knowledge'
    && state.verification?.s4?.active_sub_slice === 'S4b';
  const s4bSucceeded = state.verification?.s4?.s4b?.status === 'pass'
    && state.verification?.s4?.completed_sub_slices?.includes('S4b');
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && state.verification?.s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  if ((state.current_slice !== 'S4' && !s5Successor && !hasS6Successor(state)) || (!s4bActive && !s4bSucceeded)) {
    errors.push('STATE identifies neither active nor completed S4b');
  }
  const wholeS4Closed = state.admitted_slices?.includes('S4')
    && state.verification?.s4?.status === 'pass'
    && state.verification?.s4?.completed_sub_slices?.includes('S4d')
    && state.verification?.s4?.s4d?.whole_s4_admitted === true;
  if (!state.verification?.s4?.completed_sub_slices?.includes('S4a')
      || state.verification?.s4?.s4b?.whole_s4_admitted !== false
      || (state.admitted_slices?.includes('S4') && !wholeS4Closed)) {
    errors.push('STATE S4b boundary loses S4a or has an invalid whole-S4 successor');
  }

  let localImports = 0;
  let sourcePins = 0;
  if (sourceBound) {
    const sourceRoot = archive.local_path;
    let sourceHead = null;
    let sourceStatus = null;
    try {
      sourceHead = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      sourceStatus = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
    } catch (error) {
      errors.push(`S4b source Git check failed: ${error.message}`);
    }
    if (sourceHead !== archive.archive_commit) errors.push('S4b source HEAD differs');
    if (sourceStatus !== '') errors.push('S4b source worktree is not clean');

    const rows = [...closure.inherited_files, ...closure.admitted_files, ...closure.deferred_sources];
    for (const row of rows) {
      const sourceFile = path.join(sourceRoot, row.v1_path);
      const bytes = readFileSync(sourceFile);
      if (hash(bytes) !== row.v1_sha256) errors.push(`S4b source hash differs: ${row.v1_path}`);
      if (bytes.length !== row.v1_bytes) errors.push(`S4b source byte count differs: ${row.v1_path}`);
    }

    const allowed = new Set([
      ...closure.inherited_files.map(row => row.target_path),
      ...closure.admitted_files.map(row => row.target_path),
    ]);
    let semanticEscapeCount = 0;
    for (const row of closure.admitted_files) {
      if (!row.v1_path.endsWith('.mjs')) continue;
      const source = readFileSync(path.join(sourceRoot, row.v1_path), 'utf8');
      const targets = importTargets(row.target_path, source);
      localImports += targets.length;
      for (const target of targets) {
        if (row.target_path === 'lib/semantic-witnesses.mjs' && target === 'lib/phase2-gate.mjs') {
          semanticEscapeCount += 1;
        } else if (!allowed.has(target)) errors.push(`S4b local import escapes closure: ${row.target_path} -> ${target}`);
      }
      const pins = new Set(source.match(/\b[A-Z][A-Z0-9_]*_SHA256\b/g) || []);
      sourcePins += pins.size;
      if (pins.size && row.target_path !== 'lib/normalized-provider-cost.mjs') {
        errors.push(`S4b unexpected source code SHA-256 pin: ${row.target_path}`);
      }
    }
    if (semanticEscapeCount !== 1) errors.push('S4b semantic witness source escape count differs');
    if (sourcePins !== closure.counts.source_code_sha256_pins_removed) errors.push('S4b source code SHA-256 pin count differs');
  }

  return {
    errors: [...new Set(errors)],
    counts: { ...closure.counts, local_imports: localImports, source_pins: sourcePins, source_bound: sourceBound },
  };
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = validateS4bClosure(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
