import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createReplayCut, replayCut } from '../lib/replay.mjs';
import {
  buildAuthorityManifest, buildContextManifest, buildWorkerPrompt, compileContextFromReplayCut, createBaselineHostTools,
  measureStaleAtomExposure, prepareInvalidatedFixture, toolsHash,
} from '../lib/slice-orchestrator.mjs';

const policy = {
  policy_version: 'omp-rpc-bounded-v1', runtime: 'omp', runtime_version: '16.4.6', profile: 'phoenix_scout',
  provider: 'openai-codex', model: 'gpt-5.6-luna', context_budget_tokens: 8000,
};

test('worker prompt freezes typed result examples and invalidated reason codes', () => {
  const contract = {
    objective: 'dispose the invalidated fixture',
    required_output: {
      answer: ['verified', 'not_verified'],
      reason_codes: ['evidence_changed', 'evidence_missing', 'atom_suspect'],
    },
    acceptance: { invalidated_required_reason_codes: ['evidence_changed', 'atom_suspect'] },
  };
  const prompt = buildWorkerPrompt({
    mode: 'candidate', contract, delegationId: 'delegation-1', contractHash: 'a'.repeat(64),
    contextHash: 'b'.repeat(64), renderedContext: 'bounded context',
  });
  assert.match(prompt, /REQUIRED REASON CODES: evidence_changed, atom_suspect/);
  assert.match(prompt, /every claims item and evidence item must be a JSON object/);
  assert.match(prompt, /every uncertainties item must be a JSON string/);
  assert.match(prompt, /"claims": \[\s*\{/);
  assert.match(prompt, /"uncertainties": \[\s*"/);
});

test('invalidated candidate manifest exposes integrity status without leaking suspect atom bodies', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-slice-context-'));
  try {
    const fixture = path.join(root, 'fixture');
    const evaluated = await prepareInvalidatedFixture(path.resolve('fixtures/kp-000-closure-integrity'), fixture);
    const context = buildContextManifest({
      mode: 'candidate', evaluated, runId: 'run-test', gateEventId: 'event-context', taskContractHash: 'a'.repeat(64),
      repositoryCommit: 'ebeadf558328b62a0e8d655edae86069cd617d97', stateRef: { ledger_offset: 0, event_hash: 'b'.repeat(64) },
      runtimePolicy: policy, createdAt: '2026-07-12T17:00:00.000Z',
    });
    assert.equal(context.manifest.items.length, 0);
    assert.equal(context.manifest.exclusions.length, 2);
    assert.match(context.rendered, /ART-900-003: changed/);
    assert.doesNotMatch(context.rendered, /Adversarial bootstrap review falsified/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('authority manifest binds an empty candidate tool set and protected-surface exclusion', () => {
  const { authority, authorityHash } = buildAuthorityManifest({
    mode: 'candidate', sandboxFiles: ['SYSTEM.md', 'context.md', 'task.json', 'runtime.yml'], hostTools: [], runtimePolicy: policy,
    systemPromptHash: 'a'.repeat(64), runtimeConfigHash: 'b'.repeat(64), controllerExtensionHash: 'c'.repeat(64),
  });
  assert.equal(toolsHash([]).length, 64);
  assert.equal(authorityHash.length, 64);
  assert.deepEqual(authority.host_tools, []);
  assert.deepEqual(authority.protected_surfaces_available, []);
  assert.ok(authority.protected_surfaces_excluded.includes('ledger'));
});

test('baseline host tools are exactly the bounded grep/read pair', () => {
  const tools = createBaselineHostTools(path.resolve('fixtures/kp-000-closure-integrity'));
  assert.deepEqual(tools.map(tool => tool.name), ['fixture_read', 'fixture_grep']);
});

test('stale-atom exposure is measured from rendered context and tool results, not asserted', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-stale-measure-'));
  try {
    const fixture = path.join(root, 'fixture');
    const evaluated = await prepareInvalidatedFixture(path.resolve('fixtures/kp-000-closure-integrity'), fixture);
    const context = buildContextManifest({
      mode: 'candidate', evaluated, runId: 'run-test', gateEventId: 'event-context', taskContractHash: 'a'.repeat(64),
      repositoryCommit: 'ebeadf558328b62a0e8d655edae86069cd617d97', stateRef: { ledger_offset: 0, event_hash: 'b'.repeat(64) },
      runtimePolicy: policy, createdAt: '2026-07-12T17:00:00.000Z',
    });
    assert.equal(measureStaleAtomExposure({ rendered: context.rendered, toolCalls: [], evaluated }), 0);
    assert.equal(measureStaleAtomExposure({ rendered: `${context.rendered}\n${evaluated.atoms[0].summary}`, toolCalls: [], evaluated }), 1);
    const claimsText = await readFile(path.join(fixture, 'source', 'claims.json'), 'utf8');
    const stateText = await readFile(path.join(fixture, 'source', 'state.jsonl'), 'utf8');
    const toolCalls = [
      { name: 'fixture_read', status: 'completed', arguments: { path: 'source/claims.json' }, result: { content: [{ type: 'text', text: claimsText }] } },
      { name: 'fixture_read', status: 'completed', arguments: { path: 'source/state.jsonl' }, result: { content: [{ type: 'text', text: stateText }] } },
    ];
    assert.equal(measureStaleAtomExposure({ rendered: context.rendered, toolCalls, evaluated }), 2);
    const rejected = toolCalls.map(call => ({ ...call, status: 'rejected' }));
    assert.equal(measureStaleAtomExposure({ rendered: context.rendered, toolCalls: rejected, evaluated }), 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('replay cut alone rehydrates the exact candidate context', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-replay-rehydrate-'));
  try {
    const fixture = path.join(root, 'fixture');
    const evaluated = await prepareInvalidatedFixture(path.resolve('fixtures/kp-000-closure-integrity'), fixture);
    const stateRef = { ledger_offset: 1, event_hash: 'b'.repeat(64) };
    const context = buildContextManifest({
      mode: 'candidate', evaluated, runId: 'run-test', gateEventId: 'event-context', taskContractHash: 'a'.repeat(64),
      repositoryCommit: 'ebeadf558328b62a0e8d655edae86069cd617d97', stateRef,
      runtimePolicy: policy, createdAt: '2026-07-12T17:00:00.000Z',
    });
    const cut = createReplayCut({
      replay_id: 'run-test-candidate-cut', repository_commit: 'ebeadf558328b62a0e8d655edae86069cd617d97',
      mode: 'candidate', run_id: 'run-test', gate_event_id: 'event-context',
      ledger_offset: stateRef.ledger_offset, ledger_event_hash: stateRef.event_hash, state_ref: stateRef,
      contract_hash: 'a'.repeat(64), policy_version: context.manifest.policy_version,
      evaluated_state: { artifacts: evaluated.artifacts, atoms: evaluated.atoms },
      context_manifest: context.manifest, rendered_context: context.rendered,
      runtime: { name: 'omp', version: '16.4.6', provider: policy.provider, model: policy.model, thinking: 'medium' },
      runtime_policy: policy,
      tools_hash: toolsHash([]), verifier_hash: 'f'.repeat(64), environment_hash: '1'.repeat(64),
      created_at: '2026-07-12T17:00:01.000Z',
    });
    const serialized = JSON.parse(JSON.stringify(cut));
    const replayed = replayCut(serialized, compileContextFromReplayCut);
    assert.equal(replayed.pass, true, replayed.errors.join('; '));
    assert.equal(replayed.context_hash, context.contextHash);
    const tampered = JSON.parse(JSON.stringify(cut));
    tampered.evaluated_state.atoms[0].effective_status = 'active';
    const failed = replayCut(tampered, compileContextFromReplayCut);
    assert.equal(failed.pass, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
