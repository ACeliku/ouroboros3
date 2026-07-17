import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyPortManifest } from './verify-port-manifest.mjs';
import {
  validateS4dClosure,
  validateS4dClosureDocument,
} from './verify-s4d-freeze.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-006-verify-chain-omp/source-closure.json';
const EXPECTED_PORT_ROWS = 279;
const EXPECTED_PORT_BYTE_ROWS = 202;
const EXPECTED_PORT_ADAPTED_ROWS = 77;
const EXPECTED_S5_PORT_ROWS = 301;
const EXPECTED_S5_PORT_BYTE_ROWS = 220;
const EXPECTED_S5_PORT_ADAPTED_ROWS = 81;
const EXPECTED_S6_PORT_ROWS = 312;
const EXPECTED_S6_PORT_BYTE_ROWS = 226;
const EXPECTED_S6_PORT_ADAPTED_ROWS = 86;
const EXPECTED_LOCAL_IMPORTS = 90;
const EXPECTED_UNIQUE_IMPORTS = 32;

const EXPECTED_DEFAULT_VERIFY = Object.freeze([
  'npm run verify:vocabulary',
  'npm run verify:schema-subset',
  'npm run verify:map',
  'npm run verify:port-manifest',
  'npm run verify:s2-freeze',
  'npm run verify:s3-freeze',
  'npm run verify:s4a-freeze',
  'npm run verify:s4b-freeze',
  'npm run verify:s4c-freeze',
  'npm run verify:s4d-freeze',
  'npm run verify:s2-target',
  'npm run verify:s3-target',
  'npm run verify:s4a-target',
  'npm run verify:s4b-target',
  'npm run verify:s4c-target',
  'npm run verify:s4d-target',
  'npm run foundation:verify',
  'npm run corpus:verify',
  'node --no-warnings scripts/verify-slice-contract.mjs',
  'npm run contracts:verify',
  'npm run omp:verify',
  'npm run repository:verify',
]);

