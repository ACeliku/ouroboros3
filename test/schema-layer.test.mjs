import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  assertSchema,
  SCHEMA_KEYWORD_GROUPS,
  SUPPORTED_SCHEMA_FORMATS,
  SUPPORTED_SCHEMA_KEYWORDS,
  validateSchema,
} from '../lib/json-schema.mjs';
import { createSchemaWitness, verifyS2Target } from '../scripts/verify-s2-target.mjs';
import {
  inspectSchemaSubset,
  verifySchemaSubsetRepository,
} from '../scripts/verify-schema-subset.mjs';

const DRAFT = 'https://json-schema.org/draft/2020-12/schema';
const EXPECTED_KEYWORDS = [
  '$comment', '$defs', '$id', '$ref', '$schema', 'additionalProperties',
  'allOf', 'const', 'contains', 'definitions', 'else', 'enum', 'format',
  'if', 'items', 'maxItems', 'maxLength', 'maximum', 'minContains',
  'minItems', 'minLength', 'minimum', 'not', 'oneOf', 'pattern',
  'prefixItems', 'properties', 'required', 'then', 'title', 'type',
  'uniqueItems',
];

function schemaRoot(id, body) {
  return { $schema: DRAFT, $id: `phoenix://tests/${id}`, ...body };
}

function readSchema(name) {
  return JSON.parse(readFileSync(path.join('contracts', name), 'utf8'));
}

test('canonical JSON remains deterministic and rejects non-JSON values', () => {
  assert.equal(canonical({ z: [true, null], a: -0 }), '{"a":0,"z":[true,null]}');
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(hashObject({ b: 2, a: 1, omitted: true }, ['omitted']), sha256('{"a":1,"b":2}'));
  assert.throws(() => canonical({ invalid: undefined }), /rejects undefined/);
  assert.throws(() => canonical(Number.NaN), /rejects non-finite/);
});

