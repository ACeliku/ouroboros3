import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  OUTCOME_EXPOSED_SWE_TASKS,
  OUTCOME_EXPOSED_TB_TASKS,
  buildRecipientRouteCensus,
  buildRewardBlindSlice,
} from '../lib/delegation-task-substrate.mjs';
import { atomHash } from '../lib/relational-foundation.mjs';
import {
  SWE_SANITIZER_IMAGE_LABEL,
  SWE_SANITIZER_VERSION,
  finalizeSweSlice,
  validateSanitizationReceipt,
} from '../lib/swe-workspace-sanitization.mjs';
import { verifyS6Freeze } from './verify-s6-freeze.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const PACKET_ROOT = 'packets/kp-007-phase-c-sanitizer-repair';
const CLOSURE_PATH = `${PACKET_ROOT}/source-closure.json`;
const EVIDENCE_ROOT = `${PACKET_ROOT}/evidence/swe-sanitization-v2`;
const TARGET_VERSION = 'swe-workspace-sanitizer-v2';
const TARGET_LABEL = 'org.phoenix.phase=s6-swe-sanitization';

const SUCCESSOR_ADAPTATIONS = Object.freeze({
  'lib/swe-workspace-sanitization.mjs': 'Advance the sealed prospective symbolic-ref sanitizer to S6 v2 identity while preserving its fail-closed receipt and cleanup boundaries.',
  'scripts/build-delegation-task-substrate.mjs': 'Replace the v1 generator with an S6 verify-only replay over byte-bound frames, slices, and root recipient registry.',
  'scripts/run-swe-workspace-sanitization.mjs': 'Retarget the prospective sanitizer to the S6 packet, runtime, v2 evidence, first-task sequence, and fresh 10/10 gate.',
  'test/swe-workspace-sanitization.test.mjs': 'Advance the sanitizer receipt fixtures to v2 while retaining the symbolic-ref and hostile boundary cases.',
});

const CONTROL_ATOMS = Object.freeze([
  ['CONSTRAINT-007-001', 'constraint', 'constraint.phase-c.isolated-zero-model-execution'],
  ['DECISION-007-001', 'decision', 'decision.phase-c.prospective-only-repair'],
  ['GOAL-007-001', 'goal', 'goal.phase-c.fresh-sanitizer-repair'],
  ['INVARIANT-007-001', 'invariant', 'invariant.phase-c.substrate-and-failure-immutability'],
]);

const RESULT_ATOMS = Object.freeze([
  ['OBSERVATION-007-001', 'observation', 'observation.phase-c.fresh-sanitizer-result'],
  ['VERIFIER_FINDING-007-001', 'verifier_finding', 'verifier-finding.phase-c.s6-admission'],
]);

