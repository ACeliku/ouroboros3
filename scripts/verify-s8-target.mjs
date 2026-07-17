import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { validateSchema } from '../lib/json-schema.mjs';
import { verifyPacketSeal } from '../lib/kp-seal.mjs';
import { atomHash } from '../lib/relational-foundation.mjs';

const PACKET_PATH = 'packets/kp-009-cutover';
const CLOSURE_PATH = `${PACKET_PATH}/source-closure.json`;
const PREFLIGHT_PATH = `${PACKET_PATH}/evidence/preflight.json`;
const RECEIPT_PATH = `${PACKET_PATH}/evidence/cutover-receipt.json`;
const CUTOVER_PATH = 'docs/cutover.md';
const V1_ROOT = 'B:\\MythiPiPhonenix';
const VAULT_SCRIPT = 'C:\\Users\\armir\\PhoenixVault\\refresh-vault.ps1';
const VAULT_ROOT = path.dirname(VAULT_SCRIPT);
const HASH = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const REQUEST_KEYS = [
  'model_requests', 'provider_requests', 'worker_requests', 'docker_requests',
  'experiment_requests', 'benchmark_requests', 'live_omp_requests',
];
const CONTROL_ATOMS = Object.freeze({
  'CONSTRAINT-009-001': ['constraint', 'constraint.cutover.forward-only-private-receipted'],
  'DECISION-009-001': ['decision', 'decision.archive.v1-executable-read-only'],
  'GOAL-009-001': ['goal', 'goal.bootstrap.s8-verified-cutover'],
  'INVARIANT-009-001': ['invariant', 'invariant.cutover.no-spend-authority'],
});
const RESULT_ATOMS = Object.freeze({
  'OBSERVATION-009-001': ['observation', 'observation.cutover.s8-external-state'],
  'VERIFIER_FINDING-009-001': ['verifier_finding', 'verifier.cutover.s8-admission'],
});

