import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateSchema } from '../lib/json-schema.mjs';
import { atomHash, loadKnowledgeCorpus } from '../lib/relational-foundation.mjs';
import { verifyPacketSeal } from '../lib/kp-seal.mjs';
import {
  loadS5SourceEvidence,
  validateS5ClosureDocument,
} from './verify-s5-freeze.mjs';

const closurePath = 'packets/kp-000-ouroboros-foundation/s5-source-closure.json';
const packetPath = 'packets/kp-000-ouroboros-foundation';
const freezeCommit = 'abea7740206c426ceef446aa7208f29999aa54f0';
const recordedAt = '2026-07-17T04:57:49+02:00';
const expectedPortRows = 301;
const expectedPortByteRows = 220;
const expectedPortAdaptedRows = 81;
const expectedS6PortRows = 312;
const expectedS6PortByteRows = 226;
const expectedS6PortAdaptedRows = 86;

export const expectedS5Atoms = Object.freeze([
  {
    atom_id: 'GOAL-000-001',
    type: 'goal',
    logical_key: 'goal.phoenix.verified-accuracy-per-complete-cost',
    summary: 'Build a scientifically governed OMP daily-driver while producing clean evidence for papers and possible training.',
    body: 'Serve both owner goals: an OMP daily-driver harness optimized on scientific principle, and clean data and tables for the paper and possible chain-of-thought distillation. The governing objective remains verified task accuracy divided by complete task cost, subject to the accuracy floor, integrity, privacy, and no critical regression.',
    provenance_ref: 'i-think-the-repository-typed-harbor.md#0-context-and-mandate',
    relations: [],
  },
  {
    atom_id: 'DECISION-000-001',
    type: 'decision',
    logical_key: 'decision.restart.clean-typed-harbor',
    summary: 'Restart Phoenix in a clean, typed, independently verifiable Ouroboros3 volume before Q0 spend.',
    body: 'Port the proven harness through causally ordered slices instead of extending the structurally indebted v1 volume. Preserve v1 as a read-only archive and require each Ouroboros3 slice to pass its frozen executable verifier.',
    provenance_ref: 'i-think-the-repository-typed-harbor.md#0-context-and-mandate',
    relations: [{ type: 'derived_from', target: 'GOAL-000-001' }],
  },
  {
    atom_id: 'DECISION-000-002',
    type: 'decision',
    logical_key: 'decision.dependencies.zero-baseline',
    summary: 'Keep the Ouroboros3 runtime on a strict zero-third-party-dependency baseline.',
    body: 'Use Node standard-library facilities for runtime and verification. Any future vendoring exception remains owner-gated, pure JavaScript, hash-recorded, and justified by an executable failure of the maintained subset.',
    provenance_ref: 'i-think-the-repository-typed-harbor.md#2-decisions-log-owner-ratified-or-architect-recommended',
    relations: [
      { type: 'depends_on', target: 'DECISION-000-001' },
      { type: 'derived_from', target: 'GOAL-000-001' },
    ],
  },
  {
    atom_id: 'DECISION-000-003',
    type: 'decision',
    logical_key: 'decision.cutover.owner-gated',
    summary: 'Keep v1 active and read-only until the owner declares the S8 cutover.',
    body: 'Ouroboros3 may become an independently verified candidate, but remote creation, archive notice, vault default switch, and active-volume declaration remain explicit owner actions at S8.',
    provenance_ref: 'i-think-the-repository-typed-harbor.md#s8-cutover',
    relations: [
      { type: 'depends_on', target: 'DECISION-000-001' },
      { type: 'derived_from', target: 'GOAL-000-001' },
    ],
  },
  {
    atom_id: 'INVARIANT-000-001',
    type: 'invariant',
    logical_key: 'invariant.archive.read-only-volume',
    summary: 'Treat v1 as an immutable archive input bound only through archive.json.',
    body: 'No current decision, atom, projection, or execution may turn the v1 working tree into writable current state. Archive provenance uses the exact commit, path, and SHA-256 binding; current relations resolve only within the current atom corpus.',
    provenance_ref: 'constitution.md#founding-amendments',
    relations: [
      { type: 'depends_on', target: 'DECISION-000-001' },
      { type: 'derived_from', target: 'GOAL-000-001' },
    ],
  },
  {
    atom_id: 'CONSTRAINT-000-001',
    type: 'constraint',
    logical_key: 'constraint.execution.zero-request-default',
    summary: 'Keep build execution at zero live requests until an owner-signed measurement lane opens.',
    body: 'S0 through S7 issue no model, provider, worker, Docker, benchmark, experiment, or live OMP request by default. A signed measurement lane must bind the protocol family, spend cap, stopping boundary, verifier, and owner signature before any exception.',
    provenance_ref: 'i-think-the-repository-typed-harbor.md#s5-knowledge-seed',
    relations: [
      { type: 'depends_on', target: 'DECISION-000-001' },
      { type: 'derived_from', target: 'GOAL-000-001' },
    ],
  },
]);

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

