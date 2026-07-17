import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  buildBenchmarkAdapterConformance,
  buildCandidateView,
  runSyntheticBenchmarkArm,
  seededSampleFrame,
  validateBenchmarkAdapterObservation,
} from '../lib/benchmark-readiness-adapter.mjs';

const protocol = JSON.parse(readFileSync('config/e1-benchmark-readiness-zero-request-055.json', 'utf8'));
const schema = JSON.parse(readFileSync('contracts/benchmark-adapter-observation.schema.json', 'utf8'));
const fixtures = JSON.parse(readFileSync('fixtures/benchmark-readiness-v1/benchmark-adapter-fixtures.json', 'utf8'));
const frame = benchmark => Array.from({ length: 8 }, (_, index) => ({
  task_id: `${benchmark}-task-${String(index + 1).padStart(2, '0')}`,
  task_digest: `${index + 1}`.padStart(64, '0'),
  native_metadata: { source_order: index + 1, category: index % 2 ? 'b' : 'a' },
}));
const samples = () => [
  seededSampleFrame({ benchmarkId: 'terminal-bench-2.1', eligibleTasks: frame('tb'), sampleSize: 4, seed: 'fixed-seed' }),
  seededSampleFrame({ benchmarkId: 'swe-bench-verified', eligibleTasks: frame('swe'), sampleSize: 4, seed: 'fixed-seed' }),
];

test('one neutral adapter passes base/reference/oracle fixtures for both shapes', () => {
  const result = buildBenchmarkAdapterConformance({ protocol, schema, fixtureSet: fixtures, samples: samples() });
  assert.equal(result.observations.length, 6);
  assert.equal(result.core_contract_shared, true);
  assert.equal(result.swe_bench_verified_admitted, false);
  for (const benchmark of result.fixture_benchmarks) {
    assert.deepEqual(result.observations.filter(row => row.benchmark_id === benchmark).map(row => row.reward.value), [0, 1, 1]);
  }
});

test('candidate view excludes protected verifier and answer material', () => {
  for (const task of fixtures.tasks) {
    const text = JSON.stringify(buildCandidateView(task));
    assert.doesNotMatch(text, /protected|reference_candidate|oracle_candidate/);
    assert.equal(text.includes(task.protected_expected_sha256), false);
    assert.equal(text.includes(task.reference_candidate), false);
  }
});

test('adapter observation rejects leakage, replay, protocol, reset, and cost drift', () => {
  const original = runSyntheticBenchmarkArm({ protocol, schema, task: fixtures.tasks[0], arm: 'reference' });
  const cases = [
    row => { row.task_materialization.protected_verifier_exposed_before_completion = true; },
    row => { row.independent_replay.reward = 0; },
    row => { row.protocol_hash = '0'.repeat(64); },
    row => { row.reset.fresh = false; },
    row => { row.cost_components.complete_total_usd = 0; },
    row => { row.unexpected = true; },
  ];
  for (const mutate of cases) {
    const row = structuredClone(original);
    mutate(row);
    assert.throws(() => {
      const errors = validateBenchmarkAdapterObservation(schema, row);
      if (errors.length) throw new Error(errors.join('; '));
    });
  }
});

test('seeded sampling is reproducible, native-frame, and reward blind', () => {
  const a = seededSampleFrame({ benchmarkId: 'tb', eligibleTasks: frame('tb'), sampleSize: 4, seed: 's' });
  const b = seededSampleFrame({ benchmarkId: 'tb', eligibleTasks: frame('tb').reverse(), sampleSize: 4, seed: 's' });
  assert.equal(a.sample_hash, b.sample_hash);
  assert.deepEqual(a.selected.map(row => row.task_id), b.selected.map(row => row.task_id));
  assert.equal(a.reward_fields_read, false);
  const poisoned = frame('tb');
  poisoned[0].native_metadata.reward = 1;
  assert.throws(() => seededSampleFrame({ benchmarkId: 'tb', eligibleTasks: poisoned, sampleSize: 4, seed: 's' }), /outcome-bearing/);
});

test('conformance rejects non-fresh resets and sample drift', () => {
  const result = buildBenchmarkAdapterConformance({ protocol, schema, fixtureSet: fixtures, samples: samples() });
  const changedSamples = structuredClone(result.samples);
  changedSamples[1].benchmark_id = changedSamples[0].benchmark_id;
  assert.throws(() => buildBenchmarkAdapterConformance({ protocol, schema, fixtureSet: fixtures, samples: changedSamples }));
  const changedFixtures = structuredClone(fixtures);
  changedFixtures.tasks.pop();
  assert.throws(() => buildBenchmarkAdapterConformance({ protocol, schema, fixtureSet: changedFixtures, samples: samples() }));
});
