import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventLedger, preflightEventSequence, verifyLedger } from '../lib/event-ledger.mjs';

const commit = 'ebeadf558328b62a0e8d655edae86069cd617d97';

async function withLedger(fn) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-ledger-test-'));
  try { await fn(root); } finally { await rm(root, { recursive: true, force: true }); }
}

test('ledger appends a hash chain and external head commitment', async () => withLedger(async root => {
  const ledger = new EventLedger(path.join(root, 'events.jsonl'), { repositoryCommit: commit, policyVersion: 'test-v1' });
  const first = await ledger.append({
    event_id: 'event-0001', event_kind: 'gate_opened', run_id: 'run-1',
    gate_type: 'problem_representation', timestamp: '2026-07-12T17:00:00.000Z',
    parent_event_id: null, payload: { objective: 'test' },
  });
  const second = await ledger.append({
    event_id: 'event-0002', event_kind: 'decision_recorded', run_id: 'run-1',
    gate_type: 'worker_selection', timestamp: '2026-07-12T17:00:01.000Z',
    parent_event_id: first.event_id, payload: { selected_action: 'bounded-worker' },
  });
  const verified = await verifyLedger(ledger.file, ledger.headFile);
  assert.equal(verified.count, 2);
  assert.equal(verified.tail_hash, second.event_hash);
}));

test('payload tampering and hash-chain corruption are rejected', async () => withLedger(async root => {
  const ledger = new EventLedger(path.join(root, 'events.jsonl'), { repositoryCommit: commit, policyVersion: 'test-v1' });
  await ledger.append({ event_id: 'event-0001', event_kind: 'gate_opened', run_id: 'run-1', gate_type: 'execution', timestamp: '2026-07-12T17:00:00.000Z', parent_event_id: null, payload: { value: 1 } });
  const original = await readFile(ledger.file, 'utf8');
  await writeFile(ledger.file, original.replace('"value":1', '"value":2'));
  await assert.rejects(verifyLedger(ledger.file, ledger.headFile), /event hash mismatch/);
}));

test('tail deletion is detected by the independently written head', async () => withLedger(async root => {
  const ledger = new EventLedger(path.join(root, 'events.jsonl'), { repositoryCommit: commit, policyVersion: 'test-v1' });
  await ledger.append({ event_id: 'event-0001', event_kind: 'gate_opened', run_id: 'run-1', gate_type: 'execution', timestamp: '2026-07-12T17:00:00.000Z', parent_event_id: null, payload: {} });
  await ledger.append({ event_id: 'event-0002', event_kind: 'run_finished', run_id: 'run-1', gate_type: 'trajectory_review', timestamp: '2026-07-12T17:00:01.000Z', parent_event_id: 'event-0001', payload: {} });
  const lines = (await readFile(ledger.file, 'utf8')).trimEnd().split('\n');
  await writeFile(ledger.file, `${lines[0]}\n`);
  await assert.rejects(verifyLedger(ledger.file, ledger.headFile), /head event count mismatch/);
}));

test('append refuses when the ledger and head commitment are inconsistent', async () => withLedger(async root => {
  const ledger = new EventLedger(path.join(root, 'events.jsonl'), { repositoryCommit: commit, policyVersion: 'test-v1' });
  await ledger.append({ event_id: 'event-0001', event_kind: 'gate_opened', run_id: 'run-1', gate_type: 'execution', timestamp: '2026-07-12T17:00:00.000Z', parent_event_id: null, payload: {} });
  await rm(ledger.headFile);
  await assert.rejects(
    ledger.append({ event_id: 'event-0002', event_kind: 'run_finished', run_id: 'run-1', gate_type: 'trajectory_review', timestamp: '2026-07-12T17:00:01.000Z', parent_event_id: null, payload: {} }),
    /inconsistent; refusing to append/,
  );
  const orphanHead = new EventLedger(path.join(root, 'orphan.jsonl'), { repositoryCommit: commit, policyVersion: 'test-v1' });
  await writeFile(orphanHead.headFile, '{"schema_version":1,"event_count":1}\n');
  await assert.rejects(
    orphanHead.append({ event_id: 'event-0001', event_kind: 'gate_opened', run_id: 'run-2', gate_type: 'execution', timestamp: '2026-07-12T17:00:02.000Z', parent_event_id: null, payload: {} }),
    /inconsistent; refusing to append/,
  );
}));

test('event sequence preflight rejects invalid vocabulary before creating a ledger', async () => withLedger(async root => {
  const ledgerFile = path.join(root, 'not-created', 'events.jsonl');
  assert.throws(() => preflightEventSequence([
    { event_id: 'event-0001', event_kind: 'gate_opened', run_id: 'run-1', gate_type: 'problem_representation', payload: {} },
    { event_id: 'event-0002', event_kind: 'driver_usage_recorded', run_id: 'run-1', gate_type: 'execution', payload: {} },
  ], { repositoryCommit: commit, policyVersion: 'test-v1' }), /event schema rejection.*event_kind/s);
  await assert.rejects(readFile(ledgerFile), /ENOENT/);
}));
