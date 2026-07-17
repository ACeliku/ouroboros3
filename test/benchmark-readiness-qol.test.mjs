import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  buildQolDecisionMatrix,
  buildQolFrictionCensus,
  defaultQolCandidates,
  defaultQolFrictionRows,
} from '../lib/benchmark-readiness-qol.mjs';

const protocol = JSON.parse(readFileSync('config/e1-benchmark-readiness-zero-request-055.json', 'utf8'));
const metrics = {
  full_test_wall_ms: 18013,
  full_test_count: 320,
  focused_coverage_wall_ms: 226,
  test_file_count: 50,
  schema_file_count: 34,
  hostile_assertion_count: 87,
  npm_script_count: 76,
  runner_file_count: 11,
  tracked_archive_count: 37,
  git_pack_mib: 145.54,
  dependency_count: 0,
  infrastructure_exclusion_count: 9,
};

function build() {
  const census = buildQolFrictionCensus({ protocol, metrics, rows: defaultQolFrictionRows() });
  return { census, matrix: buildQolDecisionMatrix({ protocol, census, candidates: defaultQolCandidates() }) };
}

test('QoL census and matrix retain native defaults and admit no dependency', () => {
  const { census, matrix } = build();
  assert.deepEqual(census.recurring_high_severity_surfaces, ['docker_scheduling', 'benchmark_adapters']);
  assert.equal(census.dependencies_currently_admitted, 0);
  assert.deepEqual(matrix.admitted_dependencies, []);
  assert.deepEqual(matrix.owner_probe_candidates, ['fast-check', 'swe-bench-harness', 'testcontainers-node']);
  assert.equal(matrix.candidates.find(row => row.id === 'vitest').decision, 'reject');
  assert.equal(matrix.candidates.find(row => row.id === 'node-test-native').decision, 'retain_native');
});

test('QoL matrix rejects unlocalized, admitted, duplicate, and unmeasurable candidates', () => {
  const census = build().census;
  const cases = [
    rows => { rows[0].observed_friction_ids = []; },
    rows => { rows[0].admitted = true; },
    rows => { rows[1].id = rows[0].id; },
    rows => { rows.find(row => row.id === 'fast-check').acceptance_test = 'Maybe useful.'; },
    rows => { rows[0].primary_source = 'secondary.example.invalid'; },
  ];
  for (const mutate of cases) {
    const rows = defaultQolCandidates();
    mutate(rows);
    assert.throws(() => buildQolDecisionMatrix({ protocol, census, candidates: rows }));
  }
});

test('QoL census rejects metric and surface drift', () => {
  assert.throws(() => buildQolFrictionCensus({ protocol, metrics: { ...metrics, full_test_count: -1 }, rows: defaultQolFrictionRows() }));
  const rows = defaultQolFrictionRows();
  rows.reverse();
  assert.throws(() => buildQolFrictionCensus({ protocol, metrics, rows }));
});
