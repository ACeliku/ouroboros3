import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH,
  LIFT_TENSOR_ENVIRONMENT_HASH,
  createXoshiro128StarStar,
  exactAppendixTables,
  runLiftTensorSimulation,
  simulateTensorRecovery,
  validateLiftTensorAnalysisProtocol,
} from '../lib/lift-tensor-simulation.mjs';

const protocol = JSON.parse(await readFile('config/paper-lift-tensor-analysis-v1.json', 'utf8'));
const environment = JSON.parse(await readFile('registry/paper-lift-tensor-environment-lock-v1.json', 'utf8'));

test('analysis protocol and dependency-free environment are hash-bound', () => {
  assert.equal(sha256(canonical(protocol)), LIFT_TENSOR_ANALYSIS_PROTOCOL_HASH);
  assert.equal(sha256(canonical(environment)), LIFT_TENSOR_ENVIRONMENT_HASH);
  assert.deepEqual(validateLiftTensorAnalysisProtocol(protocol, environment), []);
  assert.deepEqual(environment.dependencies.third_party_runtime, []);
  assert.equal(environment.dependencies.package_manager_install_required, false);

  const drift = structuredClone(protocol);
  drift.appendix_tables.A3.seed += 1;
  assert.match(validateLiftTensorAnalysisProtocol(drift, environment).join(';'), /identity|simulation/);
});

test('xoshiro128** stream has a stable locked prefix', () => {
  const rng = createXoshiro128StarStar(1592639710);
  assert.deepEqual(rng.snapshot(), [4143048718, 385863334, 930596564, 1569069345]);
  assert.deepEqual(Array.from({ length: 6 }, () => rng.nextUint32()), [
    2074712321,
    909829866,
    2711659636,
    2286876498,
    3263951847,
    3477038517,
  ]);
});

test('exact Appendix tables cover the frozen grid without simulation', () => {
  const tables = exactAppendixTables(protocol);
  assert.equal(tables.power.length, 6);
  assert.equal(tables.zero_cell_risk.length, 6);
  assert.deepEqual(tables.power.map(row => row.pairs), [10, 20, 30, 40, 60, 89]);
  for (const table of [tables.power, tables.zero_cell_risk]) {
    for (const row of table) {
      for (const scenario of protocol.appendix_tables.A1.scenarios) {
        assert.ok(row[scenario.id] >= 0 && row[scenario.id] <= 1);
      }
    }
  }
});

test('small seeded recovery replay is deterministic and keeps 2x2x2 materialization-only', () => {
  const first = simulateTensorRecovery(protocol, { replicates: 8 });
  const second = simulateTensorRecovery(protocol, { replicates: 8 });
  assert.deepEqual(second, first);
  assert.equal(first.raw.length, protocol.appendix_tables.A3.designs.length * 8);
  const demoRows = first.rows.filter(row => row.policies === 2 && row.models === 2 && row.benchmarks === 2);
  assert.equal(demoRows.length, 2);
  assert.equal(demoRows.every(row => row.gate_checks.materialization_only === false), true);
  assert.equal(demoRows.every(row => row.adequate_for_scenario_screening === false), true);
});

test('generated tables and raw records are deterministic and self-sealed', () => {
  const first = runLiftTensorSimulation(protocol, { replicates: 4 });
  const second = runLiftTensorSimulation(protocol, { replicates: 4 });
  assert.equal(canonical(second), canonical(first));
  assert.equal(first.tables.result_hash, hashObject(first.tables, ['result_hash']));
  assert.equal(first.raw.length, protocol.appendix_tables.A3.designs.length * 4);
  assert.match(first.markdown, /Table A1\. Exact two-sided McNemar power/);
  assert.match(first.markdown, /2x2x2/);
});
