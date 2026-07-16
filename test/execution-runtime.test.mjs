import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { ExecutionRuntime } from '../lib/execution-runtime.mjs';
import { verifyExecutionReceipt } from '../lib/execution-receipt.mjs';

test('interrupted OMP lifecycle is retained as infrastructure failure and never admitted', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-test-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'interrupt'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 3000,
    });
    const expected = {
      delegation_id: 'delegation-interrupt', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({ ...expected, prompt: 'return json', runtimeRoot: root, hostTools: [] });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.equal(outcome.receipt.lifecycle.end_observed, false);
    assert.equal(verifyExecutionReceipt(outcome.receipt, expected).ok, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('complete fake RPC lifecycle produces an admitted controller receipt', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-success-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'success'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 3000,
    });
    const expected = {
      delegation_id: 'delegation-success', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({ ...expected, prompt: 'return json', runtimeRoot: root, hostTools: [], streamRawFrames: true });
    assert.equal(outcome.status, 'completed');
    assert.equal((await readFile(outcome.raw_events_ref, 'utf8')).split('\n').filter(Boolean).length, outcome.receipt.raw_events.count);
    assert.equal(outcome.receipt.result.text, '{"status":"completed"}');
    assert.equal(outcome.receipt.usage.monetary_status, 'complete');
    assert.equal(outcome.receipt.usage.raw_event_count, 1);
    assert.equal(outcome.receipt.usage.monetary_total, 0.01);
    assert.equal(verifyExecutionReceipt(outcome.receipt, expected).ok, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('agent_end with provider error, empty result, and zero usage is infrastructure failure', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-provider-error-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'provider-error'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 3000,
    });
    const expected = {
      delegation_id: 'delegation-provider-error', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({ ...expected, prompt: 'return json', runtimeRoot: root, hostTools: [] });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.equal(outcome.receipt.lifecycle.stop_reason, 'error');
    assert.equal(outcome.receipt.lifecycle.runtime_error, 'usage_limit_reached');
    assert.equal(outcome.receipt.usage.status, 'partial');
    assert.equal(verifyExecutionReceipt(outcome.receipt, expected).ok, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('ambient OMP tool discovery fails before the worker prompt', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-ambient-tool-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'ambient-tool'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 3000,
    });
    const expected = {
      delegation_id: 'delegation-ambient-tool', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({ ...expected, prompt: 'must not be sent', runtimeRoot: root, hostTools: [] });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.match(outcome.error, /ambient OMP tools.*generate_image/);
    assert.equal(outcome.receipt.lifecycle.start_observed, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('an uncorrelated unsuccessful RPC response fails pending control without waiting for its deadline', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-uncorrelated-error-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'uncorrelated-control-error'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 3000,
    });
    const expected = {
      delegation_id: 'delegation-uncorrelated-error', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const started = Date.now();
    const outcome = await runtime.execute({
      ...expected,
      prompt: 'must not reach the model',
      runtimeRoot: root,
      hostTools: [{
        name: 'phoenix_web_search',
        label: 'Web search',
        description: 'Bounded search.',
        parameters: { type: 'object', additionalProperties: false, properties: {} },
        execute: async () => 'unused',
      }],
    });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.match(outcome.error, /uncorrelated unsuccessful response.*command=parse.*id=missing/);
    assert.ok(Date.now() - started < 1000);
    assert.equal(outcome.receipt.lifecycle.start_observed, false);
    assert.equal(outcome.receipt.usage.status, 'unknown');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a hung OMP session is failed by the completion watchdog', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-hang-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'hang'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 1000,
    });
    const expected = {
      delegation_id: 'delegation-hang', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({ ...expected, prompt: 'never completes', runtimeRoot: root, hostTools: [] });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.match(outcome.error, /agent_end within/);
    assert.equal(outcome.receipt.lifecycle.end_observed, false);
    assert.equal(outcome.receipt.lifecycle.interrupted, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a bounded OMP session records one soft steer and can complete before its hard cap', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-steer-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'steer-success'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 1000,
    });
    const expected = {
      delegation_id: 'delegation-steer', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({
      ...expected,
      prompt: 'complete after warning',
      runtimeRoot: root,
      hostTools: [],
      streamRawFrames: true,
      steeringMode: 'one-at-a-time',
      interruptMode: 'immediate',
      softTimeoutMs: 50,
      softTimeoutMessage: 'return the required result now',
    });
    assert.equal(outcome.status, 'completed');
    assert.equal(outcome.control.soft_signal.sent, true);
    assert.equal(outcome.control.soft_signal.acknowledged, true);
    const frames = (await readFile(outcome.raw_events_ref, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    const steers = frames.filter(row => row.direction === 'out' && row.frame?.type === 'steer');
    assert.equal(steers.length, 1);
    assert.equal(frames.some(row => row.direction === 'in'
      && row.frame?.type === 'response' && row.frame?.id === steers[0].frame.id
      && row.frame?.command === 'steer' && row.frame?.success === true), true);
    assert.equal(verifyExecutionReceipt(outcome.receipt, expected).ok, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('absolute lifecycle deadlines deduct RPC startup before scheduling control timers', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-absolute-steer-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'absolute-steer-success'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 2000,
    });
    const expected = {
      delegation_id: 'delegation-absolute-steer', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const allocatedAt = Date.now();
    const outcome = await runtime.execute({
      ...expected,
      prompt: 'complete after an absolute warning',
      runtimeRoot: root,
      hostTools: [],
      steeringMode: 'one-at-a-time',
      interruptMode: 'immediate',
      hardDeadlineAtMs: allocatedAt + 1200,
      softDeadlineAtMs: allocatedAt + 500,
      softTimeoutMessage: 'return the required result now',
    });
    assert.equal(outcome.status, 'completed');
    assert.ok(outcome.control.hard_timeout_ms <= 1100);
    assert.ok(outcome.control.soft_signal.after_ms <= 400);
    assert.equal(outcome.control.hard_timeout_ms - outcome.control.soft_signal.after_ms, 700);
    assert.equal(outcome.control.soft_signal.sent, true);
    assert.equal(outcome.control.soft_signal.acknowledged, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('absolute lifecycle deadlines also bound stalled pre-prompt RPC control', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-absolute-setup-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'absolute-setup-hang'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 2000,
    });
    const expected = {
      delegation_id: 'delegation-absolute-setup', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const allocatedAt = Date.now();
    const startedAt = Date.now();
    const outcome = await runtime.execute({
      ...expected,
      prompt: 'must not reach the model',
      runtimeRoot: root,
      hostTools: [],
      steeringMode: 'one-at-a-time',
      interruptMode: 'immediate',
      hardDeadlineAtMs: allocatedAt + 250,
      softDeadlineAtMs: allocatedAt + 150,
      softTimeoutMessage: 'return the required result now',
    });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.match(outcome.error, /OMP RPC get_state timed out/);
    assert.ok(Date.now() - startedAt < 1000);
    assert.equal(outcome.receipt.lifecycle.start_observed, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a steered host-tool cancellation cannot leave controller work running after completion', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-steer-tool-'));
  try {
    let toolSettled = false;
    const hostTools = [{
      name: 'slow_host',
      label: 'Slow host tool',
      description: 'Deterministic cancellation witness.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      execute: async () => {
        await new Promise(resolve => setTimeout(resolve, 120));
        toolSettled = true;
        return 'settled';
      },
    }];
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'steer-tool'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 1000,
    });
    const expected = {
      delegation_id: 'delegation-steer-tool', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const started = Date.now();
    const outcome = await runtime.execute({
      ...expected,
      prompt: 'call the host and stop after warning',
      runtimeRoot: root,
      hostTools,
      steeringMode: 'one-at-a-time',
      interruptMode: 'immediate',
      softTimeoutMs: 30,
      softTimeoutMessage: 'return now',
    });
    assert.equal(outcome.status, 'completed');
    assert.equal(toolSettled, true);
    assert.ok(Date.now() - started >= 120);
    assert.equal(outcome.receipt.tool_calls.length, 1);
    assert.equal(outcome.receipt.tool_calls[0].status, 'rejected');
    const frames = (await readFile(outcome.raw_events_ref, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(frames.some(row => row.direction === 'in'
      && row.frame?.type === 'host_tool_cancel' && row.frame?.targetId === 'host-1'), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('soft steering does not make a missing agent_end admissible at the hard cap', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-steer-hang-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'hang'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 150,
    });
    const expected = {
      delegation_id: 'delegation-steer-hang', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({
      ...expected,
      prompt: 'ignore warning',
      runtimeRoot: root,
      hostTools: [],
      steeringMode: 'one-at-a-time',
      interruptMode: 'immediate',
      softTimeoutMs: 30,
      softTimeoutMessage: 'return now',
    });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.equal(outcome.control.soft_signal.sent, true);
    assert.equal(outcome.control.soft_signal.acknowledged, true);
    assert.equal(outcome.receipt.lifecycle.end_observed, false);
    assert.equal(verifyExecutionReceipt(outcome.receipt, expected).ok, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a local-only prompt resolution is an infrastructure failure, not a completion', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mythipi-runtime-local-only-'));
  try {
    const runtime = new ExecutionRuntime({
      launch: { command: process.execPath, args: [path.resolve('test/fixtures/fake-omp-rpc.mjs'), 'local-only'] },
      runtimeName: 'omp-test', runtimeVersion: '16.4.6-test', timeoutMs: 3000,
    });
    const expected = {
      delegation_id: 'delegation-local-only', profile: 'phoenix_scout', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'medium',
      role_contract_hash: '1'.repeat(64), contract_hash: 'a'.repeat(64), context_manifest_hash: 'b'.repeat(64), context_hash: 'c'.repeat(64), tools_hash: 'd'.repeat(64), authority_hash: '2'.repeat(64), output_budget_chars: 4000,
    };
    const outcome = await runtime.execute({ ...expected, prompt: 'resolves local-only', runtimeRoot: root, hostTools: [] });
    assert.equal(outcome.status, 'infrastructure_failed');
    assert.match(outcome.error, /local-only without an agent turn/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
