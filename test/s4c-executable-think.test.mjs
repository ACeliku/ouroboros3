import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  buildExecutableStageContext,
  buildExecutableStageContract,
  evaluateExecutableStageOutput,
  executableStagePlan,
  executableTaskHash,
  projectExecutablePair,
  validateExecutableThinkProtocol,
} from '../lib/executable-think-pair.mjs';

const workerSchema = JSON.parse(await readFile('contracts/worker-result.schema.json', 'utf8'));

function syntheticProtocol() {
  return {
    experiment_id: 'e1-020-sol-direct-vs-fixed-think',
    model_requests: 50,
    task_pairs: 10,
    tasks: Array.from({ length: 10 }, (_, index) => [
      index + 1,
      `synthetic-task-${index + 1}`,
      index % 2 === 0 ? 'direct' : 'think',
    ]),
    arms: {
      direct: [['direct', 'driver', 'openai-codex', 'gpt-5.6-sol', 'medium', []]],
      think: [
        ['think_scout', 'phoenix_scout', 'openai-codex', 'gpt-5.6-luna', 'medium', []],
        ['think_falsifier', 'phoenix_falsifier', 'openai-codex', 'gpt-5.6-terra', 'high', ['think_scout']],
        ['think_test_adversary', 'phoenix_test_adversary', 'openai-codex', 'gpt-5.6-terra', 'high', ['think_scout', 'think_falsifier']],
        ['think_synthesis', 'driver', 'openai-codex', 'gpt-5.6-sol', 'medium', ['think_scout', 'think_falsifier', 'think_test_adversary']],
      ],
      repair_rounds: 0,
      adaptive_routing: false,
      output_budget_chars: 4000,
      maximum_predecessor_chars: 16000,
    },
    execution: {
      requests_per_task: 5,
      model_retries: 0,
      infrastructure_retries: 0,
      human_corrections: 0,
      model_tool_call_limit_analysis: 32,
      model_tool_call_limit_final: 96,
    },
  };
}

function syntheticTask() {
  return {
    candidate: {
      task_id: 'synthetic-task-1',
      ordinal: 1,
      source_tree_oid: '1'.repeat(40),
      image_id: 'sha256:' + '2'.repeat(64),
      image_digest: 'sha256:' + '3'.repeat(64),
    },
    sourceManifest: {
      tree_sha256: sha256('tree'),
      instruction_sha256: sha256('instruction'),
    },
  };
}

test('synthetic THINK assignment preserves five fixed stages and alternating first branch', () => {
  const protocol = syntheticProtocol();
  assert.deepEqual(validateExecutableThinkProtocol(protocol), []);
  assert.deepEqual(executableStagePlan(protocol, 'synthetic-task-1').map(row => row.stage_id), [
    'direct', 'think_scout', 'think_falsifier', 'think_test_adversary', 'think_synthesis',
  ]);
  assert.deepEqual(executableStagePlan(protocol, 'synthetic-task-2').map(row => row.stage_id), [
    'think_scout', 'think_falsifier', 'think_test_adversary', 'think_synthesis', 'direct',
  ]);
});

test('synthetic THINK context and structured output bind only admitted predecessors', () => {
  const protocol = syntheticProtocol();
  const stage = executableStagePlan(protocol, 'synthetic-task-1').find(row => row.stage_id === 'think_falsifier');
  const { candidate, sourceManifest } = syntheticTask();
  const taskHash = executableTaskHash({ candidate, sourceManifest });
  const protocolHash = sha256(canonical(protocol));
  const contract = buildExecutableStageContract({ protocolHash, taskHash, stage });
  const contractHash = sha256(canonical(contract));
  const predecessor = { schema_version: 1, stage_id: 'think_scout', status: 'admitted', artifact_hash: sha256('artifact') };
  const context = buildExecutableStageContext({
    runId: 'synthetic-run',
    delegationId: 'synthetic-delegation',
    repositoryCommit: '4'.repeat(40),
    protocolHash,
    taskHash,
    candidate,
    sourceManifest,
    instruction: 'Implement the synthetic task.',
    workingDir: '/workspace',
    stage,
    contractHash,
    predecessorArtifacts: new Map([['think_scout', predecessor]]),
    createdAt: '2026-07-17T00:00:00.000Z',
  });
  const result = {
    schema_version: 1,
    delegation_id: 'synthetic-delegation',
    contract_hash: contractHash,
    context_hash: context.contextHash,
    status: 'completed',
    summary: 'Synthetic stage complete.',
    outputs: [{ result: 'bounded' }],
    claims: [],
    evidence: [],
    uncertainties: [],
    requested_escalation: null,
  };
  const evaluated = evaluateExecutableStageOutput({
    text: JSON.stringify(result), workerSchema, stage,
    delegationId: result.delegation_id, contractHash, contextHash: context.contextHash,
  });
  assert.equal(evaluated.evaluation.accepted, true);
  assert.deepEqual(context.manifest.predecessor_artifact_hashes, [predecessor.artifact_hash]);
  assert.doesNotMatch(context.rendered, /protected verifier result/i);
});

test('synthetic executable pair projection replays deterministically through SQLite', () => {
  const record = {
    run_id: 'synthetic-run',
    projection: {
      delegated_accepted: 1,
      direct_accepted: 0,
      delegated_accuracy: 1,
      direct_accuracy: 0,
      delegated_known_cost_usd: 0.04,
      direct_known_cost_usd: 0.03,
      driver_cost_status: 'complete',
    },
  };
  const projected = projectExecutablePair(record);
  assert.deepEqual(projected, projectExecutablePair(structuredClone(record)));
  assert.equal(projected.run_id, 'synthetic-run');
  assert.equal(projected.delegated_accepted, 1);
  assert.equal(projected.direct_accepted, 0);
});

test('synthetic THINK failures reject route, predecessor, and output binding drift', () => {
  const protocol = syntheticProtocol();
  assert.throws(() => executableStagePlan(protocol, 'unknown-task'), /not in the frozen/);
  const changed = structuredClone(protocol);
  changed.arms.think[0][3] = 'gpt-5.6-sol';
  assert.notDeepEqual(validateExecutableThinkProtocol(changed), []);
  const stage = executableStagePlan(protocol, 'synthetic-task-1').find(row => row.stage_id === 'think_falsifier');
  const { candidate, sourceManifest } = syntheticTask();
  const taskHash = executableTaskHash({ candidate, sourceManifest });
  const protocolHash = sha256(canonical(protocol));
  const contractHash = sha256(canonical(buildExecutableStageContract({ protocolHash, taskHash, stage })));
  assert.throws(() => buildExecutableStageContext({
    runId: 'synthetic-run', delegationId: 'synthetic-delegation', repositoryCommit: '4'.repeat(40),
    protocolHash, taskHash, candidate, sourceManifest, instruction: 'Synthetic task.', workingDir: '/workspace',
    stage, contractHash, predecessorArtifacts: new Map(), createdAt: '2026-07-17T00:00:00.000Z',
  }), /predecessor think_scout is missing/);
});
