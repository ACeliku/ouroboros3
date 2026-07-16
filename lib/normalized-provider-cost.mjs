import { readFile } from 'node:fs/promises';
import { canonical, sha256 } from './canonical.mjs';

const canonicalRoutes = JSON.parse(await readFile(new URL('../registry/routes.json', import.meta.url), 'utf8'));
const expectedRouteModels = new Map([
  ['luna', 'gpt-5.6-luna'],
  ['terra', 'gpt-5.6-terra'],
  ['sol', 'gpt-5.6-sol'],
]);

export const NORMALIZED_PROVIDER_COST_POLICY_REF = 'registry/routes.json';
export const NORMALIZED_PROVIDER_COST_POLICY_HASH = sha256(canonical(canonicalRoutes));

function whole(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function ratesByModel(policy) {
  if (!Array.isArray(policy?.routes)) return {};
  return Object.fromEntries(policy.routes
    .filter(route => route && typeof route === 'object' && typeof route.model === 'string')
    .map(route => [route.model, route.rates]));
}

export function validateNormalizedProviderCostPolicy(policy) {
  const errors = [];
  try {
    if (sha256(canonical(policy)) !== NORMALIZED_PROVIDER_COST_POLICY_HASH) errors.push('normalized cost policy hash mismatch');
  } catch {
    errors.push('normalized cost policy is not canonical JSON');
  }
  if (policy?.schema_version !== 1
    || policy?.kind !== 'phoenix-routes-v1'
    || policy?.registry_id !== 'phoenix-routes-v1'
    || policy?.currency !== 'USD' || policy?.unit !== 'per_million_tokens'
    || policy?.routing_rule !== 'categorical-routes') {
    errors.push('normalized cost policy identity mismatch');
  }
  if (policy?.source_ref !== 'archive.json#config/normalized-provider-cost-v1.json'
    || !/^[a-f0-9]{64}$/.test(policy?.source_record_sha256 || '')) {
    errors.push('normalized cost provenance binding mismatch');
  }

  const routes = Array.isArray(policy?.routes) ? policy.routes : [];
  const routeIds = new Set();
  const models = new Set();
  if (routes.length !== expectedRouteModels.size) errors.push('normalized cost route count mismatch');
  for (const route of routes) {
    if (routeIds.has(route?.route_id)) errors.push(`duplicate normalized cost route ${route?.route_id}`);
    if (models.has(route?.model)) errors.push(`duplicate normalized cost model ${route?.model}`);
    routeIds.add(route?.route_id);
    models.add(route?.model);
    if (expectedRouteModels.get(route?.route_id) !== route?.model || route?.provider !== 'openai-codex') {
      errors.push(`normalized cost route identity mismatch: ${route?.route_id || 'missing'}`);
    }
    const rates = route?.rates;
    if (!rates || typeof rates !== 'object' || Array.isArray(rates)
      || canonical(Object.keys(rates).sort()) !== canonical(['cache_read', 'cache_write', 'input', 'output'])
      || !Object.values(rates).every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
      errors.push(`normalized cost route rates are invalid: ${route?.route_id || 'missing'}`);
    }
  }
  try {
    if (canonical(ratesByModel(policy)) !== canonical(ratesByModel(canonicalRoutes))) errors.push('normalized cost rate mismatch');
  } catch {
    errors.push('normalized cost rates are not canonical JSON');
  }
  return [...new Set(errors)];
}

export function projectNormalizedProviderCost(policy, usage) {
  const model = usage?.model;
  const rates = ratesByModel(policy)[model];
  const quantities = {
    input: usage?.input,
    output: usage?.output,
    cache_read: usage?.cache_read,
    cache_write: usage?.cache_write,
  };
  const errors = validateNormalizedProviderCostPolicy(policy);
  if (!rates) errors.push(`unpriced model: ${model || 'missing'}`);
  for (const [name, value] of Object.entries(quantities)) {
    if (!whole(value)) errors.push(`invalid ${name} token quantity`);
  }
  if (errors.length) return { status: 'unknown', model: model || null, total_usd: null, errors };
  const components = Object.fromEntries(Object.entries(quantities).map(([name, tokens]) => [name, {
    tokens,
    rate_per_million_usd: rates[name],
    cost_usd: (tokens * rates[name]) / 1_000_000,
  }]));
  const total = Object.values(components).reduce((sum, component) => sum + component.cost_usd, 0);
  return {
    status: 'complete',
    policy_ref: NORMALIZED_PROVIDER_COST_POLICY_REF,
    policy_canonical_sha256: NORMALIZED_PROVIDER_COST_POLICY_HASH,
    model,
    currency: 'USD',
    components,
    total_usd: total,
    actual_subscription_spend_status: 'unknown',
    errors: [],
  };
}

export function projectNativeCodexUsage(policy, model, usage) {
  if (!whole(usage?.input_tokens) || !whole(usage?.cached_input_tokens)
    || usage.cached_input_tokens > usage.input_tokens || !whole(usage?.output_tokens)) {
    return { status: 'unknown', model: model || null, total_usd: null, errors: ['invalid native Codex usage'] };
  }
  return projectNormalizedProviderCost(policy, {
    model,
    input: usage.input_tokens - usage.cached_input_tokens,
    cache_read: usage.cached_input_tokens,
    cache_write: 0,
    output: usage.output_tokens,
  });
}

export function projectOmpReceiptUsage(policy, receipt) {
  if (receipt?.usage?.status !== 'complete') {
    return { status: 'unknown', model: receipt?.route?.model || null, total_usd: null, errors: ['incomplete OMP receipt usage'] };
  }
  return projectNormalizedProviderCost(policy, {
    model: receipt?.route?.model,
    input: receipt.usage.input,
    cache_read: receipt.usage.cache_read,
    cache_write: receipt.usage.cache_write,
    output: receipt.usage.output,
  });
}

export function projectOmpReceipts(policy, receipts) {
  if (!Array.isArray(receipts) || receipts.length === 0) {
    return { status: 'unknown', total_usd: null, requests: [], errors: ['missing OMP receipts'] };
  }
  const requests = receipts.map(receipt => ({
    receipt_hash: receipt?.receipt_hash || null,
    ...projectOmpReceiptUsage(policy, receipt),
  }));
  const errors = requests.flatMap((request, index) => request.errors.map(error => `request ${index + 1}: ${error}`));
  return {
    status: errors.length ? 'unknown' : 'complete',
    policy_ref: NORMALIZED_PROVIDER_COST_POLICY_REF,
    policy_canonical_sha256: NORMALIZED_PROVIDER_COST_POLICY_HASH,
    currency: 'USD',
    total_usd: errors.length ? null : requests.reduce((sum, request) => sum + request.total_usd, 0),
    requests,
    actual_subscription_spend_status: 'unknown',
    errors,
  };
}
