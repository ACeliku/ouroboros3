import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-001-schema-layer/source-closure.json';
const KP002_CONTRACTS = 'knowledge-packets/kp-002-delegation-economics/contracts/';
const KP007_CONTRACTS = 'knowledge-packets/kp-007-delegation-instrumentation/contracts/';
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function unique(values) {
  return new Set(values).size === values.length;
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameStrings(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function git(sourceRoot, args, encoding = 'utf8') {
  return spawnSync('git', ['-C', sourceRoot, ...args], {
    encoding,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
}

function gitBlob(sourceRoot, commit, relative) {
  const result = git(sourceRoot, ['show', `${commit}:${relative}`], null);
  if (result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString('utf8') : String(result.stderr || '');
    throw new Error(`cannot read ${relative} from ${commit}: ${stderr.trim()}`);
  }
  return result.stdout;
}

function listTree(sourceRoot, commit, relative) {
  const result = git(sourceRoot, ['ls-tree', '-r', '--name-only', commit, '--', relative]);
  if (result.status !== 0) throw new Error(`cannot list ${relative}: ${result.stderr.trim()}`);
  return result.stdout.split(/\r?\n/).filter(Boolean).map(value => value.replaceAll('\\', '/'));
}

export function validateS2Closure(root = DEFAULT_ROOT) {
  const errors = [];
  const archivePath = path.join(root, 'archive.json');
  const closurePath = path.join(root, CLOSURE_PATH);
  if (!existsSync(archivePath)) return { errors: ['archive.json is missing'], counts: {} };
  if (!existsSync(closurePath)) return { errors: [`${CLOSURE_PATH} is missing`], counts: {} };

  const archive = readJson(archivePath);
  const closure = readJson(closurePath);
  const admitted = closure.admitted_files || [];
  const excluded = closure.excluded_files || [];
  const collapsed = closure.collapsed_copies || [];

  if (closure.kind !== 's2-source-closure') errors.push('source closure kind differs');
  if (closure.archive_commit !== archive.archive_commit) errors.push('source closure and archive commits differ');
  if (!unique(admitted.map(row => row.target_path))) errors.push('source closure has duplicate target paths');
  if (!unique(admitted.map(row => row.v1_path))) errors.push('source closure has duplicate admitted v1 paths');

  for (const row of admitted) {
    if (!row.target_path || !row.v1_path) errors.push('admitted source row lacks a path');
    if (!SHA256_PATTERN.test(row.v1_sha256 || '')) errors.push(`admitted source row has invalid SHA-256: ${row.v1_path || '<missing>'}`);
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`admitted source row has invalid class: ${row.v1_path || '<missing>'}`);
    if (row.class === 'adapted' && !row.reason) errors.push(`adapted source row lacks reason: ${row.v1_path || '<missing>'}`);
  }
  for (const row of excluded) {
    if (!row.v1_path || !SHA256_PATTERN.test(row.v1_sha256 || '') || !row.reason) {
      errors.push(`excluded source row is incomplete: ${row.v1_path || '<missing>'}`);
    }
  }

  const kp002Schemas = admitted.filter(row => row.v1_path.startsWith(KP002_CONTRACTS) && row.v1_path.endsWith('.schema.json'));
  const kp002Sql = admitted.filter(row => row.v1_path === `${KP002_CONTRACTS}sqlite-v1.sql`);
  const kp007Schemas = admitted.filter(row => row.v1_path.startsWith(KP007_CONTRACTS) && row.v1_path.endsWith('.schema.json'));
  const libraries = admitted.filter(row => row.target_path.startsWith('lib/'));
  const sourceSchemas = admitted.filter(row => row.target_path.endsWith('.schema.json'));
  const adapted = admitted.filter(row => row.class === 'adapted');

  const derivedCounts = {
    kp002_schemas: kp002Schemas.length,
    kp002_sql: kp002Sql.length,
    kp007_schemas: kp007Schemas.length,
    libraries: libraries.length,
    admitted_source_files: admitted.length,
    source_schemas: sourceSchemas.length,
    excluded_schemas: excluded.filter(row => row.v1_path.endsWith('.schema.json')).length,
  };
  for (const [name, count] of Object.entries(derivedCounts)) {
    if (closure.counts?.[name] !== count) errors.push(`source closure count differs: ${name}`);
  }
  if (closure.counts?.new_schemas !== 6) errors.push('source closure must plan exactly six new schemas');
  if (closure.counts?.target_schemas !== sourceSchemas.length + 6) errors.push('target schema count is inconsistent');
  if (!sameStrings(adapted.map(row => row.target_path), ['contracts/atom.schema.json', 'lib/json-schema.mjs'])) {
    errors.push('adapted source boundary differs');
  }

  const expectedExclusions = [
    `${KP002_CONTRACTS}product-comparison-cost-vector.schema.json`,
    `${KP007_CONTRACTS}atom.schema.json`,
  ];
  if (!sameStrings(excluded.map(row => row.v1_path), expectedExclusions)) errors.push('source schema exclusions differ');

  const atom = collapsed.find(row => row.target_path === 'contracts/atom.schema.json');
  const event = collapsed.find(row => row.target_path === 'contracts/event.schema.json');
  if (!atom || atom.charter_baseline_count !== 6 || atom.archive_count !== 7 || atom.v1_paths?.length !== 7 || atom.deviation_grade !== 'L1') {
    errors.push('atom collapse record differs');
  }
  if (!event || event.charter_baseline_count !== 3 || event.archive_count !== 3 || event.v1_paths?.length !== 3 || event.deviation_grade !== 'L0') {
    errors.push('event collapse record differs');
  }

  const absences = closure.source_test_absences || [];
  if (!sameStrings(absences, ['test/canonical.test.mjs', 'test/json-schema.test.mjs'])) errors.push('source direct-test absence set differs');
  const cases = closure.validator_disconfirmation?.cases || [];
  if (!sameStrings(cases.map(item => item.id), ['allOf', 'if-then', 'not', 'prefixItems', 'contains-minContains'])) {
    errors.push('validator disconfirmation case set differs');
  }
  if (cases.some(item => !Array.isArray(item.observed_errors) || item.observed_errors.length !== 0)) {
    errors.push('validator disconfirmation observations differ');
  }

  return { errors: [...new Set(errors)], counts: { ...derivedCounts, disconfirmation_cases: cases.length }, archive, closure };
}

export async function verifyS2SourceClosure(root = DEFAULT_ROOT) {
  const result = validateS2Closure(root);
  const errors = [...result.errors];
  if (errors.length > 0) return { ...result, errors };

  const { archive, closure } = result;
  const sourceRoot = archive.local_path;
  if (!sourceRoot || !existsSync(sourceRoot)) return { ...result, errors: ['bound local v1 archive is unavailable'] };

  const head = git(sourceRoot, ['rev-parse', 'HEAD']);
  if (head.status !== 0 || head.stdout.trim() !== closure.archive_commit) errors.push('v1 archive HEAD differs from the frozen commit');
  const status = git(sourceRoot, ['status', '--porcelain', '--untracked-files=all']);
  if (status.status !== 0 || status.stdout.trim() !== '') errors.push('v1 archive worktree is not clean');

  for (const row of [...closure.admitted_files, ...closure.excluded_files]) {
    try {
      if (sha256(gitBlob(sourceRoot, closure.archive_commit, row.v1_path)) !== row.v1_sha256) {
        errors.push(`v1 object hash differs: ${row.v1_path}`);
      }
    } catch (error) {
      errors.push(error.message);
    }
  }

  for (const collapse of closure.collapsed_copies) {
    for (const relative of collapse.v1_paths) {
      try {
        if (sha256(gitBlob(sourceRoot, closure.archive_commit, relative)) !== collapse.v1_sha256) {
          errors.push(`collapsed v1 object hash differs: ${relative}`);
        }
      } catch (error) {
        errors.push(error.message);
      }
    }
  }

  try {
    const admittedAndExcluded = [...closure.admitted_files, ...closure.excluded_files].map(row => row.v1_path);
    const expectedKp002 = admittedAndExcluded.filter(value => value.startsWith(KP002_CONTRACTS));
    const expectedKp007 = admittedAndExcluded.filter(value => value.startsWith(KP007_CONTRACTS));
    if (!sameStrings(listTree(sourceRoot, closure.archive_commit, KP002_CONTRACTS.slice(0, -1)), expectedKp002)) {
      errors.push('kp-002 contract directory closure differs');
    }
    if (!sameStrings(listTree(sourceRoot, closure.archive_commit, KP007_CONTRACTS.slice(0, -1)), expectedKp007)) {
      errors.push('kp-007 contract directory closure differs');
    }
  } catch (error) {
    errors.push(error.message);
  }

  for (const relative of closure.source_test_absences) {
    const probe = git(sourceRoot, ['cat-file', '-e', `${closure.archive_commit}:${relative}`]);
    if (probe.status === 0) errors.push(`source direct test unexpectedly exists: ${relative}`);
  }

  try {
    const sealBytes = gitBlob(sourceRoot, closure.archive_commit, closure.sealed_source.v1_path);
    if (sha256(sealBytes) !== closure.sealed_source.v1_sha256) errors.push('kp-007 seal file hash differs');
    const seal = JSON.parse(sealBytes.toString('utf8'));
    if (seal.root_hash !== closure.sealed_source.root_hash) errors.push('kp-007 seal root differs');
  } catch (error) {
    errors.push(error.message);
  }

  if (errors.length === 0) {
    const modulePath = path.join(sourceRoot, closure.validator_disconfirmation.source_module);
    const validator = await import(`${pathToFileURL(modulePath).href}?archive=${closure.archive_commit}`);
    for (const item of closure.validator_disconfirmation.cases) {
      const observed = validator.validateSchema(item.schema, item.invalid_instance);
      if (JSON.stringify(observed) !== JSON.stringify(item.observed_errors)) {
        errors.push(`source disconfirmation differs: ${item.id}`);
      }
    }
  }

  return { errors: [...new Set(errors)], counts: result.counts };
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const sourceBound = process.argv.includes('--source');
  const result = sourceBound ? await verifyS2SourceClosure(root) : validateS2Closure(root);
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result, archive: undefined, closure: undefined }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', source_bound: sourceBound, ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
