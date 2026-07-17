import { hashObject } from './canonical.mjs';
import { parseStructuredResult } from './evaluator.mjs';
import { validateSchema } from './json-schema.mjs';

function unique(values) {
  return [...new Set(values)];
}

function chars(value) {
  return Array.from(value).length;
}

export function buildAdaptivePrompt({
  node,
  delegationId,
  contractHash,
  contextHash,
  renderedContext,
  outputTargetChars,
  arrayItemTypeInstructions = [],
}) {
  const template = {
    schema_version: 1,
    delegation_id: delegationId,
    contract_hash: contractHash,
    context_hash: contextHash,
    status: 'completed',
    summary: 'concise result and routing rationale',
    outputs: [{ node: node.node_id, result: 'what was established or implemented' }],
    claims: [{ claim: 'material claim', basis: 'tool observation or bounded context' }],
    evidence: [{ source: 'registered tool or task instruction', observation: 'checkable observation' }],
    uncertainties: [],
    requested_escalation: null,
  };
  return [
    renderedContext,
    'OUTPUT REQUIREMENTS:',
    '- Return exactly one JSON object without Markdown or surrounding prose.',
    '- Do not report token usage, cost, protected verifier success, or receipt validity.',
    `- Target at most ${outputTargetChars} characters and never exceed the ${node.output_budget_chars}-character receipt ceiling.`,
    '- Keep only decision-relevant outputs, claims, evidence, and uncertainties.',
    ...arrayItemTypeInstructions.map(instruction => `- ${instruction}`),
    'Use these exact binding values and object shape:',
    JSON.stringify(template, null, 2),
    '',
  ].join('\n');
}

export function evaluateAdaptiveOutput({ text, workerSchema, nodeId, delegationId, contractHash, contextHash, outputBudgetChars }) {
  const errors = [];
  let result = null;
  try { result = parseStructuredResult(text); }
  catch (error) { errors.push(error.message); }
  if (result) {
    errors.push(...validateSchema(workerSchema, result));
    if (result.delegation_id !== delegationId) errors.push('delegation_id mismatch');
    if (result.contract_hash !== contractHash) errors.push('contract_hash mismatch');
    if (result.context_hash !== contextHash) errors.push('context_hash mismatch');
    if (result.status !== 'completed') errors.push(`result status is ${result.status}`);
    if (chars(JSON.stringify(result)) > outputBudgetChars) errors.push('structured result exceeds output budget');
  }
  const evaluation = {
    schema_version: 1,
    kind: 'e1-026-adaptive-output-evaluation-v1',
    node_id: nodeId,
    delegation_id: delegationId,
    schema_valid: result !== null && validateSchema(workerSchema, result).length === 0,
    binding_valid: result !== null
      && result.delegation_id === delegationId
      && result.contract_hash === contractHash
      && result.context_hash === contextHash,
    accepted: errors.length === 0,
    failure_class: errors.length ? 'output_contract' : null,
    errors: unique(errors),
  };
  evaluation.evaluation_hash = hashObject(evaluation, ['evaluation_hash']);
  return { result, evaluation };
}
