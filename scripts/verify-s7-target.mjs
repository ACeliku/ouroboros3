import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical } from '../lib/canonical.mjs';
import { validateSchema } from '../lib/json-schema.mjs';
import { atomHash } from '../lib/relational-foundation.mjs';
import { parseMapPaths } from './verify-map.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const PACKET_ROOT = 'packets/kp-008-e1-064-campaign-rebind';
const CLOSURE_PATH = `${PACKET_ROOT}/source-closure.json`;
const EXPERIMENT_PATH = 'experiments/E1-064.md';
const LANE_PATH = 'registry/measurement-lanes.json';
const OWNER_GATES_PATH = 'docs/owner-gates.md';

const CONTROL_ATOMS = Object.freeze([
  ['CONSTRAINT-008-001', 'constraint', 'constraint.campaign.zero-request-until-signed'],
  ['DECISION-008-001', 'decision', 'decision.campaign.unsigned-lane-registry'],
  ['GOAL-008-001', 'goal', 'goal.campaign.e1-064-rebind'],
  ['INVARIANT-008-001', 'invariant', 'invariant.campaign.task-blocked-three-arm-integrity'],
]);

const RESULT_ATOMS = Object.freeze([
  ['OBSERVATION-008-001', 'observation', 'observation.campaign.s7-zero-request-skeleton'],
  ['VERIFIER_FINDING-008-001', 'verifier_finding', 'verifier.campaign.s7-target'],
]);

export const EXPECTED_EXPERIMENT_RECORD = Object.freeze({
  schema_version: 1,
  kind: 'phoenix-experiment-record-v1',
  experiment_id: 'E1-064',
  primary_question: 'Q0',
  secondary_questions: [],
  preregistration: {
    hypothesis: 'For a fixed Sol-medium recipient and frozen task/verifier block, a task-matched schema-valid Luna-medium phoenix_scout artifact yields higher verified task reward than a reward-blind crossed genuine artifact, while null context identifies total context lift and all accuracy and complete-cost components remain separate.',
    predictions: [
      'F1: After the complete integrity-valid screen, a positive prespecified matched-versus-crossed task-blocked contrast is reported as artifact-specificity evidence; confirmation, policy promotion, or route expansion still requires a new owner gate.',
      'F2: If integrity passes but the matched-versus-crossed criterion is not met, classify the result as nonspecific, null, or inconclusive using the frozen secondary contrasts, stop live execution, and make no artifact-specificity claim.',
      'F3: Any integrity failure, critical regression, crossed harm, replay disagreement, route drift, verifier exposure, or missing complete-cost component stops execution and preserves all evidence without an outcome claim.',
    ],
    protocol_ref: 'experiments/E1-064.md#campaign-protocol-draft',
    protocol_sha256: null,
    measurement_lane_id: null,
    eligible_routes: ['luna', 'sol'],
    spend_cap_usd: null,
    stopping_boundary: 'No run is eligible until an owner-signed lane binds exact protocol and verifier hashes plus a spend cap. Once signed, stop at the first integrity failure and never exceed 20 donor calls, separately frozen 12-call and 16-call Luna plumbing blocks, and 60 Sol-medium main recipient calls; stop after F1/F2/F3 classification for owner judgment.',
    verifier_ref: 'scripts/verify-e1-064.mjs',
    verifier_sha256: null,
    registered_at: null,
  },
  observation: null,
  disposition: 'pending',
});

export const EXPECTED_LANE_REGISTRY = Object.freeze({
  schema_version: 1,
  kind: 'phoenix-measurement-lane-registry-v1',
  lane_schema: {
    ref: 'contracts/measurement-lane.schema.json',
    sha256: '6fcf38627f7da32939f0eeb284608756cc53e8f6739667d061f4086948cac8e6',
  },
  lanes: [],
});

export const REQUIRED_CAMPAIGN_MARKERS = Object.freeze([
  '# E1-064 Receipt-Bound Artifact Transfer Screen',
  'Status: DRAFT SKELETON; UNSIGNED; ZERO MODEL REQUESTS.',
  'Task is the independent unit.',
  '20 immutable `phoenix_scout` artifacts on Luna medium',
  '12-call first plumbing block',
  '16-call second plumbing block',
  '60 Sol-medium main recipient runs',
  '`matched` versus `crossed` artifact specificity',
  '`matched` versus `null` total context effect',
  '`crossed` versus `null` nonspecific context or negative transfer',
  'Continuation depends only on integrity, never reward.',
  '### F1 - Artifact Specificity',
  '### F2 - Nonspecific Or Inconclusive',
  '### F3 - Integrity Or Harm Stop',
  'No measurement lane is signed by this file.',
]);

