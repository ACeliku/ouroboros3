import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateSchema } from '../lib/json-schema.mjs';
import { parseMapPaths } from './verify-map.mjs';
import { verifySchemaSubsetRepository } from './verify-schema-subset.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
export const S2_NEW_SCHEMAS = Object.freeze([
  'archive-ref.schema.json',
  'experiment-record.schema.json',
  'frozen.schema.json',
  'measurement-lane.schema.json',
  'routes.schema.json',
  'state.schema.json',
]);

const EXPECTED_SQLITE_TABLES = Object.freeze([
  'artifact', 'atom', 'atom_artifact', 'atom_relation', 'context_item',
  'context_manifest', 'decision', 'decision_candidate', 'delegation',
  'evaluation', 'gate_event', 'knowledge_packet', 'model_request',
  'policy_version', 'resource_usage', 'run',
]);
const EXPECTED_SQLITE_VIEWS = Object.freeze(['atom_effective_status']);
const EXPECTED_SQLITE_INDEXES = Object.freeze([
  'artifact_integrity_idx', 'atom_logical_key_idx', 'atom_relation_target_idx',
  'context_item_atom_idx', 'evaluation_run_idx', 'gate_event_run_offset_idx',
  'model_request_run_idx', 'resource_usage_run_idx',
]);
const STRING_CANDIDATES = Object.freeze([
  'x', 'value', 'test-id', 'task-id', 'E1-064', 'Q0', 'S0',
  'packets/kp-000-test', 'CLAIM-000-001', 'kp-000-test', 'ART-000-001',
  'FREEZE-001', 'LANE-TEST', 'F001', `E-${'0'.repeat(16)}`, 'W-TEST',
  'C001', 'C001-P01', 'D1_', '2026-07-16',
  '2026-07-16T00:00:00.000Z', 'https://example.test/repository',
  '0'.repeat(40), '0'.repeat(64), `sha256:${'0'.repeat(64)}`,
  `image@sha256:${'0'.repeat(64)}`, '127.0.0.1',
  'egress-proxy:172.30.250.2', '/app',
]);

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function sameStrings(left, right) {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

function resolveRef(root, ref) {
  return ref.slice(2).split('/').reduce((value, encoded) => {
    const key = encoded.replaceAll('~1', '/').replaceAll('~0', '~');
    return value[key];
  }, root);
}

function without(schema, keys) {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !keys.includes(key)));
}

function pad(value, minimum) {
  return value.length >= minimum ? value : `${value}${'x'.repeat(minimum - value.length)}`;
}

function stringWitness(schema, variant = 0) {
  if (schema.format === 'date-time') return '2026-07-16T00:00:00.000Z';
  const minimum = schema.minLength ?? 0;
  const maximum = schema.maxLength ?? Infinity;
  const offset = variant % STRING_CANDIDATES.length;
  const candidates = [...STRING_CANDIDATES.slice(offset), ...STRING_CANDIDATES.slice(0, offset)];
  for (const raw of candidates) {
    const value = pad(raw, minimum);
    if (value.length <= maximum
      && (!schema.pattern || new RegExp(schema.pattern).test(value))
      && (!schema.not || validateSchema(schema.not, value).length > 0)) return value;
  }
  for (let length = Math.max(1, minimum); length <= Math.min(maximum, 256); length += 1) {
    const value = 'a'.repeat(length);
    if ((!schema.pattern || new RegExp(schema.pattern).test(value))
      && (!schema.not || validateSchema(schema.not, value).length > 0)) return value;
  }
  throw new Error(`no string witness for ${JSON.stringify(schema)}`);
}

