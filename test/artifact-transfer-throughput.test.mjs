import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  ARTIFACT_TRANSFER_PROTOCOL_HASH,
  buildSyntheticArtifacts,
} from '../lib/artifact-transfer-projection.mjs';
import {
  ARTIFACT_TRANSFER_EXECUTION_HOOKS,
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_BYTES,
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256,
  ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH,
  PRE_SPEND_CHECK_IDS,
  buildPreSpendBattery,
  buildSyntheticArtifactTransferExecutionPlan,
  buildThroughputCensus,
  classifyInfrastructureExclusion,
  validateArtifactTransferThroughputProtocol,
  validateSyntheticArtifactTransferExecutionPlan,
} from '../lib/artifact-transfer-throughput.mjs';

const root = process.cwd();
const protocolBytes = readFileSync('config/e1-artifact-transfer-throughput-bridge-053.json');
const protocol = JSON.parse(protocolBytes);
const scientificProtocol = JSON.parse(readFileSync('config/e1-artifact-transfer-zero-request-launch-package-044.json'));
const fixture = JSON.parse(readFileSync('fixtures/artifact-transfer-synthetic-v1.json'));
const artifacts = buildSyntheticArtifacts(fixture);

test('E1-053 protocol seals the additive zero-request boundary', () => {
  assert.equal(protocolBytes.length, ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_BYTES);
  assert.equal(sha256(protocolBytes), ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_FILE_SHA256);
  assert.equal(sha256(canonical(protocol)), ARTIFACT_TRANSFER_THROUGHPUT_PROTOCOL_HASH);
  assert.equal(sha256(canonical(scientificProtocol)), ARTIFACT_TRANSFER_PROTOCOL_HASH);
  assert.deepEqual(validateArtifactTransferThroughputProtocol(protocol), []);
  assert.equal(protocol.strategy_decision.rejected_now.includes('merge primary verification with independent replay'), true);
});

test('the frozen exclusion taxonomy classifies all nine infrastructure failures', () => {
  const cases = [
    ['native session and OTLP usage mismatch', 'usage_transport'],
    ['rejected by the Phase 2 duplicate-identity gate', 'record_identity'],
    ['structured output failed', 'result_schema'],
    ['native process authority mismatch', 'runtime_capability'],
    ['did not emit agent_end', 'lifecycle_timeout'],
    ['OMP_CAPACITY_UNAVAILABLE: observed', 'quota_capacity'],
    ['runtime did not finish with a clean stop; result is empty', 'lifecycle_empty_result'],
    ['container tool output count mismatch', 'tool_output_accounting'],
    ['open provider/exchange/response-headers.json', 'provider_transport_completion'],
  ];
  for (const [input, expected] of cases) assert.equal(classifyInfrastructureExclusion(input), expected);
  assert.equal(classifyInfrastructureExclusion('new unexplained failure'), 'unclassified');
});

test('the deterministic census reproduces the frozen localization', () => {
  const runnerLines = [934, 927, 889, 830, 770, 543, 435, 391, 341, 133];
  const successorLines = [239, 255, 129, 114, 141, 272, 271, 113, 164];
  const errors = [
    'native session and OTLP usage mismatch',
    'rejected by the Phase 2 duplicate-identity gate',
    'structured output failed',
    'native process authority mismatch',
    'did not emit agent_end',
    'OMP_CAPACITY_UNAVAILABLE: observed',
    'runtime did not finish with a clean stop; result is empty',
    'container tool output count mismatch',
    'open provider/exchange/response-headers.json',
  ];
  const exclusionRows = [
    ...errors.map((error, index) => ({
      disposition: 'infra_excluded', experiment_id: `e1-${index}`, task_id: `task-${index}`, error,
    })),
    ...Array.from({ length: 4 }, (_, index) => ({ disposition: 'other', experiment_id: `other-${index}` })),
  ];
  const census = buildThroughputCensus({
    protocol,
    runFiles: runnerLines.map((lines, index) => ({ ref: `scripts/run-${index}.mjs`, lines, bytes: lines * 10 })),
    successorFiles: successorLines.map((lines, index) => ({ ref: `lib/successor-${index}.mjs`, lines, bytes: lines * 10 })),
    successorReferenceFiles: Array.from({ length: 36 }, (_, index) => `ref-${index}.mjs`),
    packageScriptNames: Array.from({ length: 73 }, (_, index) => `script:${index}`),
    exclusionRows,
  });
  assert.equal(census.runner_count, 10);
  assert.equal(census.runner_lines, 6193);
  assert.equal(census.largest_live_runner_lines, 4350);
  assert.equal(census.successor_count, 9);
  assert.equal(census.successor_lines, 1698);
  assert.equal(census.infrastructure_exclusion_count, 9);
  assert.match(census.census_hash, /^[a-f0-9]{64}$/);
});

function currentPassChecks() {
  return PRE_SPEND_CHECK_IDS.map(check_id => ({
    check_id,
    status: 'pass',
    evidence_scope: 'current',
    evidence_refs: [`evidence://${check_id}`],
    detail: `${check_id} passed current verification`,
  }));
}

