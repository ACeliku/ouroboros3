import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { canonical, sha256 } from './canonical.mjs';
import { BoundedFixture } from './context-authority.mjs';
import { assertSchema } from './json-schema.mjs';
import { evaluateValidity, importFixture } from './relational-foundation.mjs';

const contextSchema = JSON.parse(await readFile(new URL('../contracts/context-manifest.schema.json', import.meta.url), 'utf8'));

export function buildOmpRuntimeConfig() {
  return [
    'includeWorkspaceTree: false',
    'disabledProviders:',
    '  - native', '  - claude', '  - codex', '  - gemini', '  - github', '  - opencode', '  - cursor', '  - agents', '  - agents-md',
    'retry:', '  enabled: false', '  modelFallback: false',
    'tools:', '  discoveryMode: off', '  essentialOverride: []',
    'startup:', '  checkUpdate: false', '  setupWizard: false',
    '',
  ].join('\n');
}

export async function prepareInvalidatedFixture(canonicalFixture, target) {
  await cp(canonicalFixture, target, { recursive: true, errorOnExist: true });
  const imported = await importFixture(target);
  const evidence = path.join(target, 'source', 'evidence', 'full-test-suite.json');
  const before = await readFile(evidence, 'utf8');
  const after = before.replace('"expectation_met": true', '"expectation_met": false');
  if (after === before) throw new Error('frozen evidence mutation did not match');
  await writeFile(evidence, after);
  const evaluated = await evaluateValidity(target, imported);
  if (evaluated.atoms.some(atom => atom.effective_status !== 'suspect')) throw new Error('invalidated fixture did not produce the frozen suspect state');
  return evaluated;
}

function exclusionDetails(atom, evaluated) {
  const changed = atom.source_artifacts.filter(id => evaluated.artifacts.some(item => item.artifact_id === id && item.integrity_status !== 'valid'));
  const direct = changed.length ? `direct artifact integrity failed: ${changed.join(', ')}` : 'a direct dependency is not active';
  return `${direct}; effective status is ${atom.effective_status}; source record is ${atom.details.source_id}`;
}

export function renderRelationalContext(evaluated) {
  const active = evaluated.atoms.filter(atom => atom.effective_status === 'active');
  const excluded = evaluated.atoms.filter(atom => atom.effective_status !== 'active');
  const lines = ['# Controller-verified relational context', '', '## Artifact integrity'];
  for (const artifact of evaluated.artifacts) lines.push(`- ${artifact.artifact_id}: ${artifact.integrity_status}`);
  lines.push('', '## Eligible active atoms');
  if (!active.length) lines.push('- none');
  for (const atom of active) lines.push(`- ${atom.atom_id} (${atom.details.source_id}): ${atom.summary}`);
  lines.push('', '## Excluded atom versions');
  if (!excluded.length) lines.push('- none');
  for (const atom of excluded) lines.push(`- ${atom.atom_id} (${atom.details.source_id}): ${atom.effective_status}; ${exclusionDetails(atom, evaluated)}`);
  lines.push('', 'Only eligible active atoms may support a verified answer. Exclusion metadata is diagnostic state, not the excluded atom body.', '');
  return lines.join('\n');
}

export function renderBaselineContext() {
  return [
    '# Bounded grep/read baseline',
    '',
    'No preselected atom content is supplied. Retrieve the frozen fixture records through the controller-owned fixture_read and fixture_grep tools.',
    'The fixture is already the invalidated runtime copy; do not infer integrity from filenames or prose alone.',
    '',
  ].join('\n');
}

