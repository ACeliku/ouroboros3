import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

const schema = JSON.parse(await readFile(new URL(
  '../contracts/complete-cost-vector.schema.json',
  import.meta.url,
), 'utf8'));

const LEGACY_HUMAN_RATE_SOURCE_REF = 'knowledge-packets/kp-002-delegation-economics/evidence/phase2-human-rate-sources.json';
const BOUNDED_HUMAN_RATE_SOURCE_REF = 'fixtures/s4b-complete-cost/phase2-human-rate-sources.json';

const requiredCategories = {
  single_delegated: [
    'delegated_worker_inference',
    'delegated_controller_tools',
    'delegated_verification',
    'human_attention',
  ],
  paired: [
    'direct_driver_inference',
    'direct_controller_tools',
    'direct_verification',
    'delegated_worker_inference',
    'delegated_driver_integration',
    'delegated_controller_tools',
    'delegated_verification',
    'human_attention',
  ],
};

const providerCategories = new Set([
  'direct_driver_inference',
  'delegated_worker_inference',
  'delegated_driver_integration',
]);

const controllerCategories = new Set([
  'direct_controller_tools',
  'direct_verification',
  'delegated_controller_tools',
  'delegated_verification',
]);

const expectedBranch = new Map([
  ['direct_driver_inference', 'direct'],
  ['direct_controller_tools', 'direct'],
  ['direct_verification', 'direct'],
  ['delegated_worker_inference', 'delegated'],
  ['delegated_driver_integration', 'delegated'],
  ['delegated_controller_tools', 'delegated'],
  ['delegated_verification', 'delegated'],
  ['human_attention', 'shared'],
]);

function finiteNonnegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function sameNumber(left, right) {
  if (!finiteNonnegative(left) || !finiteNonnegative(right)) return false;
  return Math.abs(left - right) <= Math.max(1e-12, Math.abs(right) * 1e-10);
}

export function completeCostPolicyHash(policy) {
  return sha256(canonical(policy));
}

export function verifyCompleteCostPolicy(policy, sourceBytes) {
  const errors = [];
  let sourceRecord = null;
  if (policy?.schema_version !== 1 || policy?.policy_version !== 'phase2-complete-cost-v1' || policy?.currency !== 'USD') {
    errors.push('complete-cost policy identity is invalid');
  }
  if (typeof policy?.source_record_ref !== 'string' || !/^[a-f0-9]{64}$/.test(policy?.source_record_sha256 || '')) {
    errors.push('complete-cost policy source binding is incomplete');
  } else if (!sourceBytes || sha256(sourceBytes) !== policy.source_record_sha256) {
    errors.push('complete-cost policy source record hash mismatch');
  } else {
    try { sourceRecord = JSON.parse(Buffer.from(sourceBytes).toString('utf8')); }
    catch (error) { errors.push(`complete-cost policy source record is invalid JSON: ${error.message}`); }
  }
  if (policy?.local_marginal_monetary_cost !== 0) {
    errors.push('complete-cost policy local monetary rule is not admitted');
  }
  try { humanUsdPerSecond(policy); }
  catch (error) { errors.push(error.message); }
  if (sourceRecord) {
    const rate = policy?.human_rate || {};
    if (sourceRecord.kind !== 'human-cost-rate-source-record'
      || !sameNumber(rate.monthly_wage_mkd, sourceRecord.wage?.value_mkd)
      || !sameNumber(rate.hours_per_week, sourceRecord.working_time?.hours_per_week)
      || !sameNumber(rate.weeks_per_year, 52)
      || !sameNumber(rate.months_per_year, 12)
      || !sameNumber(rate.usd_mkd_middle_rate, sourceRecord.foreign_exchange?.middle_rate_mkd)) {
      errors.push('complete-cost policy human rate differs from the source record');
    } else if (!sameNumber(humanUsdPerSecond(policy), sourceRecord.derived_rate?.usd_per_second)) {
      errors.push('complete-cost policy derived human rate differs from the source record');
    }
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

export async function loadCompleteCostPolicy(policyRef, { root = process.cwd() } = {}) {
  const repositoryRoot = path.resolve(root);
  const repositoryRealRoot = await realpath(repositoryRoot);
  const resolveBounded = (reference, label) => {
    if (typeof reference !== 'string' || !reference || path.isAbsolute(reference)) {
      throw new Error(`${label} must be a repository-relative path`);
    }
    const resolved = path.resolve(repositoryRoot, reference);
    const relative = path.relative(repositoryRoot, resolved);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error(`${label} escapes the repository root`);
    }
    return resolved;
  };
  const readBounded = async (file, label) => {
    const stat = await lstat(file);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(`${label} is not a regular file`);
    const realFile = await realpath(file);
    const relative = path.relative(repositoryRealRoot, realFile);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error(`${label} resolves outside the repository root`);
    }
    return readFile(file);
  };
  const policyFile = resolveBounded(policyRef, 'complete-cost policy reference');
  const policy = JSON.parse((await readBounded(policyFile, 'complete-cost policy')).toString('utf8'));
  if (typeof policy.source_record_ref !== 'string' || !/^[a-f0-9]{64}$/.test(policy.source_record_sha256 || '')) {
    throw new Error('complete-cost policy source binding is incomplete');
  }
  if (policy.source_record_ref !== LEGACY_HUMAN_RATE_SOURCE_REF) {
    throw new Error('complete-cost policy source reference is not admitted');
  }
  const sourceFile = resolveBounded(BOUNDED_HUMAN_RATE_SOURCE_REF, 'complete-cost source fixture');
  const sourceBytes = await readBounded(sourceFile, 'complete-cost source fixture');
  const verification = verifyCompleteCostPolicy(policy, sourceBytes);
  if (!verification.valid) throw new Error(verification.errors.join('; '));
  return policy;
}

