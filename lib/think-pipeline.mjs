import { readFile } from 'node:fs/promises';
import { canonical, sha256 } from './canonical.mjs';
import { parseStructuredResult } from './evaluator.mjs';
import { assertSchema } from './json-schema.mjs';

const protocolSchema = JSON.parse(await readFile(
  new URL('../contracts/think-protocol.schema.json', import.meta.url),
  'utf8',
));
const contextSchema = JSON.parse(await readFile(
  new URL('../contracts/context-manifest.schema.json', import.meta.url),
  'utf8',
));

const expectedStages = [
  {
    stage_id: 'scout', actor_kind: 'worker', profile: 'phoenix_scout', model: 'gpt-5.6-luna', thinking: 'medium', receives: [], semantic_final: false,
  },
  {
    stage_id: 'falsifier', actor_kind: 'worker', profile: 'phoenix_falsifier', model: 'gpt-5.6-terra', thinking: 'high', receives: ['scout'], semantic_final: false,
  },
  {
    stage_id: 'test_adversary', actor_kind: 'worker', profile: 'phoenix_test_adversary', model: 'gpt-5.6-terra', thinking: 'high', receives: ['scout', 'falsifier'], semantic_final: false,
  },
  {
    stage_id: 'synthesis', actor_kind: 'driver', profile: 'driver', model: 'gpt-5.6-sol', thinking: 'medium', receives: ['scout', 'falsifier', 'test_adversary'], semantic_final: true,
  },
];

export function parseBoundThinkProtocol({ protocolBytes, taskBytes, rubricBytes, baselineEvidenceBytes }) {
  const protocol = JSON.parse(Buffer.from(protocolBytes).toString('utf8'));
  assertSchema(protocolSchema, protocol, 'THINK protocol');
  if (protocol.repair_round_limit !== 0) throw new Error('THINK protocol repair allowance must be zero');
  const task = JSON.parse(Buffer.from(taskBytes).toString('utf8'));
  if (sha256(canonical(task)) !== protocol.task_hash) throw new Error('THINK protocol task hash mismatch');
  if (sha256(rubricBytes) !== protocol.semantic_rubric_hash) throw new Error('THINK protocol rubric hash mismatch');
  if (task.semantic_rubric?.ref !== protocol.semantic_rubric_ref
    || task.semantic_rubric?.sha256 !== protocol.semantic_rubric_hash) throw new Error('THINK task rubric binding mismatch');
  const rubric = JSON.parse(Buffer.from(rubricBytes).toString('utf8'));
  if (rubric.minimum_accuracy !== protocol.minimum_semantic_accuracy) throw new Error('THINK semantic floor mismatch');
  const baseline = JSON.parse(Buffer.from(baselineEvidenceBytes).toString('utf8'));
  if (baseline.run_id !== protocol.baseline.run_id || baseline.audit_hash !== protocol.baseline.audit_hash
    || baseline.task_hash !== protocol.task_hash || baseline.snapshot_hash !== protocol.snapshot_hash
    || baseline.requests?.direct_driver?.semantic_accuracy !== protocol.baseline.direct_accuracy
    || baseline.requests?.scout?.semantic_accuracy !== protocol.baseline.delegated_accuracy) {
    throw new Error('THINK historical baseline binding mismatch');
  }
  if (protocol.context_policy.protected_paths[0] !== protocol.semantic_rubric_ref
    || !protocol.context_policy.protected_paths.some(value => value.endsWith('/checkpoint.md'))) {
    throw new Error('THINK protected path policy mismatch');
  }
  for (const protectedPath of protocol.context_policy.protected_paths) {
    if (task.snapshot_paths.includes(protectedPath)) throw new Error(`THINK protected path entered snapshot: ${protectedPath}`);
  }
  if (protocol.stages.length !== expectedStages.length) throw new Error('THINK stage count mismatch');
  for (const [index, expected] of expectedStages.entries()) {
    const stage = protocol.stages[index];
    for (const key of ['stage_id', 'actor_kind', 'profile', 'model', 'thinking', 'semantic_final']) {
      if (stage[key] !== expected[key]) throw new Error(`THINK stage ${index} ${key} mismatch`);
    }
    if (canonical(stage.receives) !== canonical(expected.receives)) throw new Error(`THINK stage ${stage.stage_id} disclosure mismatch`);
    if (stage.provider !== 'openai-codex') throw new Error(`THINK stage ${stage.stage_id} provider mismatch`);
  }
  return protocol;
}

