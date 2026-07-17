import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-004-governance-cost-knowledge/source-closure.json';
const BASE_PORT_ROWS = 123;

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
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

function exactReplace(source, from, to, label) {
  if (occurrences(source, from) !== 1) throw new Error(`${label} source occurrence count differs`);
  return source.replace(from, to);
}

function transformSimpleAdaptation(row, source, closure) {
  if (new Set([
    'lib/complete-cost.mjs',
    'lib/kp-seal.mjs',
    'lib/normalized-provider-cost.mjs',
    'lib/semantic-witnesses.mjs',
    'test/kp-seal.test.mjs',
  ]).has(row.target_path)) return null;
  let target = source;
  let changed = false;
  for (const [targetPath, from, to] of closure.adaptation_contract.root_schema_paths) {
    if (targetPath !== row.target_path) continue;
    target = exactReplace(target, from, to, `${targetPath} root schema`);
    changed = true;
  }
  const replacements = {
    'lib/repo-scout-runner.mjs': [
      ['../knowledge-packets/kp-002-delegation-economics/contracts/context-manifest.schema.json', '../contracts/context-manifest.schema.json'],
      ['../knowledge-packets/kp-002-delegation-economics/contracts/repo-scout-output.schema.json', '../contracts/repo-scout-output.schema.json'],
      ['../knowledge-packets/kp-002-delegation-economics/contracts/repo-scout-output-ref.schema.json', '../contracts/repo-scout-output-ref.schema.json'],
      ['../knowledge-packets/kp-002-delegation-economics/contracts/repo-scout-task.schema.json', '../contracts/repo-scout-task.schema.json'],
    ],
    'lib/repo-scout-verifier.mjs': [[
      "path.join(root, 'knowledge-packets', 'kp-002-delegation-economics', 'contracts', 'repo-scout-output.schema.json')",
      "path.join(root, 'contracts', 'repo-scout-output.schema.json')",
    ]],
    'lib/think-pipeline.mjs': [[
      'knowledge-packets/kp-002-delegation-economics/contracts/repo-scout-output-ref.schema.json',
      'contracts/repo-scout-output-ref.schema.json',
    ]],
    'test/complete-cost-vector.test.mjs': [
      ["path.join(root, 'config', 'complete-cost-policy-014.json')", "path.join(root, 'registry', 'complete-cost-policy-014.json')"],
      ["path.join(root, policy.source_record_ref)", "path.join(root, 'fixtures', 's4b-complete-cost', 'phase2-human-rate-sources.json')"],
    ],
    'lib/knowledge-authoring.mjs': [
      [
        "import { validateSchema } from './json-schema.mjs';\n",
        "import { validateSchema } from './json-schema.mjs';\nimport { loadPacketAtomSchema } from './kp-seal.mjs';\n",
      ],
      [
        "const schema = JSON.parse(await readFile(path.join(packetRoot, 'contracts', 'atom.schema.json'), 'utf8'));",
        'const { schema } = await loadPacketAtomSchema(packetRoot, packet);',
      ],
    ],
  };
  for (const [from, to] of replacements[row.target_path] || []) {
    target = exactReplace(target, from, to, row.target_path);
    changed = true;
  }
  return changed ? target : null;
}

function transformSemanticWitnesses(sourceWitnesses, sourceGate, spans) {
  const lines = sourceGate.split(/\r?\n/);
  const block = spans.map(([first, last]) => lines.slice(first - 1, last).join('\n'))
    .join('\n\n')
    .replace('export function classifyPhase2RecordsV1', 'function classifyPhase2RecordsV1');
  let target = exactReplace(
    sourceWitnesses,
    "import { classifyPhase2RecordsV1 as classifyPhase2Records } from './phase2-gate.mjs';",
    block,
    'semantic witness classifier extraction',
  );
  target = target.replaceAll('classifyPhase2Records(', 'classifyPhase2RecordsV1(');
  return target;
}

export function loadS4bTargetDocuments(root = DEFAULT_ROOT) {
  const closure = readJson(path.join(root, CLOSURE_PATH));
  const targetFiles = {};
  for (const relative of [
    ...closure.admitted_files.map(row => row.target_path),
    ...closure.target_owned_verifiers.map(row => row.path),
  ]) {
    targetFiles[relative] = existsSync(path.join(root, relative)) ? readFileSync(path.join(root, relative), 'utf8') : null;
  }
  return {
    root,
    closure,
    manifest: readJson(path.join(root, 'PORT-MANIFEST.json')),
    state: readJson(path.join(root, 'STATE.json')),
    map: readFileSync(path.join(root, 'MAP.md'), 'utf8'),
    routes: readJson(path.join(root, 'registry', 'routes.json')),
    targetFiles,
    deferredPresent: closure.deferred_sources
      .filter(row => existsSync(path.join(root, row.v1_path)))
      .map(row => row.v1_path),
    excludedPresent: closure.excluded_paths
      .filter(relative => existsSync(path.join(root, relative))),
  };
}