export const REQUIRED_OWNER_GATE_MARKERS = Object.freeze([
  '# Phoenix Owner Gates V2',
  '| Build charter | approved |',
  '| S1 constitution ratification | approved |',
  '| GitHub remote creation and first push | pending |',
  '| Phase-C blocked-port acceptance and prospective S6 repair | approved |',
  '| S7 campaign-rebind plan review | approved |',
  '| E1-064 measurement-lane signature | pending |',
  '| E1-064 live freeze and spend | pending |',
  '| v1 ARCHIVE notice and final anchor push | pending |',
  '| Cutover declaration | pending |',
  'Plan approval is not a measurement-lane signature',
]);

function hashBytes(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function readJsonIf(file) {
  return existsSync(file) ? readJson(file) : null;
}

function readTextIf(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

function same(left, right) {
  return canonical(left) === canonical(right);
}

function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function occurrences(text, needle) {
  return typeof text === 'string' ? text.split(needle).length - 1 : 0;
}

export function extractExperimentRecord(markdown) {
  if (typeof markdown !== 'string') throw new Error('experiment Markdown is unavailable');
  const start = '<!-- phoenix-experiment-record:start -->';
  const end = '<!-- phoenix-experiment-record:end -->';
  if (occurrences(markdown, start) !== 1 || occurrences(markdown, end) !== 1) {
    throw new Error('experiment record markers must occur exactly once');
  }
  const pattern = /<!-- phoenix-experiment-record:start -->\r?\n```json\r?\n([\s\S]*?)\r?\n```\r?\n<!-- phoenix-experiment-record:end -->/;
  const match = markdown.match(pattern);
  if (!match) throw new Error('experiment record fence differs');
  return JSON.parse(match[1]);
}

export function validateExperimentRecord(record, schema) {
  const errors = validateSchema(schema, record).map(error => `experiment schema: ${error}`);
  if (!same(record, EXPECTED_EXPERIMENT_RECORD)) errors.push('E1-064 embedded record differs from the frozen skeleton');
  return errors;
}

export function validateCampaignMarkdown(markdown, schema) {
  const errors = [];
  let record = null;
  try { record = extractExperimentRecord(markdown); }
  catch (error) { errors.push(error.message); }
  if (record) errors.push(...validateExperimentRecord(record, schema));
  for (const marker of REQUIRED_CAMPAIGN_MARKERS) {
    if (!markdown?.includes(marker)) errors.push(`E1-064 campaign marker missing: ${marker}`);
  }
  if (occurrences(markdown, 'F1:') !== 1 || occurrences(markdown, 'F2:') !== 1 || occurrences(markdown, 'F3:') !== 1) {
    errors.push('E1-064 embedded branch predictions differ');
  }
  return errors;
}

export function validateLaneRegistry(registry) {
  return same(registry, EXPECTED_LANE_REGISTRY)
    ? [] : ['measurement-lane registry is not the exact empty unsigned registry'];
}

export function validateOwnerGatesMarkdown(markdown) {
  const errors = [];
  for (const marker of REQUIRED_OWNER_GATE_MARKERS) {
    if (!markdown?.includes(marker)) errors.push(`owner-gates marker missing: ${marker}`);
  }
  if (/E1-064 measurement-lane signature \| approved/i.test(markdown || '')) {
    errors.push('owner-gates ledger signs E1-064');
  }
  return errors;
}

function validateAtom(errors, atom, expected, sourceCommit) {
  const [atomId, type, logicalKey] = expected;
  if (!atom || atom.atom_id !== atomId || atom.type !== type || atom.logical_key !== logicalKey
      || atom.kp_id !== 'kp-008-e1-064-campaign-rebind' || atom.schema_version !== 1
      || atom.status !== 'active' || atom.source_commit !== sourceCommit
      || atom.content_hash !== atomHash(atom) || !Array.isArray(atom.relations)
      || !Array.isArray(atom.source_artifacts)) {
    errors.push(`S7 atom differs: ${atomId}`);
  }
}

export function loadS7TargetDocuments(root = DEFAULT_ROOT) {
  const packetRoot = path.join(root, PACKET_ROOT);
  const atomNames = [
    ...CONTROL_ATOMS.map(row => row[0]),
    ...RESULT_ATOMS.map(row => row[0]),
  ];
  return {
    root,
    state: readJson(path.join(root, 'STATE.json')),
    packet: readJson(path.join(packetRoot, 'packet.json')),
    closure: readJson(path.join(root, CLOSURE_PATH)),
    manifest: readJson(path.join(packetRoot, 'manifest.json')),
    artifacts: readJson(path.join(packetRoot, 'artifacts.json')),
    atoms: new Map(atomNames.map(name => [name, readJsonIf(path.join(packetRoot, 'atoms', `${name}.json`))])),
    seal: readJsonIf(path.join(packetRoot, 'SEAL.json')),
    experimentSchema: readJson(path.join(root, 'contracts/experiment-record.schema.json')),
    laneSchema: readJson(path.join(root, 'contracts/measurement-lane.schema.json')),
    frozen: readJson(path.join(root, 'registry/frozen.json')),
    packageRecord: readJson(path.join(root, 'package.json')),
    map: readFileSync(path.join(root, 'MAP.md'), 'utf8'),
    experimentText: readTextIf(path.join(root, EXPERIMENT_PATH)),
    laneRegistry: readJsonIf(path.join(root, LANE_PATH)),
    ownerGatesText: readTextIf(path.join(root, OWNER_GATES_PATH)),
    verifierBytes: readFileSync(path.join(root, 'scripts/verify-s7-target.mjs')),
    testBytes: readFileSync(path.join(root, 'test/s7-target.test.mjs')),
  };
}

export function validateS7TargetDocuments(documents) {
  const errors = [];
  const {
    root, state, packet, closure, manifest, artifacts, atoms, seal,
    experimentSchema, laneSchema, frozen, packageRecord, map,
    experimentText, laneRegistry, ownerGatesText, verifierBytes, testBytes,
  } = documents;

  if (closure.kind !== 's7-campaign-rebind-source-closure-v1'
      || closure.closure_id !== 's7-campaign-rebind-source-closure-v1'
      || closure.source_commit !== packet.source_commit
      || closure.prior_art?.length !== 4
      || !same(closure.prior_art?.map(row => row.disposition), ['adopt', 'adapt', 'adapt', 'adapt'])) {
    errors.push('S7 source closure identity differs');
  }
  for (const input of closure.inputs || []) {
    const file = path.join(root, input.path || '');
    if (!input.path || !existsSync(file)) errors.push(`S7 source input is missing: ${input.path || '<missing>'}`);
    else {
      const bytes = readFileSync(file);
      if (bytes.length !== input.bytes || hashBytes(bytes) !== input.sha256) errors.push(`S7 source input differs: ${input.path}`);
    }
  }
  if (closure.campaign_boundary?.donor_bank?.artifacts !== 20
      || closure.campaign_boundary?.main_screen?.recipient_runs !== 60
      || !same(closure.campaign_boundary?.plumbing_blocks?.map(row => row.max_model_requests), [12, 16])
      || closure.campaign_boundary?.planned_max_model_requests !== 108
      || closure.campaign_boundary?.spend_cap_usd !== null
      || closure.campaign_boundary?.measurement_lane_signed !== false) {
    errors.push('S7 campaign source boundary differs');
  }
  const requestBoundary = closure.request_boundary || {};
  for (const field of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests', 'experiment_requests', 'benchmark_requests', 'live_omp_requests']) {
    if (requestBoundary[field] !== 0) errors.push(`S7 source request boundary differs: ${field}`);
  }
  if (requestBoundary.raw_http_requests !== 'unknown') errors.push('S7 raw HTTP usage is not unknown');

  const s7 = state.verification?.s7;
  const targetFrozen = s7?.status === 'target-frozen' && packet.status === 'active' && s7.s7_admitted === false
    && !state.admitted_slices?.includes('S7');
  const candidate = s7?.status === 'candidate-pass' && packet.status === 'active' && s7.s7_admitted === false
    && !state.admitted_slices?.includes('S7');
  const complete = s7?.status === 'pass' && packet.status === 'complete' && s7.s7_admitted === true
    && state.admitted_slices?.includes('S7');
  if (!targetFrozen && !candidate && !complete) errors.push('S7 target lifecycle differs');
  if (state.current_slice !== 'S6' || state.slice_status !== 'pass'
      || state.active_packet !== 'packets/kp-007-phase-c-sanitizer-repair'
      || state.verification?.s6?.status !== 'pass' || state.verification?.s6?.s6_admitted !== true
      || !state.admitted_slices?.includes('S6')) {
    errors.push('S7 unsigned overlay does not retain the admitted S6 execution pointer');
  }
  if (packet.kp_id !== 'kp-008-e1-064-campaign-rebind' || packet.tier !== 'THINK'
      || packet.active_slice !== 'S7' || packet.activation_mode !== 'unsigned-docs-overlay'
      || packet.previous_packet_ref !== '../kp-007-phase-c-sanitizer-repair/packet.json'
      || packet.source_closure_ref !== 'source-closure.json'
      || packet.atom_schema?.ref !== 'contracts/atom.schema.json') {
    errors.push('S7 packet metadata differs');
  }
  if (targetFrozen || candidate) {
    if (!same(packet.completed_slices, []) || packet.next_slice !== 'S7'
        || packet.closure_sha256 !== null || seal !== null) errors.push('S7 open packet lifecycle differs');
  } else if (!same(packet.completed_slices, ['S7']) || packet.next_slice !== 'S8'
      || !validHash(packet.closure_sha256) || seal?.root_hash !== packet.closure_sha256) {
    errors.push('S7 complete packet lifecycle differs');
  }

  const binding = state.registry_hashes?.s7_source_closure;
  if (binding?.path !== CLOSURE_PATH || binding?.sha256 !== hashBytes(readFileSync(path.join(root, CLOSURE_PATH)))) {
    errors.push('STATE S7 source closure binding differs');
  }
  if (s7?.canonical_packet !== PACKET_ROOT || s7?.source_closure_ref !== CLOSURE_PATH
      || s7?.source_commit !== closure.source_commit || s7?.owner_review !== 'approved-plan'
      || s7?.measurement_lane_signed !== false || s7?.zero_request_boundary !== true) {
    errors.push('STATE S7 identity differs');
  }
  if (s7?.target_verifier?.path !== 'scripts/verify-s7-target.mjs'
      || s7?.target_verifier?.sha256 !== hashBytes(verifierBytes)
      || s7?.target_test?.path !== 'test/s7-target.test.mjs'
      || s7?.target_test?.sha256 !== hashBytes(testBytes)) {
    errors.push('STATE S7 target freeze binding differs');
  }

  for (const expected of CONTROL_ATOMS) validateAtom(errors, atoms.get(expected[0]), expected, closure.source_commit);
  const expectedAtoms = targetFrozen ? CONTROL_ATOMS : [...CONTROL_ATOMS, ...RESULT_ATOMS];
  if (!same(manifest.atoms?.map(row => row.atom_id), expectedAtoms.map(row => row[0]).sort())) {
    errors.push('S7 packet atom manifest differs');
  }
  for (const row of manifest.atoms || []) {
    const atom = atoms.get(row.atom_id);
    if (!atom || row.path !== `atoms/${row.atom_id}.json` || row.content_hash !== atom.content_hash) {
      errors.push(`S7 atom manifest binding differs: ${row.atom_id}`);
    }
  }
  if (!targetFrozen) for (const expected of RESULT_ATOMS) validateAtom(errors, atoms.get(expected[0]), expected, closure.source_commit);
  if (targetFrozen && artifacts.artifacts?.length !== 0) errors.push('S7 freeze already binds target artifacts');
  if (!targetFrozen && artifacts.artifacts?.length !== 3) errors.push('S7 target artifact registry differs');

  if (experimentText === null) errors.push('S7 experiment record is missing');
  else errors.push(...validateCampaignMarkdown(experimentText, experimentSchema));
  if (laneRegistry === null) errors.push('S7 measurement-lane registry is missing');
  else errors.push(...validateLaneRegistry(laneRegistry));
  if (ownerGatesText === null) errors.push('S7 owner-gates ledger is missing');
  else errors.push(...validateOwnerGatesMarkdown(ownerGatesText));
  if (frozen.kind !== 'phoenix-frozen-ledger-v1' || frozen.entries?.length !== 0) {
    errors.push('S7 changes the unsigned freeze ledger');
  }
  if (existsSync(path.join(root, 'config', 'e1-064.json')) || existsSync(path.join(root, 'scripts', 'verify-e1-064.mjs'))) {
    errors.push('S7 materializes a live E1-064 protocol or verifier');
  }

  const laneBinding = state.registry_hashes?.s7_measurement_lanes;
  if (targetFrozen) {
    if (laneBinding !== undefined) errors.push('S7 freeze binds a lane registry before materialization');
  } else if (laneBinding?.path !== LANE_PATH || !laneRegistry
      || laneBinding.sha256 !== hashBytes(readFileSync(path.join(root, LANE_PATH)))) {
    errors.push('STATE S7 measurement-lane registry binding differs');
  }
  if (state.owner_gates?.s7_campaign_rebind_review !== 'approved'
      || state.owner_gates?.e1_064_measurement_lane !== 'pending'
      || state.owner_gates?.github_remote_and_first_push !== 'pending'
      || state.owner_gates?.v1_archive_notice !== 'pending'
      || state.owner_gates?.cutover_declaration !== 'pending') {
    errors.push('S7 owner-gate boundary differs');
  }

  const scripts = packageRecord.scripts || {};
  if (scripts['test:s7-target'] !== 'node --test test/s7-target.test.mjs'
      || scripts['verify:s7-target'] !== 'node scripts/verify-s7-target.mjs'
      || scripts['verify:s7-source'] !== 'node scripts/verify-s7-target.mjs --source') {
    errors.push('S7 package command surface differs');
  }
  if (!targetFrozen && !scripts.verify?.includes('npm run verify:s6-target && npm run verify:s7-target')) {
    errors.push('S7 target is absent from the candidate default chain');
  }

  const mapped = parseMapPaths(map);
  const freezeMap = [
    `${PACKET_ROOT}/packet.json`, `${PACKET_ROOT}/source-closure.json`,
    `${PACKET_ROOT}/checkpoint.md`, `${PACKET_ROOT}/manifest.json`,
    `${PACKET_ROOT}/artifacts.json`, 'scripts/verify-s7-target.mjs',
    'test/s7-target.test.mjs',
    ...CONTROL_ATOMS.map(row => `${PACKET_ROOT}/atoms/${row[0]}.json`),
  ];
  for (const relative of freezeMap) if (!mapped.includes(relative)) errors.push(`MAP omits S7 freeze surface: ${relative}`);
  if (!targetFrozen) {
    for (const relative of [EXPERIMENT_PATH, LANE_PATH, OWNER_GATES_PATH,
      ...RESULT_ATOMS.map(row => `${PACKET_ROOT}/atoms/${row[0]}.json`)]) {
      if (!mapped.includes(relative)) errors.push(`MAP omits S7 target surface: ${relative}`);
    }
  }
  if (complete && !mapped.includes(`${PACKET_ROOT}/SUMMARY.md`)) errors.push('MAP omits S7 summary');

  return {
    errors: [...new Set(errors)],
    counts: {
      source_inputs: closure.inputs?.length || 0,
      archive_inputs: closure.archive_inputs?.length || 0,
      external_primary_sources: closure.prior_art?.length || 0,
      control_atoms: CONTROL_ATOMS.length,
      result_atoms: targetFrozen ? 0 : RESULT_ATOMS.length,
      admitted_lanes: laneRegistry?.lanes?.length ?? 0,
      experiment_records: experimentText === null ? 0 : 1,
      planned_donors: closure.campaign_boundary?.donor_bank?.artifacts || 0,
      planned_main_recipients: closure.campaign_boundary?.main_screen?.recipient_runs || 0,
      model_requests: 0,
    },
  };
}

export function verifyS7Target(root = DEFAULT_ROOT) {
  return validateS7TargetDocuments(loadS7TargetDocuments(root));
}

export function verifyS7Source(root = DEFAULT_ROOT) {
  const errors = [];
  const closure = readJson(path.join(root, CLOSURE_PATH));
  const archive = readJson(path.join(root, 'archive.json'));
  for (const row of closure.archive_inputs || []) {
    if (row.archive_commit !== archive.archive_commit || archive.declared_read_only !== true) {
      errors.push(`S7 archive binding differs: ${row.path}`);
      continue;
    }
    try {
      const bytes = execFileSync('git', ['-C', archive.local_path, 'show', `${row.archive_commit}:${row.path}`], { encoding: 'buffer' });
      if (bytes.length !== row.bytes || hashBytes(bytes) !== row.sha256) errors.push(`S7 archive input differs: ${row.path}`);
    } catch (error) { errors.push(`S7 archive input unavailable: ${row.path}: ${error.message}`); }
  }
  return { errors, counts: { archive_inputs: closure.archive_inputs?.length || 0, source_unchanged: true } };
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH;
if (direct) {
  const result = process.argv.includes('--source') ? verifyS7Source() : verifyS7Target();
  if (result.errors.length > 0) {
    process.stderr.write(`${JSON.stringify({ status: 'fail', ...result }, null, 2)}\n`);
    process.exitCode = 1;
  } else process.stdout.write(`${JSON.stringify({ status: 'pass', ...result.counts })}\n`);
}
