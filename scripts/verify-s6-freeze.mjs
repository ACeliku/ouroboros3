import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLOSURE_PATH = 'packets/kp-007-phase-c-sanitizer-repair/source-closure.json';
const PACKET_PATH = 'packets/kp-007-phase-c-sanitizer-repair/packet.json';
const PACKET_ROOT = 'packets/kp-007-phase-c-sanitizer-repair';
const PREDECESSOR_COMMIT = 'bd41d890a6a035c1d04dac19a501a21fba2fa6d3';
const FREEZE_COMMIT = '3c8b94da0ee818391fbddad29489d9ca61d73479';

const EXPECTED_FILES = [
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/archive-kp-008/failure-manifest.json', 'knowledge-packets/kp-008-task-substrate/evidence/swe-sanitization-v1/failure-manifest.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/archive-kp-008/static-admission.json', 'knowledge-packets/kp-008-task-substrate/evidence/swe-sanitization-v1/static-admission.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/manifest.json', 'knowledge-packets/kp-008-task-substrate/evidence/task-substrate-v1/manifest.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/recipient-route-census.json', 'knowledge-packets/kp-008-task-substrate/evidence/task-substrate-v1/recipient-route-census.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/swe-eligible-frame.json', 'knowledge-packets/kp-008-task-substrate/evidence/task-substrate-v1/swe-eligible-frame.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/swe-slice.json', 'knowledge-packets/kp-008-task-substrate/evidence/task-substrate-v1/swe-slice.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/tb-eligible-frame.json', 'knowledge-packets/kp-008-task-substrate/evidence/task-substrate-v1/tb-eligible-frame.json', 'byte', 0],
  ['packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/tb-slice.json', 'knowledge-packets/kp-008-task-substrate/evidence/task-substrate-v1/tb-slice.json', 'byte', 0],
  ['registry/artifact-recipient-role-v1.md', 'config/artifact-recipient-role-v1.md', 'byte', 0],
  ['registry/artifact-recipient-runtime-policy-v1.json', 'config/artifact-recipient-runtime-policy-v1.json', 'byte', 0],
  ['test/delegation-task-substrate.test.mjs', 'test/delegation-task-substrate.test.mjs', 'adapted', 6],
];