export function buildThinkStageContract({ protocolHash, taskHash, baseContractHash, stage }) {
  if (!/^[a-f0-9]{64}$/.test(baseContractHash || '')) throw new Error('THINK base contract hash is required');
  return {
    schema_version: 1,
    kind: 'think-stage-contract-v1',
    protocol_hash: protocolHash,
    task_hash: taskHash,
    base_contract_hash: baseContractHash,
    stage: structuredClone(stage),
    output_schema_ref: 'contracts/repo-scout-output-ref.schema.json',
  };
}

function evidenceReferences(toolCalls) {
  const references = new Map();
  for (const call of toolCalls || []) {
    if (call.name !== 'repo_excerpt' || call.status !== 'completed') continue;
    for (const item of call.result?.content || []) {
      if (typeof item?.text !== 'string') continue;
      try {
        const value = JSON.parse(item.text);
        if (!value?.handle) continue;
        const expectedId = `E-${sha256(canonical(value.handle)).slice(0, 16)}`;
        if (value.evidence_id === expectedId) references.set(expectedId, value.handle);
      } catch {}
    }
  }
  return references;
}

export function buildThinkStageArtifact({ stageId, receipt, evaluation, maxChars }) {
  const artifact = {
    schema_version: 1,
    kind: 'think-stage-artifact-v1',
    stage_id: stageId,
    admitted: evaluation.accepted === true,
    delegation_id: receipt.delegation_id,
    receipt_hash: receipt.receipt_hash,
    evaluation_hash: evaluation.evaluation_hash,
    findings: [],
    errors: evaluation.accepted === true ? [] : [evaluation.failure_class || 'not_admitted'],
  };
  if (artifact.admitted) {
    const output = parseStructuredResult(receipt.result.text);
    const references = evidenceReferences(receipt.tool_calls);
    artifact.findings = output.findings.map(finding => ({
      finding_id: finding.finding_id,
      disposition: finding.disposition,
      claim: finding.claim,
      evidence: finding.evidence.map(evidenceId => {
        const handle = references.get(evidenceId);
        if (!handle) throw new Error(`${stageId}: admitted result contains unresolved evidence ID`);
        return { path: handle.path, line_start: handle.line_start, line_end: handle.line_end };
      }),
    }));
  }
  if (canonical(artifact).includes('E-')) throw new Error(`${stageId}: predecessor artifact retained an evidence ID`);
  if (Array.from(canonical(artifact)).length > maxChars) throw new Error(`${stageId}: predecessor artifact exceeds disclosure budget`);
  return artifact;
}

function selectionReason(stageId) {
  if (stageId === 'falsifier') return 'contradiction';
  if (stageId === 'test_adversary') return 'limitation';
  return 'direct_support';
}

function artifactAtomId(stageId) {
  return `THINK-STAGE-${stageId.toUpperCase().replaceAll('_', '-')}`;
}

export function buildThinkStagePrompt({ stage, task, snapshotManifest, renderedContext, outputBudgetChars }) {
  const minimum = task.acceptance?.min_findings ?? 1;
  const maximum = task.acceptance?.max_findings ?? 12;
  const example = {
    task_status: 'completed',
    findings: Array.from({ length: minimum }, (_, index) => ({
      finding_id: `F${String(index + 1).padStart(3, '0')}`,
      disposition: 'supported',
      claim: 'One concise evidence-grounded finding for this stage.',
      evidence: ['E-0123456789abcdef'],
    })),
    requested_escalation_reason: null,
  };
  const stageRule = stage.stage_id === 'synthesis'
    ? 'SYNTHESIS EVIDENCE RULE: predecessor evidence IDs are not valid. Call repo_excerpt yourself for every final citation and use only fresh repo_excerpt evidence IDs returned in this synthesis request.'
    : stage.stage_id === 'test_adversary'
      ? 'TEST-DESIGN MODE: repository write and execution authority is not granted. Return evidence-grounded counterexamples and missing valid cases as findings; do not write files.'
      : 'INTERMEDIATE EVIDENCE RULE: inspect the snapshot and cite only evidence IDs returned by repo_excerpt in this request.';
  return [
    `THINK STAGE: ${stage.stage_id}`,
    `STAGE OBJECTIVE: ${stage.objective}`,
    `TASK: ${task.objective}`,
    `QUESTION: ${task.question}`,
    `SNAPSHOT: ${snapshotManifest.snapshot_hash}`,
    `REQUIRED FINDINGS: ${minimum}-${maximum}`,
    `MAX CLAIM CHARACTERS: ${task.acceptance?.max_claim_chars ?? 500}`,
    `MAX EVIDENCE HANDLES PER FINDING: ${task.acceptance?.max_evidence_per_finding ?? 6}`,
    `TOTAL OUTPUT BUDGET: keep the complete JSON object below ${outputBudgetChars} characters`,
    stageRule,
    'Use only repo_list, repo_grep, repo_read, and repo_excerpt over the controller-authorized snapshot.',
    'Do not select routing, launch agents, recommend repository edits, or claim final acceptance.',
    '',
    renderedContext,
    '',
    'Return exactly one JSON object with no Markdown fence or prose:',
    JSON.stringify(example, null, 2),
    '',
  ].join('\n');
}

