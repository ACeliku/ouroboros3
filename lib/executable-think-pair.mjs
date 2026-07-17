import { DatabaseSync } from 'node:sqlite';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { parseStructuredResult } from './evaluator.mjs';
import { validateSchema } from './json-schema.mjs';

export const E1_020_STAGE_IDS = [
  'direct',
  'think_scout',
  'think_falsifier',
  'think_test_adversary',
  'think_synthesis',
];

const stagePolicy = {
  direct: {
    role_ref: 'config/paired-driver-role.md',
    objective: 'Independently solve the executable task in the writable container and leave the final candidate in place.',
    read_only: false,
    receives: [],
    tool_call_limit: 96,
  },
  think_scout: {
    role_ref: '.omp/agents/phoenix_scout.md',
    objective: 'Inspect the task and read-only container, gather concrete implementation evidence, and identify plausible solution directions without selecting the final implementation.',
    read_only: true,
    receives: [],
    tool_call_limit: 32,
  },
  think_falsifier: {
    role_ref: '.omp/agents/phoenix_falsifier.md',
    objective: 'Challenge the scout evidence in a fresh read-only container and identify contradicted assumptions, likely failure modes, and stronger alternatives.',
    read_only: true,
    receives: ['think_scout'],
    tool_call_limit: 32,
  },
  think_test_adversary: {
    role_ref: '.omp/agents/phoenix_test_adversary.md',
    objective: 'Use the instruction and a fresh read-only container to identify edge cases and likely verifier expectations without accessing protected tests.',
    read_only: true,
    receives: ['think_scout', 'think_falsifier'],
    tool_call_limit: 32,
  },
  think_synthesis: {
    role_ref: 'config/paired-driver-role.md',
    objective: 'Integrate the admitted predecessor evidence, solve the executable task in the writable container, and leave the final candidate in place.',
    read_only: false,
    receives: ['think_scout', 'think_falsifier', 'think_test_adversary'],
    tool_call_limit: 96,
  },
};

function route(stageId, protocol) {
  const arm = stageId === 'direct' ? protocol.arms?.direct : protocol.arms?.think;
  const row = arm?.find(item => item?.[0] === stageId);
  if (!row || row.length !== 6) throw new Error(`${stageId}: route is missing from the frozen protocol`);
  return {
    stage_id: row[0],
    profile: row[1],
    provider: row[2],
    model: row[3],
    thinking: row[4],
    receives: [...row[5]],
  };
}

export function validateExecutableThinkProtocol(protocol) {
  const errors = [];
  if (protocol?.experiment_id !== 'e1-020-sol-direct-vs-fixed-think'
    || protocol?.model_requests !== 50 || protocol?.task_pairs !== 10) {
    errors.push('protocol identity or request count mismatch');
  }
  if (!Array.isArray(protocol?.tasks) || protocol.tasks.length !== 10
    || protocol.tasks.some((item, index) => !Array.isArray(item) || item[0] !== index + 1
      || !['direct', 'think'].includes(item[2]))) {
    errors.push('frozen task order is invalid');
  }
  const expectedThink = [
    ['think_scout', 'phoenix_scout', 'openai-codex', 'gpt-5.6-luna', 'medium', []],
    ['think_falsifier', 'phoenix_falsifier', 'openai-codex', 'gpt-5.6-terra', 'high', ['think_scout']],
    ['think_test_adversary', 'phoenix_test_adversary', 'openai-codex', 'gpt-5.6-terra', 'high', ['think_scout', 'think_falsifier']],
    ['think_synthesis', 'driver', 'openai-codex', 'gpt-5.6-sol', 'medium', ['think_scout', 'think_falsifier', 'think_test_adversary']],
  ];
  const expectedDirect = [['direct', 'driver', 'openai-codex', 'gpt-5.6-sol', 'medium', []]];
  if (canonical(protocol?.arms?.direct) !== canonical(expectedDirect)
    || canonical(protocol?.arms?.think) !== canonical(expectedThink)) {
    errors.push('frozen arm topology or route mismatch');
  }
  if (protocol?.execution?.requests_per_task !== 5
    || protocol?.execution?.model_retries !== 0
    || protocol?.execution?.infrastructure_retries !== 0
    || protocol?.execution?.human_corrections !== 0
    || protocol?.arms?.repair_rounds !== 0
    || protocol?.arms?.adaptive_routing !== false) {
    errors.push('request, retry, correction, or routing policy mismatch');
  }
  const revision = protocol?.protocol_revision || 1;
  const outputPolicyValid = revision === 1
    ? protocol?.arms?.output_budget_chars === 4000
    : revision === 2
      && protocol?.arms?.output_budget_chars === 8192
      && protocol?.arms?.output_target_chars === 4000
      && protocol?.supersedes?.protocol_ref === 'config/e1-executable-think-pair-020.json'
      && protocol?.supersedes?.protocol_canonical_sha256 === 'b287ce5c43e4415e29da795095b3d96e734feab98545bbf55dc120efb644d22c'
      && canonical(protocol?.arms?.output_item_limits) === canonical({
        outputs: 2,
        claims: 4,
        evidence: 4,
        uncertainties: 3,
      });
  if (protocol?.execution?.model_tool_call_limit_analysis !== 32
    || protocol?.execution?.model_tool_call_limit_final !== 96
    || !outputPolicyValid
    || protocol?.arms?.maximum_predecessor_chars !== 16000) {
    errors.push('tool, output, or predecessor budget mismatch');
  }
  return [...new Set(errors)];
}