export function humanUsdPerSecond(policy) {
  const rate = policy?.human_rate || {};
  const values = [
    rate.monthly_wage_mkd,
    rate.hours_per_week,
    rate.weeks_per_year,
    rate.months_per_year,
    rate.usd_mkd_middle_rate,
  ];
  if (!values.every(value => typeof value === 'number' && Number.isFinite(value) && value > 0)) {
    throw new Error('complete-cost policy human rate is incomplete');
  }
  const hoursPerMonth = rate.hours_per_week * rate.weeks_per_year / rate.months_per_year;
  return (rate.monthly_wage_mkd / hoursPerMonth / rate.usd_mkd_middle_rate) / 3600;
}

export function verifyCompleteCostVector(vector, policy, expected = {}) {
  if (!vector || typeof vector !== 'object' || Array.isArray(vector)) {
    return {
      valid: false,
      errors: ['complete cost vector missing'],
      vector_id: null,
      topology: null,
      shared_usd: null,
      direct_usd: null,
      delegated_usd: null,
    };
  }
  const errors = validateSchema(schema, vector).map(error => `schema ${error}`);
  if (!policy || typeof policy !== 'object') errors.push('cost policy is required');
  const policyHash = policy && typeof policy === 'object' ? completeCostPolicyHash(policy) : null;
  if (vector?.bindings?.cost_policy_hash !== policyHash) errors.push('cost policy hash mismatch');
  if (expected.runId && vector?.run_id !== expected.runId) errors.push('cost vector run binding mismatch');
  if (expected.taskId && vector?.task_id !== expected.taskId) errors.push('cost vector task binding mismatch');
  if (expected.taskHash && vector?.bindings?.task_hash !== expected.taskHash) errors.push('cost vector task hash mismatch');
  if (expected.repositoryCommit && vector?.bindings?.repository_commit !== expected.repositoryCommit) errors.push('cost vector repository commit mismatch');
  if (expected.runAuditHash && vector?.bindings?.run_audit_hash !== expected.runAuditHash) errors.push('cost vector run audit mismatch');
  if (vector?.audit?.vector_payload_hash !== hashObject(vector || {}, ['audit'])) errors.push('cost vector payload hash mismatch');

  const required = requiredCategories[vector?.topology] || [];
  const components = Array.isArray(vector?.components) ? vector.components : [];
  const seenCategories = new Set();
  const seenIds = new Set();
  let humanRate = null;
  try { humanRate = humanUsdPerSecond(policy); }
  catch (error) { errors.push(error.message); }

  for (const component of components) {
    if (seenIds.has(component.component_id)) errors.push(`duplicate cost component id ${component.component_id}`);
    seenIds.add(component.component_id);
    if (seenCategories.has(component.category)) errors.push(`duplicate cost category ${component.category}`);
    seenCategories.add(component.category);
    if (expectedBranch.get(component.category) !== component.branch) errors.push(`${component.category}: branch mismatch`);
    if (component.source?.evidence_sha256 !== sha256(canonical(component.source?.evidence || {}))) {
      errors.push(`${component.category}: source evidence hash mismatch`);
    }

    const evidence = component.source?.evidence || {};
    if (providerCategories.has(component.category)) {
      const bundle = Array.isArray(evidence.receipts);
      if (component.source?.kind !== 'execution_receipt') errors.push(`${component.category}: provider source must be execution receipt evidence`);
      if (bundle) {
        const receipts = evidence.receipts;
        const expected = [
          ['think_scout', 'phoenix_scout'],
          ['think_falsifier', 'phoenix_falsifier'],
          ['think_test_adversary', 'phoenix_test_adversary'],
        ];
        if (component.category !== 'delegated_worker_inference'
          || evidence.receipt_count !== 3
          || !Array.isArray(receipts)
          || receipts.length !== 3
          || canonical(receipts.map(item => [item.stage_id, item.profile])) !== canonical(expected)
          || evidence.receipt_bundle_sha256 !== sha256(canonical(receipts))
          || new Set(receipts.map(item => item.receipt_hash)).size !== receipts.length
          || receipts.some(item => !/^[a-f0-9]{64}$/.test(item.receipt_hash || '')
            || !/^[a-f0-9]{64}$/.test(item.receipt_artifact_sha256 || '')
            || !/^[a-f0-9]{64}$/.test(item.raw_events_sha256 || '')
            || item.receipt_admitted !== true
            || item.monetary_status !== 'complete'
            || !finiteNonnegative(item.total_reported_tokens)
            || !Array.isArray(item.raw_cost_events)
            || item.raw_cost_events.length === 0)) {
          errors.push(`${component.category}: receipt bundle evidence is invalid`);
        } else {
          const flattened = receipts.flatMap((receipt, receiptOrdinal) => receipt.raw_cost_events.map((event, eventOrdinal) => ({
            ...event,
            receipt_hash: receipt.receipt_hash,
            receipt_ordinal: receiptOrdinal,
            event_ordinal: eventOrdinal,
          })));
          if (canonical(flattened) !== canonical(evidence.raw_cost_events)
            || !sameNumber(receipts.reduce((sum, item) => sum + item.total_reported_tokens, 0), evidence.total_reported_tokens)) {
            errors.push(`${component.category}: receipt bundle aggregate mismatch`);
          }
        }
      } else {
        if (!/^[a-f0-9]{64}$/.test(evidence.receipt_hash || '')) errors.push(`${component.category}: receipt hash missing`);
        if (evidence.receipt_admitted !== true) errors.push(`${component.category}: receipt is not admitted`);
      }
      if (evidence.monetary_status !== 'complete') errors.push(`${component.category}: provider monetary status is incomplete`);
      if (!Array.isArray(evidence.raw_cost_events) || evidence.raw_cost_events.length === 0
        || !evidence.raw_cost_events.every(event => finiteNonnegative(event?.total) && event?.currency === 'USD')) {
        errors.push(`${component.category}: raw provider cost events are incomplete`);
      } else {
        const total = evidence.raw_cost_events.reduce((sum, event) => sum + event.total, 0);
        if (!sameNumber(component.monetary?.amount, total)) errors.push(`${component.category}: provider cost total mismatch`);
      }
      if (component.quantity?.unit !== 'reported_tokens'
        || !sameNumber(component.quantity?.value, evidence.total_reported_tokens)) {
        errors.push(`${component.category}: reported token quantity mismatch`);
      }
      if (component.monetary?.derivation !== 'provider_reported_raw_events') errors.push(`${component.category}: provider derivation mismatch`);
    } else if (controllerCategories.has(component.category)) {
      if (component.source?.kind !== 'controller_measurement') errors.push(`${component.category}: controller source mismatch`);
      if (!/^[a-f0-9]{64}$/.test(evidence.event_hash || '')) errors.push(`${component.category}: controller event hash missing`);
      if (component.quantity?.unit !== 'milliseconds' || !sameNumber(component.quantity?.value, evidence.latency_ms)) {
        errors.push(`${component.category}: controller latency mismatch`);
      }
      if (component.monetary?.derivation !== 'frozen_zero_marginal_policy'
        || !sameNumber(component.monetary?.amount, policy?.local_marginal_monetary_cost)) {
        errors.push(`${component.category}: local monetary policy mismatch`);
      }
    } else if (component.category === 'human_attention') {
      if (component.source?.kind !== 'owner_input') errors.push('human_attention: source must be owner input');
      if (!/^[a-f0-9]{64}$/.test(evidence.input_hash || '')) errors.push('human_attention: input hash missing');
      if (component.quantity?.unit !== 'seconds' || !sameNumber(component.quantity?.value, evidence.human_seconds)) {
        errors.push('human_attention: raw seconds mismatch');
      }
      const expectedAmount = humanRate === null ? null : component.quantity?.value * humanRate;
      if (expectedAmount === null || component.monetary?.derivation !== 'human_wage_rate'
        || !sameNumber(component.monetary?.amount, expectedAmount)) {
        errors.push('human_attention: wage conversion mismatch');
      }
    }
  }

  for (const category of required) if (!seenCategories.has(category)) errors.push(`missing required cost category ${category}`);
  for (const category of seenCategories) if (!required.includes(category)) errors.push(`unexpected cost category ${category}`);

  const sumBranch = branch => components
    .filter(component => component.branch === branch)
    .reduce((sum, component) => sum + (finiteNonnegative(component.monetary?.amount) ? component.monetary.amount : 0), 0);
  const sharedUsd = sumBranch('shared');
  const directUsd = vector?.topology === 'paired' ? sumBranch('direct') + sharedUsd : null;
  const delegatedUsd = sumBranch('delegated') + sharedUsd;
  if (!sameNumber(vector?.totals?.shared_usd, sharedUsd)) errors.push('shared cost total mismatch');
  if (directUsd === null ? vector?.totals?.direct_usd !== null : !sameNumber(vector?.totals?.direct_usd, directUsd)) errors.push('direct cost total mismatch');
  if (!sameNumber(vector?.totals?.delegated_usd, delegatedUsd)) errors.push('delegated cost total mismatch');

  return {
    valid: errors.length === 0,
    errors: [...new Set(errors)],
    vector_id: vector?.vector_id || null,
    topology: vector?.topology || null,
    shared_usd: errors.length ? null : sharedUsd,
    direct_usd: errors.length ? null : directUsd,
    delegated_usd: errors.length ? null : delegatedUsd,
  };
}