function constrainWitness(value, schema, root, variant = 0, forceProperties = false) {
  if (schema.$ref) {
    value = constrainWitness(value, resolveRef(root, schema.$ref), root, variant, forceProperties);
    schema = without(schema, ['$ref']);
  }
  if (Object.hasOwn(schema, 'const')) return structuredClone(schema.const);
  if (schema.enum) {
    return schema.enum.some(item => JSON.stringify(item) === JSON.stringify(value))
      ? value
      : structuredClone(schema.enum[variant % schema.enum.length]);
  }
  if (schema.oneOf) return createSchemaWitness(schema, root, variant, forceProperties);

  const expectedTypes = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (expectedTypes.length > 0
    && !expectedTypes.some(type => validateSchema({ type }, value).length === 0)) {
    return createSchemaWitness(schema, root, variant, forceProperties);
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const result = { ...value };
    const required = new Set(schema.required ?? []);
    for (const key of required) {
      if (!Object.hasOwn(schema.properties ?? {}, key) && !(key in result)) result[key] = null;
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (key in result || required.has(key) || forceProperties) {
        result[key] = key in result
          ? constrainWitness(result[key], child, root, variant)
          : createSchemaWitness(child, root, variant);
      }
    }
    for (const branch of schema.allOf ?? []) {
      Object.assign(result, constrainWitness(result, branch, root, variant, true));
    }
    if (schema.if) {
      const selected = validateSchema(schema.if, result).length === 0 ? schema.then : schema.else;
      if (selected) Object.assign(result, constrainWitness(result, selected, root, variant, true));
    }
    return result;
  }

  if (typeof value === 'string' && validateSchema(schema, value).length > 0) return stringWitness(schema, variant);
  return value;
}

export function createSchemaWitness(schema, root = schema, variant = 0, forceProperties = false) {
  if (schema.$ref) {
    const referenced = createSchemaWitness(resolveRef(root, schema.$ref), root, variant, forceProperties);
    const siblings = without(schema, ['$ref']);
    return Object.keys(siblings).length > 0
      ? constrainWitness(referenced, siblings, root, variant, forceProperties)
      : referenced;
  }
  if (Object.hasOwn(schema, 'const')) return structuredClone(schema.const);
  if (schema.enum) return structuredClone(schema.enum[variant % schema.enum.length]);
  if (schema.oneOf) {
    const siblings = without(schema, ['oneOf']);
    for (let offset = 0; offset < schema.oneOf.length; offset += 1) {
      const branch = schema.oneOf[(variant + offset) % schema.oneOf.length];
      try {
        let value = createSchemaWitness(branch, root, variant + offset, forceProperties);
        if (Object.keys(siblings).length > 0) {
          value = constrainWitness(value, siblings, root, variant + offset, forceProperties);
        }
        if (validateSchema(schema, value).length === 0) return value;
      } catch {}
    }
    throw new Error('no oneOf witness');
  }

  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (types.length > 1) {
    for (let offset = 0; offset < types.length; offset += 1) {
      const candidate = createSchemaWitness(
        { ...schema, type: types[(variant + offset) % types.length] },
        root,
        variant + offset,
        forceProperties,
      );
      if (validateSchema(schema, candidate).length === 0) return candidate;
    }
  }

  const type = types[0]
    ?? (schema.properties || schema.required
      ? 'object'
      : schema.items || schema.prefixItems || schema.contains
        ? 'array'
        : schema.minimum !== undefined || schema.maximum !== undefined
          ? 'number'
          : 'object');
  let value;
  if (type === 'null') value = null;
  else if (type === 'boolean') value = variant % 2 === 0;
  else if (type === 'integer' || type === 'number') value = Math.max(schema.minimum ?? 0, 0);
  else if (type === 'string') value = stringWitness(schema, variant);
  else if (type === 'array') {
    value = [];
    for (const [index, child] of (schema.prefixItems ?? []).entries()) {
      value.push(createSchemaWitness(child, root, variant + index));
    }
    for (let index = 0; index < (schema.contains ? (schema.minContains ?? 1) : 0); index += 1) {
      value.push(createSchemaWitness(schema.contains, root, variant + value.length));
    }
    const minimum = Math.max(schema.minItems ?? 0, value.length);
    while (value.length < minimum) {
      value.push(createSchemaWitness(schema.items ?? {}, root, variant + value.length));
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) throw new Error('array witness exceeds maxItems');
  } else {
    value = {};
    const required = new Set(schema.required ?? []);
    for (const key of required) {
      if (!Object.hasOwn(schema.properties ?? {}, key)) value[key] = null;
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (required.has(key) || forceProperties) value[key] = createSchemaWitness(child, root, variant);
    }
  }
  return constrainWitness(value, schema, root, variant, forceProperties);
}