export function executableStagePlan(protocol, taskId) {
  const errors = validateExecutableThinkProtocol(protocol);
  if (errors.length) throw new Error(`E1-020 protocol rejection: ${errors.join('; ')}`);
  const task = protocol.tasks.find(item => item[1] === taskId);
  if (!task) throw new Error(`${taskId}: task is not in the frozen E1-020 cohort`);
  const branchOrder = task[2] === 'direct' ? ['direct', 'think'] : ['think', 'direct'];
  const stageIds = branchOrder.flatMap(branch => branch === 'direct'
    ? ['direct']
    : ['think_scout', 'think_falsifier', 'think_test_adversary', 'think_synthesis']);
  return stageIds.map(stageId => {
    const frozenRoute = route(stageId, protocol);
    const policy = stagePolicy[stageId];
    if (canonical(frozenRoute.receives) !== canonical(policy.receives)) {
      throw new Error(`${stageId}: disclosure graph differs from the adapter`);
    }
    return {
      ...frozenRoute,
      ...policy,
      receives: [...policy.receives],
      output_budget_chars: protocol.arms.output_budget_chars,
      output_target_chars: protocol.arms.output_target_chars || protocol.arms.output_budget_chars,
      output_item_limits: structuredClone(protocol.arms.output_item_limits || {}),
    };
  });
}

export function executableTaskHash({ candidate, sourceManifest }) {
  return sha256(canonical({
    task_id: candidate.task_id,
    ordinal: candidate.ordinal,
    source_tree_oid: candidate.source_tree_oid,
    source_tree_sha256: sourceManifest.tree_sha256,
    instruction_sha256: sourceManifest.instruction_sha256,
    image_id: candidate.image_id,
    image_digest: candidate.image_digest,
  }));
}

export function buildExecutableStageContract({ protocolHash, taskHash, stage }) {
  return {
    schema_version: 1,
    kind: 'e1-020-executable-stage-contract-v1',
    protocol_hash: protocolHash,
    task_hash: taskHash,
    stage_id: stage.stage_id,
    profile: stage.profile,
    objective: stage.objective,
    receives: [...stage.receives],
    container_mode: stage.read_only ? 'read_only' : 'writable_candidate',
    allowed_tool: 'container_exec',
    tool_call_limit: stage.tool_call_limit,
    protected_tests: 'absent',
    protected_solution: 'absent',
    output_contract: 'worker-result-v1',
    output_budget_chars: stage.output_budget_chars,
    repair_rounds: 0,
    retries: 0,
  };
}