test('validator directly exercises every active schema keyword', () => {
  const cases = [
    {
      covers: ['$schema', '$id', 'title', '$comment', 'type'],
      schema: { $schema: DRAFT, $id: 'phoenix://tests/annotations', title: 'Annotations', $comment: 'No-op metadata', type: 'string' },
      valid: ['ok'],
      invalid: [1],
    },
    {
      covers: ['definitions', '$ref', 'enum'],
      schema: { definitions: { choice: { enum: ['x'] } }, $ref: '#/definitions/choice' },
      valid: ['x'],
      invalid: ['y'],
    },
    {
      covers: ['$defs', '$ref', 'minLength'],
      schema: { $defs: { base: { type: 'string' } }, $ref: '#/$defs/base', minLength: 2 },
      valid: ['xx'],
      invalid: ['x'],
    },
    {
      covers: ['properties', 'required', 'additionalProperties'],
      schema: { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string' } } },
      valid: [{ name: 'x' }],
      invalid: [{}, { name: 'x', extra: true }],
    },
    {
      covers: ['additionalProperties'],
      schema: { type: 'object', additionalProperties: { type: 'integer' } },
      valid: [{ count: 1 }],
      invalid: [{ count: 'one' }],
    },
    {
      covers: ['allOf', 'const'],
      schema: { type: 'number', allOf: [{ const: 1 }] },
      valid: [1],
      invalid: [2],
    },
    {
      covers: ['if', 'then', 'else', 'properties', 'required', 'const'],
      schema: {
        type: 'object',
        required: ['kind', 'value'],
        properties: { kind: { enum: ['a', 'b'] }, value: { type: 'integer' } },
        if: { properties: { kind: { const: 'a' } } },
        then: { properties: { value: { const: 1 } } },
        else: { properties: { value: { const: 2 } } },
      },
      valid: [{ kind: 'a', value: 1 }, { kind: 'b', value: 2 }],
      invalid: [{ kind: 'a', value: 2 }, { kind: 'b', value: 1 }],
    },
    {
      covers: ['not'],
      schema: { type: 'string', not: { const: '/' } },
      valid: ['/app'],
      invalid: ['/'],
    },
    {
      covers: ['oneOf', 'pattern', 'minLength', 'maxLength'],
      schema: { type: 'string', oneOf: [{ pattern: '^x' }, { pattern: '^y' }], minLength: 2, maxLength: 3 },
      valid: ['xx', 'yy'],
      invalid: ['x', 'zz', 'xxxx'],
    },
    {
      covers: ['format'],
      schema: { type: 'string', format: 'date-time' },
      valid: ['2026-07-16T00:00:00.000Z'],
      invalid: ['2026-07-16'],
    },
    {
      covers: ['minimum', 'maximum'],
      schema: { type: 'number', minimum: 1, maximum: 2 },
      valid: [1.5],
      invalid: [0, 3],
    },
    {
      covers: ['prefixItems', 'items', 'minItems', 'maxItems', 'uniqueItems'],
      schema: {
        type: 'array',
        prefixItems: [{ const: 'head' }],
        items: { type: 'integer' },
        minItems: 2,
        maxItems: 3,
        uniqueItems: true,
      },
      valid: [['head', 1]],
      invalid: [['bad', 1], ['head', 'bad'], ['head'], ['head', 1, 2, 3], ['head', 1, 1]],
    },
    {
      covers: ['contains', 'minContains'],
      schema: { type: 'array', contains: { const: 'x' }, minContains: 2 },
      valid: [['x', 'x']],
      invalid: [['x', 'y']],
    },
  ];

  const covered = new Set();
  for (const item of cases) {
    item.covers.forEach(keyword => covered.add(keyword));
    for (const value of item.valid) assert.deepEqual(validateSchema(item.schema, value), []);
    for (const value of item.invalid) assert.ok(validateSchema(item.schema, value).length > 0);
  }
  assert.deepEqual([...covered].sort(), EXPECTED_KEYWORDS);
  assert.deepEqual(SUPPORTED_SCHEMA_KEYWORDS, EXPECTED_KEYWORDS);
  assert.deepEqual(Object.values(SCHEMA_KEYWORD_GROUPS).flat().sort(), EXPECTED_KEYWORDS);
  assert.deepEqual(SUPPORTED_SCHEMA_FORMATS, ['date-time']);
  assert.throws(() => assertSchema({ const: 1 }, 2, 'candidate'), /candidate failed schema validation/);
});

test('frozen hostile assertion pairs reject without weakening', () => {
  const fixture = JSON.parse(readFileSync('test/fixtures/schema-subset-hostile.json', 'utf8'));
  assert.equal(fixture.cases.length, 6);
  for (const item of fixture.cases) {
    assert.deepEqual(validateSchema(item.schema, item.valid), [], item.id);
    assert.ok(validateSchema(item.schema, item.invalid).length > 0, item.id);
  }
});

test('schema subset inspection rejects unsupported and malformed authoring', () => {
  const propertyNamedAnyOf = schemaRoot('property-name', {
    type: 'object',
    properties: { anyOf: { type: 'string' } },
  });
  assert.deepEqual(inspectSchemaSubset(propertyNamedAnyOf).errors, []);
  assert.match(inspectSchemaSubset(schemaRoot('unknown', { anyOf: [{ type: 'string' }] })).errors.join('\n'), /unsupported schema keyword/);
  assert.match(inspectSchemaSubset(schemaRoot('external-ref', { $ref: 'https://example.test/schema' })).errors.join('\n'), /only local JSON Pointer/);
  assert.match(inspectSchemaSubset(schemaRoot('missing-ref', { $ref: '#/$defs/missing', $defs: { present: { type: 'string' } } })).errors.join('\n'), /does not resolve/);
  assert.match(inspectSchemaSubset(schemaRoot('format', { type: 'string', format: 'email' })).errors.join('\n'), /unsupported format/);
  assert.match(inspectSchemaSubset(schemaRoot('orphan-then', { then: { const: 1 } })).errors.join('\n'), /requires if/);
  assert.match(inspectSchemaSubset(schemaRoot('orphan-min-contains', { minContains: 1 })).errors.join('\n'), /requires contains/);
  assert.match(inspectSchemaSubset(schemaRoot('boolean-schema', { properties: { value: true } })).errors.join('\n'), /outside the supported subset/);
  assert.match(inspectSchemaSubset(schemaRoot('bad-required', { required: ['x', 'x'] })).errors.join('\n'), /unique string property names/);

  const repository = verifySchemaSubsetRepository(process.cwd());
  assert.deepEqual(repository.errors, []);
  assert.deepEqual(repository.counts, {
    schemas: 41,
    active_keywords: 32,
    supported_keywords: 32,
    local_refs: 64,
    external_refs: 0,
  });
});

test('schema subset CLI fails closed on an unsupported repository keyword', () => {
  const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'ouroboros3-s2-subset-'));
  try {
    cpSync('contracts', path.join(temporaryRoot, 'contracts'), { recursive: true });
    const target = path.join(temporaryRoot, 'contracts', 'routes.schema.json');
    const schema = JSON.parse(readFileSync(target, 'utf8'));
    schema.anyOf = [{ type: 'object' }];
    writeFileSync(target, `${JSON.stringify(schema, null, 2)}\n`);
    const result = spawnSync(process.execPath, [
      'scripts/verify-schema-subset.mjs',
      '--root',
      temporaryRoot,
    ], { cwd: process.cwd(), encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /routes\.schema\.json\.anyOf: unsupported schema keyword/);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

for (const file of readdirSync('contracts').filter(name => name.endsWith('.schema.json')).sort()) {
  test(`generated witness validates: ${file}`, () => {
    const schema = readSchema(file);
    assert.deepEqual(validateSchema(schema, createSchemaWitness(schema)), []);
  });
}

test('new root contracts reject authority and lifecycle drift', () => {
  const stateSchema = readSchema('state.schema.json');
  const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
  assert.deepEqual(validateSchema(stateSchema, state), []);
  assert.match(validateSchema(stateSchema, { ...state, duplicate_truth: {} }).join('\n'), /additional property duplicate_truth/);

  const archiveSchema = readSchema('archive-ref.schema.json');
  const archive = JSON.parse(readFileSync('archive.json', 'utf8'));
  assert.deepEqual(validateSchema(archiveSchema, archive), []);
  assert.match(validateSchema(archiveSchema, { ...archive, declared_read_only: false }).join('\n'), /must equal true/);

  const experimentSchema = readSchema('experiment-record.schema.json');
  const observed = createSchemaWitness(experimentSchema, experimentSchema, 1);
  assert.deepEqual(validateSchema(experimentSchema, observed), []);
  assert.ok(validateSchema(experimentSchema, { ...observed, disposition: 'pending' }).length > 0);
  assert.ok(validateSchema(experimentSchema, { ...observed, primary_question: 'Q9' }).length > 0);

  const laneSchema = readSchema('measurement-lane.schema.json');
  const draftLane = createSchemaWitness(laneSchema);
  assert.deepEqual(validateSchema(laneSchema, draftLane), []);
  const incompleteSignedLane = { ...draftLane, status: 'signed' };
  assert.ok(validateSchema(laneSchema, incompleteSignedLane).length > 0);
  const signedLane = {
    ...incompleteSignedLane,
    owner_signature: {
      ...draftLane.owner_signature,
      signed_at: '2026-07-16T00:00:00.000Z',
      signature_ref: 'owner-decisions/e1-064.md',
    },
  };
  assert.deepEqual(validateSchema(laneSchema, signedLane), []);

  const routesSchema = readSchema('routes.schema.json');
  const routes = createSchemaWitness(routesSchema);
  routes.routes[0].rates.input = -1;
  assert.ok(validateSchema(routesSchema, routes).length > 0);

  const frozenSchema = readSchema('frozen.schema.json');
  const frozen = createSchemaWitness(frozenSchema);
  frozen.entries.push({
    freeze_id: 'FREEZE-001',
    artifact_class: 'protocol',
    artifact_ref: 'experiments/E1-064.md',
    sha256: '0'.repeat(63),
    measurement_lane_id: 'LANE-E1-064',
    frozen_at: '2026-07-16T00:00:00.000Z',
    owner_signature_ref: 'owner-decisions/e1-064.md',
    immutable: true,
  });
  assert.ok(validateSchema(frozenSchema, frozen).length > 0);
});

test('S2 target verifier closes schemas, provenance, witnesses, and SQLite', async () => {
  const result = await verifyS2Target(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.source_targets, 38);
  assert.equal(result.counts.source_schemas, 35);
  assert.equal(result.counts.new_schemas, 6);
  assert.equal(result.counts.target_schemas, 41);
  assert.equal(result.counts.witnesses, 41);
  assert.equal(result.counts.hostile_cases, 6);
  assert.equal(result.counts.sqlite_tables, 16);
  assert.equal(result.counts.sqlite_views, 1);
  assert.equal(result.counts.sqlite_indexes, 8);
});
