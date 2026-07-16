import { hashObject } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

export function parseStructuredResult(text) {
  const trimmed = String(text || '').trim();
  let json = trimmed;
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) json = fenced[1].trim();
  if (!json.startsWith('{') || !json.endsWith('}')) throw new Error('worker completion must contain exactly one JSON object');
  let value;
  try { value = JSON.parse(json); } catch (error) { throw new Error(`worker completion is invalid JSON: ${error.message}`); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('worker completion JSON must be an object');
  return value;
}

export function evaluateWorkerResult({ result, schema, delegationId, contractHash, contextHash, outputBudgetChars, frozenVerifier }) {
  const base = {
    schema_version: 1,
    kind: 'controller-evaluation',
    evaluator_version: 'frozen-slice-v1',
    delegation_id: delegationId,
    contract_complete: false,
    schema_valid: false,
    binding_valid: false,
    verifier_executed: false,
    verifier_passed: false,
    repair_required: false,
    accepted: false,
    failure_class: null,
    errors: [],
  };
  const serialized = JSON.stringify(result);
  if (Array.from(serialized).length > outputBudgetChars) {
    base.failure_class = 'output_budget'; base.errors.push('structured result exceeds output budget'); return seal(base);
  }
  const schemaErrors = validateSchema(schema, result);
  if (schemaErrors.length) {
    base.failure_class = 'schema'; base.errors.push(...schemaErrors); return seal(base);
  }
  base.schema_valid = true;
  const bindingErrors = [];
  if (result.delegation_id !== delegationId) bindingErrors.push('delegation_id mismatch');
  if (result.contract_hash !== contractHash) bindingErrors.push('contract_hash mismatch');
  if (result.context_hash !== contextHash) bindingErrors.push('context_hash mismatch');
  if (result.status !== 'completed') bindingErrors.push(`worker status is ${result.status}`);
  if (bindingErrors.length) {
    base.failure_class = 'binding'; base.errors.push(...bindingErrors); return seal(base);
  }
  base.binding_valid = true;
  base.contract_complete = true;
  let verdict;
  try { verdict = frozenVerifier(result.outputs[0]); } catch (error) {
    base.failure_class = 'verifier'; base.errors.push(error.message); return seal(base);
  }
  base.verifier_executed = true;
  base.verifier_passed = verdict?.pass === true;
  base.errors.push(...(verdict?.errors || []));
  if (!base.verifier_passed) {
    base.failure_class = 'candidate'; base.repair_required = true; return seal(base);
  }
  base.accepted = true;
  return seal(base);
}

function seal(value) {
  value.evaluation_hash = hashObject(value, ['evaluation_hash']);
  return value;
}