export function buildThinkStageContext({
  runId, gateEventId, stage, protocol, task, stageContractHash, snapshotManifest,
  predecessorArtifacts, stateRef, createdAt,
}) {
  const declared = stage.receives.map(stageId => {
    const artifact = predecessorArtifacts.get(stageId);
    if (!artifact) throw new Error(`${stage.stage_id}: missing declared predecessor artifact ${stageId}`);
    return artifact;
  });
  const artifactChars = declared.reduce((total, artifact) => total + Array.from(canonical(artifact)).length, 0);
  if (artifactChars > protocol.context_policy.max_predecessor_artifact_chars) throw new Error(`${stage.stage_id}: predecessor context exceeds policy budget`);
  const contextBody = [
    'AUTHORIZED SNAPSHOT FILES:',
    ...snapshotManifest.files.map(entry => `- ${entry.path} (${entry.bytes} bytes, sha256 ${entry.sha256})`),
    '',
    'CONTROLLER-ADMITTED PREDECESSOR ARTIFACTS:',
    ...(declared.length ? declared.map(artifact => canonical(artifact)) : ['- none']),
  ].join('\n');
  const rendered = buildThinkStagePrompt({
    stage, task, snapshotManifest, renderedContext: contextBody, outputBudgetChars: stage.output_budget_chars,
  });
  if (rendered.includes(protocol.semantic_rubric_hash)
    || protocol.context_policy.protected_paths.some(protectedPath => rendered.includes(protectedPath))) {
    throw new Error(`${stage.stage_id}: protected semantic metadata entered context`);
  }
  if (/E-[a-f0-9]{16}/.test(contextBody)) throw new Error(`${stage.stage_id}: predecessor evidence ID entered context`);
  const items = declared.filter(artifact => artifact.admitted).map((artifact, ordinal) => ({
    atom_id: artifactAtomId(artifact.stage_id),
    content_hash: sha256(canonical(artifact)),
    ordinal,
    selection_reason: selectionReason(artifact.stage_id),
    token_count: Math.ceil(Array.from(canonical(artifact)).length / 4),
    supports_atom_id: null,
    hydrated_artifact_ids: [],
  }));
  const exclusions = declared.filter(artifact => !artifact.admitted).map(artifact => ({
    atom_id: artifactAtomId(artifact.stage_id),
    reason: 'artifact_integrity',
    details: 'predecessor result was not controller-admitted; only failure status is disclosed',
  }));
  const manifest = {
    schema_version: 1,
    context_manifest_id: `${runId}-${stage.stage_id}-context-v1`,
    run_id: runId,
    gate_event_id: gateEventId,
    task_atom_id: task.task_atom_id,
    task_contract_hash: stageContractHash,
    worker: {
      worker_id: stage.profile,
      runtime: 'omp/16.4.6',
      provider: stage.provider,
      model: stage.model,
    },
    token_budget: stage.context_budget_tokens,
    tokenizer: { name: 'utf8-char4-upper-estimator', version: '1' },
    policy_version: protocol.context_policy.policy_version,
    repository_commit: protocol.snapshot_repository_commit,
    state_ref: structuredClone(stateRef),
    held_atom_versions: [],
    items,
    exclusions,
    token_count: Math.ceil(Array.from(rendered).length / 4),
    rendered_artifact_id: `${runId}-${stage.stage_id}-rendered-context`,
    context_hash: sha256(rendered),
    created_at: createdAt,
  };
  if (manifest.token_count > manifest.token_budget) throw new Error(`${stage.stage_id}: CONTEXT_BUDGET_EXCEEDED`);
  assertSchema(contextSchema, manifest, `${stage.stage_id} THINK context`);
  return { manifest, rendered, manifestHash: sha256(canonical(manifest)), contextHash: manifest.context_hash };
}

export function buildThinkEventPlan(protocol) {
  if (protocol.repair_round_limit !== 0) throw new Error('THINK event plan forbids repair');
  const plan = [
    ['gate_opened', 'problem_representation'],
    ['decision_recorded', 'decomposition'],
  ];
  for (const stage of protocol.stages) {
    plan.push(
      ['context_compiled', 'context_compilation'],
      ['delegation_started', 'execution'],
      ['model_usage_recorded', 'execution'],
      ['delegation_finished', 'acceptance_escalation'],
      ['evaluation_recorded', 'verification'],
    );
  }
  plan.push(['run_finished', 'trajectory_review']);
  return plan;
}
