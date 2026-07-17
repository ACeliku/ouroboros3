import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-003-core-execution-harness/source-closure.json';
const S4D_SUCCESSOR_REASONS = Object.freeze({
  'lib/contract-registry.mjs': 'Retain the S4a root relocations and accept only canonical contracts/ output-schema references.',
  'lib/relational-foundation.mjs': 'Retain the S4a DDL repair, skip non-atomized build packets, and emit canonical packets/ projection references.',
});

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameStrings(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function mapPaths(markdown) {
  return markdown.split(/\r?\n/)
    .map(line => line.match(/^\| `([^`]+)` \|/)?.[1])
    .filter(Boolean);
}

function occurrences(source, value) {
  return source.split(value).length - 1;
}

function exactReplace(source, from, to, label) {
  if (occurrences(source, from) !== 1) throw new Error(`${label} source occurrence count differs`);
  return source.replace(from, to);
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

function transformContractRegistry(source) {
  let target = source;
  target = exactReplace(
    target,
    "const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');\n",
    "const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');\nconst legacyOutputSchemaPrefix = 'knowledge-packets/kp-002-delegation-economics/contracts/';\n",
    'contract registry prefix',
  );
  target = exactReplace(
    target,
    "path.join(root, 'knowledge-packets', 'kp-002-delegation-economics', 'contracts', 'contract-registry.schema.json')",
    "path.join(root, 'contracts', 'contract-registry.schema.json')",
    'contract registry schema',
  );
  target = exactReplace(
    target,
    "));\n\nfunction materializeTemplate(definition) {",
    "));\n\nfunction localOutputSchemaPath(reference) {\n  if (!reference.startsWith(legacyOutputSchemaPrefix)) throw new Error(`unsupported output schema reference ${reference}`);\n  const filename = reference.slice(legacyOutputSchemaPrefix.length);\n  if (!filename || filename.includes('/') || filename.includes('\\\\')) throw new Error(`invalid output schema reference ${reference}`);\n  return path.join(root, 'contracts', filename);\n}\n\nfunction materializeTemplate(definition) {",
    'contract registry resolver',
  );
  target = exactReplace(
    target,
    'output_schema_path: path.join(root, definition.verifier.output_schema_ref)',
    'output_schema_path: localOutputSchemaPath(definition.verifier.output_schema_ref)',
    'contract registry output path',
  );
  return exactReplace(
    target,
    "path.join(root, 'config', 'contract-registry.json')",
    "path.join(root, 'registry', 'contract-registry.json')",
    'contract registry default path',
  );
}

function transformRelationalFoundation(source) {
  let target = exactReplace(
    source,
    "db.prepare('INSERT INTO atom VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(atom.atom_id, 1, atom.logical_key, atom.type, atom.kp_id, atom.summary, atom.body, atom.status, atom.effective_status, atom.confidence, atom.source_commit, atom.content_hash, JSON.stringify(atom.provenance), JSON.stringify(atom.details), JSON.stringify({ effective_status: atom.effective_status }), atom.provenance.recorded_at);",
    "db.prepare('INSERT INTO atom VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(atom.atom_id, 1, atom.logical_key, atom.type, atom.kp_id, atom.summary, atom.body, atom.status, atom.confidence, atom.source_commit, atom.content_hash, JSON.stringify(atom.provenance), JSON.stringify(atom.details), JSON.stringify({ effective_status: atom.effective_status }), atom.provenance.recorded_at);",
    'relational fixture insert',
  );
  target = exactReplace(
    target,
    "atoms: db.prepare('SELECT atom_id, content_hash, effective_status FROM atom ORDER BY atom_id').all(),",
    "atoms: db.prepare('SELECT atom.atom_id, atom.content_hash, status.effective_status FROM atom JOIN atom_effective_status status USING (atom_id) ORDER BY atom.atom_id').all(),",
    'relational fixture dump',
  );
  return target;
}

function applyS4dSuccessor(row, source) {
  let target = source;
  if (row.target_path === 'lib/contract-registry.mjs') {
    target = exactReplace(
      target,
      "const legacyOutputSchemaPrefix = 'knowledge-packets/kp-002-delegation-economics/contracts/';",
      "const outputSchemaPrefix = 'contracts/';",
      'S4d contract registry prefix',
    );
    if (occurrences(target, 'legacyOutputSchemaPrefix') !== 2) {
      throw new Error('S4d contract registry prefix usage count differs');
    }
    return target.split('legacyOutputSchemaPrefix').join('outputSchemaPrefix');
  }
  if (row.target_path === 'lib/relational-foundation.mjs') {
    target = exactReplace(
      target,
      "    const packetRoot = path.join(knowledgeRoot, entry.name);\n    const packet = await readJson(path.join(packetRoot, 'packet.json'));",
      "    const packetRoot = path.join(knowledgeRoot, entry.name);\n    const packetFiles = new Set(await readdir(packetRoot));\n    const hasManifest = packetFiles.has('manifest.json');\n    const hasRegistry = packetFiles.has('artifacts.json');\n    if (!hasManifest && !hasRegistry) continue;\n    if (!hasManifest || !hasRegistry) throw new Error(`partial atomic packet metadata: ${entry.name}`);\n    const packet = await readJson(path.join(packetRoot, 'packet.json'));",
      'S4d optional atom packet boundary',
    );
    return exactReplace(
      target,
      '`knowledge-packets/${packet.kp_id}`',
      '`packets/${packet.kp_id}`',
      'S4d packet projection URI',
    );
  }
  return target;
}

function expectedAdaptedSource(row, source, closure, state) {
  const schema = closure.adaptation_contract.schema_urls.find(item => item.target_path === row.target_path);
  let target;
  if (schema) target = exactReplace(source, schema.from, schema.to, row.target_path);
  else if (row.target_path === 'lib/contract-registry.mjs') target = transformContractRegistry(source);
  else if (row.target_path === 'lib/relational-foundation.mjs') target = transformRelationalFoundation(source);
  else throw new Error(`no S4a adaptation transform for ${row.target_path}`);
  return hasS4dSuccessor(state) && S4D_SUCCESSOR_REASONS[row.target_path]
    ? applyS4dSuccessor(row, target)
    : target;
}

export function loadS4aTargetDocuments(root = DEFAULT_ROOT) {
  const closure = readJson(path.join(root, CLOSURE_PATH));
  const targetFiles = {};
  for (const row of closure.admitted_files) {
    const file = path.join(root, row.target_path);
    targetFiles[row.target_path] = existsSync(file) ? readFileSync(file, 'utf8') : null;
  }
  const targetOwnedPath = closure.target_owned_verifier.path;
  targetFiles[targetOwnedPath] = existsSync(path.join(root, targetOwnedPath))
    ? readFileSync(path.join(root, targetOwnedPath), 'utf8')
    : null;
  return {
    root,
    closure,
    manifest: readJson(path.join(root, 'PORT-MANIFEST.json')),
    state: readJson(path.join(root, 'STATE.json')),
    map: readFileSync(path.join(root, 'MAP.md'), 'utf8'),
    registry: readJson(path.join(root, 'registry', 'contract-registry.json')),
    targetFiles,
    deferredPresent: closure.deferred_tests.filter(row => existsSync(path.join(root, row.v1_path))).map(row => row.v1_path),
    knowledgeRootPresent: existsSync(path.join(root, 'knowledge-packets')),
  };
}

export function validateS4aTargetDocuments(documents) {
  const errors = [];
  const { closure, manifest, state, targetFiles } = documents;
  const admittedPaths = closure.admitted_files.map(row => row.target_path);
  const allowedImports = new Set([
    ...admittedPaths,
    ...closure.inherited_foundations.map(row => row.target_path),
  ]);
  let localImportCount = 0;
  let codeHashPins = 0;
  const s4dSuccessor = hasS4dSuccessor(state);

  const manifestPaths = manifest.files.map(row => row.target_path);
  if (new Set(manifestPaths).size !== manifestPaths.length) errors.push('PORT-MANIFEST has duplicate target paths');
  for (const row of closure.admitted_files) {
    const source = targetFiles[row.target_path];
    if (source === null) {
      errors.push(`S4a target is missing: ${row.target_path}`);
      continue;
    }
    const rows = manifest.files.filter(item => item.target_path === row.target_path);
    if (rows.length !== 1) {
      errors.push(`PORT-MANIFEST S4a row count differs: ${row.target_path}`);
      continue;
    }
    const port = rows[0];
    const targetHash = sha256(Buffer.from(source, 'utf8'));
    if (port.v1_path !== row.v1_path || port.v1_sha256 !== row.v1_sha256 || port.class !== row.class) {
      errors.push(`PORT-MANIFEST S4a provenance differs: ${row.target_path}`);
    }
    if (port.target_sha256 !== targetHash) errors.push(`PORT-MANIFEST S4a target hash differs: ${row.target_path}`);
    if (row.class === 'byte' && targetHash !== row.v1_sha256) errors.push(`S4a byte target differs: ${row.target_path}`);
    const successorReason = s4dSuccessor ? S4D_SUCCESSOR_REASONS[row.target_path] : null;
    if (row.class === 'adapted' && port.reason !== (successorReason || row.reason)) {
      errors.push(`PORT-MANIFEST S4a adaptation reason differs: ${row.target_path}`);
    }

    if (row.target_path.endsWith('.mjs')) {
      const imports = localImports(row.target_path, source);
      localImportCount += imports.length;
      for (const target of imports) if (!allowedImports.has(target)) errors.push(`S4a target import escapes closure: ${row.target_path} -> ${target}`);
    }
    if (row.target_path.startsWith('lib/')) codeHashPins += (source.match(/\b[A-Z][A-Z0-9_]*_SHA256\b/g) || []).length;
  }
  if (manifest.files.length < 98) errors.push('PORT-MANIFEST omits the closed S4a row set');
  if (codeHashPins !== 0) errors.push('S4a target introduces code hash pins');

  for (const adaptation of closure.adaptation_contract.schema_urls) {
    const source = targetFiles[adaptation.target_path] || '';
    if (occurrences(source, adaptation.from) !== 0 || occurrences(source, adaptation.to) !== 1) {
      errors.push(`S4a schema URL adaptation differs: ${adaptation.target_path}`);
    }
  }
  const contractRegistry = targetFiles['lib/contract-registry.mjs'] || '';
  for (const required of [
    "path.join(root, 'contracts', 'contract-registry.schema.json')",
    "path.join(root, 'registry', 'contract-registry.json')",
    "filename.includes('/') || filename.includes('\\\\')",
    'output_schema_path: localOutputSchemaPath(definition.verifier.output_schema_ref)',
  ]) if (!contractRegistry.includes(required)) errors.push(`S4a contract registry target omits ${required}`);
  const expectedPrefix = s4dSuccessor
    ? ["const outputSchemaPrefix = 'contracts/';", 'if (!reference.startsWith(outputSchemaPrefix))']
    : [
      "const legacyOutputSchemaPrefix = 'knowledge-packets/kp-002-delegation-economics/contracts/';",
      'if (!reference.startsWith(legacyOutputSchemaPrefix))',
    ];
  for (const required of expectedPrefix) {
    if (!contractRegistry.includes(required)) errors.push(`S4a contract registry target omits ${required}`);
  }

  const relational = targetFiles['lib/relational-foundation.mjs'] || '';
  if (relational.includes('atom.status, atom.effective_status, atom.confidence')) errors.push('S4a relational insert retains stored effective_status');
  if (!relational.includes("INSERT INTO atom VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      || !relational.includes('FROM atom JOIN atom_effective_status status USING (atom_id)')) {
    errors.push('S4a relational projection adaptation differs');
  }
  if (s4dSuccessor && (!relational.includes("packetFiles.has('manifest.json')")
      || !relational.includes("packetFiles.has('artifacts.json')")
      || !relational.includes('`packets/${packet.kp_id}`'))) {
    errors.push('S4a relational S4d successor differs');
  }

  const executionTest = targetFiles['test/execution-runtime.test.mjs'] || '';
  if (occurrences(executionTest, "command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs')") !== 12) {
    errors.push('S4a execution tests do not use exactly 12 local fake RPC launches');
  }
  const s5KnowledgeTarget = (state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['candidate-pass', 'pass'].includes(state.verification?.s5?.status))
    || hasS6Successor(state);
  const expectedDeferred = s5KnowledgeTarget ? closure.deferred_tests.map(row => row.v1_path) : [];
  if (!sameStrings(documents.deferredPresent, expectedDeferred)) {
    errors.push(`S4a deferred-test successor differs: ${documents.deferredPresent.join(', ')}`);
  }
  if (documents.knowledgeRootPresent) errors.push('S4a materialized the S5 knowledge root early');

  const targetOwned = targetFiles[closure.target_owned_verifier.path] || '';
  if (occurrences(targetOwned, "test('") !== 2
      || !targetOwned.includes("rebuildProjection(':memory:'")
      || !targetOwned.includes('queryPairedComparisons(dbPath)')) {
    errors.push('S4a target-owned projection verifier differs');
  }

  const mapped = mapPaths(documents.map);
  for (const relative of [
    ...admittedPaths,
    closure.target_owned_verifier.path,
    'scripts/verify-s4a-target.mjs',
    'test/s4a-target.test.mjs',
  ]) if (!mapped.includes(relative)) errors.push(`MAP omits S4a target surface: ${relative}`);

  const s4aCurrent = state.active_packet === 'packets/kp-003-core-execution-harness';
  const s4aClosed = state.verification?.s4?.completed_sub_slices?.includes('S4a')
    && state.verification?.s4?.closure?.status === 'pass';
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && state.verification?.s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  if ((state.current_slice !== 'S4' && !s5Successor && !hasS6Successor(state)) || (!s4aCurrent && !s4aClosed)) {
    errors.push('STATE does not retain closed S4a target');
  }
  if (closure.request_boundary.model_requests !== 0
      || closure.request_boundary.provider_requests !== 0
      || closure.request_boundary.worker_requests !== 0
      || closure.request_boundary.docker_requests !== 0
      || closure.request_boundary.experiment_requests !== 0) {
    errors.push('S4a request boundary is not zero');
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      source_targets: closure.admitted_files.length,
      byte_targets: closure.counts.byte_targets,
      adapted_targets: closure.counts.adapted_targets,
      donor_test_files: closure.counts.donor_test_files,
      donor_tests: closure.counts.donor_tests,
      target_owned_tests: closure.target_owned_verifier.cases.length,
      fixture_files: closure.counts.fixture_files,
      port_rows: 98,
      local_imports: localImportCount,
      fake_rpc_launches: 12,
      deferred_targets: s5KnowledgeTarget ? 0 : documents.deferredPresent.length,
      code_hash_pins: codeHashPins,
    },
  };
}

export async function verifyS4aTarget(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const documents = loadS4aTargetDocuments(root);
  const result = validateS4aTargetDocuments(documents);
  const errors = [...result.errors];

  try {
    const moduleUrl = `${pathToFileURL(path.join(root, 'lib', 'contract-registry.mjs')).href}?verify-s4a=${Date.now()}`;
    const { loadContractRegistry } = await import(moduleUrl);
    const loaded = await loadContractRegistry();
    if (loaded.templates.length !== documents.registry.templates.length) errors.push('S4a loaded contract template count differs');
    for (const [index, template] of loaded.templates.entries()) {
      if (JSON.stringify(template.definition) !== JSON.stringify(documents.registry.templates[index])) {
        errors.push(`S4a loaded contract definition differs: ${template.template_id}`);
      }
      const expectedRoot = path.join(root, 'contracts');
      if (path.dirname(template.output_schema_path) !== expectedRoot || !existsSync(template.output_schema_path)) {
        errors.push(`S4a loaded output schema path differs: ${template.template_id}`);
      }
    }
    result.counts.contract_templates = loaded.templates.length;
  } catch (error) {
    errors.push(`S4a contract registry load failed: ${error.message}`);
  }

  if (sourceBound) {
    const archive = readJson(path.join(root, 'archive.json'));
    for (const row of documents.closure.admitted_files) {
      const sourcePath = path.join(archive.local_path, row.v1_path);
      const source = readFileSync(sourcePath, 'utf8');
      let expected = source;
      try {
        if (row.class === 'adapted') {
          expected = expectedAdaptedSource(row, source, documents.closure, documents.state);
        }
      } catch (error) {
        errors.push(`S4a adaptation replay failed: ${error.message}`);
        continue;
      }
      if (expected !== documents.targetFiles[row.target_path]) errors.push(`S4a source-bound target differs: ${row.target_path}`);
    }
  }

  return { errors: [...new Set(errors)], counts: { ...result.counts, source_bound: sourceBound } };
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = await verifyS4aTarget(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
