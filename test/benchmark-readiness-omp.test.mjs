import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BENCHMARK_READINESS_PROTOCOL_HASH,
  validateBenchmarkReadinessProtocol,
} from '../lib/benchmark-readiness.mjs';
import {
  OMP_CAPABILITY_DIMENSIONS,
  buildOmpCapabilityMatrix,
  defaultOmpCapabilityRows,
  safeOmpConformanceCommands,
} from '../lib/benchmark-readiness-omp.mjs';

const protocol = JSON.parse(readFileSync('config/e1-benchmark-readiness-zero-request-055.json', 'utf8'));
const input = () => ({
  protocol,
  installedVersion: 'omp/16.4.6\n',
  installedHelp: 'omp v16.4.6\nUSAGE\n',
  rows: defaultOmpCapabilityRows(),
  commands: safeOmpConformanceCommands(),
  upstreamTag: { tag: 'v16.4.6', commit: '20c0a2e4101d8507e7cbbaf547baa4f9f2340b73' },
});

test('E1-055 protocol is frozen and OMP matrix preserves evidence classes', () => {
  assert.deepEqual(validateBenchmarkReadinessProtocol(protocol), []);
  const matrix = buildOmpCapabilityMatrix(input());
  assert.equal(matrix.protocol_canonical_sha256, BENCHMARK_READINESS_PROTOCOL_HASH);
  assert.deepEqual(matrix.dimensions.map(row => row.dimension), OMP_CAPABILITY_DIMENSIONS);
  assert.equal(matrix.current_execution_attested_count, 0);
  assert.equal(matrix.admitted_common_recipient_cells, 0);
  assert.ok(matrix.historically_receipt_attested_dimension_count > 0);
  assert.match(matrix.matrix_hash, /^[a-f0-9]{64}$/);
});

test('OMP matrix rejects runtime, source, dimension, and evidence inflation', () => {
  const cases = [
    value => { value.installedVersion = 'omp/16.5.0'; },
    value => { value.upstreamTag.commit = '0'.repeat(40); },
    value => { value.rows.reverse(); },
    value => { value.rows[0].current_execution_attested = true; },
    value => {
      value.rows[1].evidence = value.rows[1].evidence.filter(item => item.class !== 'historical_receipt');
    },
    value => { value.commands[0].command = 'omp models list'; },
    value => { value.commands[0].command = 'omp -p "call a model"'; },
  ];
  for (const mutate of cases) {
    const value = input();
    mutate(value);
    assert.throws(() => buildOmpCapabilityMatrix(value));
  }
});

test('OMP evidence does not equate syntax with recipient admission', () => {
  const matrix = buildOmpCapabilityMatrix(input());
  const routing = matrix.dimensions.find(row => row.dimension === 'model_and_effort_resolution');
  assert.equal(matrix.admitted_common_recipient_cells, 0);
  assert.match(routing.finding, /syntax does not admit/i);
  assert.equal(routing.current_execution_attested, false);
});
