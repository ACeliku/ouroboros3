import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-003-core-execution-harness/source-closure.json';

const EXPECTED_COUNTS = {
  charter_modules: 15,
  inherited_foundations: 2,
  forward_dependency_modules: 1,
  new_admitted_files: 35,
  byte_targets: 28,
  adapted_targets: 7,
  donor_test_files: 12,
  donor_tests: 55,
  deferred_test_files: 2,
  fixture_files: 9,
  code_hash_pins: 0,
};

const EXPECTED_ADMITTED = [
  'fixtures/kp-000-closure-integrity/expected.json',
  'fixtures/kp-000-closure-integrity/manifest.json',
  'fixtures/kp-000-closure-integrity/source/claims.json',
  'fixtures/kp-000-closure-integrity/source/code/kp-closure-excerpt.txt',
  'fixtures/kp-000-closure-integrity/source/evidence/full-test-suite.json',
  'fixtures/kp-000-closure-integrity/source/state.jsonl',
  'fixtures/kp-000-closure-integrity/source/tests/metadata-rewrite-excerpt.txt',
  'fixtures/kp-000-closure-integrity/task-contract.json',
  'lib/bounded-repair.mjs',
  'lib/context-authority.mjs',
  'lib/contract-registry.mjs',
  'lib/delegation-policy.mjs',
  'lib/driver-usage.mjs',
  'lib/evaluator.mjs',
  'lib/event-ledger.mjs',
  'lib/execution-receipt.mjs',
  'lib/execution-runtime.mjs',
  'lib/omp-capacity.mjs',
  'lib/relational-foundation.mjs',
  'lib/replay.mjs',
  'lib/run-projection.mjs',
  'lib/slice-orchestrator.mjs',
  'test/bounded-repair.test.mjs',
  'test/context-authority.test.mjs',
  'test/contract-registry.test.mjs',
  'test/delegation-policy.test.mjs',
  'test/driver-usage.test.mjs',
  'test/evaluator.test.mjs',
  'test/event-ledger.test.mjs',
  'test/execution-receipt.test.mjs',
  'test/execution-runtime.test.mjs',
  'test/fixtures/fake-omp-rpc.mjs',
  'test/omp-capacity.test.mjs',
  'test/replay.test.mjs',
  'test/slice-orchestrator.test.mjs',
];

const EXPECTED_ADAPTED = [
  'lib/bounded-repair.mjs',
  'lib/contract-registry.mjs',
  'lib/event-ledger.mjs',
  'lib/execution-receipt.mjs',
  'lib/relational-foundation.mjs',
  'lib/slice-orchestrator.mjs',
  'test/evaluator.test.mjs',
];

const EXPECTED_DONOR_TESTS = [
  'test/bounded-repair.test.mjs',
  'test/context-authority.test.mjs',
  'test/contract-registry.test.mjs',
  'test/delegation-policy.test.mjs',
  'test/driver-usage.test.mjs',
  'test/evaluator.test.mjs',
  'test/event-ledger.test.mjs',
  'test/execution-receipt.test.mjs',
  'test/execution-runtime.test.mjs',
  'test/omp-capacity.test.mjs',
  'test/replay.test.mjs',
  'test/slice-orchestrator.test.mjs',
];