function readJsonMaybe(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function readBytesMaybe(file) {
  try { return readFileSync(file); } catch { return null; }
}

function regularFile(file) {
  try {
    const stat = lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function mapPaths(markdown) {
  return markdown.split(/\r?\n/).map(line => line.match(/^\| `([^`]+)` \|/)?.[1]).filter(Boolean);
}

function hasS6Successor(state) {
  const s6 = state?.verification?.s6;
  const blocker = state?.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const expectedBlocker = s6?.status === 'target-frozen' ? 'repair-in-progress'
    : s6?.status === 'candidate-pass' ? 'candidate-pass'
      : s6?.status === 'pass' ? 'pass' : null;
  const admitted = s6?.status === 'pass';
  return state?.current_slice === 'S6' && state?.slice_status === s6?.status
    && state?.active_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.canonical_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.source_closure_ref === 'packets/kp-007-phase-c-sanitizer-repair/source-closure.json'
    && expectedBlocker !== null && s6?.s6_admitted === admitted
    && state?.admitted_slices?.includes('S6') === admitted
    && state?.verification?.s5?.status === 'pass' && state?.verification?.s5?.s5_admitted === true
    && state?.admitted_slices?.includes('S4') && state?.admitted_slices?.includes('S5')
    && state?.owner_gates?.phase_c_blocked_port === 'approved'
    && blocker?.earliest_slice === 'S6' && blocker?.status === expectedBlocker;
}

function hasS7Overlay(state) {
  const s7 = state?.verification?.s7;
  const admitted = s7?.status === 'pass';
  return hasS6Successor(state) && state.verification?.s6?.status === 'pass'
    && s7?.canonical_packet === 'packets/kp-008-e1-064-campaign-rebind'
    && s7?.source_closure_ref === 'packets/kp-008-e1-064-campaign-rebind/source-closure.json'
    && ['target-frozen', 'candidate-pass', 'pass'].includes(s7?.status)
    && s7?.s7_admitted === admitted
    && state.admitted_slices?.includes('S7') === admitted
    && state.owner_gates?.s7_campaign_rebind_review === 'approved'
    && state.owner_gates?.e1_064_measurement_lane === 'pending';
}

function hasS8Overlay(state) {
  const s8 = state?.verification?.s8;
  const admitted = s8?.status === 'pass';
  const frozenOverlay = s8?.status === 'target-frozen' && hasS7Overlay(state);
  const activeCutover = ['candidate-pass', 'pass'].includes(s8?.status)
    && state?.current_slice === 'S8' && state?.slice_status === s8.status
    && state?.active_packet === 'packets/kp-009-cutover'
    && state?.verification?.s7?.status === 'pass'
    && state?.verification?.s7?.s7_admitted === true
    && state?.admitted_slices?.includes('S7');
  return (frozenOverlay || activeCutover)
    && s8?.canonical_packet === 'packets/kp-009-cutover'
    && s8?.source_closure_ref === 'packets/kp-009-cutover/source-closure.json'
    && s8?.s8_admitted === admitted
    && state?.admitted_slices?.includes('S8') === admitted
    && s8?.measurement_lane_signed === false
    && s8?.live_spend_authorized === false;
}

function testCount(bytes) {
  return bytes ? (bytes.toString('utf8').match(/(?:^|\n)test\s*\(/g) || []).length : 0;
}

export function loadS5TargetDocuments(root) {
  const closure = readJsonMaybe(path.join(root, closurePath));
  const packetRoot = path.join(root, packetPath);
  const targetFiles = Object.fromEntries((closure?.admitted_files || []).map(row => [
    row.target_path,
    readBytesMaybe(path.join(root, row.target_path)),
  ]));
  const atomFiles = Object.fromEntries(expectedS5Atoms.map(expected => [
    expected.atom_id,
    readJsonMaybe(path.join(packetRoot, 'atoms', `${expected.atom_id}.json`)),
  ]));
  let experiments = [];
  try { experiments = readdirSync(path.join(root, 'experiments')).sort(); } catch {}
  return {
    root,
    archive: readJsonMaybe(path.join(root, 'archive.json')),
    closure,
    state: readJsonMaybe(path.join(root, 'STATE.json')),
    packet: readJsonMaybe(path.join(packetRoot, 'packet.json')),
    manifest: readJsonMaybe(path.join(packetRoot, 'manifest.json')),
    artifacts: readJsonMaybe(path.join(packetRoot, 'artifacts.json')),
    seal: readJsonMaybe(path.join(packetRoot, 'SEAL.json')),
    atomSchema: readJsonMaybe(path.join(root, 'contracts', 'atom.schema.json')),
    portManifest: readJsonMaybe(path.join(root, 'PORT-MANIFEST.json')),
    package: readJsonMaybe(path.join(root, 'package.json')),
    map: readBytesMaybe(path.join(root, 'MAP.md'))?.toString('utf8') || '',
    rootReadme: readBytesMaybe(path.join(root, 'README.md'))?.toString('utf8') || '',
    experiments,
    experimentReadme: readBytesMaybe(path.join(root, 'experiments', 'README.md'))?.toString('utf8') || '',
    targetFiles,
    atomFiles,
    regularTargets: Object.fromEntries((closure?.admitted_files || []).map(row => [
      row.target_path,
      regularFile(path.join(root, row.target_path)),
    ])),
  };
}

export function validateS5TargetDocuments(documents, { sourceEvidence = null } = {}) {
  const errors = [];
  const {
    archive, closure, state, packet, manifest, artifacts, atomSchema,
    portManifest, targetFiles, atomFiles,
  } = documents;
  if (!archive || !closure) return { errors: ['S5 source closure is unavailable'], counts: {} };
  errors.push(...validateS5ClosureDocument(archive, closure, { sourceEvidence }).errors);

  const s6Successor = hasS6Successor(state);
  const s7Overlay = hasS7Overlay(state);
  const s8Overlay = hasS8Overlay(state);
  const s6Materialized = (s6Successor || s8Overlay)
    && ['candidate-pass', 'pass'].includes(state.verification.s6.status);
  const s7Materialized = (s7Overlay || s8Overlay)
    && ['candidate-pass', 'pass'].includes(state.verification.s7.status);
  const portRows = s6Materialized ? expectedS6PortRows : expectedPortRows;
  const portByteRows = s6Materialized ? expectedS6PortByteRows : expectedPortByteRows;
  const portAdaptedRows = s6Materialized ? expectedS6PortAdaptedRows : expectedPortAdaptedRows;
  const ports = portManifest?.files || [];
  if (ports.length !== portRows) errors.push('PORT-MANIFEST S5 row count differs');
  if (ports.filter(row => row.class === 'byte').length !== portByteRows
      || ports.filter(row => row.class === 'adapted').length !== portAdaptedRows) {
    errors.push('PORT-MANIFEST S5 class totals differ');
  }
  for (const row of closure.admitted_files || []) {
    const bytes = targetFiles[row.target_path];
    if (!bytes || !documents.regularTargets[row.target_path]) {
      errors.push(`S5 target is missing or non-regular: ${row.target_path}`);
      continue;
    }
    const matches = ports.filter(port => port.target_path === row.target_path);
    if (matches.length !== 1) {
      errors.push(`PORT-MANIFEST S5 row count differs: ${row.target_path}`);
      continue;
    }
    const port = matches[0];
    const targetHash = sha256(bytes);
    if (port.v1_path !== row.v1_path || port.v1_sha256 !== row.v1_sha256
        || port.class !== row.class || port.reason !== row.reason) {
      errors.push(`PORT-MANIFEST S5 provenance differs: ${row.target_path}`);
    }
    if (port.target_sha256 !== targetHash) errors.push(`PORT-MANIFEST S5 target hash differs: ${row.target_path}`);
    if (row.class === 'byte' && targetHash !== row.v1_sha256) errors.push(`S5 byte target differs: ${row.target_path}`);
  }

  const candidate = packet?.status === 'active' && state?.slice_status === 'candidate-pass'
    && state?.verification?.s5?.status === 'candidate-pass' && state?.verification?.s5?.s5_admitted === false
    && !state?.admitted_slices?.includes('S5');
  const complete = packet?.status === 'complete'
    && state?.verification?.s5?.status === 'pass' && state?.verification?.s5?.s5_admitted === true
    && state?.admitted_slices?.includes('S5')
    && ((state?.current_slice === 'S5' && state?.slice_status === 'pass') || s6Successor || s8Overlay);
  if (!candidate && !complete) errors.push('S5 target lifecycle differs');
  const s5Current = state?.current_slice === 'S5' && state?.active_packet === packetPath;
  if ((!s5Current && !s6Successor && !s8Overlay)
      || state?.next_experiment_id !== 'E1-064') errors.push('STATE S5 target identity differs');
  if (packet?.schema_version !== 1 || packet?.kp_id !== 'kp-000-ouroboros-foundation' || packet?.active_slice !== 'S5'
      || packet?.source_commit !== freezeCommit || packet?.artifact_registry !== 'artifacts.json'
      || packet?.atom_schema?.ref !== 'contracts/atom.schema.json' || packet?.atom_schema?.version !== 1
      || packet?.atom_schema?.sha256 !== closure.adaptation_contract.atom_schema.sha256) {
    errors.push('S5 packet atomization metadata differs');
  }
  if (candidate && (!same(packet.completed_slices, ['S0', 'S1']) || packet.next_slice !== 'S5'
      || packet.s5_migration_status !== 'candidate-pass' || packet.closure_sha256 !== null || documents.seal !== null)) {
    errors.push('S5 candidate packet lifecycle differs');
  }
  if (complete && (!same(packet.completed_slices, ['S0', 'S1', 'S5']) || packet.next_slice !== 'S6'
      || packet.s5_migration_status !== 'pass' || typeof packet.closure_sha256 !== 'string' || !documents.seal)) {
    errors.push('S5 complete packet lifecycle differs');
  }
  if (manifest?.schema_version !== 1 || manifest?.kp_id !== packet?.kp_id || !Array.isArray(manifest?.atoms)) {
    errors.push('S5 atom manifest differs');
  }
  if (artifacts?.schema_version !== 1 || artifacts?.kp_id !== packet?.kp_id
      || !same(artifacts?.artifacts, [])) errors.push('S5 artifact registry differs');

  const closureAtoms = new Map((closure.founding_atoms || []).map(row => [row.atom_id, row]));
  const expectedManifest = expectedS5Atoms.map(expected => {
    const atom = atomFiles[expected.atom_id];
    return { atom_id: expected.atom_id, path: `atoms/${expected.atom_id}.json`, content_hash: atom?.content_hash };
  }).sort((left, right) => left.atom_id.localeCompare(right.atom_id));
  if (!same(manifest?.atoms, expectedManifest)) errors.push('S5 atom manifest inventory differs');
  const knownAtoms = new Set(expectedS5Atoms.map(row => row.atom_id));
  for (const expected of expectedS5Atoms) {
    const atom = atomFiles[expected.atom_id];
    const source = closureAtoms.get(expected.atom_id);
    if (!atom) {
      errors.push(`S5 atom is missing: ${expected.atom_id}`);
      continue;
    }
    if (atom.atom_id !== expected.atom_id || atom.type !== expected.type || atom.logical_key !== expected.logical_key
        || atom.summary !== expected.summary || atom.body !== expected.body || atom.kp_id !== packet.kp_id
        || atom.status !== 'active' || atom.confidence !== null || atom.source_commit !== freezeCommit
        || atom.provenance?.kind !== 'owner' || atom.provenance?.actor !== 'Gatekeeper'
        || atom.provenance?.recorded_at !== recordedAt || atom.provenance?.source_ref !== expected.provenance_ref
        || !same(atom.source_artifacts, []) || !same(atom.relations, expected.relations)) {
      errors.push(`S5 atom semantics differ: ${expected.atom_id}`);
    }
    if (!same(atom.details, {
      owner_requirement_ref: expected.provenance_ref,
      archive_predecessor: {
        binding_ref: 'archive.json',
        commit: closure.archive_commit,
        path: source?.archive_source_path,
        sha256: source?.v1_sha256,
        relation: 'supersedes',
      },
    })) errors.push(`S5 atom archive provenance differs: ${expected.atom_id}`);
    if (atomHash(atom) !== atom.content_hash) errors.push(`S5 atom content hash differs: ${expected.atom_id}`);
    for (const schemaError of validateSchema(atomSchema, atom)) errors.push(`${expected.atom_id}: ${schemaError}`);
    if (atom.relations.some(relation => !knownAtoms.has(relation.target))) {
      errors.push(`S5 atom has a ghost relation: ${expected.atom_id}`);
    }
  }

  for (const row of (closure.admitted_files || []).filter(item => item.target_path.startsWith('test/'))) {
    const bytes = targetFiles[row.target_path];
    if (testCount(bytes) !== row.source_tests) errors.push(`S5 restored test count differs: ${row.target_path}`);
    const source = bytes?.toString('utf8') || '';
    if (source.includes('knowledge-packets') || source.includes('kp-001-living-corpus')
        || !source.includes("path.join(root, 'packets')") || !source.includes("path.join(root, 'contracts', 'sqlite-v1.sql')")) {
      errors.push(`S5 restored test boundary differs: ${row.target_path}`);
    }
  }

  const roadmap = targetFiles['docs/roadmap.md']?.toString('utf8') || '';
  for (const required of ['# Phoenix Ouroboros3 Roadmap', 'S5', 'S6', 'S7', 'S8', 'E1-064']) {
    if (!roadmap.includes(required)) errors.push(`S5 roadmap omits ${required}`);
  }
  const expectedExperiments = s7Materialized ? ['E1-064.md', 'README.md'] : ['README.md'];
  if (!same(documents.experiments, expectedExperiments) || !documents.experimentReadme.includes('append-only')
      || !documents.experimentReadme.includes('E1-064') || !documents.experimentReadme.includes('No experiment record')) {
    errors.push('S5 experiments boundary differs');
  }
  if (documents.rootReadme.includes('currently in S0 bootstrap')
      || !documents.rootReadme.includes('S5 knowledge seed')) errors.push('S5 root README status differs');

  const s5 = state?.verification?.s5;
  const vault = s5?.vault_projection;
  if (s5?.founding_atoms !== 6 || s5?.restored_source_tests !== 11
      || s5?.vault_projection?.status !== 'pass' || vault?.default_repo !== 'B:/MythiPiPhonenix'
      || vault?.explicit_repo !== 'B:/ouroboros3' || vault?.rendered_atoms !== 6
      || vault?.rendered_packet_hubs !== 1
      || vault?.v1_sha256 !== closure.adaptation_contract.vault_projection.source_record_sha256
      || !/^[a-f0-9]{64}$/.test(vault?.source_record_sha256 || '')
      || s5?.zero_model_provider_worker_docker_experiment_benchmark_requests !== true) {
    errors.push('STATE S5 target evidence differs');
  }
  if (state?.verification?.s4?.s4d?.s5_snapshot_available !== true
      || state?.verification?.s4?.s4d?.authoring_admitted !== true
      || state?.verification?.s4?.s4d?.live_execution_admitted !== false) {
    errors.push('STATE S5 successor capability boundary differs');
  }
  const expectedCutoverGate = s8Overlay ? 'approved' : 'pending';
  if (state?.owner_gates?.e1_064_measurement_lane !== 'pending'
      || state?.owner_gates?.github_remote_and_first_push !== expectedCutoverGate
      || state?.owner_gates?.cutover_declaration !== expectedCutoverGate) errors.push('S5 downstream owner gates differ');
  const blocker = state?.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockerStatus = (s6Successor || s8Overlay)
    ? (state.verification.s6.status === 'target-frozen' ? 'repair-in-progress'
      : state.verification.s6.status === 'candidate-pass' ? 'candidate-pass' : 'pass')
    : 'blocked-until-s6';
  if (blocker?.earliest_slice !== 'S6' || blocker?.status !== blockerStatus) {
    errors.push('S5 loses the S6 sanitizer boundary');
  }

  const scripts = documents.package?.scripts || {};
  if (scripts['verify:s5-target'] !== 'node scripts/verify-s5-target.mjs'
      || scripts['verify:s5-target-source'] !== 'node scripts/verify-s5-target.mjs --source'
      || scripts['verify:s5-vault'] !== 'node scripts/verify-s5-target.mjs --vault'
      || !scripts.verify?.includes('npm run verify:s5-target')) errors.push('S5 target command surface differs');
  if (scripts.verify?.includes('projection:verify')) errors.push('S5 target promotes projection into default verify');

  const mapped = mapPaths(documents.map);
  const requiredMap = [
    ...(closure.admitted_files || []).map(row => row.target_path),
    'experiments/README.md',
    `${packetPath}/manifest.json`,
    `${packetPath}/artifacts.json`,
    ...expectedS5Atoms.map(row => `${packetPath}/atoms/${row.atom_id}.json`),
    'scripts/verify-s5-target.mjs',
    'test/s5-target.test.mjs',
  ];
  if (complete) requiredMap.push(`${packetPath}/SEAL.json`);
  for (const relative of requiredMap) if (!mapped.includes(relative)) errors.push(`MAP omits S5 target surface: ${relative}`);

  return {
    errors: [...new Set(errors)],
    counts: {
      source_targets: closure.admitted_files?.length || 0,
      byte_targets: closure.admitted_files?.filter(row => row.class === 'byte').length || 0,
      adapted_targets: closure.admitted_files?.filter(row => row.class === 'adapted').length || 0,
      restored_test_files: closure.admitted_files?.filter(row => row.target_path.startsWith('test/')).length || 0,
      restored_source_tests: closure.counts?.restored_source_tests || 0,
      founding_atoms: expectedS5Atoms.length,
      port_rows: ports.length,
      port_byte_rows: ports.filter(row => row.class === 'byte').length,
      port_adapted_rows: ports.filter(row => row.class === 'adapted').length,
      packet_complete: complete,
    },
  };
}

export async function verifyS5Target(root, { sourceBound = false } = {}) {
  const documents = loadS5TargetDocuments(root);
  let sourceEvidence = null;
  const evidenceErrors = [];
  if (sourceBound && documents.archive && documents.closure) {
    try { sourceEvidence = loadS5SourceEvidence(documents.archive, documents.closure); }
    catch (error) { evidenceErrors.push(`S5 source evidence failed: ${error.message}`); }
  }
  const result = validateS5TargetDocuments(documents, { sourceEvidence });
  result.errors.push(...evidenceErrors);
  try {
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    const s6Successor = hasS6Successor(documents.state);
    const s7Overlay = hasS7Overlay(documents.state);
    const s8Overlay = hasS8Overlay(documents.state);
    const s6Materialized = (s6Successor || s8Overlay)
      && ['candidate-pass', 'pass'].includes(documents.state.verification.s6.status);
    const s7Materialized = (s7Overlay || s8Overlay)
      && ['candidate-pass', 'pass'].includes(documents.state.verification.s7.status);
    const expectedCorpus = s8Overlay
      ? {
        packets: 4,
        atoms: ['candidate-pass', 'pass'].includes(documents.state.verification.s8.status) ? 24 : 22,
        artifacts: ['candidate-pass', 'pass'].includes(documents.state.verification.s8.status) ? 11 : 8,
      }
      : s7Overlay
      ? { packets: 3, atoms: s7Materialized ? 18 : 16, artifacts: s7Materialized ? 7 : 4 }
      : s6Successor
      ? { packets: 2, atoms: s6Materialized ? 12 : 10, artifacts: s6Materialized ? 4 : 0 }
      : { packets: 1, atoms: 6, artifacts: 0 };
    if (corpus.packets.length !== expectedCorpus.packets || corpus.atoms.length !== expectedCorpus.atoms
        || corpus.artifacts.length !== expectedCorpus.artifacts) {
      result.errors.push('S5 living corpus count differs');
    }
  } catch (error) {
    result.errors.push(`S5 living corpus failed: ${error.message}`);
  }
  if (documents.packet?.status === 'complete') {
    const seal = await verifyPacketSeal(path.join(root, packetPath));
    if (!seal.ok) result.errors.push(...seal.errors.map(error => `S5 packet seal: ${error}`));
  }
  result.errors = [...new Set(result.errors)];
  return result;
}

export function verifyS5Vault(root) {
  const state = readJsonMaybe(path.join(root, 'STATE.json'));
  const record = state?.verification?.s5?.vault_projection;
  const scriptPath = record?.script
    ? (path.isAbsolute(record.script) ? record.script : path.join(root, record.script))
    : null;
  const script = scriptPath ? readBytesMaybe(scriptPath) : null;
  const errors = [];
  if (!script || sha256(script) !== record?.source_record_sha256) errors.push('S5 vault script evidence differs');
  const source = script?.toString('utf8') || '';
  for (const required of [
    "[string]$Repo = 'B:\\MythiPiPhonenix'",
    "Join-Path $Repo $packetRootName",
    "$packetRootName = if (Test-Path (Join-Path $Repo 'packets'))",
    "This vault is a **disposable read-only projection**",
  ]) if (!source.includes(required)) errors.push(`S5 vault script omits ${required}`);
  if (source.includes("Join-Path $Repo 'knowledge-packets\\*\\atoms\\*.json'")) {
    errors.push('S5 vault script retains a hardcoded packet root');
  }
  return { errors: [...new Set(errors)], source_record_sha256: script ? sha256(script) : null };
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  if (process.argv.includes('--vault')) {
    const result = verifyS5Vault(root);
    if (result.errors.length > 0) throw new Error(result.errors.join('\n'));
    process.stdout.write(`${JSON.stringify({ status: 'pass', ...result })}\n`);
  } else {
    const result = await verifyS5Target(root, { sourceBound: process.argv.includes('--source') });
    if (result.errors.length > 0) throw new Error(result.errors.join('\n'));
    process.stdout.write(`${JSON.stringify({ status: 'pass', source_bound: process.argv.includes('--source'), ...result.counts })}\n`);
  }
}