function verifyAtomAdaptation(bytes, sourceSha256) {
  const adapted = '              "selected_for", "invalidated_by", "measured_under",\n'
    + '              "binds_evidence"\n';
  const inherited = '              "selected_for", "invalidated_by"\n';
  const text = bytes.toString('utf8');
  if (text.split(adapted).length !== 2) return ['adapted atom delta is not exact'];
  const reconstructed = text.replace(adapted, inherited);
  return sha256(reconstructed) === sourceSha256 ? [] : ['adapted atom does not reconstruct the frozen source bytes'];
}

function structuralSqliteCheck(sql) {
  const tables = [...sql.matchAll(/CREATE TABLE\s+([a-z_]+)/g)].map(match => match[1]).sort();
  const views = [...sql.matchAll(/CREATE VIEW\s+([a-z_]+)/g)].map(match => match[1]).sort();
  const indexes = [...sql.matchAll(/CREATE INDEX\s+([a-z_]+)/g)].map(match => match[1]).sort();
  const errors = [];
  if (!sameStrings(tables, EXPECTED_SQLITE_TABLES)) errors.push('SQLite fallback table closure differs');
  if (!sameStrings(views, EXPECTED_SQLITE_VIEWS)) errors.push('SQLite fallback view closure differs');
  if (!sameStrings(indexes, EXPECTED_SQLITE_INDEXES)) errors.push('SQLite fallback index closure differs');
  if (!/^PRAGMA foreign_keys = ON;/m.test(sql)) errors.push('SQLite fallback lacks foreign-key activation');
  if (!sql.trimEnd().endsWith(';')) errors.push('SQLite fallback lacks a terminating semicolon');
  return { errors, mode: 'structural-fallback', tables: tables.length, views: views.length, indexes: indexes.length };
}

async function verifySqlite(sql) {
  let sqlite;
  try { sqlite = await import('node:sqlite'); }
  catch (error) {
    if (error.code === 'ERR_UNKNOWN_BUILTIN_MODULE') return structuralSqliteCheck(sql);
    throw error;
  }
  const database = new sqlite.DatabaseSync(':memory:');
  try {
    database.exec(sql);
    const names = type => database.prepare(
      `SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL ORDER BY name`,
    ).all(type).map(row => row.name);
    const tables = names('table');
    const views = names('view');
    const indexes = names('index');
    const errors = [];
    if (!sameStrings(tables, EXPECTED_SQLITE_TABLES)) errors.push('SQLite table closure differs');
    if (!sameStrings(views, EXPECTED_SQLITE_VIEWS)) errors.push('SQLite view closure differs');
    if (!sameStrings(indexes, EXPECTED_SQLITE_INDEXES)) errors.push('SQLite index closure differs');
    return { errors, mode: 'node:sqlite', tables: tables.length, views: views.length, indexes: indexes.length };
  } finally {
    database.close();
  }
}

