import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { hashObject, sha256 } from '../lib/canonical.mjs';
import {
  OUTCOME_EXPOSED_SWE_TASKS,
  OUTCOME_EXPOSED_TB_TASKS,
  buildRecipientRouteCensus,
  buildRewardBlindSlice,
  buildTbEligibleFrame,
  parseTbTaskManifest,
} from '../lib/delegation-task-substrate.mjs';

const substrateRoot = 'packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1';
const sweFrame = JSON.parse(await readFile(`${substrateRoot}/swe-eligible-frame.json`));
const frozenSweSlice = JSON.parse(await readFile(`${substrateRoot}/swe-slice.json`));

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

test('TB task manifests yield only execution metadata used by the frame', () => {
  const parsed = parseTbTaskManifest(`
[metadata]
difficulty = "hard"
category = "security"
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

test('ported SWE metadata retains the complete solution-free frame', () => {
  assert.equal(sweFrame.task_count, 500);
  assert.equal(sweFrame.raw_task_content_retained, false);
  assert.equal(sweFrame.frame_hash, hashObject(sweFrame, ['frame_hash']));
  assert.equal(sweFrame.tasks.some(row => Object.hasOwn(row, 'problem_statement')), false);
});

test('reward-blind slice deterministically reproduces the frozen port', () => {
  const first = buildRewardBlindSlice({ frame: sweFrame, excludedTaskIds: OUTCOME_EXPOSED_SWE_TASKS });
  const second = buildRewardBlindSlice({ frame: sweFrame, excludedTaskIds: OUTCOME_EXPOSED_SWE_TASKS });
  assert.deepEqual(first, second);
  assert.deepEqual(first, frozenSweSlice);
  assert.equal(first.main_size, 10);
  assert.equal(first.reserve_size, 10);
  assert.equal(first.selected.length, 20);
  assert.equal(first.selected.some(row => OUTCOME_EXPOSED_SWE_TASKS.includes(row.task_id)), false);
  assert.equal(first.outcome_fields_read, false);
  assert.equal(first.difficulty_fields_read, false);
});

test('selection fails closed when an outcome or difficulty field enters the frame', () => {
  const frame = buildTbEligibleFrame({
    sourceCommit: '2fd12b88aafdd04a52c298e3940bcb189f9766d6',
    taskRows: tbRows(),
  });
  frame.tasks[0].source_binding.reward = 1;
  frame.frame_hash = hashObject(frame, ['frame_hash']);
  assert.throws(() => buildRewardBlindSlice({ frame, excludedTaskIds: OUTCOME_EXPOSED_TB_TASKS }), /prohibited/);
});

test('TB frame requires the exact source and complete 89-task frame', () => {
  const frame = buildTbEligibleFrame({
    sourceCommit: '2fd12b88aafdd04a52c298e3940bcb189f9766d6',
    taskRows: tbRows(),
  });
  assert.equal(frame.task_count, 89);
  assert.throws(() => buildTbEligibleFrame({
    sourceCommit: '2fd12b88aafdd04a52c298e3940bcb189f9766d6',
    taskRows: tbRows(88),
  }), /89 tasks/);
});

test('recipient census admits static Luna-medium and Sol-medium candidates only', async () => {
  const roleBytes = await readFile('registry/artifact-recipient-role-v1.md');
  const policy = JSON.parse(await readFile('registry/artifact-recipient-runtime-policy-v1.json'));
  const census = buildRecipientRouteCensus({ policy, roleBytes });
  assert.equal(census.row_count, 12);
  assert.equal(census.admitted_common_recipient_cells, 2);
  assert.deepEqual(census.rows.filter(row => row.common_recipient_contract_admitted)
    .map(row => row.cell_id), ['gpt-5.6-luna|medium', 'gpt-5.6-sol|medium']);
  assert.equal(census.live_route_probes, 0);
  assert.equal(census.static_admission_is_execution_evidence, false);
  const changed = structuredClone(policy);
  changed.role_contract_sha256 = '0'.repeat(64);
  assert.throws(() => buildRecipientRouteCensus({ policy: changed, roleBytes }), /role binding/);
});