export function buildExecutableStageContext({
  runId,
  delegationId,
  repositoryCommit,
  protocolHash,
  taskHash,
  candidate,
  sourceManifest,
  instruction,
  workingDir,
  stage,
  contractHash,
  predecessorArtifacts,
  createdAt,
}) {
  const predecessors = stage.receives.map(stageId => {
    const artifact = predecessorArtifacts.get(stageId);
    if (!artifact) throw new Error(`${stage.stage_id}: predecessor ${stageId} is missing`);
    return artifact;
  });
  const predecessorText = predecessors.length
    ? predecessors.map(item => JSON.stringify(item)).join('\n')
    : 'none';
  if (Array.from(predecessorText).length > 16000) throw new Error(`${stage.stage_id}: predecessor artifacts exceed the frozen budget`);
  const rendered = [
    `RUN ID: ${runId}`,
    `TASK ID: ${candidate.task_id}`,
    `TASK HASH: ${taskHash}`,
    `STAGE: ${stage.stage_id}`,
    `OBJECTIVE: ${stage.objective}`,
    `CONTAINER WORKING DIRECTORY: ${workingDir}`,
    `CONTAINER MODE: ${stage.read_only ? 'read-only analysis' : 'writable final candidate'}`,
    `IMAGE ID: ${candidate.image_id}`,
    `IMAGE DIGEST: ${candidate.image_digest}`,
    '',
    'TASK INSTRUCTION:',
    instruction.trim(),
    '',
    'ADMITTED PREDECESSOR ARTIFACTS:',
    predecessorText,
    '',
    'EXECUTION RULES:',
    '- Use only container_exec. It runs inside this stage\'s isolated current container.',
    '- Never create, inspect, or reference /tests or /solution; protected verifier files are absent until after the final stage ends.',
    '- Do not attempt delegation, Docker control, host access, credential discovery, or receipt inspection.',
    stage.read_only
      ? '- Inspect and test assumptions without modifying the read-only task filesystem.'
      : '- Implement the solution in the task working directory and run any public checks available in the image.',
    '- Return one worker-result-v1 JSON object after the tool work is complete.',
    '',
  ].join('\n');
  const contextHash = sha256(rendered);
  const manifest = {
    schema_version: 1,
    kind: 'e1-020-executable-context-manifest-v1',
    run_id: runId,
    delegation_id: delegationId,
    repository_commit: repositoryCommit,
    protocol_hash: protocolHash,
    task_hash: taskHash,
    stage_id: stage.stage_id,
    contract_hash: contractHash,
    instruction_sha256: sourceManifest.instruction_sha256,
    source_tree_sha256: sourceManifest.tree_sha256,
    image_id: candidate.image_id,
    working_directory: workingDir,
    receives: [...stage.receives],
    predecessor_artifact_hashes: predecessors.map(item => item.artifact_hash),
    rendered_context_sha256: contextHash,
    created_at: createdAt,
  };
  return {
    rendered,
    contextHash,
    manifest,
    manifestHash: sha256(canonical(manifest)),
  };
}

export function buildExecutableStagePrompt({ stage, delegationId, contractHash, contextHash, renderedContext }) {
  const limits = stage.output_item_limits || {};
  const template = {
    schema_version: 1,
    delegation_id: delegationId,
    contract_hash: contractHash,
    context_hash: contextHash,
    status: 'completed',
    summary: 'concise stage result',
    outputs: [{ stage: stage.stage_id, result: 'what was established or implemented' }],
    claims: [{ claim: 'material claim', basis: 'container observation or admitted predecessor evidence' }],
    evidence: [{ source: 'container_exec or predecessor stage', observation: 'checkable observation' }],
    uncertainties: ['remaining uncertainty'],
    requested_escalation: null,
  };
  return [
    renderedContext,
    'OUTPUT REQUIREMENTS:',
    '- Return exactly one JSON object, without a Markdown fence or surrounding prose.',
    '- claims and evidence contain JSON objects; uncertainties contains strings.',
    '- Do not claim protected verifier success because the verifier has not run yet.',
    `- Target at most ${stage.output_target_chars || stage.output_budget_chars} serialized characters; never exceed the ${stage.output_budget_chars}-character receipt ceiling.`,
    `- Use at most ${limits.outputs || 2} outputs, ${limits.claims || 4} claims, ${limits.evidence || 4} evidence items, and ${limits.uncertainties || 3} uncertainties.`,
    '- Keep the summary under 600 characters. State only decision-relevant findings; do not repeat tool transcripts or predecessor prose.',
    'Use these literal binding values and object shape:',
    JSON.stringify(template, null, 2),
    '',
  ].join('\n');
}

export function evaluateExecutableStageOutput({ text, workerSchema, stage, delegationId, contractHash, contextHash }) {
  const errors = [];
  let result = null;
  try { result = parseStructuredResult(text); }
  catch (error) { errors.push(error.message); }
  if (result) {
    errors.push(...validateSchema(workerSchema, result));
    if (result.delegation_id !== delegationId) errors.push('delegation_id mismatch');
    if (result.contract_hash !== contractHash) errors.push('contract_hash mismatch');
    if (result.context_hash !== contextHash) errors.push('context_hash mismatch');
    if (result.status !== 'completed') errors.push(`worker status is ${result.status}`);
    if (Array.from(JSON.stringify(result)).length > stage.output_budget_chars) errors.push('structured result exceeds output budget');
  }
  const evaluation = {
    schema_version: 1,
    kind: 'e1-020-stage-output-evaluation-v1',
    stage_id: stage.stage_id,
    delegation_id: delegationId,
    receipt_completed: true,
    schema_valid: result !== null && validateSchema(workerSchema, result).length === 0,
    binding_valid: result !== null
      && result.delegation_id === delegationId
      && result.contract_hash === contractHash
      && result.context_hash === contextHash,
    contract_complete: errors.length === 0,
    accepted: errors.length === 0,
    failure_class: errors.length ? 'output_contract' : null,
    errors: [...new Set(errors)],
  };
  evaluation.evaluation_hash = hashObject(evaluation, ['evaluation_hash']);
  const artifact = evaluation.accepted ? {
    schema_version: 1,
    stage_id: stage.stage_id,
    status: 'admitted',
    summary: result.summary,
    outputs: structuredClone(result.outputs),
    claims: structuredClone(result.claims),
    evidence: structuredClone(result.evidence),
    uncertainties: structuredClone(result.uncertainties),
  } : {
    schema_version: 1,
    stage_id: stage.stage_id,
    status: 'rejected',
    summary: 'Stage output was excluded by the frozen structured-result contract.',
    outputs: [],
    claims: [],
    evidence: [],
    uncertainties: [...evaluation.errors],
  };
  artifact.artifact_hash = hashObject(artifact, ['artifact_hash']);
  return { result, evaluation, artifact };
}

