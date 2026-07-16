import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

const receiptSchema = JSON.parse(await readFile(new URL('../contracts/execution-receipt.schema.json', import.meta.url), 'utf8'));

function chars(value) { return Array.from(value).length; }
function nonNegative(value) { return Number.isFinite(value) && value >= 0; }

export function createExecutionReceipt(input) {
  const text = Buffer.isBuffer(input.result_bytes) ? input.result_bytes.toString('utf8') : String(input.result_bytes ?? '');
  const route = {
    profile: input.profile,
    provider: input.provider,
    model: input.model,
    thinking: input.thinking,
  };
  route.model_config_hash = sha256(canonical(route));
  const receipt = {
    schema_version: 1,
    kind: 'controller-execution-receipt',
    receipt_id: input.receipt_id || `receipt-${input.delegation_id}`,
    delegation_id: input.delegation_id,
    runtime: { name: input.runtime, version: input.runtime_version },
    lifecycle: {
      started_at: input.started_at,
      finished_at: input.finished_at,
      start_observed: Boolean(input.start_observed),
      end_observed: Boolean(input.end_observed),
      exit_code: input.exit_code ?? null,
      interrupted: Boolean(input.interrupted),
      stop_reason: input.stop_reason ?? null,
      runtime_error: input.runtime_error ?? null,
    },
    route,
    role_contract_hash: input.role_contract_hash,
    contract_hash: input.contract_hash,
    context_manifest_hash: input.context_manifest_hash,
    context_hash: input.context_hash,
    tools_hash: input.tools_hash,
    authority_hash: input.authority_hash,
    observed_tools: [...(input.observed_tools || [])].sort(),
    tool_calls: structuredClone(input.tool_calls || []),
    output_budget_chars: input.output_budget_chars,
    result: {
      text,
      hash: sha256(text),
      bytes: Buffer.byteLength(text),
      chars: chars(text),
      within_budget: chars(text) <= input.output_budget_chars,
    },
    usage: structuredClone(input.usage || { status: 'unknown' }),
    raw_events: {
      sha256: input.raw_events_hash,
      count: input.raw_event_count,
      artifact_ref: input.raw_events_ref || null,
    },
    receipt_hash: '',
  };
  resealReceipt(receipt);
  return receipt;
}

export function resealReceipt(receipt) {
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  return receipt;
}

export function verifyExecutionReceipt(receipt, expected = {}) {
  const errors = [];
  if (!receipt || typeof receipt !== 'object') return { ok: false, errors: ['receipt is not an object'] };
  errors.push(...validateSchema(receiptSchema, receipt).map(error => `receipt schema ${error}`));
  if (receipt.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt hash mismatch');
  for (const key of ['delegation_id', 'role_contract_hash', 'contract_hash', 'context_manifest_hash', 'context_hash', 'tools_hash', 'authority_hash', 'output_budget_chars']) {
    if (expected[key] !== undefined && receipt[key] !== expected[key]) errors.push(`${key} binding mismatch`);
  }
  for (const key of ['role_contract_hash', 'contract_hash', 'context_manifest_hash', 'context_hash', 'tools_hash', 'authority_hash']) {
    if (!/^[a-f0-9]{64}$/.test(receipt[key] || '')) errors.push(`${key} is not a SHA-256 binding`);
  }
  for (const key of ['profile', 'provider', 'model', 'thinking']) {
    if (expected[key] !== undefined && receipt.route?.[key] !== expected[key]) errors.push(`route ${key} mismatch`);
  }
  if (expected.observed_tools && canonical(receipt.observed_tools || []) !== canonical([...expected.observed_tools].sort())) errors.push('observed tool registry mismatch');
  const route = receipt.route ? { profile: receipt.route.profile, provider: receipt.route.provider, model: receipt.route.model, thinking: receipt.route.thinking } : null;
  if (!route || receipt.route.model_config_hash !== sha256(canonical(route))) errors.push('model configuration hash mismatch');
  if (!receipt.lifecycle?.start_observed || !receipt.lifecycle?.end_observed || receipt.lifecycle?.interrupted) errors.push('lifecycle is incomplete or interrupted');
  if (receipt.lifecycle?.stop_reason !== 'stop' || receipt.lifecycle?.runtime_error !== null) errors.push('runtime did not finish with a clean stop');
  if (receipt.lifecycle?.exit_code !== null && receipt.lifecycle?.exit_code !== 0) errors.push('runtime exit code is not successful');
  if (typeof receipt.result?.text !== 'string' || receipt.result.hash !== sha256(receipt.result?.text || '')) errors.push('result hash mismatch');
  if (!receipt.result?.text?.trim()) errors.push('result is empty');
  if (receipt.result?.bytes !== Buffer.byteLength(receipt.result?.text || '')) errors.push('result byte count mismatch');
  if (receipt.result?.chars !== chars(receipt.result?.text || '')) errors.push('result character count mismatch');
  const withinBudget = Number.isInteger(receipt.output_budget_chars) && receipt.output_budget_chars > 0 && receipt.result?.chars <= receipt.output_budget_chars;
  if (!withinBudget || receipt.result?.within_budget !== true) errors.push('result exceeded output budget');
  if (!/^[a-f0-9]{64}$/.test(receipt.raw_events?.sha256 || '') || !Number.isInteger(receipt.raw_events?.count) || receipt.raw_events.count < 1) errors.push('raw event binding is incomplete');
  for (const [index, call] of (receipt.tool_calls || []).entries()) {
    if (call.arguments_hash !== sha256(canonical(call.arguments || {}))) errors.push(`tool call ${index} arguments hash mismatch`);
    if (call.result_hash !== sha256(canonical(call.result || {}))) errors.push(`tool call ${index} result hash mismatch`);
    if (!['completed', 'rejected'].includes(call.status)) errors.push(`tool call ${index} status is invalid`);
  }
  const usage = receipt.usage || {};
  if (usage.status !== 'complete') errors.push('usage is incomplete');
  for (const key of ['input', 'output', 'cache_read', 'cache_write', 'reasoning', 'total', 'raw_event_count']) if (!nonNegative(usage[key])) errors.push(`usage ${key} is missing or invalid`);
  if (nonNegative(usage.input) && nonNegative(usage.output) && nonNegative(usage.cache_read) && nonNegative(usage.cache_write) && usage.total !== usage.input + usage.output + usage.cache_read + usage.cache_write) errors.push('usage total is inconsistent');
  if (!(usage.total > 0) || !(usage.output > 0)) errors.push('usage does not prove a completed provider response');
  if (Number.isInteger(usage.raw_event_count) && usage.raw_event_count > receipt.raw_events?.count) errors.push('usage references more events than captured');
  return { ok: errors.length === 0, errors: [...new Set(errors)], receipt };
}