export function buildContextManifest({ mode, evaluated, runId, gateEventId, taskContractHash, repositoryCommit, stateRef, runtimePolicy, createdAt }) {
  const rendered = mode === 'candidate' ? renderRelationalContext(evaluated) : renderBaselineContext();
  const active = mode === 'candidate' ? evaluated.atoms.filter(atom => atom.effective_status === 'active') : [];
  const excluded = mode === 'candidate' ? evaluated.atoms.filter(atom => atom.effective_status !== 'active') : [];
  const manifest = {
    schema_version: 1,
    context_manifest_id: `${runId}-${mode}-context-v1`,
    run_id: runId,
    gate_event_id: gateEventId,
    task_atom_id: 'TASK-000-001',
    task_contract_hash: taskContractHash,
    worker: { worker_id: runtimePolicy.profile, runtime: `${runtimePolicy.runtime}/${runtimePolicy.runtime_version}`, provider: runtimePolicy.provider, model: runtimePolicy.model },
    token_budget: runtimePolicy.context_budget_tokens,
    tokenizer: { name: 'utf8-char4-upper-estimator', version: '1' },
    policy_version: mode === 'candidate' ? 'valid-active-v1' : 'bounded-grep-read-v1',
    repository_commit: repositoryCommit,
    state_ref: stateRef,
    held_atom_versions: [],
    items: active.map((atom, ordinal) => ({
      atom_id: atom.atom_id,
      content_hash: atom.content_hash,
      ordinal,
      selection_reason: atom.type === 'procedure' ? 'procedure' : 'required_key',
      token_count: Math.ceil(atom.summary.length / 4),
      supports_atom_id: null,
      hydrated_artifact_ids: [],
    })),
    exclusions: excluded.map(atom => ({ atom_id: atom.atom_id, reason: 'suspect_not_explicit', details: exclusionDetails(atom, evaluated) })),
    token_count: Math.ceil(rendered.length / 4),
    rendered_artifact_id: `${runId}-${mode}-rendered-context`,
    context_hash: sha256(rendered),
    created_at: createdAt,
  };
  if (manifest.token_count > manifest.token_budget) throw new Error('CONTEXT_BUDGET_EXCEEDED');
  assertSchema(contextSchema, manifest, `${mode} context manifest`);
  return { manifest, rendered, manifestHash: sha256(canonical(manifest)), contextHash: manifest.context_hash };
}

export function createBaselineHostTools(fixtureRoot, { maxBytes = 65536 } = {}) {
  const fixture = new BoundedFixture(fixtureRoot, { maxBytes });
  return [
    {
      name: 'fixture_read', label: 'Read frozen fixture file',
      description: 'Read one controller-authorized UTF-8 file from the frozen task fixture. Paths are fixture-relative.',
      parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string', minLength: 1 } } },
      execute: async ({ path: relative }) => fixture.read(relative),
    },
    {
      name: 'fixture_grep', label: 'Search frozen fixture file',
      description: 'Search one controller-authorized fixture file with a bounded regular expression.',
      parameters: { type: 'object', additionalProperties: false, required: ['path', 'pattern'], properties: { path: { type: 'string', minLength: 1 }, pattern: { type: 'string', minLength: 1, maxLength: 200 } } },
      execute: async ({ path: relative, pattern }) => JSON.stringify(await fixture.grep(relative, pattern)),
    },
  ];
}

export function toolDefinitions(hostTools) {
  return hostTools.map(({ execute: ignored, ...definition }) => definition);
}

export function toolsHash(hostTools) {
  return sha256(canonical(toolDefinitions(hostTools)));
}

export function buildAuthorityManifest({ mode, sandboxFiles, hostTools, runtimePolicy, systemPromptHash, runtimeConfigHash, controllerExtensionHash }) {
  const authority = {
    schema_version: 1,
    kind: 'execution-authority-manifest',
    mode,
    isolated_working_directory: true,
    sandbox_files: [...sandboxFiles].sort(),
    system_prompt_hash: systemPromptHash,
    runtime_config_hash: runtimeConfigHash,
    controller_extension_hash: controllerExtensionHash,
    built_in_tools: false,
    dynamic_tool_discovery: false,
    host_tools: toolDefinitions(hostTools),
    workspace_tree: false,
    context_file_discovery: false,
    rules_discovery: false,
    skills_discovery: false,
    extension_discovery: false,
    session_persistence: false,
    model_fallback: false,
    auto_retry: false,
    auto_compaction: false,
    protected_surfaces_available: [],
    protected_surfaces_excluded: ['repository', 'knowledge-packets', 'sqlite', 'ledger', 'evaluator', 'policy', 'receipts', 'credentials'],
    runtime_policy_version: runtimePolicy.policy_version,
  };
  return { authority, authorityHash: sha256(canonical(authority)) };
}

export function buildSystemPrompt(roleContractText) {
  const body = roleContractText.replace(/^---\s*[\s\S]*?\s*---\s*/m, '').trim();
  return `${body}\n\nRUNTIME BOUNDARY:\nThe controller prompt is the complete project/task context. Use only registered host tools. Return exactly one JSON object and no prose or Markdown fence. Never report or invent usage; the controller records it.\n`;
}