function readJsonMaybe(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function readBytesMaybe(file) {
  try { return readFileSync(file); } catch { return null; }
}

function same(left, right) {
  return canonical(left) === canonical(right);
}

function git(root, args, encoding = 'utf8') {
  return execFileSync('git', ['-C', root, ...args], { encoding }).trim();
}

function requestBoundaryErrors(boundary, label) {
  const errors = [];
  for (const key of REQUEST_KEYS) if (boundary?.[key] !== 0) errors.push(`${label} ${key} is not zero`);
  if (boundary?.raw_http_requests !== 'unknown') errors.push(`${label} raw HTTP usage is not unknown`);
  return errors;
}

function bindingErrors(binding, bytes, expectedPath, label) {
  const errors = [];
  if (binding?.schema_version !== 1 || binding?.kind !== 'canonical-document-binding-v1'
      || binding?.path !== expectedPath || !bytes
      || binding?.bytes !== bytes?.length || binding?.sha256 !== sha256(bytes)) {
    errors.push(`${label} binding differs`);
  }
  return errors;
}

export function validateS8Preflight(preflight) {
  const errors = [];
  if (preflight?.schema_version !== 1 || preflight?.kind !== 'phoenix-cutover-preflight-v1'
      || Number.isNaN(Date.parse(preflight?.recorded_at || ''))) errors.push('S8 preflight identity differs');
  if (preflight?.github?.actor !== 'ACeliku' || preflight.github.authenticated !== true
      || preflight.github.ouroboros3_repository !== 'ACeliku/ouroboros3'
      || preflight.github.ouroboros3_exists !== false
      || preflight.github.v1_repository !== 'ACeliku/MythicPiPhoenix'
      || preflight.github.v1_visibility !== 'PRIVATE' || preflight.github.v1_private !== true
      || preflight.github.v1_archived !== false || preflight.github.v1_default_branch !== 'main'
      || preflight.github.v1_permission !== 'ADMIN') errors.push('S8 preflight GitHub boundary differs');
  if (!same(preflight?.github?.token_scopes, ['gist', 'read:org', 'repo', 'workflow'])) {
    errors.push('S8 preflight token-scope census differs');
  }
  if (preflight?.local?.ouroboros3_head !== '8c6eebc0d2bee1c1242c5796f628552a1e296d02'
      || preflight.local.ouroboros3_clean !== true || preflight.local.ouroboros3_remotes !== 0
      || preflight.local.v1_head !== 'a2e4c1950aaf0a1f302c891ae292d18ef8d517f5'
      || preflight.local.v1_clean !== true
      || preflight.local.v1_origin_main !== '72f62751370a41383f22f6f3c24e945a5e23efbe'
      || preflight.local.v1_ahead !== 4
      || preflight.local.vault_script?.path !== 'C:/Users/armir/PhoenixVault/refresh-vault.ps1'
      || !HASH.test(preflight.local.vault_script?.sha256 || '')
      || preflight.local.vault_default_repo !== 'B:/MythiPiPhonenix') {
    errors.push('S8 preflight local boundary differs');
  }
  errors.push(...requestBoundaryErrors(preflight?.request_boundary, 'S8 preflight'));
  if (preflight?.receipt_hash !== hashObject(preflight, ['receipt_hash'])) errors.push('S8 preflight receipt hash differs');
  return [...new Set(errors)];
}

export function validateCutoverReceipt(receipt, expected) {
  const errors = [];
  if (receipt?.schema_version !== 1 || receipt?.kind !== 'phoenix-cutover-receipt-v1'
      || receipt?.cutover_id !== 's8-ouroboros3-2026-07-17'
      || Number.isNaN(Date.parse(receipt?.recorded_at || ''))) errors.push('cutover receipt identity differs');
  if (receipt?.authority?.owner !== 'Gatekeeper' || receipt.authority.github_actor !== 'ACeliku'
      || receipt.authority.approval_ref !== 'packets/kp-009-cutover/checkpoint.md#owner-authorization') {
    errors.push('cutover authority differs');
  }
  const o3 = receipt?.ouroboros3;
  if (o3?.repository !== 'ACeliku/ouroboros3'
      || o3.remote_url !== 'https://github.com/ACeliku/ouroboros3'
      || o3.visibility !== 'PRIVATE' || o3.private !== true || o3.archived !== false
      || o3.default_branch !== 'main' || !COMMIT.test(o3.first_push_commit || '')
      || o3.first_push_commit !== expected.firstPushCommit
      || o3.first_push_remote_main !== o3.first_push_commit
      || o3.first_push_refspec !== 'main:main' || o3.remote !== 'origin'
      || o3.force !== false || o3.delete !== false || o3.mirror !== false) {
    errors.push('Ouroboros3 first-push receipt differs');
  }
  const ci = o3?.first_push_ci;
  if (!Number.isInteger(ci?.database_id) || ci.database_id < 1 || ci.workflow !== 'verify'
      || ci.event !== 'push' || ci.head_sha !== o3?.first_push_commit
      || ci.status !== 'completed' || ci.conclusion !== 'success'
      || ci.url !== `https://github.com/ACeliku/ouroboros3/actions/runs/${ci.database_id}`) {
    errors.push('Ouroboros3 first-push CI receipt differs');
  }
  const v1 = receipt?.v1;
  if (v1?.repository !== 'ACeliku/MythicPiPhoenix'
      || v1.remote_url !== 'https://github.com/ACeliku/MythicPiPhoenix'
      || v1.visibility !== 'PRIVATE' || v1.private !== true || v1.archived !== true
      || v1.default_branch !== 'main' || v1.anchor_parent !== expected.v1AnchorParent
      || !COMMIT.test(v1.anchor_commit || '') || v1.anchor_commit !== expected.v1AnchorCommit
      || v1.remote_main !== v1.anchor_commit || v1.notice?.path !== 'ARCHIVE.md'
      || !HASH.test(v1.notice?.sha256 || '') || v1.remote !== 'origin'
      || v1.push_refspec !== 'main:main' || v1.force !== false
      || v1.delete !== false || v1.mirror !== false) errors.push('v1 anchor receipt differs');
  const vault = receipt?.vault;
  if (vault?.script?.path !== 'C:/Users/armir/PhoenixVault/refresh-vault.ps1'
      || !HASH.test(vault.script?.sha256 || '') || vault.default_repo !== 'B:/ouroboros3'
      || vault.projection?.atlas?.path !== 'C:/Users/armir/PhoenixVault/Atlas.md'
      || !HASH.test(vault.projection.atlas?.sha256 || '')
      || vault.projection.packet_notes !== expected.corpus.packets
      || vault.projection.atom_notes !== expected.corpus.atoms
      || vault.projection.artifact_notes !== expected.corpus.artifacts
      || vault.projection.exit_code !== 0) errors.push('PhoenixVault cutover receipt differs');
  errors.push(...requestBoundaryErrors(receipt?.request_boundary, 'cutover receipt'));
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('cutover receipt hash differs');
  return [...new Set(errors)];
}

export function validateArchiveFinalAnchor(archive, receipt) {
  const errors = [];
  const v1 = receipt?.v1;
  const anchor = archive?.final_anchor;
  if (archive?.archive_commit !== 'a2e4c1950aaf0a1f302c891ae292d18ef8d517f5'
      || archive?.declared_read_only !== true || archive?.history_rewrite_forbidden !== true) {
    errors.push('imported v1 archive boundary changed');
  }
  if (!anchor || anchor.remote_url !== v1?.remote_url || anchor.commit !== v1?.anchor_commit
      || anchor.notice?.path !== v1?.notice?.path || anchor.notice?.sha256 !== v1?.notice?.sha256
      || anchor.remote_visibility !== 'PRIVATE' || anchor.remote_archived !== true
      || anchor.receipt?.ref !== RECEIPT_PATH || anchor.receipt?.sha256 !== receipt?.receipt_hash) {
    errors.push('archive final-anchor binding differs');
  }
  return errors;
}

export function syntheticCutoverReceipt(overrides = {}) {
  const receipt = {
    schema_version: 1,
    kind: 'phoenix-cutover-receipt-v1',
    cutover_id: 's8-ouroboros3-2026-07-17',
    recorded_at: '2026-07-17T13:00:00+02:00',
    authority: {
      owner: 'Gatekeeper',
      github_actor: 'ACeliku',
      approval_ref: 'packets/kp-009-cutover/checkpoint.md#owner-authorization',
    },
    ouroboros3: {
      repository: 'ACeliku/ouroboros3',
      remote_url: 'https://github.com/ACeliku/ouroboros3',
      visibility: 'PRIVATE',
      private: true,
      archived: false,
      default_branch: 'main',
      remote: 'origin',
      first_push_commit: 'a'.repeat(40),
      first_push_remote_main: 'a'.repeat(40),
      first_push_refspec: 'main:main',
      force: false,
      delete: false,
      mirror: false,
      first_push_ci: {
        database_id: 123,
        workflow: 'verify',
        event: 'push',
        head_sha: 'a'.repeat(40),
        status: 'completed',
        conclusion: 'success',
        url: 'https://github.com/ACeliku/ouroboros3/actions/runs/123',
      },
    },
    v1: {
      repository: 'ACeliku/MythicPiPhoenix',
      remote_url: 'https://github.com/ACeliku/MythicPiPhoenix',
      visibility: 'PRIVATE',
      private: true,
      archived: true,
      default_branch: 'main',
      anchor_parent: 'a2e4c1950aaf0a1f302c891ae292d18ef8d517f5',
      anchor_commit: 'b'.repeat(40),
      remote_main: 'b'.repeat(40),
      notice: { path: 'ARCHIVE.md', sha256: 'c'.repeat(64) },
      remote: 'origin',
      push_refspec: 'main:main',
      force: false,
      delete: false,
      mirror: false,
    },
    vault: {
      script: { path: 'C:/Users/armir/PhoenixVault/refresh-vault.ps1', sha256: 'd'.repeat(64) },
      default_repo: 'B:/ouroboros3',
      projection: {
        atlas: { path: 'C:/Users/armir/PhoenixVault/Atlas.md', sha256: 'e'.repeat(64) },
        packet_notes: 4,
        atom_notes: 24,
        artifact_notes: 11,
        exit_code: 0,
      },
    },
    request_boundary: Object.fromEntries([...REQUEST_KEYS.map(key => [key, 0]), ['raw_http_requests', 'unknown']]),
    receipt_hash: '',
  };
  Object.assign(receipt, overrides);
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  return receipt;
}

export function loadS8TargetDocuments(root = process.cwd()) {
  const packetRoot = path.join(root, PACKET_PATH);
  const manifest = readJsonMaybe(path.join(packetRoot, 'manifest.json'));
  const atomFiles = Object.fromEntries((manifest?.atoms || []).map(row => [
    row.atom_id, readJsonMaybe(path.join(packetRoot, row.path)),
  ]));
  return {
    root,
    closure: readJsonMaybe(path.join(root, CLOSURE_PATH)),
    preflight: readJsonMaybe(path.join(root, PREFLIGHT_PATH)),
    packet: readJsonMaybe(path.join(packetRoot, 'packet.json')),
    manifest,
    artifacts: readJsonMaybe(path.join(packetRoot, 'artifacts.json')),
    seal: readJsonMaybe(path.join(packetRoot, 'SEAL.json')),
    atomFiles,
    atomSchema: readJsonMaybe(path.join(root, 'contracts', 'atom.schema.json')),
    state: readJsonMaybe(path.join(root, 'STATE.json')),
    archive: readJsonMaybe(path.join(root, 'archive.json')),
    archiveSchema: readJsonMaybe(path.join(root, 'contracts', 'archive-ref.schema.json')),
    receipt: readJsonMaybe(path.join(root, RECEIPT_PATH)),
    receiptBytes: readBytesMaybe(path.join(root, RECEIPT_PATH)),
    cutoverBytes: readBytesMaybe(path.join(root, CUTOVER_PATH)),
    archiveBytes: readBytesMaybe(path.join(root, 'archive.json')),
    archiveBinding: readJsonMaybe(path.join(packetRoot, 'evidence', 'document-bindings', 'archive-binding.json')),
    cutoverBinding: readJsonMaybe(path.join(packetRoot, 'evidence', 'document-bindings', 'cutover-declaration.json')),
    ownerGates: readBytesMaybe(path.join(root, 'docs', 'owner-gates.md'))?.toString('utf8') || '',
    roadmap: readBytesMaybe(path.join(root, 'docs', 'roadmap.md'))?.toString('utf8') || '',
    readme: readBytesMaybe(path.join(root, 'README.md'))?.toString('utf8') || '',
    packageRecord: readJsonMaybe(path.join(root, 'package.json')),
    map: readBytesMaybe(path.join(root, 'MAP.md'))?.toString('utf8') || '',
    laneRegistry: readJsonMaybe(path.join(root, 'registry', 'measurement-lanes.json')),
    frozenRegistry: readJsonMaybe(path.join(root, 'registry', 'frozen.json')),
  };
}

export function validateS8SourceDocuments(documents) {
  const errors = [];
  const { root, closure, preflight, artifacts } = documents;
  if (!closure) return ['S8 source closure is missing'];
  if (closure.schema_version !== 1 || closure.slice !== 'S8'
      || closure.milestone !== 'owner-gated-cutover'
      || closure.source_commit !== '8c6eebc0d2bee1c1242c5796f628552a1e296d02'
      || closure.authority?.charter_ref !== 'i-think-the-repository-typed-harbor.md#s8--cutover') {
    errors.push('S8 source closure identity differs');
  }
  if (closure.prior_art?.length !== 5
      || closure.prior_art.some(row => !['adopt', 'adapt', 'reject'].includes(row.disposition)
        || !/^https:\/\//.test(row.url || ''))) errors.push('S8 prior-art dispositions differ');
  for (const row of closure.source_bindings || []) {
    try {
      const bytes = execFileSync('git', ['-C', root, 'show', `${closure.source_commit}:${row.path}`]);
      if (bytes.length !== row.bytes || sha256(bytes) !== row.sha256) errors.push(`S8 source binding differs: ${row.path}`);
    } catch { errors.push(`S8 source binding is unavailable: ${row.path}`); }
  }
  errors.push(...validateS8Preflight(preflight));
  const preflightBytes = readBytesMaybe(path.join(root, PREFLIGHT_PATH));
  const preflightHash = preflightBytes ? sha256(preflightBytes) : null;
  if (closure.preflight_receipt?.path !== PREFLIGHT_PATH
      || closure.preflight_receipt.sha256 !== preflightHash) errors.push('S8 preflight source binding differs');
  const artifact = artifacts?.artifacts?.find(row => row.artifact_id === 'ART-009-001');
  if (artifact?.path !== 'evidence/preflight.json' || artifact?.kind !== 'source'
      || artifact?.immutable !== true || artifact?.sha256 !== preflightHash) {
    errors.push('S8 preflight artifact binding differs');
  }
  if (closure.adaptation_contract?.selected_strategy !== 'forward-only-private-cutover-with-executable-v1-archive'
      || closure.adaptation_contract?.measurement_lane_transition !== 'none'
      || closure.adaptation_contract?.live_spend_transition !== 'none'
      || closure.adaptation_contract?.claude_session_memory !== 'unavailable-no-admitted-connector') {
    errors.push('S8 adaptation contract differs');
  }
  const targetBytes = readBytesMaybe(path.join(root, 'scripts', 'verify-s8-target.mjs'));
  const testBytes = readBytesMaybe(path.join(root, 'test', 's8-target.test.mjs'));
  if (!targetBytes || sha256(targetBytes) !== closure.verifier_contract?.target_sha256
      || !testBytes || sha256(testBytes) !== closure.verifier_contract?.verifier_tests_sha256) {
    errors.push('S8 frozen verifier or test binding differs');
  }
  errors.push(...requestBoundaryErrors(closure.request_boundary, 'S8 source closure'));
  return [...new Set(errors)];
}

function validateAtoms(documents, completeTarget) {
  const errors = [];
  const expected = completeTarget ? { ...CONTROL_ATOMS, ...RESULT_ATOMS } : CONTROL_ATOMS;
  const expectedIds = Object.keys(expected).sort();
  const manifestIds = (documents.manifest?.atoms || []).map(row => row.atom_id).sort();
  if (!same(manifestIds, expectedIds)) errors.push('S8 atom manifest inventory differs');
  for (const [id, [type, logicalKey]] of Object.entries(expected)) {
    const atom = documents.atomFiles[id];
    const row = documents.manifest?.atoms?.find(value => value.atom_id === id);
    if (!atom || atom.atom_id !== id || atom.kp_id !== 'kp-009-cutover'
        || atom.type !== type || atom.logical_key !== logicalKey || atom.status !== 'active') {
      errors.push(`S8 atom identity differs: ${id}`);
      continue;
    }
    if (atomHash(atom) !== atom.content_hash || row?.path !== `atoms/${id}.json`
        || row.content_hash !== atom.content_hash) errors.push(`S8 atom hash differs: ${id}`);
    for (const schemaError of validateSchema(documents.atomSchema, atom)) errors.push(`${id}: ${schemaError}`);
    if (atom.relations.some(relation => !expectedIds.includes(relation.target))) {
      errors.push(`S8 atom relation escapes packet: ${id}`);
    }
  }
  return errors;
}

export function validateS8TargetDocuments(documents) {
  const errors = [];
  const { state, packet, artifacts, receipt } = documents;
  const s8 = state?.verification?.s8;
  const candidate = s8?.status === 'candidate-pass' && packet?.status === 'active'
    && s8.s8_admitted === false && !state.admitted_slices?.includes('S8');
  const complete = s8?.status === 'pass' && packet?.status === 'complete'
    && s8.s8_admitted === true && state.admitted_slices?.includes('S8');
  if (!candidate && !complete) errors.push('S8 target lifecycle differs');
  if (state?.current_slice !== 'S8' || state?.active_packet !== PACKET_PATH
      || state.slice_status !== s8?.status || state.verification?.s7?.status !== 'pass'
      || !state.admitted_slices?.includes('S7')) errors.push('S8 active-state pointer differs');
  if (state?.owner_gates?.github_remote_and_first_push !== 'approved'
      || state.owner_gates.v1_archive_notice !== 'approved'
      || state.owner_gates.cutover_declaration !== 'approved'
      || state.owner_gates.e1_064_measurement_lane !== 'pending'
      || state.owner_gates.e1_064_live_freeze_and_spend !== 'pending') {
    errors.push('S8 owner-gate transition differs');
  }
  if (!same(documents.laneRegistry?.lanes, []) || !same(documents.frozenRegistry?.entries, [])) {
    errors.push('S8 changed unsigned lane or freeze registry');
  }
  const expected = {
    firstPushCommit: s8?.first_push_commit,
    v1AnchorParent: 'a2e4c1950aaf0a1f302c891ae292d18ef8d517f5',
    v1AnchorCommit: s8?.v1_anchor_commit,
    corpus: { packets: 4, atoms: 24, artifacts: 11 },
  };
  if (!receipt) errors.push('S8 cutover receipt is missing');
  else errors.push(...validateCutoverReceipt(receipt, expected));
  if (!documents.cutoverBytes) errors.push('S8 cutover declaration is missing');
  else {
    const cutover = documents.cutoverBytes.toString('utf8');
    for (const required of [
      '# Phoenix Ouroboros3 Cutover', 'Status: active', 'B:\\ouroboros3',
      'https://github.com/ACeliku/ouroboros3', 'B:\\MythiPiPhonenix',
      'write-frozen', 'E1-064 measurement lane remains unsigned', RECEIPT_PATH,
    ]) if (!cutover.includes(required)) errors.push(`S8 cutover declaration omits ${required}`);
  }
  if (receipt) errors.push(...validateArchiveFinalAnchor(documents.archive, receipt));
  for (const schemaError of validateSchema(documents.archiveSchema, documents.archive)) {
    errors.push(`archive.json: ${schemaError}`);
  }
  errors.push(...bindingErrors(documents.archiveBinding, documents.archiveBytes, 'archive.json', 'archive'));
  errors.push(...bindingErrors(documents.cutoverBinding, documents.cutoverBytes, CUTOVER_PATH, 'cutover'));
  if (!documents.ownerGates.includes('| GitHub remote creation and first push | approved |')
      || !documents.ownerGates.includes('| v1 ARCHIVE notice and final anchor push | approved |')
      || !documents.ownerGates.includes('| Cutover declaration | approved |')
      || !documents.ownerGates.includes('| E1-064 measurement-lane signature | pending |')) {
    errors.push('S8 owner-gates document differs');
  }
  if (!documents.roadmap.includes('S8 cutover completed') || !documents.readme.includes('active Phoenix volume')) {
    errors.push('S8 roadmap or README status differs');
  }
  const scripts = documents.packageRecord?.scripts || {};
  if (scripts['test:s8-target'] !== 'node --test test/s8-target.test.mjs'
      || scripts['verify:s8-source'] !== 'node scripts/verify-s8-target.mjs --source'
      || scripts['verify:s8-target'] !== 'node scripts/verify-s8-target.mjs'
      || scripts['verify:s8-live'] !== 'node scripts/verify-s8-target.mjs --live'
      || !scripts.verify?.includes('npm run verify:s8-target')
      || scripts.verify.includes('npm run verify:s7-target')) errors.push('S8 package verification transition differs');
  for (const required of [CUTOVER_PATH, CLOSURE_PATH, RECEIPT_PATH, 'scripts/verify-s8-target.mjs', 'test/s8-target.test.mjs']) {
    if (!documents.map.includes(`| \`${required}\` |`)) errors.push(`MAP omits S8 path: ${required}`);
  }
  for (const slice of ['s6', 's7']) {
    const verifierPath = `scripts/verify-${slice}-target.mjs`;
    const testPath = `test/${slice}-target.test.mjs`;
    const sourceVerifier = documents.closure?.source_bindings?.find(row => row.path === verifierPath);
    const sourceTest = documents.closure?.source_bindings?.find(row => row.path === testPath);
    const currentVerifier = readBytesMaybe(path.join(documents.root, ...verifierPath.split('/')));
    const currentTest = readBytesMaybe(path.join(documents.root, ...testPath.split('/')));
    if (!currentVerifier || sha256(currentVerifier) !== sourceVerifier?.sha256
        || !currentTest || sha256(currentTest) !== sourceTest?.sha256) {
      errors.push(`frozen ${slice.toUpperCase()} target bytes changed`);
    }
  }
  const expectedArtifacts = complete || candidate ? [
    ['ART-009-001', 'source', 'evidence/preflight.json'],
    ['ART-009-002', 'observation', 'evidence/cutover-receipt.json'],
    ['ART-009-003', 'source', 'evidence/document-bindings/archive-binding.json'],
    ['ART-009-004', 'source', 'evidence/document-bindings/cutover-declaration.json'],
  ] : [];
  if (artifacts?.artifacts?.length !== expectedArtifacts.length) errors.push('S8 artifact registry count differs');
  for (const [id, kind, relative] of expectedArtifacts) {
    const row = artifacts?.artifacts?.find(value => value.artifact_id === id);
    const bytes = readBytesMaybe(path.join(documents.root, PACKET_PATH, relative));
    if (!row || row.kind !== kind || row.path !== relative || row.immutable !== true
        || !bytes || row.sha256 !== sha256(bytes)) errors.push(`S8 artifact binding differs: ${id}`);
  }
  errors.push(...validateAtoms(documents, candidate || complete));
  if (packet?.kp_id !== 'kp-009-cutover' || packet?.source_commit !== documents.closure?.source_commit
      || packet?.active_slice !== 'S8' || packet?.previous_packet_ref !== '../kp-008-e1-064-campaign-rebind/packet.json') {
    errors.push('S8 packet identity differs');
  }
  if (candidate && (!same(packet.completed_slices, []) || packet.next_slice !== 'S8'
      || packet.closure_sha256 !== null || documents.seal !== null)) errors.push('S8 candidate packet lifecycle differs');
  if (complete && (!same(packet.completed_slices, ['S8']) || packet.next_slice !== null
      || !HASH.test(packet.closure_sha256 || '') || documents.seal?.root_hash !== packet.closure_sha256
      || packet.summary_ref !== 'SUMMARY.md')) errors.push('S8 complete packet lifecycle differs');
  errors.push(...requestBoundaryErrors(s8?.request_boundary, 'S8 state'));
  return [...new Set(errors)];
}

export function validateS8Live(root, documents) {
  const errors = [];
  const receipt = documents.receipt;
  try {
    const o3 = JSON.parse(execFileSync('gh', [
      'repo', 'view', 'ACeliku/ouroboros3',
      '--json', 'nameWithOwner,visibility,isPrivate,isArchived,defaultBranchRef,url',
    ], { cwd: root, encoding: 'utf8' }));
    if (o3.nameWithOwner !== 'ACeliku/ouroboros3' || o3.visibility !== 'PRIVATE'
        || o3.isPrivate !== true || o3.isArchived !== false || o3.defaultBranchRef?.name !== 'main') {
      errors.push('live Ouroboros3 repository state differs');
    }
    const head = git(root, ['rev-parse', 'HEAD']);
    const remoteUrl = git(root, ['remote', 'get-url', 'origin']);
    const remoteMain = git(root, ['ls-remote', 'origin', 'refs/heads/main']).split(/\s+/)[0];
    if (remoteUrl !== 'https://github.com/ACeliku/ouroboros3'
        || remoteMain !== head || git(root, ['status', '--porcelain']) !== '') {
      errors.push('live Ouroboros3 Git state differs');
    }
    const run = JSON.parse(execFileSync('gh', [
      'run', 'view', String(receipt.ouroboros3.first_push_ci.database_id),
      '--repo', 'ACeliku/ouroboros3', '--json', 'databaseId,event,headSha,status,conclusion,url,workflowName',
    ], { cwd: root, encoding: 'utf8' }));
    if (run.databaseId !== receipt.ouroboros3.first_push_ci.database_id
        || run.headSha !== receipt.ouroboros3.first_push_commit || run.event !== 'push'
        || run.status !== 'completed' || run.conclusion !== 'success'
        || run.workflowName !== 'verify') errors.push('live first-push CI state differs');
  } catch (error) { errors.push(`live Ouroboros3 check failed: ${error.message}`); }
  try {
    const v1 = JSON.parse(execFileSync('gh', [
      'repo', 'view', 'ACeliku/MythicPiPhoenix',
      '--json', 'nameWithOwner,visibility,isPrivate,isArchived,defaultBranchRef,url',
    ], { cwd: root, encoding: 'utf8' }));
    const head = git(V1_ROOT, ['rev-parse', 'HEAD']);
    const remoteMain = git(V1_ROOT, ['ls-remote', 'origin', 'refs/heads/main']).split(/\s+/)[0];
    const notice = execFileSync('git', ['-C', V1_ROOT, 'show', `${head}:ARCHIVE.md`]);
    if (v1.visibility !== 'PRIVATE' || v1.isPrivate !== true || v1.isArchived !== true
        || v1.defaultBranchRef?.name !== 'main' || head !== receipt.v1.anchor_commit
        || remoteMain !== head || sha256(notice) !== receipt.v1.notice.sha256
        || git(V1_ROOT, ['status', '--porcelain']) !== '') errors.push('live v1 archive state differs');
  } catch (error) { errors.push(`live v1 check failed: ${error.message}`); }
  try {
    const script = readFileSync(VAULT_SCRIPT);
    const source = script.toString('utf8');
    const packetNotes = readdirSync(path.join(VAULT_ROOT, 'packets')).filter(name => name.endsWith('.md')).length;
    const atomNotes = readdirSync(path.join(VAULT_ROOT, 'atoms'), { recursive: true })
      .filter(name => String(name).endsWith('.md')).length;
    const artifactNotes = readdirSync(path.join(VAULT_ROOT, 'artifacts'), { recursive: true })
      .filter(name => String(name).endsWith('.md')).length;
    const atlas = readFileSync(path.join(VAULT_ROOT, 'Atlas.md'));
    if (sha256(script) !== receipt.vault.script.sha256
        || !source.includes("[string]$Repo = 'B:\\ouroboros3'")
        || sha256(atlas) !== receipt.vault.projection.atlas.sha256
        || packetNotes !== receipt.vault.projection.packet_notes
        || atomNotes !== receipt.vault.projection.atom_notes
        || artifactNotes !== receipt.vault.projection.artifact_notes) {
      errors.push('live PhoenixVault state differs');
    }
  } catch (error) { errors.push(`live PhoenixVault check failed: ${error.message}`); }
  return [...new Set(errors)];
}

export async function verifyS8Target(root, { sourceOnly = false, live = false } = {}) {
  const documents = loadS8TargetDocuments(root);
  const errors = validateS8SourceDocuments(documents);
  if (!sourceOnly) errors.push(...validateS8TargetDocuments(documents));
  if (live && errors.length === 0) errors.push(...validateS8Live(root, documents));
  if (!sourceOnly && documents.packet?.status === 'complete') {
    const seal = await verifyPacketSeal(path.join(root, PACKET_PATH));
    if (!seal.ok) errors.push(...seal.errors.map(error => `S8 packet seal: ${error}`));
  }
  return {
    errors: [...new Set(errors)],
    counts: {
      prior_art_sources: documents.closure?.prior_art?.length || 0,
      source_bindings: documents.closure?.source_bindings?.length || 0,
      atoms: documents.manifest?.atoms?.length || 0,
      artifacts: documents.artifacts?.artifacts?.length || 0,
      model_requests: 0,
    },
  };
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const sourceOnly = process.argv.includes('--source');
  const live = process.argv.includes('--live');
  const result = await verifyS8Target(root, { sourceOnly, live });
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  process.stdout.write(`${JSON.stringify({ status: 'pass', source_only: sourceOnly, live, ...result.counts })}\n`);
}
