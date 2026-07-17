import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLOSURE_PATH = 'packets/kp-000-ouroboros-foundation/s5-source-closure.json';
const PACKET_PATH = 'packets/kp-000-ouroboros-foundation/packet.json';

const EXPECTED_FILES = [
  ['docs/design/delegation-function-space.md', 'knowledge-packets/kp-006-delegation-function-space/design/delegation-function-space.md', 'byte', 0],
  ['docs/design/artifact-transfer.md', 'knowledge-packets/kp-002-delegation-economics/design/artifact-transfer.md', 'byte', 0],
  ['docs/design/delegation-economics.md', 'knowledge-packets/kp-002-delegation-economics/design/delegation-economics.md', 'byte', 0],
  ['docs/roadmap.md', 'docs/roadmap.md', 'adapted', 0],
  ['knowledge/omp-v16.4.6/README.md', 'knowledge/omp-v16.4.6/README.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/manifest.json', 'knowledge/omp-v16.4.6/manifest.json', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/auth-broker-gateway.md', 'knowledge/omp-v16.4.6/docs/auth-broker-gateway.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/config-usage.md', 'knowledge/omp-v16.4.6/docs/config-usage.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/context-files.md', 'knowledge/omp-v16.4.6/docs/context-files.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/extension-loading.md', 'knowledge/omp-v16.4.6/docs/extension-loading.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/extensions.md', 'knowledge/omp-v16.4.6/docs/extensions.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/models.md', 'knowledge/omp-v16.4.6/docs/models.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/rpc.md', 'knowledge/omp-v16.4.6/docs/rpc.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/settings.md', 'knowledge/omp-v16.4.6/docs/settings.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/system-prompt-customization.md', 'knowledge/omp-v16.4.6/docs/system-prompt-customization.md', 'byte', 0],
  ['knowledge/omp-v16.4.6/docs/task-agent-discovery.md', 'knowledge/omp-v16.4.6/docs/task-agent-discovery.md', 'byte', 0],
  ['draft papers/lift_tensor_methods.md', 'draft papers/lift_tensor_methods.md', 'byte', 0],
  ['draft papers/paper_claim_audit.md', 'draft papers/paper_claim_audit.md', 'byte', 0],
  ['draft papers/transfer_signatures_v0_2.md', 'draft papers/transfer_signatures_v0_2.md', 'byte', 0],
  ['test/corpus-projection.test.mjs', 'test/corpus-projection.test.mjs', 'adapted', 2],
  ['test/knowledge-authoring.test.mjs', 'test/knowledge-authoring.test.mjs', 'adapted', 2],
  ['test/run-projection.test.mjs', 'test/run-projection.test.mjs', 'adapted', 7],
];

const EXPECTED_ATOMS = [
  ['GOAL-000-001', 'goal', 'goal.phoenix.verified-accuracy-per-complete-cost', 'knowledge-packets/kp-000-relational-foundation/atoms/GOAL-000-001.json'],
  ['DECISION-000-001', 'decision', 'decision.restart.clean-typed-harbor', 'knowledge-packets/kp-000-relational-foundation/atoms/DECISION-000-001.json'],
  ['DECISION-000-002', 'decision', 'decision.dependencies.zero-baseline', 'knowledge-packets/kp-000-relational-foundation/atoms/CONSTRAINT-000-002.json'],
  ['DECISION-000-003', 'decision', 'decision.cutover.owner-gated', 'docs/roadmap.md'],
  ['INVARIANT-000-001', 'invariant', 'invariant.archive.read-only-volume', 'knowledge-packets/kp-000-relational-foundation/atoms/CONSTRAINT-000-001.json'],
  ['CONSTRAINT-000-001', 'constraint', 'constraint.execution.zero-request-default', 'knowledge-packets/kp-006-delegation-function-space/design/delegation-function-space.md'],
];

const EXPECTED_PRIMARY_SOURCES = [
  ['https://www.rfc-editor.org/info/rfc8785/', 'RFC Editor', 'adopt'],
  ['https://www.w3.org/TR/prov-dm/', 'W3C', 'adapt'],
  ['https://git-scm.com/docs/revisions.html', 'Git', 'adopt'],
  ['https://obsidian.md/help/data-storage', 'Obsidian', 'adapt'],
  ['https://github.com/can1357/oh-my-pi/tree/20c0a2e4101d8507e7cbbaf547baa4f9f2340b73/packages/coding-agent/docs', 'Oh My Pi upstream', 'adopt'],
];

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function same(left, right) {
  return canonical(left) === canonical(right);
}

function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function regularFile(file) {
  return existsSync(file) && lstatSync(file).isFile() && !lstatSync(file).isSymbolicLink();
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function hasS6Successor(state) {
  const s6 = state.verification?.s6;
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const expectedBlocker = s6?.status === 'target-frozen' ? 'repair-in-progress'
    : s6?.status === 'candidate-pass' ? 'candidate-pass'
      : s6?.status === 'pass' ? 'pass' : null;
  const admitted = s6?.status === 'pass';
  return state.current_slice === 'S6' && state.slice_status === s6?.status
    && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.canonical_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.source_closure_ref === 'packets/kp-007-phase-c-sanitizer-repair/source-closure.json'
    && expectedBlocker !== null && s6?.s6_admitted === admitted
    && state.admitted_slices?.includes('S6') === admitted
    && state.verification?.s5?.status === 'pass' && state.verification?.s5?.s5_admitted === true
    && state.admitted_slices?.includes('S4') && state.admitted_slices?.includes('S5')
    && state.owner_gates?.phase_c_blocked_port === 'approved'
    && blocker?.earliest_slice === 'S6' && blocker?.status === expectedBlocker;
}

function hasS8Successor(state) {
  const s8 = state.verification?.s8;
  const admitted = s8?.status === 'pass';
  return ['candidate-pass', 'pass'].includes(s8?.status)
    && state.current_slice === 'S8' && state.slice_status === s8.status
    && state.active_packet === 'packets/kp-009-cutover'
    && state.verification?.s6?.status === 'pass' && state.verification?.s6?.s6_admitted === true
    && state.verification?.s7?.status === 'pass' && state.verification?.s7?.s7_admitted === true
    && state.admitted_slices?.includes('S6') && state.admitted_slices?.includes('S7')
    && s8.s8_admitted === admitted && state.admitted_slices?.includes('S8') === admitted;
}

function testCount(bytes) {
  return (bytes.toString('utf8').match(/(?:^|\n)test\s*\(/g) || []).length;
}

export function loadS5SourceEvidence(archive, closure) {
  const sourceRoot = archive.local_path;
  const head = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const status = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
  const paths = new Set([
    ...(closure.admitted_files || []).map(row => row.v1_path),
    ...(closure.founding_atoms || []).map(row => row.archive_source_path),
  ]);
  const blobs = new Map();
  for (const relative of paths) {
    blobs.set(relative, execFileSync('git', ['-C', sourceRoot, 'show', `${closure.archive_commit}:${relative}`], {
      encoding: 'buffer',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }));
  }
  return { head, status, blobs };
}

export function validateS5ClosureDocument(archive, closure, { sourceEvidence = null } = {}) {
  const errors = [];
  const counts = closure?.counts || {};
  const rows = closure?.admitted_files || [];
  if (closure?.schema_version !== 1 || closure?.kind !== 's5-source-closure'
      || closure?.archive_commit !== archive?.archive_commit || closure?.captured_on !== '2026-07-17') {
    errors.push('S5 closure identity differs');
  }

  const expectedRows = EXPECTED_FILES.map(([target_path, v1_path, cls, source_tests]) => ({
    target_path, v1_path, class: cls, source_tests,
  }));
  const observedRows = rows.map(row => ({
    target_path: row.target_path,
    v1_path: row.v1_path,
    class: row.class,
    source_tests: row.source_tests || 0,
  }));
  if (!same(observedRows, expectedRows)) errors.push('S5 admitted file inventory or classification differs');
  for (const row of rows) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0
        || !['byte', 'adapted'].includes(row.class) || typeof row.reason !== 'string' || row.reason.length === 0) {
      errors.push(`S5 admitted row is invalid: ${row.target_path || 'unknown'}`);
    }
  }
  if (new Set(rows.map(row => row.target_path)).size !== rows.length
      || new Set(rows.map(row => row.v1_path)).size !== rows.length) errors.push('S5 admitted paths are not unique');

  const computed = {
    admitted_files: rows.length,
    byte_targets: rows.filter(row => row.class === 'byte').length,
    adapted_targets: rows.filter(row => row.class === 'adapted').length,
    design_documents: rows.filter(row => row.target_path === 'docs/roadmap.md' || row.target_path.startsWith('docs/design/')).length,
    omp_snapshot_files: rows.filter(row => row.target_path.startsWith('knowledge/omp-v16.4.6/')).length,
    draft_papers: rows.filter(row => row.target_path.startsWith('draft papers/')).length,
    restored_test_files: rows.filter(row => row.target_path.startsWith('test/')).length,
    restored_source_tests: rows.reduce((total, row) => total + (row.source_tests || 0), 0),
    founding_atoms: (closure.founding_atoms || []).length,
    external_primary_sources: (closure.external_primary_sources || []).length,
  };
  if (!same(counts, computed)) errors.push('S5 closure counts differ');

  const observedAtoms = (closure.founding_atoms || []).map(row => [
    row.atom_id, row.type, row.logical_key, row.archive_source_path,
  ]);
  if (!same(observedAtoms, EXPECTED_ATOMS)) errors.push('S5 founding atom contract differs');
  for (const atom of closure.founding_atoms || []) {
    if (!validHash(atom.v1_sha256)) errors.push(`S5 atom archive hash differs: ${atom.atom_id}`);
  }

  const adaptation = closure.adaptation_contract || {};
  const migration = adaptation.legacy_packet_migration || {};
  if (adaptation.canonical_packet !== 'packets/kp-000-ouroboros-foundation'
      || !same(migration, {
        from_status: 'closed', freeze_status: 'open', authoring_status: 'active', sealed_status: 'complete',
        allowed_packet: 'kp-000-ouroboros-foundation', creates_second_packet: false, preserves_s0_s1_history: true,
      })) errors.push('S5 legacy packet migration differs');
  if (adaptation.atom_schema?.ref !== 'contracts/atom.schema.json'
      || adaptation.atom_schema?.version !== 1 || !validHash(adaptation.atom_schema?.sha256)) {
    errors.push('S5 atom schema binding differs');
  }
  if (!same(adaptation.archive_relation_policy, {
    binding_ref: 'archive.json', cross_volume_relation_targets_allowed: false,
    archive_predecessors_in_provenance_and_details: true, ghost_atoms_allowed: false,
  })) errors.push('S5 archive relation policy differs');
  if (!same(adaptation.experiments, {
    readme: 'experiments/README.md', next_experiment_id: 'E1-064', experiment_records_created: 0,
  })) errors.push('S5 experiment boundary differs');
  const vault = adaptation.vault_projection || {};
  if (vault.script !== 'C:/Users/armir/PhoenixVault/refresh-vault.ps1'
      || !validHash(vault.source_record_sha256) || vault.default_repo_before_s8 !== 'B:/MythiPiPhonenix'
      || vault.explicit_s5_repo !== 'B:/ouroboros3' || vault.target_packet_root !== 'packets'
      || vault.vault_is_projection !== true || vault.vault_is_canonical !== false) {
    errors.push('S5 vault projection boundary differs');
  }
  if (!same(adaptation.downstream_gates, {
    s6_sanitizer_repair: 'blocked-until-s6', s7_measurement_lane: 'pending',
    remote_ci: 'pending', cutover: 'pending',
  })) errors.push('S5 downstream gates differ');

  const observedSources = (closure.external_primary_sources || []).map(row => [row.source, row.authority, row.disposition]);
  if (!same(observedSources, EXPECTED_PRIMARY_SOURCES)
      || (closure.external_primary_sources || []).some(row => typeof row.application !== 'string' || row.application.length === 0)) {
    errors.push('S5 external primary-source record differs');
  }
  const requestKeys = [
    'model_requests', 'provider_requests', 'worker_requests', 'docker_requests',
    'experiment_requests', 'benchmark_requests', 'live_omp_requests',
  ];
  if (!same(Object.keys(closure.request_boundary || {}).sort(), [...requestKeys].sort())
      || requestKeys.some(key => closure.request_boundary[key] !== 0)) errors.push('S5 request boundary differs');

  if (sourceEvidence) {
    const finalAnchor = archive.final_anchor?.commit;
    const admittedHeads = [archive.archive_commit, finalAnchor].filter(Boolean);
    if (!admittedHeads.includes(sourceEvidence.head) || sourceEvidence.status !== '') errors.push('S5 source Git boundary differs');
    if (finalAnchor && sourceEvidence.head === finalAnchor) {
      const parent = execFileSync('git', ['-C', archive.local_path, 'rev-parse', `${finalAnchor}^`], { encoding: 'utf8' }).trim();
      if (parent !== archive.archive_commit) errors.push('S5 final archive anchor parent differs');
    }
    for (const row of rows) {
      const bytes = sourceEvidence.blobs.get(row.v1_path);
      if (!bytes || bytes.length !== row.v1_bytes || sha256(bytes) !== row.v1_sha256) {
        errors.push(`S5 source blob differs: ${row.v1_path}`);
      }
      if (row.source_tests && bytes && testCount(bytes) !== row.source_tests) {
        errors.push(`S5 source test count differs: ${row.v1_path}`);
      }
    }
    for (const atom of closure.founding_atoms || []) {
      const bytes = sourceEvidence.blobs.get(atom.archive_source_path);
      if (!bytes || sha256(bytes) !== atom.v1_sha256) {
        errors.push(`S5 atom archive source differs: ${atom.atom_id}`);
      }
    }
    const snapshotBytes = sourceEvidence.blobs.get('knowledge/omp-v16.4.6/manifest.json');
    if (snapshotBytes) {
      const manifest = JSON.parse(snapshotBytes.toString('utf8'));
      const snapshotRows = new Map(rows
        .filter(row => row.target_path.startsWith('knowledge/omp-v16.4.6/docs/'))
        .map(row => [row.target_path.replace('knowledge/omp-v16.4.6/', ''), row]));
      if (manifest.version !== '16.4.6' || manifest.source_commit !== '20c0a2e4101d8507e7cbbaf547baa4f9f2340b73'
          || manifest.files?.length !== 10) errors.push('S5 OMP source manifest identity differs');
      for (const entry of manifest.files || []) {
        const row = snapshotRows.get(entry.path);
        if (!row || row.v1_sha256 !== entry.sha256 || row.v1_bytes !== entry.bytes) {
          errors.push(`S5 OMP source manifest entry differs: ${entry.path}`);
        }
      }
    }
  }
  return { errors: [...new Set(errors)], counts: computed };
}

export function verifyS5Freeze(root, { sourceBound = false } = {}) {
  const errors = [];
  const archive = readJson(path.join(root, 'archive.json'));
  const closureFile = path.join(root, CLOSURE_PATH);
  const closure = readJson(closureFile);
  let sourceEvidence = null;
  if (sourceBound) {
    try { sourceEvidence = loadS5SourceEvidence(archive, closure); }
    catch (error) { errors.push(`S5 source evidence failed: ${error.message}`); }
  }
  const validation = validateS5ClosureDocument(archive, closure, { sourceEvidence });
  errors.push(...validation.errors);

  const state = readJson(path.join(root, 'STATE.json'));
  const binding = state.registry_hashes?.s5_source_closure;
  if (binding?.path !== CLOSURE_PATH || binding?.sha256 !== sha256(readFileSync(closureFile))) {
    errors.push('STATE S5 source closure binding differs');
  }
  const s5 = state.verification?.s5;
  const sourceFrozen = state.slice_status === 'source-frozen' && s5?.status === 'source-frozen'
    && !state.admitted_slices?.includes('S5');
  const candidate = state.slice_status === 'candidate-pass' && s5?.status === 'candidate-pass'
    && !state.admitted_slices?.includes('S5');
  const s6Successor = hasS6Successor(state);
  const s8Successor = hasS8Successor(state);
  const successor = s6Successor || s8Successor;
  const complete = s5?.status === 'pass' && state.admitted_slices?.includes('S5')
    && ((state.current_slice === 'S5' && state.slice_status === 'pass') || successor);
  const s5Current = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation';
  if ((!s5Current && !successor)
      || s5?.source_closure_ref !== CLOSURE_PATH || !state.admitted_slices?.includes('S4')
      || (!sourceFrozen && !candidate && !complete)) {
    errors.push('STATE S5 freeze lifecycle differs');
  }
  if (s5?.founding_atoms !== 6 || s5?.admitted_files !== 22 || s5?.byte_targets !== 18
      || s5?.adapted_targets !== 4 || s5?.restored_source_tests !== 11
      || s5?.s5_admitted !== complete) errors.push('STATE S5 freeze counts differ');
  if (s5?.zero_model_provider_worker_docker_experiment_benchmark_requests !== true) {
    errors.push('STATE S5 zero-request record differs');
  }

  const packet = readJson(path.join(root, PACKET_PATH));
  const frozenPacket = sourceFrozen && packet.status === 'open'
    && same(packet.completed_slices, ['S0', 'S1']) && packet.next_slice === 'S5'
    && packet.s5_migration_status === 'source-frozen';
  const candidatePacket = candidate && packet.status === 'active'
    && same(packet.completed_slices, ['S0', 'S1']) && packet.next_slice === 'S5'
    && packet.s5_migration_status === 'candidate-pass';
  const completePacket = complete && packet.status === 'complete'
    && same(packet.completed_slices, ['S0', 'S1', 'S5']) && packet.next_slice === 'S6'
    && packet.s5_migration_status === 'pass';
  if (packet.kp_id !== 'kp-000-ouroboros-foundation' || packet.active_slice !== 'S5'
      || packet.s5_source_closure_ref !== 's5-source-closure.json'
      || (!frozenPacket && !candidatePacket && !completePacket)) errors.push('S5 packet freeze lifecycle differs');
  if (sourceFrozen) {
    for (const relative of [...rowsFrom(closure), 'experiments/README.md']) {
      if (existsSync(path.join(root, relative))) errors.push(`S5 target materialized before freeze reconstruction: ${relative}`);
    }
    for (const relative of ['manifest.json', 'artifacts.json', 'SEAL.json', 'atoms']) {
      if (existsSync(path.join(root, 'packets/kp-000-ouroboros-foundation', relative))) {
        errors.push(`S5 atomized packet materialized before freeze reconstruction: ${relative}`);
      }
    }
  }
  const expectedCutoverGate = s8Successor ? 'approved' : 'pending';
  if (state.verification?.s4?.s4d?.s5_snapshot_available !== !sourceFrozen
      || state.owner_gates?.e1_064_measurement_lane !== 'pending'
      || state.owner_gates?.github_remote_and_first_push !== expectedCutoverGate
      || state.owner_gates?.cutover_declaration !== expectedCutoverGate) errors.push('S5 pending owner gates differ');
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockerStatus = successor
    ? (state.verification.s6.status === 'target-frozen' ? 'repair-in-progress'
      : state.verification.s6.status === 'candidate-pass' ? 'candidate-pass' : 'pass')
    : 'blocked-until-s6';
  if (blocker?.earliest_slice !== 'S6' || blocker?.status !== blockerStatus) {
    errors.push('S5 loses the S6 sanitizer boundary');
  }
  if (closure.adaptation_contract.atom_schema.sha256 !== sha256(readFileSync(path.join(root, 'contracts/atom.schema.json')))) {
    errors.push('S5 root atom schema differs from the frozen binding');
  }
  const map = readFileSync(path.join(root, 'MAP.md'), 'utf8');
  for (const relative of [CLOSURE_PATH, 'scripts/verify-s5-freeze.mjs', 'test/s5-freeze.test.mjs']) {
    if (!map.includes(`\`${relative}\``)) errors.push(`MAP omits S5 freeze surface: ${relative}`);
  }
  const checkpoint = readFileSync(path.join(root, 'packets/kp-000-ouroboros-foundation/checkpoint.md'), 'utf8');
  for (const row of closure.external_primary_sources) {
    if (!checkpoint.includes(row.source) || !checkpoint.includes(`| ${row.disposition} |`)) {
      errors.push(`S5 checkpoint omits primary-source disposition: ${row.source}`);
    }
  }
  const packageRecord = readJson(path.join(root, 'package.json'));
  if (packageRecord.scripts?.['verify:s5-freeze'] !== 'node scripts/verify-s5-freeze.mjs'
      || packageRecord.scripts?.['verify:s5-source'] !== 'node scripts/verify-s5-freeze.mjs --source'
      || !packageRecord.scripts?.verify?.includes('npm run verify:s5-freeze')) errors.push('S5 freeze command surface differs');

  return { errors: [...new Set(errors)], counts: validation.counts };
}

function rowsFrom(closure) {
  return (closure.admitted_files || []).map(row => row.target_path);
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const result = verifyS5Freeze(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) throw new Error(result.errors.join('\n'));
  process.stdout.write(`${JSON.stringify({ status: 'pass', source_bound: process.argv.includes('--source'), ...result.counts })}\n`);
}