test('readiness requires every exact check to pass on current evidence', () => {
  const ready = buildPreSpendBattery({
    protocol,
    repositoryCommit: 'a'.repeat(40),
    checks: currentPassChecks(),
  });
  assert.equal(ready.ready_for_spend, true);
  assert.equal(ready.live_execution_authorized, false);
  assert.equal(ready.current_pass_count, PRE_SPEND_CHECK_IDS.length);

  for (const mutation of [
    check => { check.status = 'unknown'; },
    check => { check.status = 'not_run'; check.evidence_scope = 'none'; },
    check => { check.status = 'blocked'; },
    check => { check.evidence_scope = 'historical'; },
    check => { check.evidence_scope = 'synthetic'; },
  ]) {
    const checks = currentPassChecks();
    mutation(checks[0]);
    const result = buildPreSpendBattery({ protocol, repositoryCommit: 'a'.repeat(40), checks });
    assert.equal(result.ready_for_spend, false);
    assert.deepEqual(result.blocking_checks, [PRE_SPEND_CHECK_IDS[0]]);
  }
  assert.throws(() => buildPreSpendBattery({
    protocol, repositoryCommit: 'a'.repeat(40), checks: currentPassChecks().slice(1),
  }), /incomplete/);
  assert.throws(() => buildPreSpendBattery({
    protocol, repositoryCommit: 'a'.repeat(40), checks: [...currentPassChecks(), currentPassChecks()[0]],
  }), /duplicate/);
});

test('the synthetic planner is deterministic, serial, complete, and explicitly non-empirical', () => {
  const left = buildSyntheticArtifactTransferExecutionPlan({ protocol, scientificProtocol, fixture, artifacts });
  const right = buildSyntheticArtifactTransferExecutionPlan({ protocol, scientificProtocol, fixture, artifacts });
  assert.deepEqual(left, right);
  assert.equal(left.independent_task_count, 4);
  assert.equal(left.recipient_cell_count, 2);
  assert.equal(left.donor_step_count, 4);
  assert.equal(left.recipient_execution_count, 24);
  assert.equal(left.task_concurrency, 1);
  assert.equal(left.container_concurrency, 1);
  assert.equal(left.execution_count_is_sample_size, false);
  assert.equal(left.empirical_evidence, false);
  assert.equal(left.live_execution_authorized, false);
  assert.equal(left.recipient_schedule.every(step => step.delegation_disabled), true);
  assert.equal(left.recipient_schedule.every(step => step.required_hooks.length === ARTIFACT_TRANSFER_EXECUTION_HOOKS.length), true);
  assert.deepEqual(validateSyntheticArtifactTransferExecutionPlan(left, { protocol, artifacts }), {
    status: 'valid', plan_hash: left.plan_hash,
  });
});

function hostilePlan(plan, mutate) {
  const changed = structuredClone(plan);
  mutate(changed);
  changed.plan_hash = hashObject(changed, ['plan_hash']);
  return changed;
}

test('hostile schedule, route, artifact, authority, and replay mutations fail closed', () => {
  const plan = buildSyntheticArtifactTransferExecutionPlan({ protocol, scientificProtocol, fixture, artifacts });
  const crossed = plan.recipient_schedule.find(step => step.condition === 'crossed');
  const ownArtifact = artifacts.find(artifact => artifact.task_binding.task_id === crossed.task_id);
  const mutations = [
    changed => { changed.recipient_schedule[0].container_concurrency = 2; },
    changed => { changed.recipient_schedule[0].delegation_disabled = false; },
    changed => { changed.recipient_schedule[0].required_hooks.pop(); },
    changed => { changed.recipient_schedule[0].configured_model = 'silent-fallback'; },
    changed => {
      const step = changed.recipient_schedule.find(item => item.execution_id === crossed.execution_id);
      step.artifact_assignment = {
        artifact_id: ownArtifact.artifact_id,
        source_task_id: ownArtifact.task_binding.task_id,
        content_sha256: ownArtifact.content_sha256,
      };
    },
    changed => {
      changed.crossed_derangements[0].assignments[0].source_task_id =
        changed.crossed_derangements[0].assignments[0].target_task_id;
    },
    changed => { changed.recipient_schedule.pop(); changed.recipient_execution_count -= 1; },
    changed => {
      const first = changed.recipient_schedule[0];
      const second = changed.recipient_schedule[1];
      [first.condition, second.condition] = [second.condition, first.condition];
      [first.artifact_assignment, second.artifact_assignment] = [second.artifact_assignment, first.artifact_assignment];
    },
  ];
  for (const mutate of mutations) {
    assert.throws(() => validateSyntheticArtifactTransferExecutionPlan(hostilePlan(plan, mutate), { protocol, artifacts }), /rejected/);
  }
});

test('the runner rejects --live before producing output and plans synthetically by default', () => {
  const live = spawnSync(process.execPath, ['scripts/run-artifact-transfer-block.mjs', '--live'], {
    cwd: root, encoding: 'utf8',
  });
  assert.notEqual(live.status, 0);
  assert.equal(live.stdout, '');
  assert.match(live.stderr, /no live runner|--live is rejected/);

  const synthetic = spawnSync(process.execPath, ['scripts/run-artifact-transfer-block.mjs'], {
    cwd: root, encoding: 'utf8',
  });
  assert.equal(synthetic.status, 0, synthetic.stderr);
  const result = JSON.parse(synthetic.stdout);
  assert.equal(result.status, 'valid_synthetic_no_live_plan');
  assert.equal(result.recipient_executions, 24);
  assert.equal(result.live_execution_authorized, false);
  assert.equal(result.model_requests, 0);
});
