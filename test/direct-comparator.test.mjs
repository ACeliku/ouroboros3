import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { hashObject } from '../lib/canonical.mjs';
import { getContractTemplate } from '../lib/contract-registry.mjs';
import { buildDirectComparator, buildObservedDirectComparator, evaluateDirectPlan, verifyDirectComparator, verifyObservedDirectComparator } from '../lib/direct-comparator.mjs';
import { createExecutionReceipt } from '../lib/execution-receipt.mjs';
import { createRepositorySnapshot } from '../lib/repo-scout-runner.mjs';

test('direct comparator is independently reconstructed and rejects plan tampering', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-direct-comparator-'));
  try {
    const repositoryRoot = path.join(temp, 'repo');
    const snapshotRoot = path.join(temp, 'snapshot');
    await mkdir(repositoryRoot);
    await writeFile(path.join(repositoryRoot, 'notes.md'), 'alpha\nbeta\ngamma\n');
    const repositoryCommit = 'a'.repeat(40);
    const snapshotManifest = await createRepositorySnapshot({ repositoryRoot, snapshotRoot, repositoryCommit, paths: ['notes.md'] });
    const template = await getContractTemplate('repo-scout-evidence-ref-v2');
    const task = {
      task_id: 'paired-task', task_atom_id: 'TASK-TEST-001', contract_template: template.definition.template_id,
      snapshot_paths: ['notes.md'], acceptance: { min_findings: 1, max_findings: 1, max_claim_chars: 100, max_evidence_per_finding: 1 },
    };
    const directPlan = {
      schema_version: 1, task_id: task.task_id,
      evidence: [{ key: 'beta', path: 'notes.md', line_start: 2, line_end: 2 }],
      result: { task_status: 'completed', findings: [{ finding_id: 'F001', disposition: 'supported', claim: 'Beta is present.', evidence: ['beta'] }], requested_escalation_reason: null },
    };
    const evaluated = await evaluateDirectPlan({ directPlan, task, snapshotRoot, template, outputBudgetChars: 4000, delegationId: 'run-direct-driver' });
    assert.equal(evaluated.evaluation.accepted, true);
    assert.equal(evaluated.evidence_ids.length, 1);
    const comparator = buildDirectComparator({
      runId: 'run-1', task, directPlan, evaluated, repositoryCommit,
      taskHash: 'b'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash, contractHash: template.contract_hash,
      evaluationEventId: 'run-1-event-004', usageEventId: 'run-1-event-003', pairedBranch: 'scout', directPlanSource: 'config/direct.json',
    });
    const verified = await verifyDirectComparator({
      directPlan, comparator, task, snapshotRoot, template, outputBudgetChars: 4000,
      repositoryCommit, taskHash: 'b'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash,
      evaluationEvent: { event_id: 'run-1-event-004', event_kind: 'evaluation_recorded', payload: { mode: 'direct', evaluation_hash: evaluated.evaluation.evaluation_hash, accepted: true, verifier_passed: true } },
      usageEvent: { event_id: 'run-1-event-003', event_kind: 'model_usage_recorded', payload: { mode: 'direct', telemetry_status: 'unknown' } },
    });
    assert.deepEqual(verified.errors, []);

    const tampered = structuredClone(directPlan);
    tampered.evidence[0].line_end = 3;
    const rejected = await verifyDirectComparator({
      directPlan: tampered, comparator, task, snapshotRoot, template, outputBudgetChars: 4000,
      repositoryCommit, taskHash: 'b'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash,
      evaluationEvent: { event_id: 'run-1-event-004', event_kind: 'evaluation_recorded', payload: { mode: 'direct' } },
      usageEvent: { event_id: 'run-1-event-003', event_kind: 'model_usage_recorded', payload: { mode: 'direct' } },
    });
    assert.match(rejected.errors.join('\n'), /direct plan hash mismatch|direct evidence IDs mismatch/);

    const bindingTamper = await verifyDirectComparator({
      directPlan, comparator: { ...comparator, contract_hash: '0'.repeat(64) }, task, snapshotRoot, template, outputBudgetChars: 4000,
      repositoryCommit, taskHash: 'b'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash,
      evaluationEvent: { event_id: 'run-1-event-004', event_kind: 'evaluation_recorded', payload: { mode: 'direct', evaluation_hash: evaluated.evaluation.evaluation_hash, accepted: true, verifier_passed: true } },
      usageEvent: { event_id: 'run-1-event-003', event_kind: 'model_usage_recorded', payload: { mode: 'direct', telemetry_status: 'unknown' } },
    });
    assert.match(bindingTamper.errors.join('\n'), /direct contract binding mismatch/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('observed direct comparator re-evaluates a governed Driver receipt', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-observed-direct-comparator-'));
  try {
    const repositoryRoot = path.join(temp, 'repo');
    const snapshotRoot = path.join(temp, 'snapshot');
    await mkdir(repositoryRoot);
    await writeFile(path.join(repositoryRoot, 'notes.md'), 'alpha\nbeta\ngamma\n');
    const repositoryCommit = 'a'.repeat(40);
    const snapshotManifest = await createRepositorySnapshot({ repositoryRoot, snapshotRoot, repositoryCommit, paths: ['notes.md'] });
    const template = await getContractTemplate('repo-scout-evidence-ref-v2');
    const task = {
      task_id: 'paired-task', task_atom_id: 'TASK-TEST-001', contract_template: template.definition.template_id,
      snapshot_paths: ['notes.md'], acceptance: { min_findings: 1, max_findings: 1, max_claim_chars: 100, max_evidence_per_finding: 1 },
    };
    const directPlan = {
      schema_version: 1, task_id: task.task_id,
      evidence: [{ key: 'beta', path: 'notes.md', line_start: 2, line_end: 2 }],
      result: { task_status: 'completed', findings: [{ finding_id: 'F001', disposition: 'supported', claim: 'Beta is present.', evidence: ['beta'] }], requested_escalation_reason: null },
    };
    const executionId = 'run-driver-direct';
    const evaluated = await evaluateDirectPlan({ directPlan, task, snapshotRoot, template, outputBudgetChars: 4000, delegationId: executionId });
    const receipt = createExecutionReceipt({
      delegation_id: executionId, profile: 'driver', provider: 'openai-codex', model: 'gpt-5.6-sol', thinking: 'medium',
      runtime: 'omp', runtime_version: '16.4.6', role_contract_hash: '1'.repeat(64), contract_hash: template.contract_hash,
      context_manifest_hash: '3'.repeat(64), context_hash: '4'.repeat(64), tools_hash: '5'.repeat(64), authority_hash: '6'.repeat(64),
      started_at: '2026-07-13T00:00:00.000Z', finished_at: '2026-07-13T00:00:01.000Z',
      start_observed: true, end_observed: true, exit_code: 0, interrupted: false, stop_reason: 'stop', runtime_error: null,
      output_budget_chars: 4000, result_bytes: JSON.stringify(evaluated.output), tool_calls: evaluated.tool_calls,
      usage: { status: 'complete', input: 10, output: 5, cache_read: 2, cache_write: 0, reasoning: 1, total: 17, raw_event_count: 1, monetary_status: 'complete', monetary_total: 0.02, currency: 'USD', raw_cost_events: [{ total: 0.02 }] },
      raw_events_hash: 'e'.repeat(64), raw_event_count: 1,
    });
    evaluated.evaluation.controller_metrics = {
      branch_latency_ms: 1000,
      runtime_latency_ms: 1000,
      verification_latency_ms: 2,
      repair_count: 0,
      retry_count: 0,
      escalation_count: 0,
      human_correction: null,
    };
    evaluated.evaluation.evaluation_hash = hashObject(evaluated.evaluation, ['evaluation_hash']);
    const usageEvent = { event_id: 'run-event-003', event_kind: 'model_usage_recorded', payload: { mode: 'driver', paired_branch: 'direct', stage: 'task_execution', receipt_hash: receipt.receipt_hash } };
    const evaluationEvent = { event_id: 'run-event-004', event_kind: 'evaluation_recorded', payload: { mode: 'direct', evaluation_hash: evaluated.evaluation.evaluation_hash, accepted: true, verifier_passed: true, controller_metrics: evaluated.evaluation.controller_metrics } };
    const comparator = buildObservedDirectComparator({
      runId: 'run', task, evaluation: evaluated.evaluation, receipt, repositoryCommit,
      taskHash: '7'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash, contractHash: template.contract_hash,
      evaluationEventId: evaluationEvent.event_id, usageEventId: usageEvent.event_id, pairedBranch: 'scout', driverExecutions: [],
      driverReviewEvaluation: { evaluation_hash: '8'.repeat(64), verifier_passed: true, accepted: true },
    });
    const verified = await verifyObservedDirectComparator({
      comparator, receipt, task, snapshotRoot, template, outputBudgetChars: 4000, repositoryCommit,
      taskHash: '7'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash, evaluationEvent, usageEvent,
    });
    assert.deepEqual(verified.errors, []);
    const rejected = await verifyObservedDirectComparator({
      comparator: { ...comparator, direct_receipt_hash: '0'.repeat(64) }, receipt, task, snapshotRoot, template,
      outputBudgetChars: 4000, repositoryCommit, taskHash: '7'.repeat(64), snapshotHash: snapshotManifest.snapshot_hash,
      evaluationEvent, usageEvent,
    });
    assert.match(rejected.errors.join('\n'), /receipt binding mismatch/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
