import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { atomicWrite, canonical, sha256 } from './canonical.mjs';
import { createExecutionReceipt, verifyExecutionReceipt } from './execution-receipt.mjs';

function iso(clock) { return clock().toISOString(); }

function assistantText(message) {
  if (!message) return '';
  if (typeof message === 'string') return message;
  if (typeof message.text === 'string') return message.text;
  if (!Array.isArray(message.content)) return '';
  return message.content.filter(item => item?.type === 'text' && typeof item.text === 'string').map(item => item.text).join('');
}

function usageIdentity(message) {
  return sha256(canonical({
    timestamp: message.timestamp ?? null,
    provider: message.provider ?? null,
    model: message.model ?? null,
    usage: message.usage,
  }));
}

function normalizeUsage(messageUsages, sessionStats) {
  const tokens = sessionStats?.tokens || null;
  const source = tokens ? {
    input: tokens.input,
    output: tokens.output,
    cache_read: tokens.cacheRead,
    cache_write: tokens.cacheWrite,
    reasoning: tokens.reasoning,
    total: tokens.total,
  } : messageUsages.reduce((sum, usage) => ({
    input: sum.input + Number(usage.input || 0),
    output: sum.output + Number(usage.output || 0),
    cache_read: sum.cache_read + Number(usage.cacheRead || 0),
    cache_write: sum.cache_write + Number(usage.cacheWrite || 0),
    reasoning: usage.reasoningTokens === undefined || sum.reasoning === null ? null : sum.reasoning + Number(usage.reasoningTokens),
    total: sum.total + Number(usage.totalTokens || 0),
  }), { input: 0, output: 0, cache_read: 0, cache_write: 0, reasoning: 0, total: 0 });
  const complete = source && messageUsages.length > 0 && source.total > 0 && source.output > 0 && ['input', 'output', 'cache_read', 'cache_write', 'reasoning', 'total'].every(key => Number.isFinite(source[key]) && source[key] >= 0);
  const costEvents = messageUsages.map(usage => usage.cost || null);
  const monetaryComplete = costEvents.length > 0 && costEvents.every(cost => cost && Number.isFinite(cost.total));
  return {
    status: complete ? 'complete' : messageUsages.length ? 'partial' : 'unknown',
    input: source?.input ?? null,
    output: source?.output ?? null,
    cache_read: source?.cache_read ?? null,
    cache_write: source?.cache_write ?? null,
    reasoning: source?.reasoning ?? null,
    total: source?.total ?? null,
    raw_event_count: messageUsages.length,
    monetary_status: monetaryComplete ? 'complete' : 'unknown',
    monetary_total: monetaryComplete ? costEvents.reduce((sum, cost) => sum + cost.total, 0) : null,
    currency: monetaryComplete ? 'USD' : null,
    raw_cost_events: costEvents,
  };
}

export function usageFromRawFrames(rawFrames) {
  const usages = [];
  const keys = new Set();
  let sessionStats = null;
  const capture = message => {
    if (message?.role !== 'assistant' || !message.usage) return;
    const key = usageIdentity(message);
    if (keys.has(key)) return;
    keys.add(key); usages.push(message.usage);
  };
  for (const row of rawFrames) {
    const frame = row?.frame || row;
    if (frame?.type === 'message_end') capture(frame.message);
    if (frame?.type === 'agent_end') for (const message of frame.messages || []) capture(message);
    if (frame?.type === 'response' && frame.command === 'get_session_stats' && frame.success) sessionStats = frame.data;
  }
  return normalizeUsage(usages, sessionStats);
}

