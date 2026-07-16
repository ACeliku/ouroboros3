import test from 'node:test';
import assert from 'node:assert/strict';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  buildThinkEventPlan,
  buildThinkStageArtifact,
  buildThinkStageContext,
  buildThinkStageContract,
  buildThinkStagePrompt,
  parseBoundThinkProtocol,
} from '../lib/think-pipeline.mjs';

function fixture() {
  const rubric = { minimum_accuracy: 0.75 };
  const rubricBytes = Buffer.from(`${JSON.stringify(rubric)}\n`);
  const rubricRef = 'config/synthetic-semantic-rubric.json';
  const task = {
    task_id: 'synthetic-think-task',
    task_atom_id: 'TASK-999-001',
    objective: 'Audit the bounded synthetic snapshot.',
    question: 'Which claims are supported by the snapshot?',
    snapshot_paths: ['lib/synthetic.mjs', 'test/synthetic.test.mjs'],
    acceptance: { min_findings: 1, max_findings: 4, max_claim_chars: 300, max_evidence_per_finding: 4 },
    semantic_rubric: { ref: rubricRef, sha256: sha256(rubricBytes) },
  };
  const taskBytes = Buffer.from(`${JSON.stringify(task, null, 2)}\n`);
  const taskHash = sha256(canonical(task));
  const snapshotHash = 'a'.repeat(64);
  const baseline = {
    run_id: 'synthetic-baseline-run',
    audit_hash: 'b'.repeat(64),
    task_hash: taskHash,
    snapshot_hash: snapshotHash,
    requests: {
      direct_driver: { semantic_accuracy: 0.5 },
      scout: { semantic_accuracy: 0.25 },
    },
  };
  const baselineEvidenceBytes = Buffer.from(`${JSON.stringify(baseline)}\n`);
  const stages = [
    ['scout', 'worker', 'phoenix_scout', 'gpt-5.6-luna', 'medium', [], false],
    ['falsifier', 'worker', 'phoenix_falsifier', 'gpt-5.6-terra', 'high', ['scout'], false],
    ['test_adversary', 'worker', 'phoenix_test_adversary', 'gpt-5.6-terra', 'high', ['scout', 'falsifier'], false],
    ['synthesis', 'driver', 'driver', 'gpt-5.6-sol', 'medium', ['scout', 'falsifier', 'test_adversary'], true],
  ].map(([stageId, actorKind, profile, model, thinking, receives, semanticFinal]) => ({
    stage_id: stageId,
    actor_kind: actorKind,
    profile,
    provider: 'openai-codex',
    model,
    thinking,
    role_contract: `contracts/${stageId}.md`,
    objective: `Execute the bounded ${stageId} stage.`,
    receives,
    context_budget_tokens: 8000,
    output_budget_chars: 4000,
    semantic_final: semanticFinal,
  }));
  const protocol = {
    schema_version: 1,
    protocol_id: 'synthetic-governed-think-v1',
    experiment_id: 'synthetic-think-experiment',
    task_ref: 'config/synthetic-think-task.json',
    task_hash: taskHash,
    snapshot_repository_commit: 'c'.repeat(40),
    snapshot_hash: snapshotHash,
    semantic_rubric_ref: rubricRef,
    semantic_rubric_hash: sha256(rubricBytes),
    baseline: {
      evidence_ref: 'fixtures/synthetic-baseline.json',
      run_id: baseline.run_id,
      audit_hash: baseline.audit_hash,
      direct_accuracy: 0.5,
      delegated_accuracy: 0.25,
    },
    context_policy: {
      policy_version: 'think-disclosure-v1',
      predecessor_artifact_form: 'claims-and-source-locators-v1',
      final_evidence_rule: 'fresh-synthesis-repo-excerpt-calls-only',
      max_predecessor_artifact_chars: 16000,
      protected_paths: [rubricRef, 'packets/synthetic/checkpoint.md'],
    },
    stages,
    minimum_semantic_accuracy: 0.75,
    repair_round_limit: 0,
    human_cost_treatment: {
      assumption: 'owner_declared_equal_branch_invariant',
      numeric_usage_status: 'unknown',
      sensitivity_scenario_usd_per_hour: 10,
    },
  };
  const protocolBytes = Buffer.from(`${JSON.stringify(protocol, null, 2)}\n`);
  return {
    protocol: parseBoundThinkProtocol({ protocolBytes, taskBytes, rubricBytes, baselineEvidenceBytes }),
    protocolBytes,
    task,
    taskBytes,
    rubricBytes,
    baselineEvidenceBytes,
  };
}

test('synthetic THINK protocol binds hashes, fixed routes, disclosure, and zero repairs', () => {
  const value = fixture();
  assert.deepEqual(value.protocol.stages.map(stage => stage.stage_id), ['scout', 'falsifier', 'test_adversary', 'synthesis']);
  const changed = structuredClone(value.protocol);
  changed.stages[1].receives.push('test_adversary');
  assert.throws(() => parseBoundThinkProtocol({
    protocolBytes: Buffer.from(JSON.stringify(changed)),
    taskBytes: value.taskBytes,
    rubricBytes: value.rubricBytes,
    baselineEvidenceBytes: value.baselineEvidenceBytes,
  }), /disclosure/);
  assert.throws(() => buildThinkEventPlan({ ...value.protocol, repair_round_limit: 1 }), /repair/);
});

