import { readFile } from 'node:fs/promises';
import { canonical, sha256 } from './canonical.mjs';
import {
  completeCostPolicyHash,
  verifyCompleteCostPolicy,
} from './complete-cost.mjs';
import { validateSchema } from './json-schema.mjs';

const humanSchema = JSON.parse(await readFile(new URL(
  '../contracts/human-attention-allocation.schema.json',
  import.meta.url,
), 'utf8'));

function close(left, right) {
  return Number.isFinite(left) && Number.isFinite(right)
    && Math.abs(left - right) <= Math.max(1e-12, Math.abs(right) * 1e-10);
}

function parseJson(bytes, label) {
  try { return JSON.parse(Buffer.from(bytes).toString('utf8')); }
  catch (error) { throw new Error(`${label} is invalid JSON: ${error.message}`); }
}

export function parseTaskCompleteCostInput({ task, policyBytes, sourceBytes, humanBytes }) {
  const binding = task?.complete_cost;
  if (!binding || typeof binding !== 'object') throw new Error('task complete-cost binding is missing');
  const policy = parseJson(policyBytes, 'complete-cost policy');
  const policyHash = completeCostPolicyHash(policy);
  if (binding.policy_sha256 !== policyHash) throw new Error('complete-cost policy hash mismatch');
  const policyCheck = verifyCompleteCostPolicy(policy, sourceBytes);
  if (!policyCheck.valid) throw new Error(policyCheck.errors.join('; '));

  const inputHash = sha256(humanBytes);
  if (binding.human_input_sha256 !== inputHash) throw new Error('human input hash mismatch');
  const human = parseJson(humanBytes, 'human attention allocation');
  const schemaErrors = validateSchema(humanSchema, human);
  if (schemaErrors.length) throw new Error(`human attention allocation schema rejection: ${schemaErrors.join('; ')}`);
  const ids = human.allocations.map(allocation => allocation.task_id);
  if (new Set(ids).size !== ids.length) throw new Error('human attention allocation contains duplicate task IDs');
  const allocated = human.allocations.reduce((sum, allocation) => sum + allocation.seconds, 0);
  if (!close(allocated, human.total_seconds)) throw new Error('human attention allocation total mismatch');
  const allocation = human.allocations.find(candidate => candidate.task_id === task.task_id);
  if (!allocation) throw new Error(`human attention allocation is missing task ${task.task_id}`);

  return {
    policy,
    policyHash,
    policyRef: binding.policy_ref,
    sourceRecordRef: policy.source_record_ref,
    sourceRecordSha256: policy.source_record_sha256,
    humanInput: {
      ref: binding.human_input_ref,
      inputHash,
      seconds: allocation.seconds,
      allocation: human.measurement_method,
      cohortId: human.cohort_id,
      ownerSourceRef: human.owner_source_ref,
      claimBoundary: human.claim_boundary,
    },
    humanRecord: human,
    bindingHash: sha256(canonical(binding)),
  };
}
