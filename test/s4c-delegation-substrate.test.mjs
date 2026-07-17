import assert from 'node:assert/strict';
import test from 'node:test';
import { hashObject, sha256 } from '../lib/canonical.mjs';
import {
  OUTCOME_EXPOSED_TB_TASKS,
  buildRecipientRouteCensus,
  buildRewardBlindSlice,
  buildTbEligibleFrame,
  parseTbTaskManifest,
} from '../lib/delegation-task-substrate.mjs';

function tbRows(count = 89) {
  return Array.from({ length: count }, (_, index) => ({
    task_id: `task-${String(index).padStart(3, '0')}`,
    source_tree_oid: sha256(`tree-${index}`).slice(0, 40),
    task_manifest_sha256: sha256(`manifest-${index}`),
    image_ref: `example/task-${index}:pinned`,
    agent_timeout_sec: 900,
    verifier_timeout_sec: 900,
  }));
}

function recipientPolicy(roleBytes) {
  return {
    schema_version: 1,
    policy_version: 'artifact-recipient-runtime-v1',
    runtime: 'omp',
    runtime_version: '16.4.6',
    receipt_profile: 'artifact_recipient',
    controller_owned: true,
    omp_task_profile: false,
    role_contract_ref: 'config/artifact-recipient-role-v1.md',
    role_contract_sha256: sha256(roleBytes),
    authority: {
      delegation: false,
      host_tools: ['candidate_exec'],
      web: false,
      session_persistence: false,
      model_fallback: false,
      auto_retry: false,
      protected_verifier_visible: false,
    },
    routes: [
      { provider: 'openai-codex', model: 'gpt-5.6-luna', effort: 'medium', live_receipt_required: true, fallback_allowed: false },
      { provider: 'openai-codex', model: 'gpt-5.6-sol', effort: 'medium', live_receipt_required: true, fallback_allowed: false },
    ],
  };
}

test('synthetic TB manifest parsing retains execution metadata only', () => {
  const parsed = parseTbTaskManifest(`
[metadata]
difficulty = "hard"
[verifier]
timeout_sec = 1200.0
[agent]
timeout_sec = 900.0
[environment]
docker_image = "example/task:pinned"
`);
  assert.deepEqual(parsed, {
    image_ref: 'example/task:pinned',
    agent_timeout_sec: 900,
    verifier_timeout_sec: 1200,
  });
  assert.throws(() => parseTbTaskManifest('[environment]\ndocker_image = "x"\n'), /lacks image/);
});

test('synthetic TB frame binds exact source identity and bytewise task ordering', () => {
  const frame = buildTbEligibleFrame({
    sourceCommit: '2fd12b88aafdd04a52c298e3940bcb189f9766d6',
    taskRows: [...tbRows()].reverse(),
  });
  assert.equal(frame.task_count, 89);
  assert.equal(frame.frame_hash, hashObject(frame, ['frame_hash']));
  assert.deepEqual(frame.tasks.map(row => row.task_id), [...frame.tasks.map(row => row.task_id)].sort());
  assert.throws(() => buildTbEligibleFrame({
    sourceCommit: '2fd12b88aafdd04a52c298e3940bcb189f9766d6',
    taskRows: tbRows(88),
  }), /89 tasks/);
});

test('reward-blind selection is deterministic and excludes exposed identities', () => {
  const frame = buildTbEligibleFrame({
    sourceCommit: '2fd12b88aafdd04a52c298e3940bcb189f9766d6',
    taskRows: tbRows(),
  });
  const first = buildRewardBlindSlice({ frame, excludedTaskIds: OUTCOME_EXPOSED_TB_TASKS });
  const second = buildRewardBlindSlice({ frame, excludedTaskIds: OUTCOME_EXPOSED_TB_TASKS });
  assert.deepEqual(first, second);
  assert.equal(first.selected.length, 20);
  assert.equal(first.selected.some(row => OUTCOME_EXPOSED_TB_TASKS.includes(row.task_id)), false);
  assert.equal(first.outcome_fields_read, false);
  assert.equal(first.difficulty_fields_read, false);
});

test('synthetic recipient policy admits only two static routes and rejects drift', () => {
  const roleBytes = Buffer.from('Synthetic artifact recipient role.\n');
  const policy = recipientPolicy(roleBytes);
  const census = buildRecipientRouteCensus({ policy, roleBytes });
  assert.equal(census.row_count, 12);
  assert.deepEqual(census.rows.filter(row => row.common_recipient_contract_admitted)
    .map(row => row.cell_id), ['gpt-5.6-luna|medium', 'gpt-5.6-sol|medium']);
  assert.equal(census.live_route_probes, 0);
  const changed = structuredClone(policy);
  changed.routes[0].fallback_allowed = true;
  assert.throws(() => buildRecipientRouteCensus({ policy: changed, roleBytes }), /route binding/);
});