export function projectExecutablePair(record) {
  const db = new DatabaseSync(':memory:');
  try {
    const row = db.prepare(`
      WITH record(value) AS (VALUES(json(?)))
      SELECT json_extract(value, '$.run_id') AS run_id,
             json_extract(value, '$.projection.delegated_accepted') AS delegated_accepted,
             json_extract(value, '$.projection.direct_accepted') AS direct_accepted,
             json_extract(value, '$.projection.delegated_accuracy') AS delegated_accuracy,
             json_extract(value, '$.projection.direct_accuracy') AS direct_accuracy,
             json_extract(value, '$.projection.delegated_known_cost_usd') AS delegated_known_cost,
             json_extract(value, '$.projection.direct_known_cost_usd') AS direct_known_cost,
             json_extract(value, '$.projection.driver_cost_status') AS driver_cost_status
        FROM record
    `).get(canonical(record));
    return { ...row };
  } finally {
    db.close();
  }
}

export function buildExecutablePairRecord({
  protocolRef,
  protocolHash,
  runId,
  repositoryCommit,
  candidate,
  taskHash,
  sourceManifest,
  stageResults,
  verifierResults,
  auditHash,
  ledger,
  completeCostVector,
}) {
  const byStage = new Map(stageResults.map(item => [item.stage_id, item]));
  if (stageResults.length !== 5 || E1_020_STAGE_IDS.some(stageId => !byStage.has(stageId))) {
    throw new Error('pair record requires exactly five distinct frozen stages');
  }
  if (!/^[a-f0-9]{64}$/.test(auditHash || '')) throw new Error('pair record audit hash is missing');
  const directVerifier = verifierResults.direct;
  const thinkVerifier = verifierResults.think;
  if (![directVerifier?.reward, thinkVerifier?.reward].every(reward => reward === 0 || reward === 1)) {
    throw new Error('pair record requires two protected verifier rewards');
  }
  const directContract = byStage.get('direct').output_contract_valid === true;
  const thinkContract = ['think_scout', 'think_falsifier', 'think_test_adversary', 'think_synthesis']
    .every(stageId => byStage.get(stageId).output_contract_valid === true);
  const directCost = completeCostVector?.totals?.direct_usd;
  const delegatedCost = completeCostVector?.totals?.delegated_usd;
  if (![directCost, delegatedCost].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error('pair record requires complete direct and delegated costs');
  }
  const record = {
    schema_version: 1,
    kind: 'qualified_paired_run',
    record_status: 'valid',
    experiment_id: `e1-020-${candidate.task_id}`,
    protocol_ref: protocolRef,
    protocol_hash: protocolHash,
    run_id: runId,
    repository_commit: repositoryCommit,
    task_id: candidate.task_id,
    task_ordinal: candidate.ordinal,
    task_hash: taskHash,
    source_tree_sha256: sourceManifest.tree_sha256,
    image_id: candidate.image_id,
    audit_hash: auditHash,
    model_requests: 5,
    admitted_receipts: 5,
    retry_count: 0,
    repair_count: 0,
    human_corrections: 0,
    stage_results: stageResults,
    verifier_results: verifierResults,
    projection: {
      delegated_accepted: thinkContract && thinkVerifier.reward === 1 ? 1 : 0,
      direct_accepted: directContract && directVerifier.reward === 1 ? 1 : 0,
      delegated_accuracy: thinkVerifier.reward,
      direct_accuracy: directVerifier.reward,
      delegated_known_cost_usd: delegatedCost,
      direct_known_cost_usd: directCost,
      delegated_complete_cost_usd: delegatedCost,
      direct_complete_cost_usd: directCost,
      driver_cost_status: 'complete',
    },
    complete_task_cost_status: 'complete',
    total_task_cost_complete: true,
    complete_cost_vector: completeCostVector,
    ledger,
    phase_2_gate_passed: false,
  };
  record.sql_pair = projectExecutablePair(record);
  record.record_hash = hashObject(record, ['record_hash']);
  return record;
}
