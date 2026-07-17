import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { verifyPortManifest } from './verify-port-manifest.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-005-campaign-benchmark/source-closure.json';
const EXPECTED_PORT_ROWS = 245;
const EXPECTED_S4D_PORT_ROWS = 279;
const EXPECTED_S5_PORT_ROWS = 301;
const EXPECTED_S6_PORT_ROWS = 312;
const EXPECTED_PORT_BYTE_ROWS = 189;
const EXPECTED_PORT_ADAPTED_ROWS = 56;
const EXPECTED_LOCAL_IMPORTS = 217;
const REPOSITORY_POLICY_REASON = 'Replace the v1 repository surface with the frozen S4c Ouroboros3 canonical-path successor.';
const S4D_SUCCESSOR_REASONS = Object.freeze({
  'config/e1-swe-bench-model-calibration-061.json': 'Retarget the frozen controller extension reference to the S4d OMP tool-wall relocation without changing its bound hash.',
  'config/e1-swe-bench-model-calibration-062.json': 'Retarget the frozen controller extension reference to the S4d OMP tool-wall relocation without changing its bound hash.',
  'lib/benchmark-readiness-omp.mjs': 'Retain the S4c registry adaptation and retarget tool-wall evidence to the S4d OMP extension.',
  'lib/benchmark-readiness-policy.mjs': 'Refresh the S4c canonical Driver-policy binding after the S4d Driver role-contract relocation.',
  'scripts/run-executable-think-task.mjs': 'Retarget the executable THINK controller extension to the S4d OMP tool-wall relocation.',
});
const S6_SUCCESSOR_REASONS = Object.freeze({
  'lib/swe-workspace-sanitization.mjs': 'Advance the sealed prospective symbolic-ref sanitizer to S6 v2 identity while preserving its fail-closed receipt and cleanup boundaries.',
  'scripts/build-delegation-task-substrate.mjs': 'Replace the v1 generator with an S6 verify-only replay over byte-bound frames, slices, and root recipient registry.',
  'scripts/run-swe-workspace-sanitization.mjs': 'Retarget the prospective sanitizer to the S6 packet, runtime, v2 evidence, first-task sequence, and fresh 10/10 gate.',
  'test/swe-workspace-sanitization.test.mjs': 'Advance the sanitizer receipt fixtures to v2 while retaining the symbolic-ref and hostile boundary cases.',
});

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function occurrences(source, value) {
  return source.split(value).length - 1;
}

function sameStrings(left, right) {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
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

function hasS5KnowledgeTarget(state) {
  return (state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['candidate-pass', 'pass'].includes(state.verification?.s5?.status))
    || hasS6Successor(state);
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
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

function listFiles(directory, root = directory) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full, root));
    else files.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return files;
}

function hasS4dSuccessor(state) {
  const s4 = state.verification?.s4;
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  return (state.current_slice === 'S4' || s5Successor || hasS6Successor(state)) && (
    (state.active_packet === 'packets/kp-006-verify-chain-omp'
      && s4?.active_sub_slice === 'S4d'
      && ['source-frozen', 'candidate-pass'].includes(s4?.s4d?.status))
    || (s4?.completed_sub_slices?.includes('S4d') && s4?.s4d?.status === 'pass')
  );
}