function hasS5Successor(state) {
  const s4 = state.verification?.s4;
  return state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && s4?.status === 'pass' && s4?.s4d?.status === 'pass'
    && s4?.s4d?.whole_s4_admitted === true && state.admitted_slices?.includes('S4');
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

function hasS7Overlay(state) {
  const s7 = state.verification?.s7;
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
  const s8 = state.verification?.s8;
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
    && state?.admitted_slices?.includes('S8') === admitted;
}

function hasS5KnowledgeTarget(state) {
  return (hasS5Successor(state) || hasS6Successor(state) || hasS8Overlay(state))
    && ['candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && state.verification?.s4?.s4d?.s5_snapshot_available === true;
}

function hasS6PreopenSuccessor(state) {
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  return hasS5Successor(state)
    && state.slice_status === 'pass' && state.verification?.s5?.status === 'pass'
    && state.verification?.s5?.s5_admitted === true && state.admitted_slices?.includes('S5')
    && state.verification?.s6?.status === 'source-frozen'
    && state.verification?.s6?.s6_admitted === false && !state.admitted_slices?.includes('S6')
    && state.owner_gates?.phase_c_blocked_port === 'approved'
    && blocker?.earliest_slice === 'S6' && blocker?.status === 'blocked-until-s6';
}

const INHERITED_SUCCESSORS = Object.freeze({
  '.github/workflows/ci.yml': 'Retain the Windows/Node pipeline and LFS checkout; add exact source verification before the v2 test and verifier chains.',
  'config/e1-swe-bench-model-calibration-061.json': 'Retarget the frozen controller extension reference to the S4d OMP tool-wall relocation without changing its bound hash.',
  'config/e1-swe-bench-model-calibration-062.json': 'Retarget the frozen controller extension reference to the S4d OMP tool-wall relocation without changing its bound hash.',
  'lib/benchmark-readiness-omp.mjs': 'Retain the S4c registry adaptation and retarget tool-wall evidence to the S4d OMP extension.',
  'lib/benchmark-readiness-policy.mjs': 'Refresh the S4c canonical Driver-policy binding after the S4d Driver role-contract relocation.',
  'lib/contract-registry.mjs': 'Retain the S4a root relocations and accept only canonical contracts/ output-schema references.',
  'lib/relational-foundation.mjs': 'Retain the S4a DDL repair, skip non-atomized build packets, and emit canonical packets/ projection references.',
  'registry/contract-registry.json': 'Retarget contract output-schema references to the canonical root contracts for S4d.',
  'registry/driver-runtime-policy.json': 'Retain the S3 OMP tool wall and retarget the Driver role contract to canonical registry law.',
  'scripts/run-executable-think-task.mjs': 'Retarget the executable THINK controller extension to the S4d OMP tool-wall relocation.',
});

const EXPECTED_PROFILES = Object.freeze([
  'phoenix_falsifier',
  'phoenix_implementer',
  'phoenix_omp_specialist',
  'phoenix_record_auditor',
  'phoenix_scout',
  'phoenix_test_adversary',
]);

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function sameStrings(left, right) {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

function occurrences(source, value) {
  return source.split(value).length - 1;
}

function mapPaths(markdown) {
  return markdown.split(/\r?\n/)
    .map(line => line.match(/^\| `([^`]+)` \|/)?.[1])
    .filter(Boolean);
}

function localImports(relative, source) {
  const imports = [];
  const pattern = /(?:\bfrom\s+|\bimport\s*\()\s*['"](\.[^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    if (!match[1].endsWith('.mjs')) continue;
    imports.push(path.posix.normalize(path.posix.join(path.posix.dirname(relative), match[1])));
  }
  return imports;
}

function textOrNull(root, relative) {
  return existsSync(path.join(root, relative)) ? readFileSync(path.join(root, relative), 'utf8') : null;
}

function requiredText(errors, files, relative, required = [], forbidden = []) {
  const source = files[relative] || '';
  for (const value of required) if (!source.includes(value)) errors.push(`${relative}: missing ${value}`);
  for (const value of forbidden) if (source.includes(value)) errors.push(`${relative}: retains ${value}`);
}

export function loadS4dTargetDocuments(root = DEFAULT_ROOT) {
  const closure = readJson(path.join(root, CLOSURE_PATH));
  const targetPaths = new Set([
    ...closure.admitted_files.map(row => row.target_path),
    ...closure.target_owned_verifiers.map(row => row.path),
    ...Object.keys(INHERITED_SUCCESSORS),
    'lib/delegation-policy.mjs',
  ]);
  const targetFiles = Object.fromEntries([...targetPaths].map(relative => [
    relative,
    textOrNull(root, relative),
  ]));
  const absentPaths = rows => rows
    .map(row => row.target_path || row.v1_path)
    .filter(relative => existsSync(path.join(root, relative)));
  return {
    root,
    archive: readJson(path.join(root, 'archive.json')),
    closure,
    manifest: readJson(path.join(root, 'PORT-MANIFEST.json')),
    state: readJson(path.join(root, 'STATE.json')),
    packet: readJson(path.join(root, 'packets/kp-006-verify-chain-omp/packet.json')),
    package: readJson(path.join(root, 'package.json')),
    map: readFileSync(path.join(root, 'MAP.md'), 'utf8'),
    contractRegistry: readJson(path.join(root, 'registry/contract-registry.json')),
    driverPolicy: readJson(path.join(root, 'registry/driver-runtime-policy.json')),
    targetFiles,
    deferredPresent: absentPaths(closure.deferred_v1_replays),
    snapshotPresent: absentPaths(closure.deferred_s5_snapshot),
    archiveOnlyPresent: absentPaths(closure.archive_only_protocols),
    excludedPresent: absentPaths(closure.excluded_sources),
    staleWallPresent: existsSync(path.join(root, 'scripts/runtime-tool-wall.ts')),
    currentPresent: ['CURRENT', 'CURRENT.json', 'packets/CURRENT', 'packets/CURRENT.json']
      .filter(relative => existsSync(path.join(root, relative))),
    ompAgentFiles: readdirSync(path.join(root, '.omp', 'agents'))
      .filter(file => file.endsWith('.md')).sort(),
  };
}

export function validateS4dTargetDocuments(documents) {
  const errors = [];
  const {
    archive, closure, manifest, state, packet, targetFiles,
  } = documents;
  errors.push(...validateS4dClosureDocument(archive, closure).errors);

  const admittedPaths = closure.admitted_files.map(row => row.target_path);
  const manifestPaths = manifest.files.map(row => row.target_path);
  const allowedImports = new Set([...admittedPaths, ...closure.inherited_local_imports]);
  const observedImports = new Set();
  let localImportCount = 0;
  let pinOccurrences = 0;
  const pinIdentifiers = new Set();

  if (new Set(manifestPaths).size !== manifestPaths.length) errors.push('PORT-MANIFEST has duplicate target paths');
  const s5KnowledgeTarget = hasS5KnowledgeTarget(state);
  const s8Overlay = hasS8Overlay(state);
  const s6Materialized = (hasS6Successor(state) || s8Overlay)
    && ['candidate-pass', 'pass'].includes(state.verification?.s6?.status);
  const s7Materialized = (hasS7Overlay(state) || s8Overlay)
    && ['candidate-pass', 'pass'].includes(state.verification?.s7?.status);
  const expectedPortRows = s6Materialized ? EXPECTED_S6_PORT_ROWS
    : s5KnowledgeTarget ? EXPECTED_S5_PORT_ROWS : EXPECTED_PORT_ROWS;
  if (manifest.files.length !== expectedPortRows) errors.push('PORT-MANIFEST S4d row count differs');
  for (const row of closure.admitted_files) {
    const source = targetFiles[row.target_path];
    if (source === null) {
      errors.push(`S4d target is missing: ${row.target_path}`);
      continue;
    }
    const ports = manifest.files.filter(item => item.target_path === row.target_path);
    if (ports.length !== 1) {
      errors.push(`PORT-MANIFEST S4d row count differs: ${row.target_path}`);
      continue;
    }
    const port = ports[0];
    const targetHash = sha256(Buffer.from(source, 'utf8'));
    if (port.v1_path !== row.v1_path || port.v1_sha256 !== row.v1_sha256 || port.class !== row.class) {
      errors.push(`PORT-MANIFEST S4d provenance differs: ${row.target_path}`);
    }
    if (port.target_sha256 !== targetHash) errors.push(`PORT-MANIFEST S4d target hash differs: ${row.target_path}`);
    if (row.class === 'byte' && targetHash !== row.v1_sha256) errors.push(`S4d byte target differs: ${row.target_path}`);
    if (row.class === 'adapted' && port.reason !== row.reason) {
      errors.push(`PORT-MANIFEST S4d adaptation reason differs: ${row.target_path}`);
    }

    if (/\.(?:mjs|ts)$/.test(row.target_path)) {
      for (const target of localImports(row.target_path, source)) {
        localImportCount += 1;
        observedImports.add(target);
        if (!allowedImports.has(target)) errors.push(`S4d target import escapes closure: ${row.target_path} -> ${target}`);
      }
      for (const match of source.matchAll(/\b[A-Z][A-Z0-9_]*_SHA256\b/g)) {
        pinOccurrences += 1;
        pinIdentifiers.add(match[0]);
      }
    }
  }
  const expectedImports = [
    ...closure.inherited_local_imports.filter(relative => relative !== 'lib/durability-audit.mjs'),
    'scripts/verify-slice-contract.mjs',
  ];
  if (localImportCount !== EXPECTED_LOCAL_IMPORTS || observedImports.size !== EXPECTED_UNIQUE_IMPORTS
      || !sameStrings(observedImports, expectedImports)) errors.push('S4d target import inventory differs');
  if (pinOccurrences !== 0 || pinIdentifiers.size !== 0) errors.push('S4d target introduces code hash pins');

  for (const [relative, reason] of Object.entries(INHERITED_SUCCESSORS)) {
    const source = targetFiles[relative];
    const port = manifest.files.find(row => row.target_path === relative);
    if (source === null || port?.class !== 'adapted' || port.reason !== reason
        || port.target_sha256 !== sha256(Buffer.from(source || '', 'utf8'))) {
      errors.push(`S4d inherited successor provenance differs: ${relative}`);
    }
  }
  const byteRows = manifest.files.filter(row => row.class === 'byte').length;
  const adaptedRows = manifest.files.filter(row => row.class === 'adapted').length;
  const expectedByteRows = s6Materialized ? EXPECTED_S6_PORT_BYTE_ROWS
    : s5KnowledgeTarget ? EXPECTED_S5_PORT_BYTE_ROWS : EXPECTED_PORT_BYTE_ROWS;
  const expectedAdaptedRows = s6Materialized ? EXPECTED_S6_PORT_ADAPTED_ROWS
    : s5KnowledgeTarget ? EXPECTED_S5_PORT_ADAPTED_ROWS : EXPECTED_PORT_ADAPTED_ROWS;
  if (byteRows !== expectedByteRows || adaptedRows !== expectedAdaptedRows) {
    errors.push('PORT-MANIFEST S4d class totals differ');
  }

  const scripts = documents.package.scripts || {};
  const expectedDefaultVerify = [...EXPECTED_DEFAULT_VERIFY];
  if (hasS5Successor(state) || hasS6Successor(state) || s8Overlay) {
    expectedDefaultVerify.splice(expectedDefaultVerify.indexOf('npm run verify:s4d-freeze') + 1, 0, 'npm run verify:s5-freeze');
    if (s5KnowledgeTarget) {
      expectedDefaultVerify.splice(expectedDefaultVerify.indexOf('npm run verify:s5-freeze') + 1, 0, 'npm run verify:s5-target');
    }
    if (hasS6PreopenSuccessor(state) || hasS6Successor(state)) {
      expectedDefaultVerify.splice(expectedDefaultVerify.indexOf('npm run verify:s5-target') + 1, 0, 'npm run verify:s6-freeze');
    }
    if (s6Materialized && !s8Overlay) {
      expectedDefaultVerify.splice(expectedDefaultVerify.indexOf('npm run verify:s6-freeze') + 1, 0, 'npm run verify:s6-target');
    }
    if (hasS7Overlay(state) && ['candidate-pass', 'pass'].includes(state.verification?.s7?.status)) {
      expectedDefaultVerify.splice(expectedDefaultVerify.indexOf('npm run verify:s6-target') + 1, 0, 'npm run verify:s7-target');
    }
    if (s8Overlay && ['candidate-pass', 'pass'].includes(state.verification?.s8?.status)) {
      expectedDefaultVerify.splice(expectedDefaultVerify.indexOf('npm run verify:s5-target') + 1, 0, 'npm run verify:s8-target');
    }
  }
  if (scripts.verify !== expectedDefaultVerify.join(' && ')) errors.push('S4d default verify chain differs');
  const requiredScripts = {
    'projection:verify': 'node --no-warnings scripts/verify-data-pipeline.mjs',
    'verify:s4d-target': 'node scripts/verify-s4d-target.mjs',
    'foundation:verify': 'node --no-warnings scripts/verify-foundation.mjs',
    'corpus:verify': 'node --no-warnings scripts/verify-living-corpus.mjs',
    'contracts:verify': 'node --no-warnings scripts/verify-delegation-contracts.mjs',
    'omp:verify': 'node --no-warnings scripts/verify-omp-orchestration.mjs',
    'repository:verify': 'node scripts/verify-repository.mjs',
    'clean-clone:verify': 'node scripts/verify-clean-clone.mjs',
    'kp': 'node scripts/kp.mjs',
    'atom:author': 'node scripts/author-atom.mjs',
  };
  for (const [name, command] of Object.entries(requiredScripts)) {
    if (scripts[name] !== command) errors.push(`S4d package script differs: ${name}`);
  }
  if (/replay-(?:semantic-rubric|complete-cost)|projection:verify|verify-data-pipeline/.test(scripts.verify || '')) {
    errors.push('S4d default verify admits a deferred replay or projection');
  }

  requiredText(errors, targetFiles, '.agents/skills/phoenix-think/SKILL.md',
    ['`constitution.md`', 'phoenix_omp_specialist', 'label every worker result unattested'],
    ['docs/constitution.md']);
  for (const relative of ['SKILL.md', 'agents/openai.yaml', 'references/pipeline.md']) {
    if (targetFiles[`.agents/skills/phoenix-think/${relative}`]
        !== targetFiles[`.omp/skills/phoenix-think/${relative}`]) {
      errors.push(`S4d skill mirror differs: ${relative}`);
    }
  }
  if (!sameStrings(documents.ompAgentFiles, EXPECTED_PROFILES.map(name => `${name}.md`))) {
    errors.push('S4d OMP profile inventory differs');
  }
  requiredText(errors, targetFiles, '.omp/config.yml', [
    'maxConcurrency: 3', 'maxRecursionDepth: 1', 'modelFallback: false',
    'openai-codex/gpt-5.6-sol', 'openai-codex/gpt-5.6-luna', 'openai-codex/gpt-5.6-terra',
  ]);
  requiredText(errors, targetFiles, '.omp/extensions/delegation-gate.ts', [
    "setActiveTools(['task', 'ask'])", 'validateDelegation', 'block: true',
  ]);
  requiredText(errors, targetFiles, '.omp/extensions/runtime-tool-wall.ts', ['setActiveTools([])']);

  const wallReferences = closure.adaptation_contract.tool_wall_reference_updates;
  for (const relative of wallReferences) {
    requiredText(errors, targetFiles, relative, ['.omp/extensions/runtime-tool-wall.ts'], ['scripts/runtime-tool-wall.ts']);
  }
  if (documents.staleWallPresent) errors.push('S4d stale scripts/runtime-tool-wall.ts materialized');
  if (documents.driverPolicy.role_contract !== 'registry/paired-driver-role.md'
      || documents.driverPolicy.controller_extension !== '.omp/extensions/runtime-tool-wall.ts') {
    errors.push('S4d Driver runtime policy differs');
  }
  if (documents.contractRegistry.templates.some(template => !template.verifier.output_schema_ref.startsWith('contracts/'))) {
    errors.push('S4d contract registry retains a noncanonical output schema');
  }
  requiredText(errors, targetFiles, 'lib/contract-registry.mjs', [
    "const outputSchemaPrefix = 'contracts/';",
    "path.join(root, 'contracts', 'contract-registry.schema.json')",
    "path.join(root, 'registry', 'contract-registry.json')",
  ], ['legacyOutputSchemaPrefix']);
  requiredText(errors, targetFiles, 'lib/relational-foundation.mjs', [
    "packetFiles.has('manifest.json')",
    "packetFiles.has('artifacts.json')",
    'partial atomic packet metadata',
    '`packets/${packet.kp_id}`',
  ], ['`knowledge-packets/${packet.kp_id}`']);

  const runnerRequirements = {
    'scripts/run-governed-scout.mjs': '--task requires an explicit repository-relative task file',
    'scripts/run-governed-think.mjs': '--protocol requires an explicit repository-relative file',
    'scripts/run-governed-slice.mjs': '--preregistration requires an explicit repository-relative file',
  };
  for (const [relative, explicit] of Object.entries(runnerRequirements)) {
    const source = targetFiles[relative] || '';
    const laneIndex = source.indexOf('SIGNED_MEASUREMENT_LANE_REQUIRED');
    if (!source.includes(explicit) || laneIndex < 0 || laneIndex > source.indexOf("const root = process.cwd();")) {
      errors.push(`${relative}: explicit-input or pre-runtime lane guard differs`);
    }
    if (!source.includes("if (!process.argv.includes('--live'))")) errors.push(`${relative}: non-live default differs`);
  }
  requiredText(errors, targetFiles, 'scripts/audit-governed-run.mjs', [
    "path.join(runRoot, 'preregistration.json')",
    "path.join(root, 'registry', 'runtime-policy.json')",
    "path.join(root, 'contracts', 'worker-result.schema.json')",
  ]);
  for (const relative of ['scripts/audit-governed-scout-run.mjs', 'scripts/audit-governed-think.mjs']) {
    requiredText(errors, targetFiles, relative, [
      '.omp/extensions/runtime-tool-wall.ts',
      "path.join(root, 'packets')",
      "path.join(root, 'contracts', 'sqlite-v1.sql')",
    ], ['scripts/runtime-tool-wall.ts']);
  }
  requiredText(errors, targetFiles, 'scripts/kp.mjs', [
    'state.active_packet', "activeRelative.startsWith('packets/')", "status: 'unavailable'",
  ], ['CURRENT']);
  requiredText(errors, targetFiles, 'scripts/author-atom.mjs', [
    'state.active_packet', 'atom authoring is unavailable until S5',
  ], ['CURRENT']);
  if (documents.currentPresent.length > 0) errors.push(`S4d duplicate CURRENT truth materialized: ${documents.currentPresent.join(', ')}`);

  requiredText(errors, targetFiles, 'scripts/verify-clean-clone.mjs', [
    "'--no-local', '--no-hardlinks'", "[npmCli, 'ci']", "[npmCli, 'run', 'source:bootstrap']",
    "[npmCli, 'run', 'source:verify']", "[npmCli, 'test']", "[npmCli, 'run', 'verify']",
    "['lfs', 'fsck']", "['fsck', '--full', '--strict']", "['status', '--porcelain=v1']",
  ], ['remote get-url origin']);
  requiredText(errors, targetFiles, 'scripts/verify-foundation.mjs', [
    "path.join(root, 'packets')", "path.join(root, 'contracts')", "path.join(root, 'STATE.json')",
  ], ["path.join(root, 'knowledge-packets')"]);
  requiredText(errors, targetFiles, 'scripts/verify-living-corpus.mjs', [
    "path.join(root, 'packets')", "path.join(root, 'contracts', 'sqlite-v1.sql')",
  ]);
  requiredText(errors, targetFiles, 'scripts/verify-delegation-contracts.mjs', [
    "path.join(root, 'contracts', name)", "loadCompleteCostPolicy('registry/complete-cost-policy-014.json')",
    'historical_evidence_replays: 0',
  ]);
  requiredText(errors, targetFiles, 'scripts/verify-data-pipeline.mjs', [
    "path.join(root, 'contracts', 'sqlite-v1.sql')", "ouroboros3-projection-",
  ]);
  requiredText(errors, targetFiles, 'scripts/verify-repository.mjs', [
    "path.join(root, 'registry', 'repository-policy.json')", 'ci_execution_claimed: false',
    'npm run source:verify',
  ]);

  for (const contract of closure.target_owned_verifiers) {
    const source = targetFiles[contract.path] || '';
    const cases = (source.match(/(?:^|\n)test\s*\(/g) || []).length;
    if (cases !== contract.cases) errors.push(`S4d target-owned test count differs: ${contract.path}`);
  }
  if (documents.deferredPresent.length > 0) errors.push(`S4d deferred replays materialized: ${documents.deferredPresent.join(', ')}`);
  const expectedSnapshot = s5KnowledgeTarget
    ? closure.deferred_s5_snapshot.map(row => row.target_path || row.v1_path)
    : [];
  if (!sameStrings(documents.snapshotPresent, expectedSnapshot)) {
    errors.push(`S4d S5 snapshot successor differs: ${documents.snapshotPresent.join(', ')}`);
  }
  if (documents.archiveOnlyPresent.length > 0) errors.push(`S4d archive-only protocols materialized: ${documents.archiveOnlyPresent.join(', ')}`);
  if (documents.excludedPresent.length > 0) errors.push(`S4d excluded sources materialized: ${documents.excludedPresent.join(', ')}`);

  const mapped = mapPaths(documents.map);
  for (const relative of [
    ...admittedPaths,
    ...closure.target_owned_verifiers.map(row => row.path),
    'scripts/verify-s4d-target.mjs',
    'test/s4d-target.test.mjs',
  ]) if (!mapped.includes(relative)) errors.push(`MAP omits S4d target surface: ${relative}`);

  const contractBinding = state.registry_hashes?.contract_registry;
  const driverBinding = state.registry_hashes?.driver_runtime_policy;
  if (contractBinding?.path !== 'registry/contract-registry.json'
      || contractBinding.sha256 !== sha256(Buffer.from(targetFiles['registry/contract-registry.json'] || '', 'utf8'))) {
    errors.push('STATE contract registry binding differs');
  }
  if (driverBinding?.path !== 'registry/driver-runtime-policy.json'
      || driverBinding.sha256 !== sha256(Buffer.from(targetFiles['registry/driver-runtime-policy.json'] || '', 'utf8'))) {
    errors.push('STATE Driver runtime policy binding differs');
  }
  const s4 = state.verification?.s4;
  const s4d = s4?.s4d;
  const candidate = state.active_packet === 'packets/kp-006-verify-chain-omp'
    && packet.status === 'open' && s4?.active_sub_slice === 'S4d'
    && s4d?.status === 'candidate-pass' && s4d?.whole_s4_admitted === false
    && !state.admitted_slices?.includes('S4');
  const closed = packet.status === 'closed' && packet.completed_sub_slices?.includes('S4d')
    && s4?.status === 'pass' && s4?.completed_sub_slices?.includes('S4d')
    && s4d?.status === 'pass' && s4d?.whole_s4_admitted === true
    && state.admitted_slices?.includes('S4');
  const successor = (hasS5Successor(state) || hasS6Successor(state) || s8Overlay) && closed;
  if ((state.current_slice !== 'S4' && !successor) || (!candidate && !closed)) {
    errors.push('STATE S4d candidate/closure transition differs');
  }
  if (state.owner_gates?.e1_064_measurement_lane !== 'pending' || s4d?.live_execution_admitted !== false) {
    errors.push('STATE S4d live-execution boundary differs');
  }
  const expectedRemoteGate = s8Overlay ? 'approved' : 'pending';
  if (state.owner_gates?.github_remote_and_first_push !== expectedRemoteGate || s4d?.remote_ci_claimed !== false) {
    errors.push('STATE S4d remote-CI boundary differs');
  }
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockerStatus = (hasS6Successor(state) || s8Overlay)
    ? (state.verification.s6.status === 'target-frozen' ? 'repair-in-progress'
      : state.verification.s6.status === 'candidate-pass' ? 'candidate-pass' : 'pass')
    : 'blocked-until-s6';
  if (blocker?.earliest_slice !== 'S6' || blocker?.status !== blockerStatus) {
    errors.push('STATE S4d loses the S6 sanitizer boundary');
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      source_targets: closure.admitted_files.length,
      byte_targets: closure.admitted_files.filter(row => row.class === 'byte').length,
      adapted_targets: closure.admitted_files.filter(row => row.class === 'adapted').length,
      target_owned_test_files: closure.target_owned_verifiers.length,
      target_owned_tests: closure.target_owned_verifiers.reduce((total, row) => total + row.cases, 0),
      port_rows: manifest.files.length,
      port_byte_rows: byteRows,
      port_adapted_rows: adaptedRows,
      local_imports: localImportCount,
      unique_local_imports: observedImports.size,
      code_hash_pins: pinOccurrences,
      omp_profiles: documents.ompAgentFiles.length,
      deferred_targets: documents.deferredPresent.length
        + (s5KnowledgeTarget ? 0 : documents.snapshotPresent.length)
        + documents.archiveOnlyPresent.length,
      excluded_targets: documents.excludedPresent.length,
      whole_s4_admitted: state.admitted_slices?.includes('S4') || false,
    },
  };
}

export function verifyS4dTarget(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const result = validateS4dTargetDocuments(loadS4dTargetDocuments(root));
  const port = verifyPortManifest(root, { sourceBound });
  const freeze = validateS4dClosure(root, { sourceBound });
  return {
    errors: [...new Set([
      ...result.errors,
      ...port.errors.map(error => `port manifest: ${error}`),
      ...freeze.errors.map(error => `source closure: ${error}`),
    ])],
    counts: {
      ...result.counts,
      source_bound: sourceBound,
    },
  };
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = verifyS4dTarget(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
