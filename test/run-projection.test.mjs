import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { EventLedger } from '../lib/event-ledger.mjs';
import { buildBoundedRepairSummary } from '../lib/bounded-repair.mjs';
import { createExecutionReceipt } from '../lib/execution-receipt.mjs';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import { loadContractRegistry } from '../lib/contract-registry.mjs';
import { buildDriverExecutionRecord } from '../lib/driver-usage.mjs';
import { loadKnowledgeCorpus, rebuildCorpusProjection } from '../lib/relational-foundation.mjs';
import { ingestPreservedRuns, queryPairedComparisons, queryRunReconciliation } from '../lib/run-projection.mjs';

const root = path.resolve(import.meta.dirname, '..');
const commit = '84bbe7859f0a737349043cdd1a4dd81a50a89c57';

async function json(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

async function createPreservedRun(runsRoot, ordinal, monetaryTotal, { branch = 'candidate', contractTemplate = null, driverExecutions = [] } = {}) {
  const runId = `preserved-run-${ordinal}`;
  const runRoot = path.join(runsRoot, runId);
  const branchRoot = path.join(runRoot, branch);
  const runtimeRoot = path.join(branchRoot, 'runtime');
  const delegationId = `${runId}-${branch}-delegation`;
  const contractHash = contractTemplate ? sha256(canonical(contractTemplate)) : '2'.repeat(64);
  const ledger = new EventLedger(path.join(runRoot, 'events.jsonl'), { repositoryCommit: commit, policyVersion: 'runtime-policy-v1' });
  let parent = null;
  const append = async (eventKind, gateType, payload = {}) => {
    const event = await ledger.append({
      event_id: `${runId}-event-${String((parent?.ledger_offset ?? -1) + 2).padStart(3, '0')}`,
      event_kind: eventKind,
      run_id: runId,
      gate_type: gateType,
      timestamp: `2026-07-12T21:00:0${(parent?.ledger_offset ?? -1) + 1}.000Z`,
      parent_event_id: parent?.event_id || null,
      payload,
    });
    parent = event;
    return event;
  };
  await append('gate_opened', 'problem_representation');
  const contextEvent = await append('context_compiled', 'context_compilation');
  const startEvent = await append('delegation_started', 'execution', { delegation_id: delegationId });
  const usageEvent = await append('model_usage_recorded', 'execution', { delegation_id: delegationId });
  await append('delegation_finished', 'acceptance_escalation', { delegation_id: delegationId });
  await append('evaluation_recorded', 'verification', { delegation_id: delegationId });
  for (const execution of driverExecutions) {
    execution.usageEvent = await append('model_usage_recorded', 'execution', {
      mode: 'driver', paired_branch: execution.pairedBranch, stage: execution.stage,
    });
  }
  await append('run_finished', 'trajectory_review');

  const rendered = `preserved context ${ordinal}\n`;
  const contextHash = sha256(rendered);
  const raw = `${canonical({ type: 'usage', monetaryTotal })}\n`;
  const rawPath = path.join(runtimeRoot, `${delegationId}.events.jsonl`);
  await mkdir(runtimeRoot, { recursive: true });
  await writeFile(rawPath, raw);
  const receipt = createExecutionReceipt({
    delegation_id: delegationId,
    runtime: 'omp-test',
    runtime_version: '16.4.6-test',
    started_at: startEvent.timestamp,
    finished_at: usageEvent.timestamp,
    start_observed: true,
    end_observed: true,
    exit_code: 0,
    interrupted: false,
    stop_reason: 'stop',
    runtime_error: null,
    profile: 'phoenix_scout',
    provider: 'openai-codex',
    model: 'gpt-5.6-luna',
    thinking: 'medium',
    role_contract_hash: '1'.repeat(64),
    contract_hash: contractHash,
    context_manifest_hash: '3'.repeat(64),
    context_hash: contextHash,
    tools_hash: '4'.repeat(64),
    authority_hash: '5'.repeat(64),
    output_budget_chars: 100,
    result_bytes: '{"status":"completed"}',
    usage: {
      status: 'complete', input: 10, output: 2, cache_read: 0, cache_write: 0,
      reasoning: 1, total: 12, raw_event_count: 1,
      monetary_status: 'complete', monetary_total: monetaryTotal, currency: 'USD',
      raw_cost_events: [{ input: monetaryTotal, output: 0, cacheRead: 0, cacheWrite: 0, total: monetaryTotal }],
    },
    raw_events_hash: sha256(raw),
    raw_event_count: 1,
    raw_events_ref: rawPath,
  });
  await json(path.join(runtimeRoot, `${delegationId}.receipt.json`), receipt);
  await json(path.join(branchRoot, 'authority.json'), { bounded: true });
  await writeFile(path.join(branchRoot, 'rendered-context.md'), rendered);
  if (contractTemplate) await json(path.join(branchRoot, 'task-contract.json'), contractTemplate);
  await json(path.join(branchRoot, 'context-manifest.json'), {
    context_manifest_id: `${runId}-${branch}-context-v1`,
    run_id: runId,
    gate_event_id: contextEvent.event_id,
    task_atom_id: 'GOAL-000-001',
    task_contract_hash: contractHash,
    worker: { worker_id: 'phoenix_scout', provider: receipt.route.provider, model: receipt.route.model },
    token_budget: 100,
    token_count: 5,
    tokenizer: { name: 'test', version: '1' },
    policy_version: 'context-policy-v1',
    state_ref: contextEvent.state_ref,
    items: [],
    exclusions: [],
    rendered_artifact_id: `${runId}-${branch}-rendered-context`,
    context_hash: contextHash,
    created_at: contextEvent.timestamp,
  });
  await json(path.join(branchRoot, 'evaluation.json'), {
    kind: 'controller-evaluation', evaluator_version: 'test-v1', contract_complete: true,
    schema_valid: true, verifier_passed: true, repair_required: false, accepted: true,
  });
}

async function addDirectComparator(runsRoot, ordinal, { contractHash, snapshotHash = '6'.repeat(64), reportSnapshotHash = snapshotHash, driverExecutions = [] } = {}) {
  const runId = `preserved-run-${ordinal}`;
  const runRoot = path.join(runsRoot, runId);
  const events = (await readFile(path.join(runRoot, 'events.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
  const evaluationEvent = events.find(event => event.event_kind === 'evaluation_recorded');
  const usageEvent = events.find(event => event.event_kind === 'model_usage_recorded');
  const driverRecords = [];
  for (const execution of driverExecutions) {
    const rawRows = [{
      direction: 'in', captured_at: execution.usageEvent.timestamp,
      frame: {
        type: 'message_end',
        message: {
          role: 'assistant', timestamp: Date.parse(execution.usageEvent.timestamp), provider: 'openai-codex', model: 'gpt-5.6-sol', stopReason: 'stop',
          content: [{ type: 'text', text: '{"task_status":"completed"}' }],
          usage: { input: 10, output: 5, cacheRead: 2, cacheWrite: 0, totalTokens: 17, reasoningTokens: 1, cost: { total: execution.cost } },
        },
      },
    }];
    const raw = Buffer.from(`${rawRows.map(canonical).join('\n')}\n`);
    const executionId = `${runId}-driver-${execution.pairedBranch}`;
    const receiptRef = `driver/${executionId}.receipt.json`;
    const rawRef = `driver/${executionId}.events.jsonl`;
    const receipt = createExecutionReceipt({
      delegation_id: executionId, profile: 'driver', provider: 'openai-codex', model: 'gpt-5.6-sol', thinking: 'medium',
      runtime: 'omp', runtime_version: '16.4.6', role_contract_hash: '1'.repeat(64), contract_hash: contractHash,
      context_manifest_hash: '3'.repeat(64), context_hash: '4'.repeat(64), tools_hash: '5'.repeat(64), authority_hash: '6'.repeat(64),
      started_at: execution.usageEvent.timestamp, finished_at: execution.usageEvent.timestamp,
      start_observed: true, end_observed: true, exit_code: 0, interrupted: false, stop_reason: 'stop', runtime_error: null,
      output_budget_chars: 4000, result_bytes: '{"task_status":"completed"}',
      usage: {
        status: 'complete', input: 10, output: 5, cache_read: 2, cache_write: 0, reasoning: 1, total: 17, raw_event_count: 1,
        monetary_status: 'complete', monetary_total: execution.cost, currency: 'USD', raw_cost_events: [{ total: execution.cost }],
      },
      raw_events_hash: sha256(raw), raw_event_count: 1,
    });
    execution.usageEvent.payload.receipt_hash = receipt.receipt_hash;
    await json(path.join(runRoot, receiptRef), receipt);
    await mkdir(path.dirname(path.join(runRoot, rawRef)), { recursive: true });
    await writeFile(path.join(runRoot, rawRef), raw);
    driverRecords.push(buildDriverExecutionRecord({
      executionId, pairedBranch: execution.pairedBranch, stage: execution.stage,
      usageEventId: execution.usageEvent.event_id, receipt, receiptArtifactRef: receiptRef, rawEventsArtifactRef: rawRef,
      taskHash: '7'.repeat(64), snapshotHash, pairedContractHash: contractHash,
      evaluatorKind: 'controller-evaluation', evaluatorVersion: 'test-v1',
    }));
  }
  if (driverExecutions.length) {
    const ledgerPath = path.join(runRoot, 'events.jsonl');
    const rows = (await readFile(ledgerPath, 'utf8')).trimEnd().split('\n').map(JSON.parse);
    for (const row of rows) {
      const execution = driverExecutions.find(item => item.usageEvent.event_id === row.event_id);
      if (execution) row.payload = execution.usageEvent.payload;
    }
    let previous = null;
    for (const [index, row] of rows.entries()) {
      row.previous_event_hash = previous;
      row.state_ref = { ledger_offset: index - 1, event_hash: previous };
      row.event_hash = hashObject(row, ['event_hash']);
      previous = row.event_hash;
    }
    const bytes = Buffer.from(`${rows.map(canonical).join('\n')}\n`);
    await writeFile(ledgerPath, bytes);
    await json(`${ledgerPath}.head.json`, { schema_version: 1, event_count: rows.length, tail_hash: previous, ledger_sha256: sha256(bytes) });
  }
  await json(path.join(runRoot, 'direct-comparator.json'), {
    comparator_id: `${runId}-direct`,
    paired_branch: 'scout',
    task_id: 'GOAL-000-001',
    task_hash: '7'.repeat(64),
    repository_commit: commit,
    snapshot_hash: snapshotHash,
    contract_hash: contractHash,
    evaluator_kind: 'controller-evaluation',
    evaluator_version: 'test-v1',
    evaluation_event_id: evaluationEvent.event_id,
    usage_event_id: usageEvent.event_id,
    evaluation: { contract_complete: true, schema_valid: true, verifier_passed: true, repair_required: false, accepted: true, accuracy_score: 1 },
    usage: { input_tokens: null, cached_input_tokens: null, output_tokens: null, reasoning_tokens: null, monetary_estimate: null, currency: null, human_seconds: null },
    driver_executions: driverRecords,
  });
  await json(path.join(runRoot, 'report.json'), { repository_commit: commit, task_hash: '7'.repeat(64), snapshot_hash: reportSnapshotHash });
}

test('two preserved runs retain local ledger offsets and reconcile raw receipt costs', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-'));
  try {
    const runsRoot = path.join(temp, 'runs');
    await createPreservedRun(runsRoot, 1, 0.01);
    await createPreservedRun(runsRoot, 2, 0.02);
    const dbPath = path.join(temp, 'projection.sqlite');
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    const ingested = await ingestPreservedRuns(dbPath, runsRoot);
    assert.equal(ingested.length, 2);
    const reconciliation = queryRunReconciliation(dbPath);
    assert.deepEqual(reconciliation.map(row => ({ ...row })), [
      { run_id: 'preserved-run-1', delegation_id: 'preserved-run-1-candidate-delegation', receipt_total: 0.01, raw_cost_total: 0.01, receipt_admitted: 1 },
      { run_id: 'preserved-run-2', delegation_id: 'preserved-run-2-candidate-delegation', receipt_total: 0.02, raw_cost_total: 0.02, receipt_admitted: 1 },
    ]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('scout-style preserved runs store the hash-pinned contract template as a policy record', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-scout-'));
  try {
    const registry = await loadContractRegistry();
    const template = registry.templates[0];
    const runsRoot = path.join(temp, 'runs');
    await createPreservedRun(runsRoot, 3, 0.03, { branch: 'scout', contractTemplate: template.definition });
    const dbPath = path.join(temp, 'projection.sqlite');
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    await ingestPreservedRuns(dbPath, runsRoot);
    const db = new DatabaseSync(dbPath, { readOnly: true });
    const policy = db.prepare(`
      SELECT policy_kind, content_hash, json_extract(definition_json, '$.template_id') AS template_id
      FROM policy_version
      WHERE policy_version_id = ?
    `).get(template.contract_hash);
    db.close();
    assert.deepEqual({ ...policy }, {
      policy_kind: 'contract',
      content_hash: template.contract_hash,
      template_id: 'repo-scout-evidence-v1',
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('paired driver comparator preserves unknown cost and compares acceptance side by side', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-paired-'));
  try {
    const registry = await loadContractRegistry();
    const template = registry.templates[0];
    const runsRoot = path.join(temp, 'runs');
    await createPreservedRun(runsRoot, 4, 0.04, { branch: 'scout', contractTemplate: template.definition });
    await addDirectComparator(runsRoot, 4, { contractHash: template.contract_hash });
    const runRoot = path.join(runsRoot, 'preserved-run-4');
    const evaluationPath = path.join(runRoot, 'scout', 'evaluation.json');
    const evaluation = JSON.parse(await readFile(evaluationPath, 'utf8'));
    evaluation.evaluation_hash = 'a'.repeat(64);
    await json(evaluationPath, evaluation);
    const summary = buildBoundedRepairSummary({
      enabled: true,
      repairRoundLimit: 1,
      initialDelegationId: 'preserved-run-4-scout-delegation',
      initialEvaluation: evaluation,
    });
    await json(path.join(runRoot, 'repair-summary.json'), summary);
    const reportPath = path.join(runRoot, 'report.json');
    const report = JSON.parse(await readFile(reportPath, 'utf8'));
    report.final_scout_delegation_id = summary.final_delegation_id;
    report.repair_summary_hash = summary.summary_hash;
    await json(reportPath, report);
    const dbPath = path.join(temp, 'projection.sqlite');
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    await ingestPreservedRuns(dbPath, runsRoot);
    assert.deepEqual(queryPairedComparisons(dbPath), [{
      run_id: 'preserved-run-4', delegated_accepted: 1, direct_accepted: 1,
      delegated_accuracy: null, direct_accuracy: 1,
      delegated_known_cost: 0.04, direct_known_cost: null, direct_human_seconds: null,
      delegated_driver_known_cost: null, direct_driver_known_cost: null, driver_cost_status: 'unknown',
    }]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('paired projection attributes measured Driver usage to both branch costs', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-driver-usage-'));
  try {
    const registry = await loadContractRegistry();
    const template = registry.templates[0];
    const driverExecutions = [
      { pairedBranch: 'direct', stage: 'task_execution', cost: 0.05 },
      { pairedBranch: 'delegated', stage: 'verification_integration', cost: 0.01 },
    ];
    const runsRoot = path.join(temp, 'runs');
    await createPreservedRun(runsRoot, 7, 0.04, { branch: 'scout', contractTemplate: template.definition, driverExecutions });
    await addDirectComparator(runsRoot, 7, { contractHash: template.contract_hash, driverExecutions });
    const dbPath = path.join(temp, 'projection.sqlite');
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    await ingestPreservedRuns(dbPath, runsRoot);
    assert.deepEqual(queryPairedComparisons(dbPath), [{
      run_id: 'preserved-run-7', delegated_accepted: 1, direct_accepted: 1,
      delegated_accuracy: null, direct_accuracy: 1,
      delegated_known_cost: 0.05, direct_known_cost: 0.05, direct_human_seconds: null,
      delegated_driver_known_cost: 0.01, direct_driver_known_cost: 0.05, driver_cost_status: 'complete',
    }]);
    const reconciled = queryRunReconciliation(dbPath).filter(row => row.run_id === 'preserved-run-7');
    assert.equal(reconciled.length, 3);
    assert.ok(reconciled.every(row => row.receipt_admitted === 1));
    assert.deepEqual(reconciled.map(row => row.receipt_total).sort((left, right) => left - right), [0.01, 0.04, 0.05]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('paired query uses the marked repair disposition and includes both scout requests', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-repair-'));
  try {
    const dbPath = path.join(temp, 'projection.sqlite');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE evaluation (
        evaluation_id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        delegation_id TEXT,
        accepted INTEGER,
        accuracy_score REAL,
        result_json TEXT
      );
      CREATE TABLE resource_usage (
        run_id TEXT NOT NULL,
        component_type TEXT NOT NULL,
        monetary_estimate REAL,
        human_seconds REAL,
        raw_usage_json TEXT
      );
    `);
    const insertEvaluation = db.prepare('INSERT INTO evaluation VALUES (?, ?, ?, ?, ?, ?)');
    insertEvaluation.run('initial', 'repair-run', 'scout-initial', 0, 0, JSON.stringify({ final_disposition: false }));
    insertEvaluation.run('repair', 'repair-run', 'scout-repair', 1, 1, JSON.stringify({ final_disposition: true }));
    insertEvaluation.run('direct', 'repair-run', null, 1, 1, '{}');
    const insertUsage = db.prepare('INSERT INTO resource_usage VALUES (?, ?, ?, ?, ?)');
    insertUsage.run('repair-run', 'scout', 0.04, null, '{}');
    insertUsage.run('repair-run', 'scout', 0.02, null, '{}');
    insertUsage.run('repair-run', 'driver', 0.01, null, JSON.stringify({ paired_branch: 'delegated', monetary_status: 'complete' }));
    insertUsage.run('repair-run', 'driver', 0.05, null, JSON.stringify({ paired_branch: 'direct', monetary_status: 'complete' }));
    db.close();

    assert.deepEqual(queryPairedComparisons(dbPath), [{
      run_id: 'repair-run', delegated_accepted: 1, direct_accepted: 1,
      delegated_accuracy: 1, direct_accuracy: 1,
      delegated_known_cost: 0.07, direct_known_cost: 0.05, direct_human_seconds: null,
      delegated_driver_known_cost: 0.01, direct_driver_known_cost: 0.05, driver_cost_status: 'complete',
    }]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('driver comparator rejects a contract binding mismatch', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-paired-invalid-'));
  try {
    const registry = await loadContractRegistry();
    const template = registry.templates[0];
    const runsRoot = path.join(temp, 'runs');
    await createPreservedRun(runsRoot, 5, 0.05, { branch: 'scout', contractTemplate: template.definition });
    await addDirectComparator(runsRoot, 5, { contractHash: '9'.repeat(64) });
    const dbPath = path.join(temp, 'projection.sqlite');
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    await assert.rejects(ingestPreservedRuns(dbPath, runsRoot), /direct comparator contract hash mismatch/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('driver comparator rejects a snapshot binding mismatch', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-run-projection-paired-snapshot-invalid-'));
  try {
    const registry = await loadContractRegistry();
    const template = registry.templates[0];
    const runsRoot = path.join(temp, 'runs');
    await createPreservedRun(runsRoot, 6, 0.06, { branch: 'scout', contractTemplate: template.definition });
    await addDirectComparator(runsRoot, 6, { contractHash: template.contract_hash, reportSnapshotHash: '8'.repeat(64) });
    const dbPath = path.join(temp, 'projection.sqlite');
    const corpus = await loadKnowledgeCorpus(path.join(root, 'packets'));
    await rebuildCorpusProjection(dbPath, path.join(root, 'contracts', 'sqlite-v1.sql'), corpus);
    await assert.rejects(ingestPreservedRuns(dbPath, runsRoot), /direct comparator snapshot hash mismatch/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