function hashBytes(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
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

function bytesOrNull(root, relative) {
  const file = path.join(root, relative);
  return regularFile(file) ? readFileSync(file) : null;
}

function textOrNull(root, relative) {
  return bytesOrNull(root, relative)?.toString('utf8') ?? null;
}

function jsonOrNull(root, relative) {
  const text = textOrNull(root, relative);
  if (text === null) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function same(left, right) {
  return canonical(left) === canonical(right);
}

function testCount(source) {
  return (String(source).match(/(?:^|\n)test\s*\(/g) || []).length;
}

function requiredText(errors, source, label, required = [], forbidden = []) {
  if (source === null) {
    errors.push(`${label} is missing`);
    return;
  }
  for (const value of required) if (!source.includes(value)) errors.push(`${label} misses ${value}`);
  for (const value of forbidden) if (source.includes(value)) errors.push(`${label} retains ${value}`);
}

function mapPaths(markdown) {
  return markdown.split(/\r?\n/)
    .map(line => line.match(/^\| `([^`]+)` \|/)?.[1])
    .filter(Boolean);
}

function codeHashPins(sources) {
  return sources.reduce((count, source) => count + [...String(source || '').matchAll(/\b[A-Z][A-Z0-9_]*_SHA256\b/g)].length, 0);
}

export function loadS6TargetDocuments(root = DEFAULT_ROOT) {
  const closure = jsonOrNull(root, CLOSURE_PATH);
  const manifest = jsonOrNull(root, 'PORT-MANIFEST.json');
  const packetManifest = jsonOrNull(root, `${PACKET_ROOT}/manifest.json`);
  const atomIds = packetManifest?.atoms?.map(row => row.atom_id) || [];
  return {
    root,
    closure,
    state: jsonOrNull(root, 'STATE.json'),
    packet: jsonOrNull(root, `${PACKET_ROOT}/packet.json`),
    packetManifest,
    artifacts: jsonOrNull(root, `${PACKET_ROOT}/artifacts.json`),
    portManifest: manifest,
    packageRecord: jsonOrNull(root, 'package.json'),
    map: textOrNull(root, 'MAP.md') || '',
    atoms: new Map(atomIds.map(atomId => [atomId, jsonOrNull(root, `${PACKET_ROOT}/atoms/${atomId}.json`)])),
    targetBytes: new Map((closure?.admitted_files || []).map(row => [row.target_path, bytesOrNull(root, row.target_path)])),
    implementation: Object.fromEntries(Object.keys(SUCCESSOR_ADAPTATIONS).map(relative => [
      relative, textOrNull(root, relative),
    ])),
    fresh: {
      staticAdmission: jsonOrNull(root, `${EVIDENCE_ROOT}/static-admission.json`),
      sequence: jsonOrNull(root, `${EVIDENCE_ROOT}/execution-sequence.json`),
      admittedSlice: jsonOrNull(root, `${EVIDENCE_ROOT}/admitted-slice.json`),
      manifest: jsonOrNull(root, `${EVIDENCE_ROOT}/manifest.json`),
      receiptNames: existsSync(path.join(root, EVIDENCE_ROOT, 'receipts'))
        ? readdirSync(path.join(root, EVIDENCE_ROOT, 'receipts')).filter(name => name.endsWith('.json')).sort()
        : [],
      exclusions: existsSync(path.join(root, EVIDENCE_ROOT, 'exclusions'))
        ? readdirSync(path.join(root, EVIDENCE_ROOT, 'exclusions')).sort()
        : [],
    },
  };
}

function validateAtom(errors, atom, expected, sourceCommit) {
  const [atomId, type, logicalKey] = expected;
  if (!atom || atom.atom_id !== atomId || atom.type !== type || atom.logical_key !== logicalKey
      || atom.kp_id !== 'kp-007-phase-c-sanitizer-repair' || atom.schema_version !== 1
      || atom.status !== 'active' || atom.source_commit !== sourceCommit
      || atom.content_hash !== atomHash(atom) || !Array.isArray(atom.relations)
      || !Array.isArray(atom.source_artifacts)) {
    errors.push(`S6 atom differs: ${atomId}`);
  }
}

function validateFreshEvidence(errors, documents, candidateSlice) {
  const { root, fresh } = documents;
  const staticAdmission = fresh.staticAdmission;
  if (!staticAdmission || staticAdmission.schema_version !== 1
      || staticAdmission.kind !== 'swe-workspace-sanitization-static-admission-v2'
      || staticAdmission.sanitizer_version !== TARGET_VERSION
      || staticAdmission.candidate_sample_hash !== candidateSlice?.sample_hash
      || staticAdmission.candidate_task_count !== 20 || staticAdmission.docker_runs !== 0
      || staticAdmission.model_requests !== 0 || staticAdmission.provider_requests !== 0
      || staticAdmission.docker_registry_tool_calls !== 0
      || !same(staticAdmission.errors, []) || staticAdmission.admitted !== true
      || staticAdmission.admission_hash !== hashObject(staticAdmission, ['admission_hash'])) {
    errors.push('S6 fresh static admission differs');
  }

  const expectedTasks = candidateSlice?.selected?.slice(0, 10).map(row => row.task_id) || [];
  const expectedNames = expectedTasks.map(taskId => `${taskId}.json`).sort();
  if (!same(fresh.receiptNames, expectedNames)) errors.push('S6 fresh receipt file census differs');
  const receipts = fresh.receiptNames.map(name => jsonOrNull(root, `${EVIDENCE_ROOT}/receipts/${name}`));
  const receiptByTask = new Map(receipts.filter(Boolean).map(receipt => [receipt.task_id, receipt]));
  if (receiptByTask.size !== 10) errors.push('S6 fresh receipt identity census differs');
  for (const taskId of expectedTasks) {
    const receipt = receiptByTask.get(taskId);
    if (!receipt || receipt.kind !== 'swe-workspace-zero-model-sanitization-receipt-v2'
        || receipt.sanitizer_version !== TARGET_VERSION || receipt.disposition !== 'admitted'
        || receipt.model_requests !== 0 || receipt.provider_requests !== 0
        || validateSanitizationReceipt(receipt).length !== 0) {
      errors.push(`S6 fresh receipt differs: ${taskId}`);
    }
  }
  if (fresh.exclusions.length !== 0) errors.push('S6 successful target retains infrastructure exclusions');

  const sequence = fresh.sequence;
  const expectedSequence = expectedTasks.map((taskId, index) => ({
    ordinal: index + 1,
    command_mode: index === 0 ? 'one' : 'run',
    task_id: taskId,
    disposition: 'admitted',
    receipt_hash: receiptByTask.get(taskId)?.receipt_hash,
  }));
  if (!sequence || sequence.schema_version !== 1
      || sequence.kind !== 'swe-workspace-sanitization-sequence-v2'
      || sequence.sanitizer_version !== TARGET_VERSION
      || sequence.required_first_task !== expectedTasks[0]
      || !same(sequence.entries, expectedSequence)
      || sequence.model_requests !== 0 || sequence.provider_requests !== 0
      || sequence.sequence_hash !== hashObject(sequence, ['sequence_hash'])) {
    errors.push('S6 one-task-first execution sequence differs');
  }

  let regenerated = null;
  try { regenerated = finalizeSweSlice({ candidateSlice, receipts, mainSize: 10 }); }
  catch (error) { errors.push(`S6 admitted slice regeneration failed: ${error.message}`); }
  if (!fresh.admittedSlice || !regenerated || !same(fresh.admittedSlice, regenerated)
      || fresh.admittedSlice.kind !== 'delegation-campaign-swe-admitted-slice-v2'
      || fresh.admittedSlice.uniform_gate !== TARGET_VERSION
      || fresh.admittedSlice.main_size !== 10) {
    errors.push('S6 admitted slice differs from fresh receipts');
  }

  const manifest = fresh.manifest;
  const nonPreexisting = receipts.filter(receipt => receipt?.image?.preexisting === false).length;
  const expectedReceiptRows = expectedTasks.map(taskId => {
    const receipt = receiptByTask.get(taskId);
    return {
      task_id: taskId,
      disposition: receipt?.disposition,
      receipt_ref: `receipts/${taskId}.json`,
      receipt_hash: receipt?.receipt_hash,
      image_digest: receipt?.image?.digest,
      image_preexisting: receipt?.image?.preexisting,
    };
  });
  if (!manifest || manifest.schema_version !== 1
      || manifest.kind !== 'swe-workspace-sanitization-manifest-v2'
      || manifest.sanitizer_version !== TARGET_VERSION
      || manifest.candidate_sample_hash !== candidateSlice?.sample_hash
      || manifest.admitted_slice_hash !== fresh.admittedSlice?.slice_hash
      || manifest.sequence_hash !== sequence?.sequence_hash
      || manifest.receipt_count !== 10 || manifest.admitted_count !== 10
      || manifest.rejected_count !== 0 || manifest.docker_task_runs !== 10
      || manifest.docker_container_runs !== 20
      || manifest.docker_registry_tool_calls !== 10 + nonPreexisting
      || manifest.raw_http_requests !== 'unknown'
      || !same(manifest.receipts, expectedReceiptRows)
      || manifest.model_requests !== 0 || manifest.provider_requests !== 0
      || manifest.worker_requests !== 0 || manifest.experiment_requests !== 0
      || manifest.benchmark_requests !== 0 || manifest.live_omp_requests !== 0
      || manifest.manifest_hash !== hashObject(manifest, ['manifest_hash'])) {
    errors.push('S6 fresh evidence manifest differs');
  }
  return { receipts, sequence, manifest };
}

export function validateS6TargetDocuments(documents) {
  const errors = [];
  const {
    root, closure, state, packet, packetManifest, artifacts, portManifest,
    packageRecord, targetBytes, implementation,
  } = documents;
  if (!closure || !state || !packet || !packetManifest || !artifacts || !portManifest || !packageRecord) {
    return { errors: ['S6 target control documents are missing'], counts: {} };
  }
  errors.push(...verifyS6Freeze(root).errors.map(error => `source freeze: ${error}`));

  const s6 = state.verification?.s6;
  const targetFrozen = state.current_slice === 'S6' && state.slice_status === 'target-frozen'
    && s6?.status === 'target-frozen' && packet.status === 'active' && s6?.s6_admitted === false;
  const candidate = state.current_slice === 'S6' && state.slice_status === 'candidate-pass'
    && s6?.status === 'candidate-pass' && packet.status === 'active' && s6?.s6_admitted === false;
  const complete = state.current_slice === 'S6' && state.slice_status === 'pass'
    && s6?.status === 'pass' && packet.status === 'complete' && s6?.s6_admitted === true;
  if (!targetFrozen && !candidate && !complete) errors.push('S6 target lifecycle differs');

  const expectedAtoms = targetFrozen ? CONTROL_ATOMS : [...CONTROL_ATOMS, ...RESULT_ATOMS];
  const observedAtomIds = packetManifest.atoms?.map(row => row.atom_id).sort() || [];
  if (packetManifest.schema_version !== 1 || packetManifest.kp_id !== packet.kp_id
      || !same(observedAtomIds, expectedAtoms.map(row => row[0]).sort())) {
    errors.push('S6 packet atom manifest differs');
  }
  for (const expected of expectedAtoms) {
    const atom = documents.atoms.get(expected[0]);
    validateAtom(errors, atom, expected, packet.source_commit);
    const entry = packetManifest.atoms?.find(row => row.atom_id === expected[0]);
    if (!entry || entry.path !== `atoms/${expected[0]}.json` || entry.content_hash !== atom?.content_hash) {
      errors.push(`S6 atom manifest binding differs: ${expected[0]}`);
    }
  }
  const controlIds = new Set(CONTROL_ATOMS.map(row => row[0]));
  for (const expected of CONTROL_ATOMS) {
    const atom = documents.atoms.get(expected[0]);
    if ((atom?.relations || []).some(row => !controlIds.has(row.target))) {
      errors.push(`S6 control atom relation escapes packet: ${expected[0]}`);
    }
  }
  if (documents.atoms.get('GOAL-007-001')?.details?.required_admitted_receipts !== 10
      || documents.atoms.get('DECISION-007-001')?.details?.retroactive_success_allowed !== false
      || documents.atoms.get('INVARIANT-007-001')?.details?.regenerates_seed_or_slice_content !== false
      || documents.atoms.get('CONSTRAINT-007-001')?.details?.container_network !== 'none') {
    errors.push('S6 control atom semantics differ');
  }

  const rows = closure.admitted_files || [];
  const ports = portManifest.files || [];
  for (const row of rows) {
    const bytes = targetBytes.get(row.target_path);
    if (!bytes) errors.push(`S6 port target is missing: ${row.target_path}`);
    const matches = ports.filter(port => port.target_path === row.target_path);
    if (matches.length !== 1) {
      errors.push(`S6 PORT row count differs: ${row.target_path}`);
      continue;
    }
    const port = matches[0];
    if (port.v1_path !== row.v1_path || port.v1_sha256 !== row.v1_sha256
        || port.class !== row.class || port.reason !== row.reason
        || port.closure_sha256 !== closure.archive_packet.closure_sha256
        || (bytes && port.target_sha256 !== hashBytes(bytes))
        || (row.class === 'byte' && bytes && hashBytes(bytes) !== row.v1_sha256)) {
      errors.push(`S6 PORT provenance differs: ${row.target_path}`);
    }
  }
  for (const [relative, reason] of Object.entries(SUCCESSOR_ADAPTATIONS)) {
    const port = ports.find(row => row.target_path === relative);
    const source = implementation[relative];
    if (!port || port.class !== 'adapted' || port.reason !== reason
        || source === null || port.target_sha256 !== hashBytes(Buffer.from(source || '', 'utf8'))) {
      errors.push(`S6 successor adaptation differs: ${relative}`);
    }
  }
  const finalPortCounts = {
    rows: ports.length,
    byte: ports.filter(row => row.class === 'byte').length,
    adapted: ports.filter(row => row.class === 'adapted').length,
  };
  if (!same(finalPortCounts, { rows: 312, byte: 226, adapted: 86 })) {
    errors.push('S6 PORT manifest totals differ');
  }

  const substrateRoot = `${PACKET_ROOT}/evidence/task-substrate-v1`;
  const sweFrame = jsonOrNull(root, `${substrateRoot}/swe-eligible-frame.json`);
  const sweSlice = jsonOrNull(root, `${substrateRoot}/swe-slice.json`);
  const tbFrame = jsonOrNull(root, `${substrateRoot}/tb-eligible-frame.json`);
  const tbSlice = jsonOrNull(root, `${substrateRoot}/tb-slice.json`);
  const census = jsonOrNull(root, `${substrateRoot}/recipient-route-census.json`);
  try {
    const replayedSwe = buildRewardBlindSlice({ frame: sweFrame, excludedTaskIds: OUTCOME_EXPOSED_SWE_TASKS });
    const replayedTb = buildRewardBlindSlice({ frame: tbFrame, excludedTaskIds: OUTCOME_EXPOSED_TB_TASKS });
    if (!same(replayedSwe, sweSlice) || !same(replayedTb, tbSlice)) {
      errors.push('S6 ported slice replay differs');
    }
  } catch (error) { errors.push(`S6 ported slice replay failed: ${error.message}`); }
  try {
    const roleBytes = bytesOrNull(root, 'registry/artifact-recipient-role-v1.md');
    const policy = jsonOrNull(root, 'registry/artifact-recipient-runtime-policy-v1.json');
    const replayed = buildRecipientRouteCensus({ policy, roleBytes });
    if (!same(replayed, census) || replayed.admitted_common_recipient_cells !== 2
        || replayed.row_count !== 12 || replayed.live_route_probes !== 0) {
      errors.push('S6 recipient census replay differs');
    }
  } catch (error) { errors.push(`S6 recipient census replay failed: ${error.message}`); }

  requiredText(errors, implementation['scripts/build-delegation-task-substrate.mjs'], 'S6 verify-only builder', [
    'verifyDelegationTaskSubstrate', PACKET_ROOT, 'registry/artifact-recipient-role-v1.md',
    'registry/artifact-recipient-runtime-policy-v1.json', "status: 'verified'",
  ], ['knowledge-packets/kp-008-task-substrate', 'mkdtemp', 'writeFile', 'rename(', 'runtime/terminal-bench-2']);
  requiredText(errors, implementation['lib/swe-workspace-sanitization.mjs'], 'S6 v2 sanitizer library', [
    `SWE_SANITIZER_VERSION = '${TARGET_VERSION}'`, `SWE_SANITIZER_IMAGE_LABEL = '${TARGET_LABEL}'`,
    'git symbolic-ref -d', 'git fsck --no-reflogs --unreachable', 'git rev-parse --absolute-git-dir',
  ], ['swe-workspace-sanitizer-v1', 'kp-008-swe-sanitization']);
  requiredText(errors, implementation['scripts/run-swe-workspace-sanitization.mjs'], 'S6 v2 sanitizer runner', [
    `${PACKET_ROOT}/evidence/task-substrate-v1/swe-slice.json`, EVIDENCE_ROOT,
    'runtime/s6-swe-sanitization', 'execution-sequence.json', "command_mode: commandMode",
    "commandMode: 'one'", "commandMode: 'run'", "'--network', 'none'",
    'docker_registry_tool_calls', "raw_http_requests: 'unknown'",
  ], ['knowledge-packets/kp-008-task-substrate', 'MythiPiPhonenix-cache/e1-064-task-substrate', 'kp008-']);
  requiredText(errors, implementation['test/swe-workspace-sanitization.test.mjs'], 'S6 v2 sanitizer tests', [
    `sanitizer_version: '${TARGET_VERSION}'`, 'swe-workspace-zero-model-sanitization-receipt-v2',
  ], [`sanitizer_version: 'swe-workspace-sanitizer-v1'`]);
  if (codeHashPins(Object.values(implementation)) !== 0) errors.push('S6 implementation introduces code hash pins');
  if (SWE_SANITIZER_VERSION !== TARGET_VERSION || SWE_SANITIZER_IMAGE_LABEL !== TARGET_LABEL) {
    errors.push('S6 imported sanitizer identity differs');
  }

  const freshResult = validateFreshEvidence(errors, documents, sweSlice);
  if (!targetFrozen) {
    const artifactRows = [
      ['ART-007-001', 'qualified_run', 'evidence/swe-sanitization-v2/manifest.json', freshResult.manifest],
      ['ART-007-002', 'qualified_run', 'evidence/swe-sanitization-v2/execution-sequence.json', freshResult.sequence],
      ['ART-007-003', 'qualified_run', 'evidence/swe-sanitization-v2/admitted-slice.json', documents.fresh.admittedSlice],
      ['ART-007-004', 'source', 'evidence/archive-kp-008/failure-manifest.json', jsonOrNull(root, `${PACKET_ROOT}/evidence/archive-kp-008/failure-manifest.json`)],
    ];
    if (artifacts.schema_version !== 1 || artifacts.kp_id !== packet.kp_id
        || artifacts.artifacts?.length !== 4) errors.push('S6 artifact registry differs');
    for (const [artifactId, kind, relative, value] of artifactRows) {
      const row = artifacts.artifacts?.find(item => item.artifact_id === artifactId);
      const bytes = bytesOrNull(root, `${PACKET_ROOT}/${relative}`);
      if (!row || row.kind !== kind || row.path !== relative || row.immutable !== true
          || !bytes || row.sha256 !== hashBytes(bytes) || value === null) {
        errors.push(`S6 artifact binding differs: ${artifactId}`);
      }
    }
    const observation = documents.atoms.get('OBSERVATION-007-001');
    const finding = documents.atoms.get('VERIFIER_FINDING-007-001');
    if (!same(observation?.source_artifacts, ['ART-007-001', 'ART-007-002', 'ART-007-003'])
        || observation?.details?.admitted_receipts !== 10
        || !same(finding?.source_artifacts, ['ART-007-001', 'ART-007-002', 'ART-007-003', 'ART-007-004'])
        || finding?.details?.target_verifier !== 'pass') {
      errors.push('S6 result atom evidence differs');
    }
  } else if (artifacts.artifacts?.length !== 0) errors.push('S6 target freeze artifact registry is not empty');

  const scripts = packageRecord.scripts || {};
  const expectedCommands = {
    'test:s6-target': 'node --test test/s6-target.test.mjs',
    'verify:s6-target': 'node scripts/verify-s6-target.mjs',
    'campaign:substrate:verify': 'node scripts/build-delegation-task-substrate.mjs --verify',
    'campaign:sanitizer:static': 'node scripts/run-swe-workspace-sanitization.mjs --static',
    'campaign:sanitizer:one': 'node scripts/run-swe-workspace-sanitization.mjs --one',
    'campaign:sanitizer:run': 'node scripts/run-swe-workspace-sanitization.mjs --run',
    'campaign:sanitizer:verify': 'node scripts/run-swe-workspace-sanitization.mjs --verify',
  };
  for (const [name, command] of Object.entries(expectedCommands)) {
    if (scripts[name] !== command) errors.push(`S6 package command differs: ${name}`);
  }
  if ('campaign:substrate:regenerate' in scripts || 'campaign:substrate:static' in scripts) {
    errors.push('S6 package retains a misleading v1 substrate command');
  }
  if (!targetFrozen && !scripts.verify?.includes('npm run verify:s6-freeze && npm run verify:s6-target')) {
    errors.push('S6 target is absent from the candidate default chain');
  }

  const mapped = new Set(mapPaths(documents.map));
  const finalMapped = [
    'scripts/verify-s6-target.mjs', 'test/s6-target.test.mjs',
    `${PACKET_ROOT}/manifest.json`, `${PACKET_ROOT}/artifacts.json`,
    ...expectedAtoms.map(row => `${PACKET_ROOT}/atoms/${row[0]}.json`),
  ];
  if (!targetFrozen) {
    finalMapped.push(...rows.map(row => row.target_path),
      `${EVIDENCE_ROOT}/static-admission.json`, `${EVIDENCE_ROOT}/execution-sequence.json`,
      `${EVIDENCE_ROOT}/admitted-slice.json`, `${EVIDENCE_ROOT}/manifest.json`,
      ...documents.fresh.receiptNames.map(name => `${EVIDENCE_ROOT}/receipts/${name}`));
  }
  for (const relative of finalMapped) if (!mapped.has(relative)) errors.push(`MAP omits S6 target surface: ${relative}`);

  const verifierBinding = s6?.target_verifier;
  const testBinding = s6?.target_test;
  const verifierBytes = bytesOrNull(root, 'scripts/verify-s6-target.mjs');
  const testBytes = bytesOrNull(root, 'test/s6-target.test.mjs');
  if (verifierBinding?.path !== 'scripts/verify-s6-target.mjs' || !verifierBytes
      || verifierBinding.sha256 !== hashBytes(verifierBytes)
      || testBinding?.path !== 'test/s6-target.test.mjs' || !testBytes
      || testBinding.sha256 !== hashBytes(testBytes)) errors.push('S6 frozen target verifier binding differs');
  if (!targetFrozen) {
    if (!validCommit(s6?.target_freeze_commit)) errors.push('S6 target freeze commit is missing');
    else {
      for (const relative of ['scripts/verify-s6-target.mjs', 'test/s6-target.test.mjs']) {
        try {
          const frozen = execFileSync('git', ['-C', root, 'show', `${s6.target_freeze_commit}:${relative}`], { encoding: 'buffer' });
          const current = readFileSync(path.join(root, relative));
          if (!frozen.equals(current)) errors.push(`S6 target verifier changed after freeze: ${relative}`);
        } catch (error) { errors.push(`S6 target freeze binding failed: ${relative}: ${error.message}`); }
      }
    }
  }

  if (state.owner_gates?.e1_064_measurement_lane !== 'pending'
      || state.owner_gates?.github_remote_and_first_push !== 'pending'
      || state.owner_gates?.v1_archive_notice !== 'pending'
      || state.owner_gates?.cutover_declaration !== 'pending') errors.push('S6 target opens a downstream owner gate');

  return {
    errors: [...new Set(errors)],
    counts: {
      port_targets: rows.length,
      byte_targets: rows.filter(row => row.class === 'byte').length,
      adapted_targets: rows.filter(row => row.class === 'adapted').length,
      successor_adaptations: Object.keys(SUCCESSOR_ADAPTATIONS).length,
      control_atoms: CONTROL_ATOMS.length,
      result_atoms: targetFrozen ? 0 : RESULT_ATOMS.length,
      fresh_receipts: documents.fresh.receiptNames.length,
      port_rows: finalPortCounts.rows,
      port_byte_rows: finalPortCounts.byte,
      port_adapted_rows: finalPortCounts.adapted,
      code_hash_pins: codeHashPins(Object.values(implementation)),
    },
  };
}

export function verifyS6Target(root = DEFAULT_ROOT) {
  return validateS6TargetDocuments(loadS6TargetDocuments(root));
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH;
if (direct) {
  const result = verifyS6Target();
  if (result.errors.length > 0) {
    process.stderr.write(`${JSON.stringify({ status: 'fail', ...result }, null, 2)}\n`);
    process.exitCode = 1;
  } else process.stdout.write(`${JSON.stringify({ status: 'pass', ...result.counts })}\n`);
}