const EXPECTED_SCHEMA_URLS = [
  ['lib/bounded-repair.mjs', '../knowledge-packets/kp-000-relational-foundation/contracts/context-manifest.schema.json', '../contracts/context-manifest.schema.json'],
  ['lib/event-ledger.mjs', '../knowledge-packets/kp-000-relational-foundation/contracts/event.schema.json', '../contracts/event.schema.json'],
  ['lib/execution-receipt.mjs', '../knowledge-packets/kp-000-relational-foundation/contracts/execution-receipt.schema.json', '../contracts/execution-receipt.schema.json'],
  ['lib/slice-orchestrator.mjs', '../knowledge-packets/kp-000-relational-foundation/contracts/context-manifest.schema.json', '../contracts/context-manifest.schema.json'],
  ['test/evaluator.test.mjs', '../knowledge-packets/kp-000-relational-foundation/contracts/worker-result.schema.json', '../contracts/worker-result.schema.json'],
];

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function hashFile(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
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

export function validateS4aClosureDocument(archive, closure) {
  const errors = [];
  if (closure.schema_version !== 1 || closure.kind !== 's4a-source-closure') errors.push('S4a closure identity differs');
  if (closure.archive_commit !== archive.archive_commit) errors.push('S4a closure archive commit differs');
  if (closure.captured_on !== '2026-07-16') errors.push('S4a capture date differs');
  if (!sameJson(closure.counts, EXPECTED_COUNTS)) errors.push('S4a closure counts differ');

  const admitted = closure.admitted_files || [];
  const paths = admitted.map(row => row.target_path);
  if (!sameStrings(paths, EXPECTED_ADMITTED)) errors.push('S4a admitted file set differs');
  if (new Set(paths).size !== paths.length) errors.push('S4a admitted file set has duplicates');
  for (const row of admitted) {
    if (row.v1_path !== row.target_path) errors.push(`S4a source and target paths differ: ${row.target_path}`);
    if (!validHash(row.v1_sha256)) errors.push(`S4a source hash is invalid: ${row.target_path}`);
    if (!Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0) errors.push(`S4a byte count is invalid: ${row.target_path}`);
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`S4a port class is invalid: ${row.target_path}`);
    if (row.class === 'adapted' && !row.reason) errors.push(`S4a adaptation lacks a reason: ${row.target_path}`);
  }
  if (!sameStrings(admitted.filter(row => row.class === 'adapted').map(row => row.target_path), EXPECTED_ADAPTED)) {
    errors.push('S4a adapted target set differs');
  }
  if (admitted.filter(row => row.class === 'byte').length !== 28) errors.push('S4a byte target count differs');

  const inherited = closure.inherited_foundations || [];
  if (!sameStrings(inherited.map(row => row.target_path), ['lib/canonical.mjs', 'lib/json-schema.mjs'])) {
    errors.push('S4a inherited foundation set differs');
  }
  for (const row of inherited) {
    if (row.v1_path !== row.target_path || row.admitted_by !== 'S2') errors.push(`S4a inherited provenance differs: ${row.target_path}`);
    if (!validHash(row.v1_sha256) || !validHash(row.target_sha256)) errors.push(`S4a inherited hash is invalid: ${row.target_path}`);
    if (!Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0) errors.push(`S4a inherited byte count is invalid: ${row.target_path}`);
  }

  if (!sameStrings(closure.donor_test_files || [], EXPECTED_DONOR_TESTS)) errors.push('S4a donor test set differs');
  if ((closure.donor_test_files || []).some(relative => !paths.includes(relative))) errors.push('S4a donor test is not admitted');

  const deferred = closure.deferred_tests || [];
  const deferredPaths = deferred.map(row => row.v1_path);
  if (!sameStrings(deferredPaths, ['test/corpus-projection.test.mjs', 'test/run-projection.test.mjs'])) {
    errors.push('S4a deferred test set differs');
  }
  for (const row of deferred) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.earliest_slice !== 'S5' || !row.reason) {
      errors.push(`S4a deferred test provenance differs: ${row.v1_path}`);
    }
    if (paths.includes(row.v1_path)) errors.push(`S4a deferred test was admitted early: ${row.v1_path}`);
  }

  const correction = closure.dependency_corrections || {};
  if (!sameJson(correction.forward_from_s4b, {
    module: 'lib/bounded-repair.mjs',
    test: 'test/bounded-repair.test.mjs',
    required_by: 'lib/run-projection.mjs',
    deviation_grade: 'L2',
  })) errors.push('S4a forward dependency correction differs');
  if (!sameJson(correction.local_rpc_fixture, {
    fixture: 'test/fixtures/fake-omp-rpc.mjs',
    required_by: 'test/execution-runtime.test.mjs',
    live_runtime_allowed: false,
  })) errors.push('S4a local RPC boundary differs');
  if (!sameStrings(correction.corpus_test_boundary?.deferred || [], deferredPaths)
      || correction.corpus_test_boundary?.replacement_corpus_allowed_in_s4a !== false
      || correction.corpus_test_boundary?.skipped_donor_tests_allowed !== false
      || correction.corpus_test_boundary?.deviation_grade !== 'L2') {
    errors.push('S4a corpus test boundary differs');
  }

  const schemaUrls = (closure.adaptation_contract?.schema_urls || [])
    .map(row => [row.target_path, row.from, row.to]);
  if (!sameJson(schemaUrls, EXPECTED_SCHEMA_URLS)) errors.push('S4a schema URL adaptation contract differs');
  const registry = closure.adaptation_contract?.contract_registry;
  if (!sameJson(registry, {
    target_path: 'lib/contract-registry.mjs',
    schema_from: 'knowledge-packets/kp-002-delegation-economics/contracts/contract-registry.schema.json',
    schema_to: 'contracts/contract-registry.schema.json',
    registry_from: 'config/contract-registry.json',
    registry_to: 'registry/contract-registry.json',
    output_schema_prefix_from: 'knowledge-packets/kp-002-delegation-economics/contracts/',
    output_schema_root_to: 'contracts/',
    preserve_definition_json: true,
    reject_other_prefixes: true,
  })) errors.push('S4a contract registry adaptation differs');
  if (!sameJson(closure.adaptation_contract?.relational_projection, {
    target_path: 'lib/relational-foundation.mjs',
    function: 'rebuildProjection',
    source_insert_values: 16,
    target_insert_values: 15,
    removed_value: 'atom.effective_status',
    effective_status_authority: 'atom_effective_status view',
    source_dump_relation: 'atom',
    target_dump_relation: 'atom JOIN atom_effective_status USING (atom_id)',
    match_existing_function: 'rebuildCorpusProjection',
  })) errors.push('S4a relational projection adaptation differs');

  const targetOwned = closure.target_owned_verifier;
  if (targetOwned?.path !== 'test/s4a-run-projection.test.mjs'
      || targetOwned?.cases?.length !== 2
      || targetOwned?.does_not_replace_deferred_donor_tests !== true) {
    errors.push('S4a target-owned verifier contract differs');
  }

  const source = closure.source_control || {};
  if (source.head !== archive.archive_commit || source.no_local_object_reuse !== true
      || source.alternates_file_absent !== true || source.selected_test_files !== 12
      || source.selected_tests !== 55 || source.selected_pass !== 55 || source.selected_fail !== 0
      || source.broader_mixed_suite_tests !== 62 || source.broader_mixed_suite_pass !== 62
      || source.source_unchanged !== true) errors.push('S4a source control differs');

  const requests = closure.request_boundary || {};
  for (const key of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests', 'experiment_requests']) {
    if (requests[key] !== 0) errors.push(`S4a request boundary differs: ${key}`);
  }
  if (requests.execution_runtime_test_transport !== 'local-node-fake-rpc-only') errors.push('S4a runtime test transport differs');
  return { errors: [...new Set(errors)], counts: closure.counts };
}