export function validateS4bTargetDocuments(documents) {
  const errors = [];
  const { closure, manifest, state, targetFiles } = documents;
  const admittedPaths = closure.admitted_files.map(row => row.target_path);
  const allowedImports = new Set([
    ...admittedPaths,
    ...closure.inherited_files.map(row => row.target_path),
  ]);
  const manifestPaths = manifest.files.map(row => row.target_path);
  let localImportCount = 0;
  let codeHashPins = 0;

  if (new Set(manifestPaths).size !== manifestPaths.length) errors.push('PORT-MANIFEST has duplicate target paths');
  for (const row of closure.admitted_files) {
    const source = targetFiles[row.target_path];
    if (source === null) {
      errors.push(`S4b target is missing: ${row.target_path}`);
      continue;
    }
    const rows = manifest.files.filter(item => item.target_path === row.target_path);
    if (rows.length !== 1) {
      errors.push(`PORT-MANIFEST S4b row count differs: ${row.target_path}`);
      continue;
    }
    const port = rows[0];
    const targetHash = sha256(Buffer.from(source, 'utf8'));
    if (port.v1_path !== row.v1_path || port.v1_sha256 !== row.v1_sha256 || port.class !== row.class) {
      errors.push(`PORT-MANIFEST S4b provenance differs: ${row.target_path}`);
    }
    if (port.target_sha256 !== targetHash) errors.push(`PORT-MANIFEST S4b target hash differs: ${row.target_path}`);
    if (row.class === 'byte' && targetHash !== row.v1_sha256) errors.push(`S4b byte target differs: ${row.target_path}`);
    if (row.class === 'adapted' && port.reason !== row.reason) errors.push(`PORT-MANIFEST S4b adaptation reason differs: ${row.target_path}`);

    if (row.target_path.endsWith('.mjs')) {
      const imports = localImports(row.target_path, source);
      localImportCount += imports.length;
      for (const target of imports) {
        if (!allowedImports.has(target)) errors.push(`S4b target import escapes closure: ${row.target_path} -> ${target}`);
      }
    }
    if (row.target_path.startsWith('lib/')) {
      codeHashPins += new Set(source.match(/\b[A-Z][A-Z0-9_]*_SHA256\b/g) || []).size;
    }
  }
  if (manifest.files.length < BASE_PORT_ROWS) errors.push('PORT-MANIFEST omits the S4b row set');
  if (localImportCount !== 59) errors.push('S4b target local import count differs');
  if (codeHashPins !== closure.counts.target_code_sha256_pins) errors.push('S4b target introduces code hash pins');

  for (const [targetPath, from, to] of closure.adaptation_contract.root_schema_paths) {
    const source = targetFiles[targetPath] || '';
    if (occurrences(source, from) !== 0 || occurrences(source, to) !== 1) {
      errors.push(`S4b root schema adaptation differs: ${targetPath}`);
    }
  }
  const scoutRunner = targetFiles['lib/repo-scout-runner.mjs'] || '';
  for (const schemaName of [
    'context-manifest.schema.json',
    'repo-scout-output.schema.json',
    'repo-scout-output-ref.schema.json',
    'repo-scout-task.schema.json',
  ]) if (!scoutRunner.includes(`../contracts/${schemaName}`)) errors.push(`S4b scout runner omits root schema ${schemaName}`);
  const scoutVerifier = targetFiles['lib/repo-scout-verifier.mjs'] || '';
  if (!scoutVerifier.includes("path.join(root, 'contracts', 'repo-scout-output.schema.json')")) {
    errors.push('S4b scout verifier does not use the root output schema');
  }

  const seal = targetFiles['lib/kp-seal.mjs'] || '';
  const authoring = targetFiles['lib/knowledge-authoring.mjs'] || '';
  for (const required of [
    "const ATOM_SCHEMA_REF = 'contracts/atom.schema.json';",
    "const ATOM_SCHEMA_KEYS = ['ref', 'sha256', 'version'];",
    'binding.version !== 1',
    'binding.ref !== ATOM_SCHEMA_REF',
    'sha256(schemaBytes) !== binding.sha256',
    'stat.isSymbolicLink()',
    'canonical({ schema_binding: schemaBinding, entries })',
    'schema_binding: schemaBinding',
  ]) if (!seal.includes(required)) errors.push(`S4b D6 seal omits ${required}`);
  if (!authoring.includes("import { loadPacketAtomSchema } from './kp-seal.mjs';")
      || !authoring.includes('const { schema } = await loadPacketAtomSchema(packetRoot, packet);')
      || authoring.includes("path.join(packetRoot, 'contracts', 'atom.schema.json')")) {
    errors.push('S4b knowledge authoring does not share the D6 root schema binding');
  }

  const completeCost = targetFiles['lib/complete-cost.mjs'] || '';
  const completeCostTest = targetFiles['test/complete-cost-vector.test.mjs'] || '';
  const costBinding = closure.adaptation_contract.complete_cost_source;
  for (const required of [
    `const LEGACY_HUMAN_RATE_SOURCE_REF = '${costBinding.legacy_source_ref}';`,
    `const BOUNDED_HUMAN_RATE_SOURCE_REF = '${costBinding.target_source_ref}';`,
    "policy.source_record_ref !== LEGACY_HUMAN_RATE_SOURCE_REF",
    "resolveBounded(BOUNDED_HUMAN_RATE_SOURCE_REF, 'complete-cost source fixture')",
    '../contracts/complete-cost-vector.schema.json',
  ]) if (!completeCost.includes(required)) errors.push(`S4b complete-cost adaptation omits ${required}`);
  if (!completeCostTest.includes("path.join(root, 'registry', 'complete-cost-policy-014.json')")
      || !completeCostTest.includes("path.join(root, 'fixtures', 's4b-complete-cost', 'phase2-human-rate-sources.json')")) {
    errors.push('S4b complete-cost donor test does not use bounded target inputs');
  }
  const fixture = targetFiles[costBinding.target_source_ref];
  if (fixture === null || sha256(Buffer.from(fixture, 'utf8')) !== costBinding.sha256) {
    errors.push('S4b complete-cost source fixture differs');
  }

  const normalized = targetFiles['lib/normalized-provider-cost.mjs'] || '';
  for (const required of [
    "new URL('../registry/routes.json', import.meta.url)",
    "NORMALIZED_PROVIDER_COST_POLICY_REF = 'registry/routes.json'",
    'NORMALIZED_PROVIDER_COST_POLICY_HASH = sha256(canonical(canonicalRoutes))',
    'policy?.routes',
  ]) if (!normalized.includes(required)) errors.push(`S4b normalized cost adaptation omits ${required}`);
  if (normalized.includes('NORMALIZED_PROVIDER_COST_SOURCE_')
      || normalized.includes('omp-16.4.6-normalized-tariff-source.json')
      || normalized.includes('policy?.model_rates')) {
    errors.push('S4b normalized cost retains excluded tariff authority');
  }
  if (documents.routes.kind !== 'phoenix-routes-v1' || documents.routes.routes?.length !== 3) {
    errors.push('S4b normalized cost registry identity differs');
  }

  const witnesses = targetFiles['lib/semantic-witnesses.mjs'] || '';
  if (witnesses.includes("from './phase2-gate.mjs'")
      || witnesses.includes('export function classifyPhase2RecordsV1')
      || !witnesses.includes('function classifyPhase2RecordsV1')) {
    errors.push('S4b semantic witness classifier boundary differs');
  }
  for (const required of ['REAL_EXECUTION_KINDS', 'hasVerifiedOutcome', 'isProviderCompletePair', 'classifyDelegationLoss']) {
    if (!witnesses.includes(required)) errors.push(`S4b semantic witness extraction omits ${required}`);
  }

  for (const contract of closure.target_owned_verifiers) {
    const source = targetFiles[contract.path] || '';
    const cases = (source.match(/\btest\s*\(/g) || []).length;
    if (cases !== contract.cases) errors.push(`S4b target-owned test count differs: ${contract.path}`);
  }
  const expectedDeferred = hasS5KnowledgeTarget(state) ? ['test/knowledge-authoring.test.mjs'] : [];
  if (JSON.stringify(documents.deferredPresent) !== JSON.stringify(expectedDeferred)) {
    errors.push(`S4b deferred-source successor differs: ${documents.deferredPresent.join(', ')}`);
  }
  if (documents.excludedPresent.length !== 0) errors.push(`S4b excluded targets materialized: ${documents.excludedPresent.join(', ')}`);

  const mapped = mapPaths(documents.map);
  for (const relative of [
    ...admittedPaths,
    ...closure.target_owned_verifiers.map(row => row.path),
    'scripts/verify-s4b-target.mjs',
    'test/s4b-target.test.mjs',
  ]) if (!mapped.includes(relative)) errors.push(`MAP omits S4b target surface: ${relative}`);

  const s4 = state.verification?.s4;
  const s4bCurrent = state.current_slice === 'S4'
    && state.active_packet === 'packets/kp-004-governance-cost-knowledge'
    && s4?.active_sub_slice === 'S4b';
  const s4bClosed = s4?.completed_sub_slices?.includes('S4b') && s4?.s4b?.closure?.status === 'pass';
  if (!s4bCurrent && !s4bClosed) errors.push('STATE does not retain the S4b target');
  const wholeS4Closed = state.admitted_slices?.includes('S4') && s4?.status === 'pass'
    && s4?.completed_sub_slices?.includes('S4d') && s4?.s4d?.whole_s4_admitted === true;
  if (s4?.s4b?.whole_s4_admitted !== false
      || (state.admitted_slices?.includes('S4') && !wholeS4Closed)) {
    errors.push('STATE has an invalid whole-S4 successor after S4b');
  }
  const requests = closure.request_boundary;
  for (const key of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests', 'experiment_requests', 'live_omp_requests']) {
    if (requests[key] !== 0) errors.push(`S4b request boundary differs: ${key}`);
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
      fixture_files: 1,
      port_rows: BASE_PORT_ROWS,
      local_imports: localImportCount,
      deferred_targets: hasS5KnowledgeTarget(state) ? 0 : documents.deferredPresent.length,
      excluded_targets: documents.excludedPresent.length,
      code_hash_pins: codeHashPins,
      semantic_witnesses: closure.adaptation_contract.semantic_witness_classifier.differential_witnesses,
      routes: documents.routes.routes?.length || 0,
    },
  };
}

