import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { validateS2Closure } from '../scripts/verify-s2-freeze.mjs';

const closure = JSON.parse(readFileSync('packets/kp-001-schema-layer/source-closure.json', 'utf8'));
const hostile = JSON.parse(readFileSync('test/fixtures/schema-subset-hostile.json', 'utf8'));

test('S2 source closure freezes the exact admitted and excluded sets', () => {
  const result = validateS2Closure(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.admitted_source_files, 38);
  assert.equal(result.counts.source_schemas, 35);
  assert.equal(result.counts.excluded_schemas, 2);
  assert.equal(closure.counts.target_schemas, 41);
});

test('S2 disconfirmation and hostile fixtures are frozen before implementation', () => {
  assert.equal(closure.validator_disconfirmation.deviation_grade, 'L2');
  assert.ok(closure.validator_disconfirmation.cases.every(item => item.observed_errors.length === 0));
  assert.deepEqual(
    new Set(closure.validator_disconfirmation.cases.map(item => item.id)),
    new Set(['allOf', 'if-then', 'not', 'prefixItems', 'contains-minContains']),
  );
  assert.deepEqual(
    new Set(hostile.cases.flatMap(item => item.covers)),
    new Set(['allOf', 'const', 'if', 'then', 'else', 'properties', 'enum', 'type', 'required', 'not', 'prefixItems', 'minItems', 'maxItems', 'contains', 'minContains']),
  );
});
