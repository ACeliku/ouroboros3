import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runArtifactTransferSimulation } from '../lib/artifact-transfer-simulation.mjs';

const protocol = JSON.parse(await readFile('config/e1-artifact-transfer-zero-request-launch-package-044.json', 'utf8'));

test('tiny simulation traverses every frozen design and scenario deterministically', () => {
  const first = runArtifactTransferSimulation(protocol, { replicates: 2 });
  const second = runArtifactTransferSimulation(protocol, { replicates: 2 });
  assert.deepEqual(first, second);
  assert.equal(first.raw.length, 5 * 8 * 2);
  assert.equal(first.summary.scenario_rows.length, 5 * 8);
  assert.equal(first.summary.design_rows.length, 5);
  assert.equal(first.summary.replicate_count_per_design_scenario, 2);
  assert.equal(first.recommendation.live_execution_authorized, false);
  assert.equal(first.recommendation.owner_approval_required, true);
  assert.equal(JSON.stringify(first).includes('null'), true);
  assert.equal(JSON.stringify(first).includes('Infinity'), false);
  assert.equal(JSON.stringify(first).includes('NaN'), false);
});

test('planned execution and donor counts reproduce the frozen formulas', () => {
  const result = runArtifactTransferSimulation(protocol, { replicates: 1 });
  const smallest = result.summary.design_rows.find(row => row.id === 'screen4-confirm32-pair1');
  assert.equal(smallest.recipient_execution_count, (2 * 3 * 12 * 4) + (2 * 3 * 2 * 32));
  assert.equal(smallest.donor_artifact_count, 2 * (4 + 32));
  assert.equal(Object.keys(smallest.gate_checks).length, 8);
  assert.equal(smallest.adequate_for_frozen_scenarios, false);
});

test('simulation fails closed on protocol drift and invalid replicate counts', () => {
  const changed = structuredClone(protocol);
  changed.simulation_contract.seed += 1;
  assert.throws(() => runArtifactTransferSimulation(changed, { replicates: 1 }), /protocol drift/);
  assert.throws(() => runArtifactTransferSimulation(protocol, { replicates: 0 }), /positive/);
});