export function validateS4aClosure(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const errors = [];
  const archive = readJson(path.join(root, 'archive.json'));
  const closure = readJson(path.join(root, CLOSURE_PATH));
  errors.push(...validateS4aClosureDocument(archive, closure).errors);

  const state = readJson(path.join(root, 'STATE.json'));
  const binding = state.registry_hashes?.s4a_source_closure;
  if (binding?.path !== CLOSURE_PATH) errors.push('STATE S4a closure path differs');
  else if (binding.sha256 !== hashFile(path.join(root, CLOSURE_PATH))) errors.push('STATE S4a closure hash differs');
  const s4aCurrent = state.active_packet === 'packets/kp-003-core-execution-harness';
  const s4aClosed = state.verification?.s4?.completed_sub_slices?.includes('S4a')
    && state.verification?.s4?.closure?.status === 'pass';
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && state.verification?.s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  if ((state.current_slice !== 'S4' && !s5Successor && !hasS6Successor(state)) || (!s4aCurrent && !s4aClosed)) {
    errors.push('STATE does not retain closed S4a');
  }

  const manifest = readJson(path.join(root, 'PORT-MANIFEST.json'));
  for (const inherited of closure.inherited_foundations || []) {
    const target = path.join(root, inherited.target_path);
    if (hashFile(target) !== inherited.target_sha256) errors.push(`S4a inherited target differs: ${inherited.target_path}`);
    const rows = manifest.files.filter(row => row.target_path === inherited.target_path);
    if (rows.length !== 1 || rows[0].v1_sha256 !== inherited.v1_sha256 || rows[0].target_sha256 !== inherited.target_sha256) {
      errors.push(`S4a inherited manifest provenance differs: ${inherited.target_path}`);
    }
  }

  let imports = 0;
  let codeHashPins = 0;
  if (sourceBound) {
    const sourceRoot = archive.local_path;
    let sourceHead = null;
    let sourceStatus = null;
    try {
      sourceHead = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      sourceStatus = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
    } catch (error) {
      errors.push(`S4a source Git check failed: ${error.message}`);
    }
    if (sourceHead !== archive.archive_commit) errors.push('S4a source HEAD differs');
    if (sourceStatus !== '') errors.push('S4a source worktree is not clean');

    const allRows = [...(closure.inherited_foundations || []), ...(closure.admitted_files || []), ...(closure.deferred_tests || [])];
    for (const row of allRows) {
      const relative = row.v1_path;
      const sourceFile = path.join(sourceRoot, relative);
      const bytes = readFileSync(sourceFile);
      if (createHash('sha256').update(bytes).digest('hex') !== row.v1_sha256) errors.push(`S4a source hash differs: ${relative}`);
      if (bytes.length !== row.v1_bytes) errors.push(`S4a source byte count differs: ${relative}`);
    }

    const closurePaths = new Set([
      ...(closure.inherited_foundations || []).map(row => row.target_path),
      ...(closure.admitted_files || []).map(row => row.target_path),
    ]);
    for (const row of closure.admitted_files || []) {
      if (!row.v1_path.endsWith('.mjs')) continue;
      const source = readFileSync(path.join(sourceRoot, row.v1_path), 'utf8');
      const targets = importTargets(row.target_path, source);
      imports += targets.length;
      for (const target of targets) if (!closurePaths.has(target)) errors.push(`S4a local import escapes closure: ${row.target_path} -> ${target}`);
      if (row.target_path.startsWith('lib/')) codeHashPins += (source.match(/\b[A-Z][A-Z0-9_]*_SHA256\b/g) || []).length;
    }
    if (codeHashPins !== closure.counts.code_hash_pins) errors.push('S4a code hash pin count differs');
  }

  return {
    errors: [...new Set(errors)],
    counts: { ...closure.counts, local_imports: imports, source_bound: sourceBound },
  };
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = validateS4aClosure(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