export async function verifyS2Target(root = DEFAULT_ROOT) {
  const errors = [];
  const closure = readJson(path.join(root, 'packets', 'kp-001-schema-layer', 'source-closure.json'));
  const manifest = readJson(path.join(root, 'PORT-MANIFEST.json'));
  const mapPaths = parseMapPaths(readFileSync(path.join(root, 'MAP.md'), 'utf8'));
  const schemaFiles = readdirSync(path.join(root, 'contracts')).filter(name => name.endsWith('.schema.json')).sort();
  const sourceSchemas = closure.admitted_files
    .map(row => row.target_path)
    .filter(target => target.endsWith('.schema.json'))
    .map(target => path.basename(target));
  const expectedSchemas = [...sourceSchemas, ...S2_NEW_SCHEMAS];
  if (!sameStrings(schemaFiles, expectedSchemas)) errors.push('root schema target closure differs');
  if (schemaFiles.length !== closure.counts.target_schemas) errors.push('root schema target count differs');

  const manifestRows = new Map();
  for (const row of manifest.files ?? []) {
    if (manifestRows.has(row.target_path)) errors.push(`PORT-MANIFEST duplicates ${row.target_path}`);
    manifestRows.set(row.target_path, row);
  }
  if (manifest.source?.commit !== closure.archive_commit) errors.push('PORT-MANIFEST source commit differs');

  for (const source of closure.admitted_files) {
    const target = path.join(root, source.target_path);
    if (!existsSync(target)) { errors.push(`S2 target is missing: ${source.target_path}`); continue; }
    const bytes = readFileSync(target);
    const actual = sha256(bytes);
    if (source.class === 'byte' && actual !== source.v1_sha256) errors.push(`byte target differs: ${source.target_path}`);
    if (source.target_path === 'contracts/atom.schema.json') errors.push(...verifyAtomAdaptation(bytes, source.v1_sha256));
    if (source.target_path === 'lib/json-schema.mjs' && actual === source.v1_sha256) errors.push('validator repair is absent');

    const row = manifestRows.get(source.target_path);
    if (!row) errors.push(`PORT-MANIFEST omits ${source.target_path}`);
    else {
      if (row.v1_path !== source.v1_path || row.v1_sha256 !== source.v1_sha256 || row.class !== source.class) {
        errors.push(`PORT-MANIFEST source binding differs: ${source.target_path}`);
      }
      if (row.target_sha256 !== actual) errors.push(`PORT-MANIFEST target hash differs: ${source.target_path}`);
      if (source.class === 'adapted' && row.reason !== source.reason) errors.push(`PORT-MANIFEST adaptation reason differs: ${source.target_path}`);
    }
    if (!mapPaths.includes(source.target_path)) errors.push(`MAP omits S2 target: ${source.target_path}`);
  }

  for (const file of S2_NEW_SCHEMAS) {
    const relative = `contracts/${file}`;
    if (!mapPaths.includes(relative)) errors.push(`MAP omits new schema: ${relative}`);
  }
  for (const relative of [
    'scripts/verify-schema-subset.mjs',
    'scripts/verify-s2-target.mjs',
    'test/schema-layer.test.mjs',
  ]) {
    if (!mapPaths.includes(relative)) errors.push(`MAP omits S2 verifier surface: ${relative}`);
  }

  const subset = verifySchemaSubsetRepository(root);
  errors.push(...subset.errors);
  let witnessCount = 0;
  for (const file of schemaFiles) {
    const schema = readJson(path.join(root, 'contracts', file));
    try {
      const witness = createSchemaWitness(schema);
      const witnessErrors = validateSchema(schema, witness);
      if (witnessErrors.length > 0) errors.push(`${file}: generated witness failed: ${witnessErrors.join('; ')}`);
      else witnessCount += 1;
    } catch (error) {
      errors.push(`${file}: cannot generate witness: ${error.message}`);
    }
  }

  for (const [schemaFile, instanceFile] of [
    ['state.schema.json', 'STATE.json'],
    ['archive-ref.schema.json', 'archive.json'],
  ]) {
    const instanceErrors = validateSchema(
      readJson(path.join(root, 'contracts', schemaFile)),
      readJson(path.join(root, instanceFile)),
    );
    if (instanceErrors.length > 0) errors.push(`${instanceFile} fails ${schemaFile}: ${instanceErrors.join('; ')}`);
  }

  const hostile = readJson(path.join(root, 'test', 'fixtures', 'schema-subset-hostile.json'));
  for (const item of hostile.cases) {
    if (validateSchema(item.schema, item.valid).length > 0) errors.push(`hostile valid witness rejected: ${item.id}`);
    if (validateSchema(item.schema, item.invalid).length === 0) errors.push(`hostile invalid witness accepted: ${item.id}`);
  }

  const sqlite = await verifySqlite(readFileSync(path.join(root, 'contracts', 'sqlite-v1.sql'), 'utf8'));
  errors.push(...sqlite.errors);
  return {
    errors: [...new Set(errors)],
    counts: {
      source_targets: closure.admitted_files.length,
      source_schemas: sourceSchemas.length,
      new_schemas: S2_NEW_SCHEMAS.length,
      target_schemas: schemaFiles.length,
      witnesses: witnessCount,
      active_keywords: subset.counts.active_keywords,
      hostile_cases: hostile.cases.length,
      sqlite_mode: sqlite.mode,
      sqlite_tables: sqlite.tables,
      sqlite_views: sqlite.views,
      sqlite_indexes: sqlite.indexes,
    },
  };
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = await verifyS2Target(root);
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