test('admitted predecessor artifacts strip request-local evidence identifiers', () => {
  const handle = {
    kind: 'repo_excerpt_v1', path: 'lib/synthetic.mjs', line_start: 4, line_end: 7, excerpt_sha256: 'd'.repeat(64),
  };
  const evidenceId = `E-${sha256(canonical(handle)).slice(0, 16)}`;
  const receipt = {
    delegation_id: 'synthetic-scout',
    receipt_hash: 'e'.repeat(64),
    result: { text: JSON.stringify({
      task_status: 'completed',
      findings: [{ finding_id: 'F001', disposition: 'supported', claim: 'Synthetic claim.', evidence: [evidenceId] }],
      requested_escalation_reason: null,
    }) },
    tool_calls: [{
      name: 'repo_excerpt', status: 'completed',
      result: { content: [{ text: JSON.stringify({ evidence_id: evidenceId, handle }) }] },
    }],
  };
  const artifact = buildThinkStageArtifact({
    stageId: 'scout', receipt,
    evaluation: { accepted: true, evaluation_hash: 'f'.repeat(64), failure_class: null },
    maxChars: 4000,
  });
  assert.equal(artifact.admitted, true);
  assert.deepEqual(artifact.findings[0].evidence[0], { path: handle.path, line_start: 4, line_end: 7 });
  assert.doesNotMatch(canonical(artifact), /E-[a-f0-9]{16}/);
  assert.throws(() => buildThinkStageArtifact({
    stageId: 'scout', receipt,
    evaluation: { accepted: true, evaluation_hash: 'f'.repeat(64), failure_class: null },
    maxChars: 10,
  }), /budget/);
});

test('stage contexts disclose only declared predecessor artifacts and no protected metadata', () => {
  const { protocol, task } = fixture();
  const snapshotManifest = {
    repository_commit: protocol.snapshot_repository_commit,
    snapshot_hash: protocol.snapshot_hash,
    files: task.snapshot_paths.map(file => ({ path: file, bytes: 10, sha256: '1'.repeat(64) })),
  };
  const artifacts = new Map(protocol.stages.slice(0, 3).map((stage, index) => [stage.stage_id, {
    schema_version: 1,
    kind: 'think-stage-artifact-v1',
    stage_id: stage.stage_id,
    admitted: true,
    delegation_id: `synthetic-${stage.stage_id}`,
    receipt_hash: String(index + 2).repeat(64),
    evaluation_hash: String(index + 5).repeat(64),
    findings: [{
      finding_id: 'F001', disposition: 'supported', claim: `${stage.stage_id} claim`,
      evidence: [{ path: 'lib/synthetic.mjs', line_start: 1, line_end: 2 }],
    }],
    errors: [],
  }]));
  const rendered = new Map();
  for (const [index, stage] of protocol.stages.entries()) {
    const stageContract = buildThinkStageContract({
      protocolHash: sha256(canonical(protocol)), taskHash: protocol.task_hash,
      baseContractHash: '9'.repeat(64), stage,
    });
    const context = buildThinkStageContext({
      runId: 'synthetic-think-run', gateEventId: `synthetic-gate-${index}`,
      stage, protocol, task, stageContractHash: sha256(canonical(stageContract)), snapshotManifest,
      predecessorArtifacts: artifacts,
      stateRef: { ledger_offset: index, event_hash: '8'.repeat(64) },
      createdAt: '2026-07-17T00:00:00.000Z',
    });
    rendered.set(stage.stage_id, context.rendered);
    const predecessorSection = context.rendered
      .split('CONTROLLER-ADMITTED PREDECESSOR ARTIFACTS:')[1]
      .split('Return exactly one JSON object')[0];
    assert.ok(protocol.context_policy.protected_paths.every(marker => !context.rendered.includes(marker)));
    assert.doesNotMatch(predecessorSection, /E-[a-f0-9]{16}/);
  }
  assert.doesNotMatch(rendered.get('scout'), /"stage_id":"scout"/);
  assert.match(rendered.get('falsifier'), /"stage_id":"scout"/);
  assert.doesNotMatch(rendered.get('falsifier'), /"stage_id":"test_adversary"/);
  assert.match(rendered.get('synthesis'), /"stage_id":"test_adversary"/);
});

test('root contract references, synthesis evidence, and the 23-event plan remain fixed', () => {
  const { protocol, task } = fixture();
  const stage = protocol.stages.at(-1);
  const contract = buildThinkStageContract({
    protocolHash: sha256(canonical(protocol)), taskHash: protocol.task_hash,
    baseContractHash: '7'.repeat(64), stage,
  });
  const prompt = buildThinkStagePrompt({
    stage, task, snapshotManifest: { snapshot_hash: protocol.snapshot_hash },
    renderedContext: 'bounded synthetic context', outputBudgetChars: stage.output_budget_chars,
  });
  const plan = buildThinkEventPlan(protocol);
  assert.equal(contract.output_schema_ref, 'contracts/repo-scout-output-ref.schema.json');
  assert.match(prompt, /fresh repo_excerpt/i);
  assert.match(prompt, /predecessor evidence IDs are not valid/i);
  assert.equal(plan.length, 23);
  assert.deepEqual(plan.slice(-2), [['evaluation_recorded', 'verification'], ['run_finished', 'trajectory_review']]);
});