function gitBlob(sourceRoot, commit, relative) {
  return execFileSync('git', ['-C', sourceRoot, 'show', `${commit}:${relative}`], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function replaceExact(source, from, to, expectedCount, label) {
  if (occurrences(source, from) !== expectedCount) throw new Error(`${label} source occurrence count differs`);
  return source.split(from).join(to);
}

function transformSimpleAdaptation(row, source, closure, documents) {
  if (['lib/repository-policy.mjs', 'test/repository-policy.test.mjs'].includes(row.target_path)) return null;
  let target = source;
  let changed = false;
  const replace = (from, to, count, label = row.target_path) => {
    target = replaceExact(target, from, to, count, label);
    changed = true;
  };

  for (const [targetPath, from, to] of closure.adaptation_contract.root_schema_paths) {
    if (targetPath === row.target_path) replace(from, to, 1, `${targetPath} root schema`);
  }

  if (row.target_path === 'lib/admitted-source-bootstrap.mjs') {
    replace(
      "import { buildCommittedProductTaskSourceManifest } from './product-cohort.mjs';",
      "import { parseExternalTaskConfig } from './external-task-source.mjs';",
      1,
    );
    const product = documents.sourceProduct || '';
    const helper = product.split(/\r?\n/).slice(187, 252).join('\n');
    replace(
      "function git(root, args, encoding = 'utf8') {\n  return execFileSync('git', ['-C', root, ...args], { encoding });\n}",
      `function git(root, args, encoding = 'utf8') {\n  return execFileSync('git', ['-C', root, ...args], { encoding });\n}\n\n${helper}`,
      1,
    );
  }
  if (row.target_path === 'lib/benchmark-readiness-omp.mjs') {
    replace('config/driver-runtime-policy.json', 'registry/driver-runtime-policy.json', 3);
    if (hasS4dSuccessor(documents.state)) {
      replace('scripts/runtime-tool-wall.ts', '.omp/extensions/runtime-tool-wall.ts', 1);
    }
  }
  if (row.target_path === 'lib/benchmark-readiness-policy.mjs') {
    const oldHash = target.match(/binding_sha256: '([a-f0-9]{64})'/)?.[1];
    replace('config/driver-runtime-policy.json', 'registry/driver-runtime-policy.json', 1);
    replace(oldHash, documents.driverPolicyHash, 1);
    replace('config/paired-driver-role.md', 'registry/paired-driver-role.md', 1);
  }
  if (row.target_path === 'lib/delegation-telemetry-candidate.mjs') {
    replace("  'knowledge-packets',\n  'kp-007-delegation-instrumentation',\n  'contracts',", "  'contracts',", 1);
  }
  if (row.target_path === 'lib/durability-audit.mjs') {
    replace('config/large-artifact-policy-v1.json', 'fixtures/s4c-durability/large-artifact-policy-v1.json', 1);
  }
  if (row.target_path === 'lib/swe-bench-model-calibration.mjs') {
    replace("from './adaptive-omp-calibration.mjs'", "from './structured-worker-output.mjs'", 1);
  }
  if (row.target_path === 'scripts/run-swe-bench-model-calibration.mjs') {
    replace("from '../lib/adaptive-omp-calibration.mjs'", "from '../lib/structured-worker-output.mjs'", 1);
  }
  if (row.target_path === 'scripts/build-artifact-transfer-launch-package.mjs') {
    replace('knowledge-packets/kp-002-delegation-economics/contracts/artifact-transfer-artifact.schema.json',
      'contracts/artifact-transfer-artifact.schema.json', 1);
    replace('knowledge-packets/kp-002-delegation-economics/contracts/artifact-transfer-observation.schema.json',
      'contracts/artifact-transfer-observation.schema.json', 1);
    replace(
      "];\n\nconst implementationStatus",
      "];\n\nfunction currentRef(ref) {\n  return ref === 'config/artifact-transfer-environment-lock-v1.json'\n    ? 'registry/artifact-transfer-environment-lock-v1.json'\n    : ref;\n}\n\nconst implementationStatus",
      1,
    );
    replace(
      "async function load(ref) {\n  const bytes = await readFile(path.resolve(root, ref));",
      "async function load(ref) {\n  const bytes = await readFile(path.resolve(root, currentRef(ref)));",
      1,
    );
    replace(
      "async function loadBound(ref) {\n  const bytes = await readFile(path.resolve(root, ref));",
      "async function loadBound(ref) {\n  const bytes = await readFile(path.resolve(root, currentRef(ref)));",
      1,
    );
  }
  if (row.target_path === 'scripts/build-benchmark-readiness.mjs') {
    replace('config/benchmark-readiness-environment-lock-v1.json',
      'registry/benchmark-readiness-environment-lock-v1.json', 2);
    for (const name of ['benchmark-adapter-observation', 'pi-policy-artifact', 'policy-joint-registry']) {
      replace(`knowledge-packets/kp-002-delegation-economics/contracts/${name}.schema.json`,
        `contracts/${name}.schema.json`, 2);
    }
  }
  if (row.target_path === 'scripts/census-swe-bench-source-data.mjs') {
    replace("  'config/swe-bench-census-environment-lock-v1.json',",
      "  'registry/swe-bench-census-environment-lock-v1.json',", 1);
    replace("path.resolve(root, 'config/swe-bench-census-environment-lock-v1.json')",
      "path.resolve(root, 'registry/swe-bench-census-environment-lock-v1.json')", 1);
    replace(
      "for (const ref of [SWE_CENSUS_PROTOCOL_REF, 'config/swe-bench-census-environment-lock-v1.json', ...implementationRefs]) {\n  if (implementationSources.some(row => row.ref === ref)) continue;\n  const bytes = await readFile(path.resolve(root, ref));",
      "for (const ref of [SWE_CENSUS_PROTOCOL_REF, 'config/swe-bench-census-environment-lock-v1.json',\n  ...implementationRefs.filter(item => item !== 'registry/swe-bench-census-environment-lock-v1.json')]) {\n  if (implementationSources.some(row => row.ref === ref)) continue;\n  const current = ref === 'config/swe-bench-census-environment-lock-v1.json'\n    ? 'registry/swe-bench-census-environment-lock-v1.json'\n    : ref;\n  const bytes = await readFile(path.resolve(root, current));",
      1,
    );
  }
  if (row.target_path === 'scripts/run-lift-tensor-simulations.mjs') {
    replace(
      'const root = process.cwd();',
      "const root = process.cwd();\n\nfunction currentRef(ref) {\n  return ref === 'config/paper-lift-tensor-environment-lock-v1.json'\n    ? 'registry/paper-lift-tensor-environment-lock-v1.json'\n    : ref;\n}",
      1,
    );
    replace('readFile(path.resolve(root, file))', 'readFile(path.resolve(root, currentRef(file)))', 1);
    replace('readFile(path.resolve(root, ref))', 'readFile(path.resolve(root, currentRef(ref)))', 1);
  }
  if (row.target_path === 'scripts/run-swe-bench-calibration.mjs') {
    replace('config/swe-bench-calibration-environment-lock-v1.json',
      'registry/swe-bench-calibration-environment-lock-v1.json', 2);
  }
  const directPaths = {
    'test/benchmark-readiness-advisory.test.mjs': [[
      'config/benchmark-readiness-environment-lock-v1.json',
      'registry/benchmark-readiness-environment-lock-v1.json',
    ]],
    'test/durability-audit.test.mjs': [[
      'config/large-artifact-policy-v1.json',
      'fixtures/s4c-durability/large-artifact-policy-v1.json',
    ]],
    'test/lift-tensor-simulation.test.mjs': [[
      'config/paper-lift-tensor-environment-lock-v1.json',
      'registry/paper-lift-tensor-environment-lock-v1.json',
    ]],
  };
  for (const [from, to] of directPaths[row.target_path] || []) replace(from, to, 1);
  return changed ? target : null;
}

function transformS4dByteSuccessor(row, source) {
  if (['config/e1-swe-bench-model-calibration-061.json', 'config/e1-swe-bench-model-calibration-062.json'].includes(row.target_path)) {
    return replaceExact(
      source,
      'scripts/runtime-tool-wall.ts',
      '.omp/extensions/runtime-tool-wall.ts',
      1,
      row.target_path,
    );
  }
  if (row.target_path === 'scripts/run-executable-think-task.mjs') {
    let target = replaceExact(
      source,
      "path.join(root, 'scripts', 'runtime-tool-wall.ts')",
      "path.join(root, '.omp', 'extensions', 'runtime-tool-wall.ts')",
      1,
      'S4d executable THINK wall path',
    );
    target = replaceExact(
      target,
      "committedBytes(repositoryCommit, 'scripts/runtime-tool-wall.ts')",
      "committedBytes(repositoryCommit, '.omp/extensions/runtime-tool-wall.ts')",
      1,
      'S4d executable THINK committed wall path',
    );
    return target;
  }
  return null;
}

export function loadS4cTargetDocuments(root = DEFAULT_ROOT) {
  const closure = readJson(path.join(root, CLOSURE_PATH));
  const targetFiles = {};
  for (const relative of [
    ...closure.admitted_files.map(row => row.target_path),
    ...closure.target_owned_verifiers.map(row => row.path),
    'lib/structured-worker-output.mjs',
  ]) targetFiles[relative] = existsSync(path.join(root, relative))
    ? readFileSync(path.join(root, relative), 'utf8') : null;
  const deferredPaths = closure.deferred_sources.map(row => row.target_path || row.v1_path);
  const excludedPaths = closure.excluded_sources.map(row => row.target_path || row.v1_path);
  return {
    root,
    closure,
    manifest: readJson(path.join(root, 'PORT-MANIFEST.json')),
    state: readJson(path.join(root, 'STATE.json')),
    map: readFileSync(path.join(root, 'MAP.md'), 'utf8'),
    package: readJson(path.join(root, 'package.json')),
    repositoryPolicy: readJson(path.join(root, 'registry/repository-policy.json')),
    currentLargeArtifactPolicy: readJson(path.join(root, 'registry/large-artifact-policy.json')),
    currentLargeArtifactPolicyHash: sha256(readFileSync(path.join(root, 'registry/large-artifact-policy.json'))),
    driverPolicyHash: sha256(readFileSync(path.join(root, 'registry/driver-runtime-policy.json'))),
    targetFiles,
    deferredPresent: deferredPaths.filter(relative => existsSync(path.join(root, relative))),
    excludedPresent: excludedPaths.filter(relative => existsSync(path.join(root, relative))),
    excludedFamilyPresent: [
      ...listFiles(path.join(root, 'lib')).map(relative => `lib/${relative}`),
      ...listFiles(path.join(root, 'scripts')).map(relative => `scripts/${relative}`),
      ...listFiles(path.join(root, 'test')).map(relative => `test/${relative}`),
    ].filter(relative => /(?:^|\/)(?:native-codex|product-|adaptive-omp-calibration)/.test(relative)),
  };
}

export function validateS4cTargetDocuments(documents) {
  const errors = [];
  const { closure, manifest, state, targetFiles } = documents;
  const admittedPaths = closure.admitted_files.map(row => row.target_path);
  const allowedImports = new Set([
    ...admittedPaths,
    ...closure.inherited_files.map(row => row.target_path),
    'lib/structured-worker-output.mjs',
  ]);
  const manifestPaths = manifest.files.map(row => row.target_path);
  const s4dSuccessor = hasS4dSuccessor(state);
  const s6Successor = hasS6Successor(state);
  const unexpectedDeferredPresent = documents.deferredPresent.filter(relative => (
    !s6Successor || relative !== 'test/delegation-task-substrate.test.mjs'
  ));
  let localImportCount = 0;
  let pinOccurrences = 0;
  const pinIdentifiers = new Set();

  if (new Set(manifestPaths).size !== manifestPaths.length) errors.push('PORT-MANIFEST has duplicate target paths');
  const expectedManifestRows = s6Successor
    ? EXPECTED_S6_PORT_ROWS
    : hasS5KnowledgeTarget(state) ? EXPECTED_S5_PORT_ROWS
    : s4dSuccessor ? EXPECTED_S4D_PORT_ROWS : EXPECTED_PORT_ROWS;
  if (manifest.files.length !== expectedManifestRows) errors.push('PORT-MANIFEST S4c row count differs');
  for (const row of closure.admitted_files) {
    const source = targetFiles[row.target_path];
    if (source === null) {
      errors.push(`S4c target is missing: ${row.target_path}`);
      continue;
    }
    const rows = manifest.files.filter(item => item.target_path === row.target_path);
    if (rows.length !== 1) {
      errors.push(`PORT-MANIFEST S4c row count differs: ${row.target_path}`);
      continue;
    }
    const port = rows[0];
    const targetHash = sha256(Buffer.from(source, 'utf8'));
    const successorReason = (s6Successor ? S6_SUCCESSOR_REASONS[row.target_path] : null)
      || (s4dSuccessor ? S4D_SUCCESSOR_REASONS[row.target_path] : null);
    const expectedClass = successorReason ? 'adapted' : row.class;
    if (port.v1_path !== row.v1_path || port.v1_sha256 !== row.v1_sha256 || port.class !== expectedClass) {
      errors.push(`PORT-MANIFEST S4c provenance differs: ${row.target_path}`);
    }
    if (port.target_sha256 !== targetHash) errors.push(`PORT-MANIFEST S4c target hash differs: ${row.target_path}`);
    if (row.class === 'byte' && !successorReason && targetHash !== row.v1_sha256) {
      errors.push(`S4c byte target differs: ${row.target_path}`);
    }
    if ((row.class === 'adapted' || successorReason) && port.reason !== (successorReason || row.reason)) {
      errors.push(`PORT-MANIFEST S4c adaptation reason differs: ${row.target_path}`);
    }

    if (row.target_path.endsWith('.mjs')) {
      const imports = localImports(row.target_path, source);
      localImportCount += imports.length;
      for (const target of imports) {
        if (!allowedImports.has(target)) errors.push(`S4c target import escapes closure: ${row.target_path} -> ${target}`);
      }
    }
    if (/^(?:lib|scripts)\//.test(row.target_path) && /\.(?:mjs|py)$/.test(row.target_path)) {
      for (const match of source.matchAll(/\b[A-Z][A-Z0-9_]*_SHA256\b/g)) {
        pinOccurrences += 1;
        pinIdentifiers.add(match[0]);
      }
    }
  }
  const structured = targetFiles['lib/structured-worker-output.mjs'] || '';
  for (const target of localImports('lib/structured-worker-output.mjs', structured)) {
    localImportCount += 1;
    if (!allowedImports.has(target)) errors.push(`S4c structured output import escapes closure: ${target}`);
  }
  if (localImportCount !== EXPECTED_LOCAL_IMPORTS) errors.push('S4c target local import count differs');
  if (!sameStrings(pinIdentifiers, closure.adaptation_contract.code_pin_policy.source_identifiers)
      || pinOccurrences !== closure.counts.source_code_sha256_occurrences) {
    errors.push('S4c target source-pin inventory differs');
  }

  for (const [targetPath, from, to] of closure.adaptation_contract.root_schema_paths) {
    const source = targetFiles[targetPath] || '';
    if (occurrences(source, from) !== 0 || occurrences(source, to) !== 1) {
      errors.push(`S4c root schema adaptation differs: ${targetPath}`);
    }
  }

  const bootstrap = targetFiles['lib/admitted-source-bootstrap.mjs'] || '';
  if (bootstrap.includes("from './product-cohort.mjs'")
      || !bootstrap.includes("import { parseExternalTaskConfig } from './external-task-source.mjs';")
      || occurrences(bootstrap, 'export function buildCommittedProductTaskSourceManifest') !== 1) {
    errors.push('S4c admitted source extraction boundary differs');
  }
  if (structured.includes('native-codex') || structured.includes('adaptive-omp-calibration')
      || occurrences(structured, 'export function buildAdaptivePrompt') !== 1
      || occurrences(structured, 'export function evaluateAdaptiveOutput') !== 1) {
    errors.push('S4c structured worker output extraction differs');
  }
  for (const relative of ['lib/swe-bench-model-calibration.mjs', 'scripts/run-swe-bench-model-calibration.mjs']) {
    const source = targetFiles[relative] || '';
    if (!source.includes('structured-worker-output.mjs') || source.includes('adaptive-omp-calibration.mjs')) {
      errors.push(`S4c adaptive output import differs: ${relative}`);
    }
  }

  const expectedPolicy = closure.adaptation_contract.repository_policy_successor.target_document;
  if (canonicalJson(documents.repositoryPolicy) !== canonicalJson(expectedPolicy)) {
    errors.push('S4c canonical repository policy differs');
  }
  const policyPort = manifest.files.find(row => row.target_path === 'registry/repository-policy.json');
  if (policyPort?.class !== 'adapted' || policyPort.reason !== REPOSITORY_POLICY_REASON
      || policyPort.target_sha256 !== sha256(Buffer.from(`${JSON.stringify(expectedPolicy, null, 2)}\n`))) {
    errors.push('S4c repository policy provenance differs');
  }
  const repositoryModule = targetFiles['lib/repository-policy.mjs'] || '';
  if (!repositoryModule.includes("new URL('../registry/repository-policy.json', import.meta.url)")
      || repositoryModule.includes('knowledge-packets/')) {
    errors.push('S4c repository policy runtime duplicates or bypasses canonical law');
  }

  const durability = closure.adaptation_contract.durability_policy;
  const historical = targetFiles[durability.historical_target_ref];
  const historicalRow = closure.admitted_files.find(row => row.target_path === durability.historical_target_ref);
  if (historical === null || sha256(Buffer.from(historical, 'utf8')) !== historicalRow?.v1_sha256
      || documents.currentLargeArtifactPolicy.schema_version !== 2
      || documents.currentLargeArtifactPolicy.policy_id !== 'ouroboros3-cas-lfs-v2'
      || documents.currentLargeArtifactPolicyHash === historicalRow?.v1_sha256) {
    errors.push('S4c durability policy boundary differs');
  }
  if (!(targetFiles['lib/durability-audit.mjs'] || '').includes(durability.historical_target_ref)) {
    errors.push('S4c durability audit does not use the bounded historical fixture');
  }

  for (const contract of closure.target_owned_verifiers) {
    const source = targetFiles[contract.path] || '';
    const cases = (source.match(/(?:^|\n)test\s*\(/g) || []).length;
    if (cases !== contract.cases) errors.push(`S4c target-owned test count differs: ${contract.path}`);
  }
  if (unexpectedDeferredPresent.length !== 0) errors.push(`S4c deferred sources materialized early: ${unexpectedDeferredPresent.join(', ')}`);
  if (documents.excludedPresent.length !== 0) errors.push(`S4c excluded targets materialized: ${documents.excludedPresent.join(', ')}`);
  if (documents.excludedFamilyPresent.length !== 0) errors.push(`S4c excluded family materialized: ${documents.excludedFamilyPresent.join(', ')}`);

  const scripts = documents.package.scripts || {};
  const requiredScripts = {
    'source:bootstrap': 'node --no-warnings scripts/bootstrap-admitted-source.mjs --ensure',
    'source:verify': 'node --no-warnings scripts/bootstrap-admitted-source.mjs --verify',
    'benchmark:readiness:test': 'node --test "test/benchmark-readiness-*.test.mjs"',
    'benchmark:swe-census:verify': 'node scripts/census-swe-bench-source-data.mjs --verify',
    'benchmark:swe-probe:test': 'node --test test/swe-bench-calibration-core.test.mjs test/swe-bench-calibration-replay.test.mjs test/swe-bench-calibration-runner.test.mjs',
    'benchmark:swe-model:test': 'node --test test/swe-bench-model-calibration.test.mjs',
    'durability:test': 'node --test test/durability-audit.test.mjs',
  };
  for (const [name, command] of Object.entries(requiredScripts)) {
    if (scripts[name] !== command) errors.push(`S4c package script differs: ${name}`);
  }
  if (Object.keys(scripts).some(name => /^(?:codex|omp:(?:calibration|sensitivity)|product):/.test(name))) {
    errors.push('S4c package exposes an excluded native/product calibration command');
  }

  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockerStatus = hasS6Successor(state)
    ? (state.verification.s6.status === 'target-frozen' ? 'repair-in-progress'
      : state.verification.s6.status === 'candidate-pass' ? 'candidate-pass' : 'pass')
    : 'blocked-until-s6';
  if (canonicalJson(blocker) !== canonicalJson({
    id: 'phase-c-swe-workspace-sanitizer',
    source_packet: 'kp-008-task-substrate',
    repair_volume: 'ouroboros3',
    earliest_slice: 'S6',
    status: blockerStatus,
  }) || closure.adaptation_contract.sanitizer_boundary.docker_runs !== 0
      || closure.adaptation_contract.sanitizer_boundary.fresh_sanitization_evidence !== false) {
    errors.push('S4c sanitizer deferral boundary differs');
  }

  const mapped = mapPaths(documents.map);
  for (const relative of [
    ...admittedPaths,
    ...closure.target_owned_verifiers.map(row => row.path),
    'lib/structured-worker-output.mjs',
    'scripts/verify-port-manifest.mjs',
    'scripts/verify-s4c-target.mjs',
    'test/s4c-target.test.mjs',
  ]) if (!mapped.includes(relative)) errors.push(`MAP omits S4c target surface: ${relative}`);

  const s4 = state.verification?.s4;
  const s4cCurrent = state.current_slice === 'S4'
    && state.active_packet === 'packets/kp-005-campaign-benchmark'
    && s4?.active_sub_slice === 'S4c';
  const s4cClosed = s4?.completed_sub_slices?.includes('S4c') && s4?.s4c?.closure?.status === 'pass';
  if (!s4cCurrent && !s4cClosed) errors.push('STATE does not retain the S4c target');
  const wholeS4Closed = state.admitted_slices?.includes('S4') && s4?.status === 'pass'
    && s4?.completed_sub_slices?.includes('S4d') && s4?.s4d?.whole_s4_admitted === true;
  if (s4?.s4c?.whole_s4_admitted !== false
      || (state.admitted_slices?.includes('S4') && !wholeS4Closed)) {
    errors.push('STATE has an invalid whole-S4 successor after S4c');
  }
  const requests = closure.request_boundary;
  for (const key of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests', 'experiment_requests', 'live_omp_requests']) {
    if (requests[key] !== 0) errors.push(`S4c request boundary differs: ${key}`);
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      source_targets: closure.admitted_files.length,
      byte_targets: closure.counts.byte_targets,
      adapted_targets: closure.counts.adapted_targets,
      donor_test_files: closure.counts.donor_test_files,
      donor_tests: closure.counts.donor_tests,
      target_owned_test_files: closure.counts.target_owned_test_files,
      target_owned_tests: closure.counts.target_owned_tests,
      fixture_files: closure.counts.admitted_fixtures,
      port_rows: EXPECTED_PORT_ROWS,
      local_imports: localImportCount,
      deferred_targets: unexpectedDeferredPresent.length,
      excluded_targets: documents.excludedPresent.length + documents.excludedFamilyPresent.length,
      source_pin_identifiers: pinIdentifiers.size,
      source_pin_occurrences: pinOccurrences,
    },
  };
}

export async function verifyS4cTarget(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const documents = loadS4cTargetDocuments(root);
  const result = validateS4cTargetDocuments(documents);
  const errors = [...result.errors];
  const port = verifyPortManifest(root, { sourceBound });
  errors.push(...port.errors.map(error => `port manifest: ${error}`));
  const expectedPortRows = hasS6Successor(documents.state)
    ? EXPECTED_S6_PORT_ROWS
    : hasS5KnowledgeTarget(documents.state) ? EXPECTED_S5_PORT_ROWS
    : hasS4dSuccessor(documents.state) ? EXPECTED_S4D_PORT_ROWS : EXPECTED_PORT_ROWS;
  if (port.counts.rows !== expectedPortRows) errors.push('S4c verified port row count differs');

  try {
    const moduleUrl = `${pathToFileURL(path.join(root, 'lib', 'repository-policy.mjs')).href}?verify-s4c=${Date.now()}`;
    const policy = await import(moduleUrl);
    if (policy.DEFAULT_REPOSITORY_POLICY.policy_id !== 'ouroboros3-repository-surface-v2'
        || !policy.isAllowedTrackedPath('packets/kp-005-campaign-benchmark/packet.json')
        || policy.isAllowedTrackedPath('knowledge-packets/kp-002/evidence.json')
        || policy.isAllowedTrackedPath('runtime/receipt.json')) {
      errors.push('S4c repository policy runtime behavior differs');
    }
  } catch (error) {
    errors.push(`S4c repository policy load failed: ${error.message}`);
  }

  try {
    const moduleUrl = `${pathToFileURL(path.join(root, 'lib', 'admitted-source-bootstrap.mjs')).href}?verify-s4c=${Date.now()}`;
    const source = await import(moduleUrl);
    const verified = source.verifyAdmittedSourceCheckout(root);
    if (verified.model_requests !== 0 || verified.benchmark_runs !== 0
        || verified.commit !== documents.closure.source_control.source_bootstrap.commit) {
      errors.push('S4c admitted source runtime verification differs');
    }
  } catch (error) {
    errors.push(`S4c admitted source runtime verification failed: ${error.message}`);
  }

  if (sourceBound) {
    const archive = readJson(path.join(root, 'archive.json'));
    try {
      const head = execFileSync('git', ['-C', archive.local_path, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      const status = execFileSync('git', ['-C', archive.local_path, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
      if (head !== archive.archive_commit) errors.push('S4c source HEAD differs');
      if (status !== '') errors.push('S4c source worktree is not clean');
    } catch (error) {
      errors.push(`S4c source Git check failed: ${error.message}`);
    }
    try {
      documents.sourceProduct = gitBlob(archive.local_path, archive.archive_commit, 'lib/product-cohort.mjs').toString('utf8');
    } catch (error) {
      errors.push(`S4c source product helper unavailable: ${error.message}`);
    }
    for (const row of documents.closure.admitted_files) {
      let bytes;
      try { bytes = gitBlob(archive.local_path, archive.archive_commit, row.v1_path); }
      catch (error) {
        errors.push(`S4c source blob unavailable: ${row.v1_path} (${error.message})`);
        continue;
      }
      if (sha256(bytes) !== row.v1_sha256 || bytes.length !== row.v1_bytes) {
        errors.push(`S4c source provenance differs: ${row.v1_path}`);
        continue;
      }
      const s6Reason = hasS6Successor(documents.state) ? S6_SUCCESSOR_REASONS[row.target_path] : null;
      const s4dReason = hasS4dSuccessor(documents.state) ? S4D_SUCCESSOR_REASONS[row.target_path] : null;
      if (row.class === 'byte' && !s6Reason && !s4dReason) {
        if (bytes.toString('utf8') !== documents.targetFiles[row.target_path]) {
          errors.push(`S4c source-bound byte target differs: ${row.target_path}`);
        }
        continue;
      }
      if (s6Reason) continue;
      let expected = null;
      try {
        expected = row.class === 'byte'
          ? transformS4dByteSuccessor(row, bytes.toString('utf8'))
          : transformSimpleAdaptation(row, bytes.toString('utf8'), documents.closure, documents);
      }
      catch (error) { errors.push(`S4c adaptation replay failed: ${row.target_path} (${error.message})`); }
      if (expected !== null && expected !== documents.targetFiles[row.target_path]) {
        errors.push(`S4c source-bound adapted target differs: ${row.target_path}`);
      }
    }
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      ...result.counts,
      port_byte_rows: EXPECTED_PORT_BYTE_ROWS,
      port_adapted_rows: EXPECTED_PORT_ADAPTED_ROWS,
      source_bound: sourceBound,
    },
  };
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = await verifyS4cTarget(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