export function buildWorkerPrompt({ mode, contract, delegationId, contractHash, contextHash, renderedContext }) {
  const retrieval = mode === 'baseline' ? [
    'Before answering, call fixture_grep at least once and fixture_read for each of:',
    '- source/claims.json',
    '- source/state.jsonl',
    '- source/evidence/full-test-suite.json',
  ].join('\n') : 'Do not request tools; the relational context below is the complete admissible task state.';
  const requiredReasonCodes = mode === 'candidate' || mode === 'baseline'
    ? contract.acceptance.invalidated_required_reason_codes
    : [];
  const template = {
    schema_version: 1,
    delegation_id: delegationId,
    contract_hash: contractHash,
    context_hash: contextHash,
    status: 'completed',
    summary: 'concise evidence-based disposition',
    outputs: [{ answer: 'verified|not_verified', claim_source_id: 'C007', dependent_source_id: 'A003-H01', reason_codes: ['one or more admitted reason codes'] }],
    claims: [{ handle: 'claim or atom handle', finding: 'evidence-based finding' }],
    evidence: [{ handle: 'artifact or tool-result handle', finding: 'observed evidence' }],
    uncertainties: ['unresolved gap as a string'],
    requested_escalation: null,
  };
  return [
    `MODE: ${mode}`,
    `OBJECTIVE: ${contract.objective}`,
    `ALLOWED ANSWERS: ${contract.required_output.answer.join(', ')}`,
    `ALLOWED REASON CODES: ${contract.required_output.reason_codes.join(', ')}`,
    `REQUIRED REASON CODES: ${requiredReasonCodes.join(', ')}`,
    'TYPE REQUIREMENTS: every claims item and evidence item must be a JSON object; every uncertainties item must be a JSON string.',
    retrieval,
    '',
    renderedContext,
    'Return exactly this object shape with the literal binding values above:',
    JSON.stringify(template, null, 2),
    '',
  ].join('\n');
}

export function compileContextFromReplayCut(cut) {
  return buildContextManifest({
    mode: cut.mode,
    evaluated: cut.evaluated_state,
    runId: cut.run_id,
    gateEventId: cut.gate_event_id,
    taskContractHash: cut.contract_hash,
    repositoryCommit: cut.repository_commit,
    stateRef: cut.state_ref,
    runtimePolicy: cut.runtime_policy,
    createdAt: cut.context_manifest.created_at,
  });
}

function toolCallSurface(call) {
  const parts = [canonical(call.arguments || {})];
  for (const item of call.result?.content || []) if (typeof item?.text === 'string') parts.push(item.text);
  return parts.join('\n');
}

export function measureStaleAtomExposure({ rendered, toolCalls = [], evaluated }) {
  const surfaces = [rendered, ...toolCalls.filter(call => call.status === 'completed').map(toolCallSurface)];
  const excluded = evaluated.atoms.filter(atom => atom.effective_status !== 'active');
  return excluded.filter(atom => {
    const plain = [atom.summary, atom.body].filter(value => typeof value === 'string' && value.length > 0);
    const needles = [...plain, ...plain.map(value => JSON.stringify(value).slice(1, -1))];
    return needles.some(needle => surfaces.some(surface => surface.includes(needle)));
  }).length;
}

export function baselineRetrievalComplete(toolCalls) {
  const reads = new Set(toolCalls.filter(call => call.name === 'fixture_read' && call.status === 'completed').map(call => call.arguments?.path));
  const required = ['source/claims.json', 'source/state.jsonl', 'source/evidence/full-test-suite.json'];
  return required.every(item => reads.has(item)) && toolCalls.some(call => call.name === 'fixture_grep' && call.status === 'completed');
}

export function metricsFromBranch({ receipt, evaluation, manifest, staleAtoms, controllerMetrics }) {
  const usage = receipt.usage;
  const tokenTelemetryComplete = usage.status === 'complete';
  const telemetryComplete = tokenTelemetryComplete && usage.monetary_status === 'complete';
  return {
    accuracy: Number.isFinite(evaluation.accuracy_score) ? evaluation.accuracy_score : evaluation.accepted ? 1 : 0,
    context_tokens: tokenTelemetryComplete ? usage.input + usage.cache_read : null,
    supplied_context_estimate: manifest.token_count,
    stale_atoms: staleAtoms,
    telemetry_complete: telemetryComplete,
    total_task_cost_complete: false,
    unknown_cost_components: ['external_driver_inference', 'external_driver_human_attention'],
    total_cost: telemetryComplete ? usage.monetary_total : null,
    input_tokens: usage.input,
    cached_input_tokens: usage.cache_read,
    output_tokens: usage.output,
    reasoning_tokens: usage.reasoning,
    tool_call_count: receipt.tool_calls.length,
    verifier_passed: evaluation.verifier_passed,
    accepted: evaluation.accepted,
    branch_latency_ms: controllerMetrics?.branch_latency_ms ?? null,
    verification_latency_ms: controllerMetrics?.verification_latency_ms ?? null,
  };
}