export async function verifyS4bTarget(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const documents = loadS4bTargetDocuments(root);
  const result = validateS4bTargetDocuments(documents);
  const errors = [...result.errors];

  try {
    const moduleUrl = `${pathToFileURL(path.join(root, 'lib', 'normalized-provider-cost.mjs')).href}?verify-s4b=${Date.now()}`;
    const normalized = await import(moduleUrl);
    const expectedHash = sha256(Buffer.from(canonicalJson(documents.routes), 'utf8'));
    if (normalized.NORMALIZED_PROVIDER_COST_POLICY_REF !== 'registry/routes.json'
        || normalized.NORMALIZED_PROVIDER_COST_POLICY_HASH !== expectedHash
        || normalized.validateNormalizedProviderCostPolicy(documents.routes).length !== 0) {
      errors.push('S4b normalized cost runtime binding differs');
    }
  } catch (error) {
    errors.push(`S4b normalized cost load failed: ${error.message}`);
  }

  try {
    const moduleUrl = `${pathToFileURL(path.join(root, 'lib', 'complete-cost.mjs')).href}?verify-s4b=${Date.now()}`;
    const { loadCompleteCostPolicy } = await import(moduleUrl);
    await loadCompleteCostPolicy('registry/complete-cost-policy-014.json', { root });
  } catch (error) {
    errors.push(`S4b complete-cost policy load failed: ${error.message}`);
  }

  if (sourceBound) {
    const archive = readJson(path.join(root, 'archive.json'));
    const sourceRoot = archive.local_path;
    try {
      const head = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      const status = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
      if (head !== archive.archive_commit) errors.push('S4b source HEAD differs');
      if (status !== '') errors.push('S4b source worktree is not clean');
    } catch (error) {
      errors.push(`S4b source Git check failed: ${error.message}`);
    }

    for (const row of documents.closure.admitted_files) {
      const sourceFile = path.join(sourceRoot, row.v1_path);
      const bytes = readFileSync(sourceFile);
      if (sha256(bytes) !== row.v1_sha256 || bytes.length !== row.v1_bytes) {
        errors.push(`S4b source provenance differs: ${row.v1_path}`);
        continue;
      }
      if (row.class === 'byte') {
        if (bytes.toString('utf8') !== documents.targetFiles[row.target_path]) {
          errors.push(`S4b source-bound byte target differs: ${row.target_path}`);
        }
        continue;
      }
      let expected = null;
      try { expected = transformSimpleAdaptation(row, bytes.toString('utf8'), documents.closure); }
      catch (error) { errors.push(`S4b adaptation replay failed: ${error.message}`); }
      if (expected !== null && expected !== documents.targetFiles[row.target_path]) {
        errors.push(`S4b source-bound adapted target differs: ${row.target_path}`);
      }
    }

    try {
      const sourceWitnesses = readFileSync(path.join(sourceRoot, 'lib', 'semantic-witnesses.mjs'), 'utf8');
      const sourceGate = readFileSync(path.join(sourceRoot, 'lib', 'phase2-gate.mjs'), 'utf8');
      const expected = transformSemanticWitnesses(
        sourceWitnesses,
        sourceGate,
        documents.closure.adaptation_contract.semantic_witness_classifier.source_line_spans,
      );
      if (expected !== documents.targetFiles['lib/semantic-witnesses.mjs']) {
        errors.push('S4b source-bound semantic witness extraction differs');
      }
    } catch (error) {
      errors.push(`S4b semantic witness replay failed: ${error.message}`);
    }
  }

  return { errors: [...new Set(errors)], counts: { ...result.counts, source_bound: sourceBound } };
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = await verifyS4bTarget(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