const EXPECTED_PRIMARY_SOURCES = [
  ['https://git-scm.com/docs/git-symbolic-ref', 'Git', 'adopt'],
  ['https://git-scm.com/docs/git-worktree.html', 'Git', 'adapt'],
  ['https://git-scm.com/docs/git-fsck', 'Git', 'adopt'],
  ['https://docs.docker.com/engine/network/drivers/none/', 'Docker', 'adopt'],
  ['https://docs.docker.com/dhi/core-concepts/digests/', 'Docker', 'adopt'],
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

function validCommit(value) {
  return typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
}

function regularFile(file) {
  return existsSync(file) && lstatSync(file).isFile() && !lstatSync(file).isSymbolicLink();
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function parseJsonBlob(evidence, relative) {
  return JSON.parse(evidence.blobs.get(relative).toString('utf8'));
}

function testCount(bytes) {
  return (bytes.toString('utf8').match(/(?:^|\n)test\s*\(/g) || []).length;
}

export function loadS6SourceEvidence(archive, closure) {
  const sourceRoot = archive.local_path;
  const head = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const status = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
  const packet = closure.archive_packet;
  const paths = new Set([
    ...(closure.admitted_files || []).map(row => row.v1_path),
    packet.packet_path,
    packet.summary_path,
    packet.seal_path,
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

export function validateS6ClosureDocument(archive, closure, { sourceEvidence = null } = {}) {
  const errors = [];
  const rows = closure?.admitted_files || [];
  const packet = closure?.archive_packet || {};
  if (closure?.schema_version !== 1 || closure?.kind !== 's6-source-closure'
      || closure?.slice !== 'S6' || closure?.captured_on !== '2026-07-17'
      || closure?.archive_commit !== archive?.archive_commit) {
    errors.push('S6 closure identity differs');
  }
  if (!same(packet, {
    kp_id: 'kp-008-task-substrate',
    packet_path: 'knowledge-packets/kp-008-task-substrate/packet.json',
    summary_path: 'knowledge-packets/kp-008-task-substrate/SUMMARY.md',
    seal_path: 'knowledge-packets/kp-008-task-substrate/SEAL.json',
    seal_file_sha256: archive?.phase_c?.seal_file_sha256,
    closure_sha256: archive?.phase_c?.seal_root_sha256,
    disposition: 'complete-seal-blocked-scientific-result',
    admitted_receipts: 0,
    attempts: 7,
  }) || !validHash(packet.seal_file_sha256) || !validHash(packet.closure_sha256)) {
    errors.push('S6 archive packet binding differs');
  }
  if (!same(closure?.owner_amendment, {
    charter_v1_completion_precondition: 'superseded',
    kp008_is_immutable_blocked_input: true,
    repair_volume: 'ouroboros3',
    fresh_execution_required: true,
    retroactive_success_allowed: false,
    authority_refs: [
      'AGENTS.md#slice-discipline',
      'packets/kp-000-ouroboros-foundation/checkpoint.md#deviations',
    ],
  })) errors.push('S6 owner amendment differs');

  const expectedRows = EXPECTED_FILES.map(([target_path, v1_path, cls, source_tests]) => ({
    target_path, v1_path, class: cls, source_tests,
  }));
  const observedRows = rows.map(row => ({
    target_path: row.target_path,
    v1_path: row.v1_path,
    class: row.class,
    source_tests: row.source_tests || 0,
  }));
  if (!same(observedRows, expectedRows)) errors.push('S6 admitted file inventory or classification differs');
  if (new Set(rows.map(row => row.target_path)).size !== rows.length
      || new Set(rows.map(row => row.v1_path)).size !== rows.length) {
    errors.push('S6 admitted paths are not unique');
  }
  for (const row of rows) {
    if (!validHash(row.v1_sha256) || !Number.isInteger(row.v1_bytes) || row.v1_bytes <= 0
        || !['byte', 'adapted'].includes(row.class)
        || row.closure_sha256 !== packet.closure_sha256
        || typeof row.reason !== 'string' || row.reason.length === 0) {
      errors.push(`S6 admitted row is invalid: ${row.target_path || 'unknown'}`);
    }
  }

  const counts = {
    admitted_files: rows.length,
    byte_targets: rows.filter(row => row.class === 'byte').length,
    adapted_targets: rows.filter(row => row.class === 'adapted').length,
    task_substrate_files: rows.filter(row => row.target_path.includes('/task-substrate-v1/')).length,
    blocked_archive_records: rows.filter(row => row.target_path.includes('/archive-kp-008/')).length,
    registry_files: rows.filter(row => row.target_path.startsWith('registry/')).length,
    restored_test_files: rows.filter(row => row.target_path.startsWith('test/')).length,
    restored_source_tests: rows.reduce((sum, row) => sum + (row.source_tests || 0), 0),
    external_primary_sources: (closure?.external_primary_sources || []).length,
  };
  if (!same(closure?.counts, counts)) errors.push('S6 closure counts differ');

  const adaptation = closure?.adaptation_contract || {};
  if (adaptation.target_packet !== PACKET_ROOT
      || adaptation.task_substrate_root !== `${PACKET_ROOT}/evidence/task-substrate-v1`
      || adaptation.blocked_archive_root !== `${PACKET_ROOT}/evidence/archive-kp-008`
      || adaptation.fresh_evidence_root !== `${PACKET_ROOT}/evidence/swe-sanitization-v2`
      || adaptation.runtime_root !== 'runtime/s6-swe-sanitization'
      || adaptation.source_sanitizer_version !== 'swe-workspace-sanitizer-v1'
      || adaptation.target_sanitizer_version !== 'swe-workspace-sanitizer-v2') {
    errors.push('S6 adaptation roots or sanitizer versions differ');
  }
  if (!same(adaptation.builder, {
    script: 'scripts/build-delegation-task-substrate.mjs',
    mode: 'verify-only',
    reproduces_slice_hashes_from_ported_frames: true,
    regenerates_seed_or_slice_content: false,
    required_recipient_cells: 2,
    total_recipient_cells: 12,
  })) errors.push('S6 builder contract differs');
  if (!same(adaptation.sanitizer, {
    script: 'scripts/run-swe-workspace-sanitization.mjs',
    one_task_disconfirmation_first: true,
    required_admitted_receipts: 10,
    container_concurrency: 1,
    container_network: 'none',
    image_identity: 'linux-amd64-digest',
    protected_material_before_candidate_seal: false,
    global_docker_prune: false,
    archive_receipts_count_as_fresh: false,
  })) errors.push('S6 sanitizer contract differs');
  if (!same(adaptation.planned_control_atoms, [
    'GOAL-007-001', 'DECISION-007-001', 'INVARIANT-007-001', 'CONSTRAINT-007-001',
  ]) || !same(adaptation.planned_result_atoms, [
    'OBSERVATION-007-001', 'VERIFIER_FINDING-007-001',
  ])) errors.push('S6 planned atom boundary differs');
  if (!same(adaptation.downstream_gates, {
    s7_measurement_lane: 'pending', remote_ci: 'pending', archive_notice: 'pending', cutover: 'pending',
  })) errors.push('S6 downstream gates differ');

  const observedSources = (closure?.external_primary_sources || []).map(row => [
    row.source, row.authority, row.disposition,
  ]);
  if (!same(observedSources, EXPECTED_PRIMARY_SOURCES)
      || (closure?.external_primary_sources || []).some(row => typeof row.application !== 'string' || row.application.length === 0)) {
    errors.push('S6 external primary-source record differs');
  }
  if (!same(closure?.request_boundary_at_freeze, {
    model_requests: 0,
    provider_requests: 0,
    worker_requests: 0,
    docker_runs: 0,
    docker_registry_tool_calls: 0,
    experiment_requests: 0,
    benchmark_requests: 0,
    live_omp_requests: 0,
    raw_http_requests: 'unknown',
  })) errors.push('S6 request boundary differs');

  if (sourceEvidence) {
    const finalAnchor = archive.final_anchor?.commit;
    const admittedHeads = [closure.archive_commit, finalAnchor].filter(Boolean);
    if (!admittedHeads.includes(sourceEvidence.head) || sourceEvidence.status !== '') {
      errors.push('S6 source Git boundary differs');
    }
    if (finalAnchor && sourceEvidence.head === finalAnchor) {
      const parent = execFileSync('git', ['-C', archive.local_path, 'rev-parse', `${finalAnchor}^`], { encoding: 'utf8' }).trim();
      if (parent !== closure.archive_commit) errors.push('S6 final archive anchor parent differs');
    }
    for (const row of rows) {
      const bytes = sourceEvidence.blobs.get(row.v1_path);
      if (!bytes || bytes.length !== row.v1_bytes || sha256(bytes) !== row.v1_sha256) {
        errors.push(`S6 source blob differs: ${row.v1_path}`);
      }
      if (row.source_tests && bytes && testCount(bytes) !== row.source_tests) {
        errors.push(`S6 source test count differs: ${row.v1_path}`);
      }
    }

    const sealBytes = sourceEvidence.blobs.get(packet.seal_path);
    const seal = parseJsonBlob(sourceEvidence, packet.seal_path);
    const sourcePacket = parseJsonBlob(sourceEvidence, packet.packet_path);
    const summary = sourceEvidence.blobs.get(packet.summary_path).toString('utf8')
      .toLowerCase().replace(/\s+/g, ' ');
    if (sha256(sealBytes) !== packet.seal_file_sha256 || seal.root_hash !== packet.closure_sha256
        || seal.kp_id !== packet.kp_id || seal.kind !== 'knowledge-packet-seal') {
      errors.push('S6 source seal differs');
    }
    if (sourcePacket.kp_id !== packet.kp_id || sourcePacket.status !== 'complete'
        || sourcePacket.closure_sha256 !== packet.closure_sha256) {
      errors.push('S6 sealed source packet differs');
    }
    const sourcePacketRoot = path.posix.dirname(packet.packet_path);
    const sealEntries = new Map((seal.entries || []).map(row => [row.path, row]));
    for (const row of rows.filter(value => value.v1_path.startsWith(`${sourcePacketRoot}/`))) {
      const local = row.v1_path.slice(sourcePacketRoot.length + 1);
      const entry = sealEntries.get(local);
      if (!entry || entry.sha256 !== row.v1_sha256 || entry.transform !== 'raw-bytes') {
        errors.push(`S6 source seal entry differs: ${local}`);
      }
    }
    if (!summary.includes('blocked scientific disposition')
        || !summary.includes('zero admitted receipts')
        || !summary.includes('prospective repair is unit-tested but deliberately unexecuted')
        || !summary.includes('10/10 swe receipt definition of done')) {
      errors.push('S6 source summary loses the blocked disposition');
    }

    const failure = parseJsonBlob(sourceEvidence, rows[0].v1_path);
    if (failure.kind !== 'swe-workspace-sanitization-blocked-manifest-v1'
        || failure.task_id !== 'django__django-16612' || failure.attempt_count !== 7
        || failure.attempts?.length !== 7 || failure.admitted_receipt_count !== 0
        || failure.model_requests !== 0 || failure.provider_requests !== 0
        || !failure.final_observed_failure?.includes('dangling symbolic refs/remotes/origin/HEAD')
        || !failure.prospective_unexecuted_repair?.includes('delete symbolic refs through git symbolic-ref')
        || failure.disposition !== 'blocked_before_candidate_seal') {
      errors.push('S6 source failure manifest differs');
    }
    const staticAdmission = parseJsonBlob(sourceEvidence, rows[1].v1_path);
    if (staticAdmission.kind !== 'swe-workspace-sanitization-static-admission-v1'
        || staticAdmission.sanitizer_version !== 'swe-workspace-sanitizer-v1'
        || staticAdmission.admitted !== true || staticAdmission.docker_runs !== 0
        || staticAdmission.model_requests !== 0 || staticAdmission.provider_requests !== 0
        || staticAdmission.docker_registry_requests !== 0) {
      errors.push('S6 source static admission differs');
    }
    const manifest = parseJsonBlob(sourceEvidence, rows[2].v1_path);
    if (manifest.kind !== 'delegation-campaign-task-substrate-manifest-v1'
        || manifest.selection_seed !== 'phoenix-e1-064-two-domain-task-substrate-v1'
        || manifest.artifacts?.length !== 5 || manifest.model_requests !== 0
        || manifest.provider_requests !== 0 || manifest.docker_runs !== 0
        || !same(manifest.summary, {
          tb_frame_tasks: 89, swe_frame_tasks: 500, main_tasks_per_domain: 10,
          ordered_reserves_per_domain: 10, outcome_exposed_tb_excluded: 10,
          outcome_exposed_swe_excluded: 1, statically_admitted_recipient_cells: 2,
          live_receipt_verified_recipient_cells: 0,
        })) errors.push('S6 source task-substrate manifest differs');
    const manifestArtifacts = new Map((manifest.artifacts || []).map(row => [row.ref, row]));
    for (const row of rows.slice(3, 8)) {
      const local = row.v1_path.slice(sourcePacketRoot.length + 1);
      const entry = manifestArtifacts.get(local);
      if (!entry || entry.sha256 !== row.v1_sha256 || entry.bytes !== row.v1_bytes) {
        errors.push(`S6 source substrate manifest entry differs: ${local}`);
      }
    }

    const census = parseJsonBlob(sourceEvidence, rows[3].v1_path);
    const admittedCells = (census.rows || []).filter(row => row.common_recipient_contract_admitted)
      .map(row => row.cell_id);
    if (census.row_count !== 12 || census.rows?.length !== 12
        || census.admitted_common_recipient_cells !== 2 || census.live_route_probes !== 0
        || census.model_requests !== 0 || census.configured_intent_is_execution_evidence !== false
        || census.static_admission_is_execution_evidence !== false
        || !same(admittedCells, ['gpt-5.6-luna|medium', 'gpt-5.6-sol|medium'])) {
      errors.push('S6 source recipient census differs');
    }

    const sweFrame = parseJsonBlob(sourceEvidence, rows[4].v1_path);
    const sweSlice = parseJsonBlob(sourceEvidence, rows[5].v1_path);
    const tbFrame = parseJsonBlob(sourceEvidence, rows[6].v1_path);
    const tbSlice = parseJsonBlob(sourceEvidence, rows[7].v1_path);
    for (const [name, frame, count] of [['SWE', sweFrame, 500], ['TB', tbFrame, 89]]) {
      if (frame.kind !== 'delegation-campaign-eligible-frame-v1' || frame.task_count !== count
          || frame.tasks?.length !== count || frame.raw_task_content_retained !== false) {
        errors.push(`S6 source ${name} frame differs`);
      }
    }
    for (const [name, slice, frameCount, excluded] of [
      ['SWE', sweSlice, 500, 1], ['TB', tbSlice, 89, 10],
    ]) {
      if (slice.kind !== 'delegation-campaign-reward-blind-slice-v1'
          || slice.seed !== 'phoenix-e1-064-two-domain-task-substrate-v1'
          || slice.frame_task_count !== frameCount || slice.main_size !== 10
          || slice.reserve_size !== 10 || slice.selected?.length !== 20
          || slice.excluded_outcome_exposed_task_ids?.length !== excluded
          || slice.outcome_fields_read !== false || slice.difficulty_fields_read !== false) {
        errors.push(`S6 source ${name} slice differs`);
      }
    }

    const roleBytes = sourceEvidence.blobs.get(rows[8].v1_path);
    const role = roleBytes.toString('utf8');
    const policy = parseJsonBlob(sourceEvidence, rows[9].v1_path);
    if (!role.includes('controller-owned experimental receipt role')
        || !role.includes('candidate_exec') || !role.includes('Protected tests')) {
      errors.push('S6 source recipient role differs');
    }
    if (policy.policy_version !== 'artifact-recipient-runtime-v1'
        || policy.role_contract_sha256 !== sha256(roleBytes)
        || policy.routes?.length !== 2
        || !same(policy.routes.map(row => [row.model, row.effort, row.fallback_allowed]), [
          ['gpt-5.6-luna', 'medium', false], ['gpt-5.6-sol', 'medium', false],
        ]) || policy.authority?.delegation !== false || policy.authority?.web !== false
        || policy.stopping_rule?.reward_driven_continuation !== false) {
      errors.push('S6 source recipient policy differs');
    }
  }

  return { errors: [...new Set(errors)], counts };
}

export function verifyS6Freeze(root, { sourceBound = false } = {}) {
  const errors = [];
  const closureFile = path.join(root, CLOSURE_PATH);
  if (!regularFile(closureFile)) return { errors: ['S6 source closure is missing or not a regular file'], counts: {} };
  const archive = readJson(path.join(root, 'archive.json'));
  const closure = readJson(closureFile);
  let sourceEvidence = null;
  if (sourceBound) {
    try { sourceEvidence = loadS6SourceEvidence(archive, closure); }
    catch (error) { errors.push(`S6 source evidence failed: ${error.message}`); }
  }
  const validation = validateS6ClosureDocument(archive, closure, { sourceEvidence });
  errors.push(...validation.errors);

  const state = readJson(path.join(root, 'STATE.json'));
  const binding = state.registry_hashes?.s6_source_closure;
  if (binding?.path !== CLOSURE_PATH || binding?.sha256 !== sha256(readFileSync(closureFile))) {
    errors.push('STATE S6 source closure binding differs');
  }
  const s6 = state.verification?.s6;
  const preopen = state.current_slice === 'S5' && state.slice_status === 'pass'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && s6?.status === 'source-frozen' && !state.admitted_slices?.includes('S6');
  const activeSource = state.current_slice === 'S6' && state.slice_status === 'source-frozen'
    && state.active_packet === PACKET_ROOT && s6?.status === 'source-frozen'
    && !state.admitted_slices?.includes('S6');
  const targetFrozen = state.current_slice === 'S6' && state.slice_status === 'target-frozen'
    && state.active_packet === PACKET_ROOT && s6?.status === 'target-frozen'
    && !state.admitted_slices?.includes('S6');
  const candidate = state.current_slice === 'S6' && state.slice_status === 'candidate-pass'
    && state.active_packet === PACKET_ROOT && s6?.status === 'candidate-pass'
    && !state.admitted_slices?.includes('S6');
  const s8Successor = hasS8Successor(state);
  const complete = s6?.status === 'pass' && state.admitted_slices?.includes('S6')
    && ((state.current_slice === 'S6' && state.slice_status === 'pass'
      && state.active_packet === PACKET_ROOT) || s8Successor);
  if (!preopen && !activeSource && !targetFrozen && !candidate && !complete) {
    errors.push('STATE S6 freeze lifecycle differs');
  }
  if (!state.admitted_slices?.includes('S5') || state.verification?.s5?.status !== 'pass'
      || state.verification?.s5?.s5_admitted !== true || state.next_experiment_id !== 'E1-064') {
    errors.push('STATE S6 predecessor boundary differs');
  }
  if (s6?.source_commit !== closure.archive_commit || s6?.source_closure_ref !== CLOSURE_PATH
      || s6?.canonical_packet !== PACKET_ROOT || s6?.admitted_files !== 11
      || s6?.byte_targets !== 10 || s6?.adapted_targets !== 1
      || s6?.task_substrate_files !== 6 || s6?.blocked_archive_records !== 2
      || s6?.registry_files !== 2 || s6?.restored_test_files !== 1
      || s6?.restored_source_tests !== 6 || s6?.external_primary_sources !== 5
      || s6?.archive_packet !== 'kp-008-task-substrate'
      || s6?.closure_sha256 !== closure.archive_packet.closure_sha256
      || s6?.target_sanitizer_version !== 'swe-workspace-sanitizer-v2'
      || s6?.s6_admitted !== complete
      || s6?.zero_model_provider_worker_experiment_benchmark_live_omp_requests !== true) {
    errors.push('STATE S6 freeze record differs');
  }

  const packet = readJson(path.join(root, PACKET_PATH));
  const packetPreopen = packet.status === 'open' && same(packet.completed_slices, [])
    && packet.next_slice === 'S6' && packet.closure_sha256 === null;
  const packetActive = packet.status === 'active' && same(packet.completed_slices, [])
    && packet.next_slice === 'S6' && packet.closure_sha256 === null;
  const packetComplete = packet.status === 'complete' && same(packet.completed_slices, ['S6'])
    && packet.next_slice === 'S7' && validHash(packet.closure_sha256);
  const expectedPacketSource = preopen ? PREDECESSOR_COMMIT : FREEZE_COMMIT;
  if (packet.kp_id !== 'kp-007-phase-c-sanitizer-repair' || packet.tier !== 'THINK'
      || packet.active_slice !== 'S6' || packet.source_commit !== expectedPacketSource
      || !validCommit(packet.source_commit) || packet.previous_packet_ref !== '../kp-000-ouroboros-foundation/packet.json'
      || packet.source_closure_ref !== 'source-closure.json'
      || packet.atom_schema?.ref !== 'contracts/atom.schema.json' || packet.atom_schema?.version !== 1
      || !validHash(packet.atom_schema?.sha256)
      || (preopen && !packetPreopen)
      || ((activeSource || targetFrozen || candidate) && !packetActive)
      || (complete && !packetComplete)) {
    errors.push('S6 packet freeze lifecycle differs');
  }
  if (packet.atom_schema?.sha256 !== sha256(readFileSync(path.join(root, 'contracts/atom.schema.json')))) {
    errors.push('S6 packet atom schema binding differs');
  }

  if (preopen || activeSource || targetFrozen) {
    for (const relative of closure.admitted_files.map(row => row.target_path)) {
      if (existsSync(path.join(root, relative))) errors.push(`S6 target materialized before target admission: ${relative}`);
    }
    if (existsSync(path.join(root, closure.adaptation_contract.fresh_evidence_root))) {
      errors.push('S6 fresh sanitizer evidence exists before target admission');
    }
  }
  if (preopen || activeSource) {
    for (const relative of ['manifest.json', 'artifacts.json', 'SEAL.json', 'atoms']) {
      if (existsSync(path.join(root, PACKET_ROOT, relative))) {
        errors.push(`S6 atomized packet materialized before activation: ${relative}`);
      }
    }
  }

  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockerStatus = preopen ? 'blocked-until-s6'
    : (activeSource || targetFrozen) ? 'repair-in-progress'
      : candidate ? 'candidate-pass' : 'pass';
  if (blocker?.source_packet !== 'kp-008-task-substrate' || blocker?.repair_volume !== 'ouroboros3'
      || blocker?.earliest_slice !== 'S6' || blocker?.status !== blockerStatus) {
    errors.push('S6 blocked-repair lifecycle differs');
  }
  const expectedCutoverGate = s8Successor ? 'approved' : 'pending';
  if (state.owner_gates?.phase_c_blocked_port !== 'approved'
      || state.owner_gates?.e1_064_measurement_lane !== 'pending'
      || state.owner_gates?.github_remote_and_first_push !== expectedCutoverGate
      || state.owner_gates?.v1_archive_notice !== expectedCutoverGate
      || state.owner_gates?.cutover_declaration !== expectedCutoverGate) {
    errors.push('S6 owner gates differ');
  }

  const map = readFileSync(path.join(root, 'MAP.md'), 'utf8');
  for (const relative of [
    PACKET_PATH,
    `${PACKET_ROOT}/checkpoint.md`,
    `${PACKET_ROOT}/source-closure.json`,
    `${PACKET_ROOT}/SUMMARY.md`,
    'scripts/verify-s6-freeze.mjs',
    'test/s6-freeze.test.mjs',
  ]) {
    if (!map.includes(`\`${relative}\``)) errors.push(`MAP omits S6 freeze surface: ${relative}`);
  }
  const checkpoint = readFileSync(path.join(root, PACKET_ROOT, 'checkpoint.md'), 'utf8');
  for (const row of closure.external_primary_sources) {
    if (!checkpoint.includes(row.source) || !checkpoint.includes(`| ${row.disposition} |`)) {
      errors.push(`S6 checkpoint omits primary-source disposition: ${row.source}`);
    }
  }
  const summary = readFileSync(path.join(root, PACKET_ROOT, 'SUMMARY.md'), 'utf8');
  if (!summary.includes('Status: source boundary frozen; S6 is not active or admitted.')
      && preopen) errors.push('S6 pre-open summary status differs');
  const packageRecord = readJson(path.join(root, 'package.json'));
  const freezeInDefault = packageRecord.scripts?.verify?.includes('npm run verify:s6-freeze') === true;
  if (packageRecord.scripts?.['test:s6-freeze'] !== 'node --test test/s6-freeze.test.mjs'
      || packageRecord.scripts?.['verify:s6-freeze'] !== 'node scripts/verify-s6-freeze.mjs'
      || packageRecord.scripts?.['verify:s6-source'] !== 'node scripts/verify-s6-freeze.mjs --source'
      || (s8Successor ? freezeInDefault
        : !packageRecord.scripts?.verify?.includes('npm run verify:s5-target && npm run verify:s6-freeze'))) {
    errors.push('S6 freeze command surface differs');
  }

  return { errors: [...new Set(errors)], counts: validation.counts };
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const result = verifyS6Freeze(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) throw new Error(result.errors.join('\n'));
  process.stdout.write(`${JSON.stringify({
    status: 'pass', source_bound: process.argv.includes('--source'), ...result.counts,
  })}\n`);
}
