import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { parseStructuredResult } from './evaluator.mjs';
import { assertSchema } from './json-schema.mjs';

const contextSchema = JSON.parse(await readFile(
  new URL('../contracts/context-manifest.schema.json', import.meta.url),
  'utf8',
));

export const DRIVER_REVIEW_CONTRACT = Object.freeze({
  schema_version: 1,
  kind: 'paired-driver-review-contract-v1',
  required_fields: ['schema_version', 'decision', 'scout_receipt_hash', 'scout_evaluation_hash', 'reason'],
  decisions: ['accept', 'reject'],
  max_reason_chars: 500,
});

export const DRIVER_REVIEW_CONTRACT_HASH = sha256(canonical(DRIVER_REVIEW_CONTRACT));

export function buildDriverReviewContext({
  runId, gateEventId, task, template, snapshotManifest, repositoryCommit, stateRef,
  runtimePolicy, scoutReceipt, scoutEvaluation, createdAt,
}) {
  const rendered = [
    `TASK ID: ${task.task_id}`,
    `TASK HASH: ${sha256(canonical(task))}`,
    `SNAPSHOT: ${snapshotManifest.snapshot_hash}`,
    `PAIRED CONTRACT: ${template.contract_hash}`,
    `SCOUT RECEIPT: ${scoutReceipt.receipt_hash}`,
    `SCOUT EVALUATION: ${scoutEvaluation.evaluation_hash}`,
    `SCOUT ACCEPTED: ${scoutEvaluation.accepted}`,
    '',
    'SCOUT RESULT:',
    scoutReceipt.result.text,
    '',
    'CONTROLLER EVALUATION:',
    JSON.stringify({
      contract_complete: scoutEvaluation.contract_complete,
      schema_valid: scoutEvaluation.schema_valid,
      binding_valid: scoutEvaluation.binding_valid,
      verifier_passed: scoutEvaluation.verifier_passed,
      verified_handles: scoutEvaluation.verified_handles,
      accepted: scoutEvaluation.accepted,
      errors: scoutEvaluation.errors,
    }),
    '',
  ].join('\n');
  const manifest = {
    schema_version: 1,
    context_manifest_id: `${runId}-delegated-driver-review-context-v1`,
    run_id: runId,
    gate_event_id: gateEventId,
    task_atom_id: task.task_atom_id,
    task_contract_hash: DRIVER_REVIEW_CONTRACT_HASH,
    worker: {
      worker_id: 'driver',
      runtime: `${runtimePolicy.runtime}/${runtimePolicy.runtime_version}`,
      provider: runtimePolicy.provider,
      model: runtimePolicy.model,
    },
    token_budget: runtimePolicy.context_budget_tokens,
    tokenizer: { name: 'utf8-char4-upper-estimator', version: '1' },
    policy_version: 'paired-driver-review-context-v1',
    repository_commit: repositoryCommit,
    state_ref: stateRef,
    held_atom_versions: [],
    items: [],
    exclusions: [],
    token_count: Math.ceil(rendered.length / 4),
    rendered_artifact_id: `${runId}-delegated-driver-review-rendered-context`,
    context_hash: sha256(rendered),
    created_at: createdAt,
  };
  if (manifest.token_count > manifest.token_budget) throw new Error('DRIVER_REVIEW_CONTEXT_BUDGET_EXCEEDED');
  assertSchema(contextSchema, manifest, 'Driver review context manifest');
  return { manifest, rendered, manifestHash: sha256(canonical(manifest)), contextHash: manifest.context_hash };
}

export function buildDriverReviewPrompt({ scoutReceipt, scoutEvaluation, outputBudgetChars }) {
  return [
    'Review the controller-attested scout result and deterministic evaluation supplied in context.',
    `Return decision "${scoutEvaluation.accepted ? 'accept' : 'reject'}" only if it matches the controller evaluation.`,
    `Copy scout_receipt_hash exactly as ${scoutReceipt.receipt_hash}.`,
    `Copy scout_evaluation_hash exactly as ${scoutEvaluation.evaluation_hash}.`,
    `Keep reason at most ${DRIVER_REVIEW_CONTRACT.max_reason_chars} characters and the complete JSON below ${outputBudgetChars} characters.`,
    'Return exactly one JSON object with no Markdown fence or prose:',
    JSON.stringify({
      schema_version: 1,
      decision: scoutEvaluation.accepted ? 'accept' : 'reject',
      scout_receipt_hash: scoutReceipt.receipt_hash,
      scout_evaluation_hash: scoutEvaluation.evaluation_hash,
      reason: 'Concise integration disposition grounded in the supplied controller evaluation.',
    }, null, 2),
    '',
  ].join('\n');
}

export function evaluateDriverReview({ text, executionId, scoutReceipt, scoutEvaluation, outputBudgetChars }) {
  const evaluation = {
    schema_version: 1,
    kind: 'controller-evaluation',
    evaluator_version: 'paired-driver-review-v1',
    delegation_id: executionId,
    contract_complete: false,
    schema_valid: false,
    binding_valid: false,
    verifier_executed: true,
    verifier_passed: false,
    repair_required: false,
    accepted: false,
    failure_class: null,
    errors: [],
  };
  let result;
  try { result = parseStructuredResult(text); }
  catch (error) { evaluation.failure_class = 'schema'; evaluation.errors.push(error.message); return seal(evaluation); }
  const keys = Object.keys(result).sort();
  const expectedKeys = [...DRIVER_REVIEW_CONTRACT.required_fields].sort();
  if (canonical(keys) !== canonical(expectedKeys)
    || result.schema_version !== 1
    || !DRIVER_REVIEW_CONTRACT.decisions.includes(result.decision)
    || typeof result.scout_receipt_hash !== 'string'
    || typeof result.scout_evaluation_hash !== 'string'
    || typeof result.reason !== 'string') {
    evaluation.failure_class = 'schema'; evaluation.errors.push('Driver review result schema mismatch'); return seal(evaluation);
  }
  evaluation.schema_valid = true;
  if (Array.from(JSON.stringify(result)).length > outputBudgetChars || Array.from(result.reason).length > DRIVER_REVIEW_CONTRACT.max_reason_chars) {
    evaluation.failure_class = 'output_budget'; evaluation.errors.push('Driver review result exceeds its frozen budget'); return seal(evaluation);
  }
  evaluation.contract_complete = true;
  if (result.scout_receipt_hash !== scoutReceipt.receipt_hash) evaluation.errors.push('scout receipt hash mismatch');
  if (result.scout_evaluation_hash !== scoutEvaluation.evaluation_hash) evaluation.errors.push('scout evaluation hash mismatch');
  const expectedDecision = scoutEvaluation.accepted ? 'accept' : 'reject';
  if (result.decision !== expectedDecision) evaluation.errors.push('Driver review decision contradicts controller evaluation');
  evaluation.binding_valid = evaluation.errors.length === 0;
  evaluation.verifier_passed = evaluation.binding_valid;
  evaluation.accepted = evaluation.verifier_passed;
  if (!evaluation.accepted) evaluation.failure_class = 'candidate';
  return seal(evaluation);
}

function seal(value) {
  value.evaluation_hash = hashObject(value, ['evaluation_hash']);
  return value;
}