class RpcSession {
  constructor(child, { timeoutMs, hostTools, clock, rawFrames, toolCalls, onRawFrame = null }) {
    this.child = child;
    this.timeoutMs = timeoutMs;
    this.hostTools = new Map(hostTools.map(tool => [tool.name, tool]));
    this.clock = clock;
    this.rawFrames = rawFrames;
    this.toolCalls = toolCalls;
    this.onRawFrame = onRawFrame;
    this.pending = new Map();
    this.activeHostTools = new Map();
    this.sequence = 0;
    this.buffer = '';
    this.stderr = '';
    this.agentStarted = false;
    this.agentEnded = false;
    this.messageUsages = [];
    this.messageUsageKeys = new Set();
    this.lastAssistantText = '';
    this.finalStopReason = null;
    this.runtimeError = null;
    this.exitCode = null;
    this.failure = null;
    this.controlledShutdown = false;
    this.completion = new Promise((resolve, reject) => { this.resolveCompletion = resolve; this.rejectCompletion = reject; });
    this.completion.catch(() => {});
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => this.consume(chunk));
    child.stderr.on('data', chunk => { this.stderr += chunk; });
    child.on('error', error => this.fail(error));
    child.on('exit', (code, signal) => {
      this.exitCode = code;
      if (!this.controlledShutdown && !this.agentEnded) this.fail(new Error(`OMP RPC exited before agent_end: code=${code} signal=${signal} stderr=${this.stderr.trim()}`));
    });
  }

  consume(chunk) {
    this.buffer += chunk;
    while (this.buffer.includes('\n')) {
      const at = this.buffer.indexOf('\n');
      const line = this.buffer.slice(0, at).trim();
      this.buffer = this.buffer.slice(at + 1);
      if (!line) continue;
      let frame;
      try { frame = JSON.parse(line); } catch { continue; }
      this.capture({ direction: 'in', captured_at: iso(this.clock), frame });
      this.onFrame(frame).catch(error => this.fail(error));
    }
  }

  async onFrame(frame) {
    if (frame.type === 'response' && this.pending.has(frame.id)) {
      const pending = this.pending.get(frame.id);
      this.pending.delete(frame.id); clearTimeout(pending.timer);
      if (frame.success) pending.resolve(frame.data);
      else pending.reject(new Error(`${frame.command || 'RPC'} failed: ${frame.error || 'unknown error'}`));
      return;
    }
    if (frame.type === 'response' && frame.success === false && this.pending.size > 0) {
      this.fail(new Error(`OMP RPC returned an uncorrelated unsuccessful response while ${this.pending.size} request(s) were pending: command=${frame.command || 'unknown'} id=${frame.id || 'missing'} error=${frame.error || 'unknown error'}`));
      return;
    }
    if (frame.type === 'agent_start') this.agentStarted = true;
    if (frame.type === 'prompt_result' && frame.agentInvoked === false) {
      this.fail(new Error('OMP prompt resolved local-only without an agent turn'));
    }
    if (frame.type === 'message_end' && frame.message?.role === 'assistant') {
      this.captureAssistant(frame.message);
    }
    if (frame.type === 'agent_end') {
      this.agentEnded = true;
      for (const message of frame.messages || []) if (message?.role === 'assistant') this.captureAssistant(message);
      this.resolveCompletion(frame);
    }
    if (frame.type === 'host_tool_call') this.startHostTool(frame);
    if (frame.type === 'host_tool_cancel') this.activeHostTools.get(frame.targetId)?.controller.abort();
  }

  captureAssistant(message) {
    const text = assistantText(message);
    if (text) this.lastAssistantText = text;
    if (message.stopReason) this.finalStopReason = message.stopReason;
    if (message.errorMessage) this.runtimeError = message.errorMessage;
    if (!message.usage) return;
    const key = usageIdentity(message);
    if (this.messageUsageKeys.has(key)) return;
    this.messageUsageKeys.add(key);
    this.messageUsages.push(message.usage);
  }

  startHostTool(frame) {
    const controller = new AbortController();
    const active = { controller, promise: null };
    active.promise = this.runHostTool(frame, controller)
      .catch(error => this.fail(error))
      .finally(() => this.activeHostTools.delete(frame.id));
    this.activeHostTools.set(frame.id, active);
  }

  async runHostTool(frame, controller) {
    const tool = this.hostTools.get(frame.toolName);
    const startedAt = iso(this.clock);
    let payload;
    let isError = false;
    try {
      if (!tool) throw new Error(`host tool is not authorized: ${frame.toolName}`);
      payload = await tool.execute(frame.arguments || {}, { signal: controller.signal });
    } catch (error) {
      isError = true; payload = { content: [{ type: 'text', text: error.message }] };
    }
    const cancelled = controller.signal.aborted;
    if (cancelled) isError = true;
    const normalized = payload?.content ? payload : { content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }] };
    this.toolCalls.push({
      tool_call_id: frame.id,
      name: frame.toolName,
      arguments: structuredClone(frame.arguments || {}),
      arguments_hash: sha256(canonical(frame.arguments || {})),
      result: structuredClone(normalized),
      result_hash: sha256(canonical(normalized)),
      started_at: startedAt,
      finished_at: iso(this.clock),
      status: isError ? 'rejected' : 'completed',
    });
    if (!cancelled) this.send({ type: 'host_tool_result', id: frame.id, isError, result: normalized });
  }

  async waitForHostTools() {
    while (this.activeHostTools.size) {
      await Promise.allSettled([...this.activeHostTools.values()].map(item => item.promise));
    }
  }

  request(type, fields = {}, timeoutMs = this.timeoutMs) {
    const id = `controller-${++this.sequence}-${type}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`OMP RPC ${type} timed out`)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.send({ id, type, ...fields });
    });
  }

  send(frame) {
    this.capture({ direction: 'out', captured_at: iso(this.clock), frame });
    this.child.stdin.write(`${JSON.stringify(frame)}\n`);
  }

  capture(item) {
    this.rawFrames.push(item);
    try { this.onRawFrame?.(item); }
    catch (error) { this.fail(error); }
  }

  fail(error) {
    if (!this.failure) this.failure = error;
    for (const active of this.activeHostTools.values()) active.controller.abort();
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.pending.clear();
    this.rejectCompletion(error);
  }

  shutdown() {
    this.controlledShutdown = true;
    this.child.stdin.end();
    this.child.kill();
  }
}

export class ExecutionRuntime {
  constructor({ launch, runtimeName = 'omp', runtimeVersion = '16.4.6', timeoutMs = 120000, clock = () => new Date() }) {
    this.launch = launch;
    this.runtimeName = runtimeName;
    this.runtimeVersion = runtimeVersion;
    this.timeoutMs = timeoutMs;
    this.clock = clock;
  }

  async execute(spec) {
    const absoluteDeadlines = spec.hardDeadlineAtMs !== undefined || spec.softDeadlineAtMs !== undefined;
    if (absoluteDeadlines
      && (!Number.isInteger(spec.hardDeadlineAtMs) || !Number.isInteger(spec.softDeadlineAtMs)
        || spec.softDeadlineAtMs >= spec.hardDeadlineAtMs)) {
      throw new Error('OMP absolute lifecycle deadlines are invalid');
    }
    if ((spec.softTimeoutMs !== undefined || absoluteDeadlines)
      && ((spec.softTimeoutMs !== undefined
        && (!Number.isInteger(spec.softTimeoutMs) || spec.softTimeoutMs <= 0 || spec.softTimeoutMs >= this.timeoutMs))
        || typeof spec.softTimeoutMessage !== 'string' || !spec.softTimeoutMessage.trim())) {
      throw new Error('OMP soft timeout requires a bounded warning before the hard timeout');
    }
    const startedAt = iso(this.clock);
    await mkdir(spec.runtimeRoot, { recursive: true });
    const rawRef = path.join(spec.runtimeRoot, `${spec.delegation_id}.events.jsonl`);
    if (spec.streamRawFrames === true) await writeFile(rawRef, '', { flag: 'wx' });
    const rawFrames = [];
    const toolCalls = [];
    let rpc;
    let observed = { provider: null, model: null, thinking: null };
    let sessionStats = null;
    let observedTools = [];
    let failure = null;
    const control = {
      steering_mode: spec.steeringMode || null,
      interrupt_mode: spec.interruptMode || null,
      hard_timeout_ms: null,
      soft_signal: {
        configured: spec.softTimeoutMs !== undefined || absoluteDeadlines,
        after_ms: spec.softTimeoutMs ?? null,
        type: spec.softTimeoutMs === undefined && !absoluteDeadlines ? null : 'steer',
        message_sha256: spec.softTimeoutMs === undefined && !absoluteDeadlines ? null : sha256(spec.softTimeoutMessage),
        sent: false,
        acknowledged: false,
      },
    };
    const child = spawn(this.launch.command, this.launch.args || [], {
      cwd: this.launch.cwd || process.cwd(),
      env: this.launch.env || process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    try {
      rpc = new RpcSession(child, {
        timeoutMs: this.timeoutMs,
        hostTools: spec.hostTools || [],
        clock: this.clock,
        rawFrames,
        toolCalls,
        onRawFrame: spec.streamRawFrames === true
          ? item => appendFileSync(rawRef, `${canonical(item)}\n`)
          : null,
      });
      const request = (type, fields = {}) => {
        const requestTimeoutMs = absoluteDeadlines
          ? Math.min(this.timeoutMs, spec.hardDeadlineAtMs - this.clock().getTime())
          : this.timeoutMs;
        if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs <= 0) {
          return Promise.reject(new Error(`OMP lifecycle deadline elapsed before RPC ${type}`));
        }
        return rpc.request(type, fields, requestTimeoutMs);
      };
      const state = await request('get_state');
      observed = { provider: state?.model?.provider ?? null, model: state?.model?.id ?? null, thinking: state?.thinkingLevel ?? null };
      if (observed.provider !== spec.provider || observed.model !== spec.model || observed.thinking !== spec.thinking) throw new Error(`actual runtime route mismatch: ${observed.provider}/${observed.model}:${observed.thinking}`);
      const ambientTools = (state?.dumpTools || []).map(tool => tool?.name).filter(Boolean).sort();
      if (ambientTools.length) throw new Error(`ambient OMP tools are present before controller registration: ${ambientTools.join(', ')}`);
      await request('set_auto_retry', { enabled: false });
      await request('set_auto_compaction', { enabled: false });
      if (spec.steeringMode) await request('set_steering_mode', { mode: spec.steeringMode });
      if (spec.interruptMode) await request('set_interrupt_mode', { mode: spec.interruptMode });
      const definitions = (spec.hostTools || []).map(({ execute: ignored, ...definition }) => definition);
      await request('set_host_tools', { tools: definitions });
      const governedState = await request('get_state');
      observedTools = (governedState?.dumpTools || []).map(tool => tool?.name).filter(Boolean).sort();
      const expectedTools = definitions.map(tool => tool.name).sort();
      if (canonical(observedTools) !== canonical(expectedTools)) throw new Error(`governed tool registry mismatch: expected ${expectedTools.join(', ') || 'none'}, observed ${observedTools.join(', ') || 'none'}`);
      if (spec.steeringMode && governedState?.steeringMode !== spec.steeringMode) {
        throw new Error(`governed steering mode mismatch: ${governedState?.steeringMode || 'unknown'}`);
      }
      if (spec.interruptMode && governedState?.interruptMode !== spec.interruptMode) {
        throw new Error(`governed interrupt mode mismatch: ${governedState?.interruptMode || 'unknown'}`);
      }
      const completion = rpc.completion;
      const promptAck = await request('prompt', { message: spec.prompt });
      if (promptAck?.agentInvoked === false) throw new Error('OMP prompt completed without an agent turn');
      const promptAcknowledgedAtMs = this.clock().getTime();
      const hardTimeoutMs = absoluteDeadlines
        ? spec.hardDeadlineAtMs - promptAcknowledgedAtMs
        : this.timeoutMs;
      const softTimeoutMs = absoluteDeadlines
        ? spec.softDeadlineAtMs - promptAcknowledgedAtMs
        : spec.softTimeoutMs;
      if (!Number.isInteger(hardTimeoutMs) || hardTimeoutMs <= 0
        || (softTimeoutMs !== undefined
          && (!Number.isInteger(softTimeoutMs) || softTimeoutMs <= 0 || softTimeoutMs >= hardTimeoutMs))) {
        throw new Error('OMP lifecycle deadline elapsed before prompt acknowledgement');
      }
      control.hard_timeout_ms = hardTimeoutMs;
      control.soft_signal.after_ms = softTimeoutMs ?? null;
      let softSignalPromise = null;
      const softSignal = softTimeoutMs === undefined ? null : setTimeout(() => {
        control.soft_signal.sent = true;
        control.soft_signal.sent_at = iso(this.clock);
        softSignalPromise = request('steer', { message: spec.softTimeoutMessage })
          .then(() => {
            control.soft_signal.acknowledged = true;
            control.soft_signal.acknowledged_at = iso(this.clock);
          })
          .catch(error => {
            control.soft_signal.error = error.message;
            rpc.fail(new Error(`OMP soft steer failed: ${error.message}`));
            throw error;
          });
        softSignalPromise.catch(() => {});
      }, softTimeoutMs);
      const watchdog = setTimeout(() => rpc.fail(new Error(`OMP did not emit agent_end within ${hardTimeoutMs}ms of the prompt acknowledgement`)), hardTimeoutMs);
      try {
        await completion;
        await rpc.waitForHostTools();
        if (rpc.failure) throw rpc.failure;
        if (softSignalPromise) await softSignalPromise;
      } finally {
        if (softSignal) clearTimeout(softSignal);
        clearTimeout(watchdog);
      }
      try { sessionStats = await request('get_session_stats'); } catch {}
    } catch (error) {
      failure = error;
    } finally {
      rpc?.shutdown();
    }
    const finishedAt = iso(this.clock);
    const rawText = rawFrames.map(item => canonical(item)).join('\n') + (rawFrames.length ? '\n' : '');
    if (spec.streamRawFrames === true) {
      const streamed = await readFile(rawRef, 'utf8');
      if (streamed !== rawText && !failure) failure = new Error('streamed OMP frames differ from finalized raw events');
    }
    await atomicWrite(rawRef, rawText);
    const usage = normalizeUsage(rpc?.messageUsages || [], sessionStats);
    const receipt = createExecutionReceipt({
      delegation_id: spec.delegation_id,
      profile: spec.profile,
      provider: observed.provider,
      model: observed.model,
      thinking: observed.thinking,
      role_contract_hash: spec.role_contract_hash,
      contract_hash: spec.contract_hash,
      context_manifest_hash: spec.context_manifest_hash,
      context_hash: spec.context_hash,
      tools_hash: spec.tools_hash,
      authority_hash: spec.authority_hash,
      observed_tools: observedTools,
      output_budget_chars: spec.output_budget_chars,
      runtime: this.runtimeName,
      runtime_version: this.runtimeVersion,
      started_at: startedAt,
      finished_at: finishedAt,
      start_observed: rpc?.agentStarted === true,
      end_observed: rpc?.agentEnded === true,
      exit_code: rpc?.exitCode ?? null,
      interrupted: Boolean(failure || !rpc?.agentEnded),
      stop_reason: rpc?.finalStopReason ?? null,
      runtime_error: rpc?.runtimeError ?? null,
      result_bytes: rpc?.lastAssistantText || '',
      usage,
      raw_events_hash: sha256(rawText),
      raw_event_count: rawFrames.length,
      raw_events_ref: rawRef,
      tool_calls: toolCalls,
    });
    const receiptRef = path.join(spec.runtimeRoot, `${spec.delegation_id}.receipt.json`);
    await atomicWrite(receiptRef, `${JSON.stringify(receipt, null, 2)}\n`);
    const verification = verifyExecutionReceipt(receipt, { ...spec, observed_tools: (spec.hostTools || []).map(tool => tool.name).sort() });
    return {
      status: !failure && verification.ok ? 'completed' : 'infrastructure_failed',
      receipt,
      receipt_ref: receiptRef,
      raw_events_ref: rawRef,
      verification,
      control,
      error: failure?.message || (verification.ok ? null : verification.errors.join('; ')),
    };
  }
}

export async function probeRuntimeAuthority({ launch, provider, model, thinking, hostTools = [], timeoutMs = 20000, clock = () => new Date() }) {
  const rawFrames = [];
  const toolCalls = [];
  const child = spawn(launch.command, launch.args || [], {
    cwd: launch.cwd || process.cwd(), env: launch.env || process.env,
    stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  const rpc = new RpcSession(child, { timeoutMs, hostTools, clock, rawFrames, toolCalls });
  try {
    const initial = await rpc.request('get_state');
    const observedRoute = { provider: initial?.model?.provider ?? null, model: initial?.model?.id ?? null, thinking: initial?.thinkingLevel ?? null };
    if (canonical(observedRoute) !== canonical({ provider, model, thinking })) throw new Error(`authority probe route mismatch: ${canonical(observedRoute)}`);
    const ambientTools = (initial?.dumpTools || []).map(tool => tool?.name).filter(Boolean).sort();
    if (ambientTools.length) throw new Error(`ambient OMP tools are present: ${ambientTools.join(', ')}`);
    await rpc.request('set_auto_retry', { enabled: false });
    await rpc.request('set_auto_compaction', { enabled: false });
    const definitions = hostTools.map(({ execute: ignored, ...definition }) => definition);
    await rpc.request('set_host_tools', { tools: definitions });
    const governed = await rpc.request('get_state');
    const observedTools = (governed?.dumpTools || []).map(tool => tool?.name).filter(Boolean).sort();
    const expectedTools = definitions.map(tool => tool.name).sort();
    if (canonical(observedTools) !== canonical(expectedTools)) throw new Error(`authority probe tool mismatch: expected ${expectedTools.join(', ') || 'none'}, observed ${observedTools.join(', ') || 'none'}`);
    return { status: 'pass', route: observedRoute, ambient_tools: ambientTools, governed_tools: observedTools, auto_retry: false, auto_compaction: false, model_call_started: false, raw_frame_count: rawFrames.length };
  } finally {
    rpc.shutdown();
    if (child.exitCode === null) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 2000);
        child.once('exit', () => { clearTimeout(timer); resolve(); });
      });
    }
  }
}

export function buildOmpRpcLaunch({ ompBin, cwd, model, thinking, systemPromptFile, configFile, extensionFile, env = process.env }) {
  const [provider, ...modelParts] = model.split('/');
  if (!provider || !modelParts.length) throw new Error('OMP model must be provider/model');
  return {
    command: ompBin,
    cwd,
    env,
    args: [
      '--mode', 'rpc', '--no-session', '--no-skills', '--no-rules', '--no-tools', '--no-lsp', '--no-title',
      '--cwd', cwd,
      '--model', model,
      '--thinking', thinking,
      '--system-prompt', systemPromptFile,
      ...(configFile ? ['--config', configFile] : []),
      ...(extensionFile ? ['--extension', extensionFile] : []),
    ],
  };
}
