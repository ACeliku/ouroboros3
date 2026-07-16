import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { BoundedTree, createExecutionSandbox, safeRelativePath } from './context-authority.mjs';
import { parseStructuredResult } from './evaluator.mjs';
import { assertSchema, validateSchema } from './json-schema.mjs';
import { excerptText, verifyRepoScoutOutput } from './repo-scout-verifier.mjs';
import { evaluateSemanticRubric } from './semantic-rubric.mjs';

const contextSchema = JSON.parse(await readFile(
  new URL('../contracts/context-manifest.schema.json', import.meta.url),
  'utf8',
));
const outputSchema = JSON.parse(await readFile(
  new URL('../contracts/repo-scout-output.schema.json', import.meta.url),
  'utf8',
));
const outputRefSchema = JSON.parse(await readFile(
  new URL('../contracts/repo-scout-output-ref.schema.json', import.meta.url),
  'utf8',
));
const taskSchema = JSON.parse(await readFile(
  new URL('../contracts/repo-scout-task.schema.json', import.meta.url),
  'utf8',
));

const retainedReceiptFailures = new Set(['result exceeded output budget']);

export function classifyRepoScoutReceiptErrors(receiptErrors) {
  const retained = receiptErrors.length > 0 && receiptErrors.every(error => retainedReceiptFailures.has(error));
  return {
    retained_failure: retained ? 'output_budget' : null,
    retained_failure_errors: retained ? [receiptErrors.join('; ')] : [],
    integrity_errors: retained ? [] : [...receiptErrors],
  };
}

export function validateRepoScoutTask(task, template) {
  assertSchema(taskSchema, task, 'repository scout task');
  const acceptance = task.acceptance || {};
  const minFindings = acceptance.min_findings ?? template.definition.acceptance.min_findings;
  const maxFindings = acceptance.max_findings ?? template.definition.acceptance.max_findings;
  if (minFindings > maxFindings) throw new Error('task min_findings exceeds max_findings');
  if (minFindings < template.definition.acceptance.min_findings || maxFindings > template.definition.acceptance.max_findings) {
    throw new Error('task finding bounds exceed contract template authority');
  }
  return task;
}

export async function createRepositorySnapshot({ repositoryRoot, snapshotRoot, repositoryCommit, paths, readSource = null, maxFileBytes = 1024 * 1024, maxTotalBytes = 4 * 1024 * 1024 }) {
  const uniquePaths = [...new Set(paths.map(item => safeRelativePath(item)))].sort();
  if (!uniquePaths.length) throw new Error('repository snapshot requires at least one path');
  const tree = new BoundedTree(repositoryRoot, { maxBytes: maxFileBytes });
  const files = {};
  const entries = [];
  let totalBytes = 0;
  for (const relative of uniquePaths) {
    let bytes;
    if (readSource) {
      bytes = Buffer.from(await readSource(relative));
    } else {
      const source = path.join(repositoryRoot, relative);
      const stat = await lstat(source);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`snapshot path is not a regular file: ${relative}`);
      bytes = Buffer.from(await tree.read(relative), 'utf8');
    }
    if (bytes.length > maxFileBytes) throw new Error(`snapshot file exceeds byte limit: ${relative}`);
    totalBytes += bytes.length;
    if (totalBytes > maxTotalBytes) throw new Error('repository snapshot exceeds total byte limit');
    files[relative] = bytes;
    entries.push({ path: relative, sha256: sha256(bytes), bytes: bytes.length });
  }
  await createExecutionSandbox(snapshotRoot, files);
  const snapshotHash = sha256(canonical({ repository_commit: repositoryCommit, files: entries }));
  return {
    schema_version: 1,
    kind: 'repository-snapshot-manifest',
    repository_commit: repositoryCommit,
    snapshot_hash: snapshotHash,
    total_bytes: totalBytes,
    files: entries,
  };
}

export async function verifyRepositorySnapshot({ snapshotRoot, manifest }) {
  const errors = [];
  const expectedHash = sha256(canonical({ repository_commit: manifest.repository_commit, files: manifest.files }));
  if (manifest.snapshot_hash !== expectedHash) errors.push('snapshot manifest hash mismatch');
  let totalBytes = 0;
  const tree = new BoundedTree(snapshotRoot, { maxBytes: 1024 * 1024 });
  for (const entry of manifest.files || []) {
    try {
      const text = await tree.read(entry.path);
      const bytes = Buffer.from(text, 'utf8');
      totalBytes += bytes.length;
      if (bytes.length !== entry.bytes) errors.push(`${entry.path}: snapshot byte count mismatch`);
      if (sha256(bytes) !== entry.sha256) errors.push(`${entry.path}: snapshot content hash mismatch`);
    } catch (error) {
      errors.push(`${entry.path}: ${error.message}`);
    }
  }
  if (totalBytes !== manifest.total_bytes) errors.push('snapshot total byte count mismatch');
  return { pass: errors.length === 0, errors, snapshot_hash: expectedHash };
}

export function createRepoScoutHostTools(snapshotRoot, snapshotManifest, { maxBytes = 65536 } = {}) {
  const allowed = new Set(snapshotManifest.files.map(entry => entry.path));
  const tree = new BoundedTree(snapshotRoot, { maxBytes });
  const requireAllowed = relative => {
    const safe = safeRelativePath(relative);
    if (!allowed.has(safe)) throw new Error(`path is outside the authorized snapshot: ${safe}`);
    return safe;
  };
  return [
    {
      name: 'repo_list', label: 'List snapshot files',
      description: 'List the complete controller-authorized repository snapshot inventory.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      execute: async () => JSON.stringify(snapshotManifest.files),
    },
    {
      name: 'repo_read', label: 'Read snapshot file',
      description: 'Read one UTF-8 file from the controller-authorized repository snapshot.',
      parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string', minLength: 1 } } },
      execute: async ({ path: relative }) => tree.read(requireAllowed(relative)),
    },
    {
      name: 'repo_grep', label: 'Search snapshot file',
      description: 'Search one authorized snapshot file for a bounded literal string and return matching line numbers.',
      parameters: { type: 'object', additionalProperties: false, required: ['path', 'query'], properties: { path: { type: 'string', minLength: 1 }, query: { type: 'string', minLength: 1, maxLength: 200 } } },
      execute: async ({ path: relative, query }) => {
        const text = await tree.read(requireAllowed(relative));
        const needle = query.toLowerCase();
        const matches = text.split(/\r?\n/).map((line, index) => ({ line: index + 1, text: line }))
          .filter(item => item.text.toLowerCase().includes(needle));
        return JSON.stringify(matches);
      },
    },
    {
      name: 'repo_excerpt', label: 'Create evidence handle',
      description: 'Return controller-computed evidence for one inclusive line range in an authorized snapshot file.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['path', 'line_start', 'line_end'],
        properties: {
          path: { type: 'string', minLength: 1 },
          line_start: { type: 'integer', minimum: 1 },
          line_end: { type: 'integer', minimum: 1 },
        },
      },
      execute: async ({ path: relative, line_start: lineStart, line_end: lineEnd }) => {
        const safe = requireAllowed(relative);
        const text = await tree.read(safe);
        const excerpt = excerptText(text, lineStart, lineEnd);
        const handle = { kind: 'repo_excerpt_v1', path: safe, line_start: lineStart, line_end: lineEnd, excerpt_sha256: sha256(excerpt) };
        return JSON.stringify({
          evidence_id: `E-${sha256(canonical(handle)).slice(0, 16)}`,
          handle,
          excerpt,
        });
      },
    },
  ];
}

export function buildRepoScoutContext({ runId, gateEventId, task, template, snapshotManifest, repositoryCommit, stateRef, runtimePolicy, createdAt }) {
  const rendered = [
    `TASK ID: ${task.task_id}`,
    `OBJECTIVE: ${task.objective}`,
    `QUESTION: ${task.question}`,
    `SNAPSHOT: ${snapshotManifest.snapshot_hash}`,
    'AUTHORIZED FILES:',
    ...snapshotManifest.files.map(entry => `- ${entry.path} (${entry.bytes} bytes, sha256 ${entry.sha256})`),
    '',
    `STOPPING RULE: ${task.stopping_rule}`,
    'Return only evidence that can be checked against this snapshot. Distinguish active blockers from Phase-specific code that does not govern the E1 path.',
    '',
  ].join('\n');
  const manifest = {
    schema_version: 1,
    context_manifest_id: `${runId}-scout-context-v1`,
    run_id: runId,
    gate_event_id: gateEventId,
    task_atom_id: task.task_atom_id,
    task_contract_hash: template.contract_hash,
    worker: {
      worker_id: runtimePolicy.profile,
      runtime: `${runtimePolicy.runtime}/${runtimePolicy.runtime_version}`,
      provider: runtimePolicy.provider,
      model: runtimePolicy.model,
    },
    token_budget: runtimePolicy.context_budget_tokens,
    tokenizer: { name: 'utf8-char4-upper-estimator', version: '1' },
    policy_version: 'repo-scout-context-v1',
    repository_commit: repositoryCommit,
    state_ref: stateRef,
    held_atom_versions: [],
    items: [],
    exclusions: [],
    token_count: Math.ceil(rendered.length / 4),
    rendered_artifact_id: `${runId}-scout-rendered-context`,
    context_hash: sha256(rendered),
    created_at: createdAt,
  };
  if (manifest.token_count > manifest.token_budget) throw new Error('CONTEXT_BUDGET_EXCEEDED');
  assertSchema(contextSchema, manifest, 'repo scout context manifest');
  return { manifest, rendered, manifestHash: sha256(canonical(manifest)), contextHash: manifest.context_hash };
}

export function buildRepoScoutPrompt({ task, template, snapshotManifest, outputBudgetChars = 4000 }) {
  const usesEvidenceRefs = template.definition.verifier.kind === 'repo_excerpt_refs_v1';
  const acceptance = {
    min_findings: task.acceptance?.min_findings ?? template.definition.acceptance.min_findings,
    max_findings: task.acceptance?.max_findings ?? template.definition.acceptance.max_findings,
    max_claim_chars: task.acceptance?.max_claim_chars ?? 500,
    max_evidence_per_finding: task.acceptance?.max_evidence_per_finding ?? 6,
  };
  const example = {
    task_status: 'completed',
    findings: Array.from({ length: acceptance.min_findings }, (_, index) => ({
      finding_id: `F${String(index + 1).padStart(3, '0')}`,
      disposition: 'supported',
      claim: 'One concise claim answering the assigned question.',
      evidence: usesEvidenceRefs
        ? ['E-0123456789abcdef']
        : [{ kind: 'repo_excerpt_v1', path: 'authorized/path', line_start: 1, line_end: 1, excerpt_sha256: 'copy the exact hash returned by repo_excerpt' }],
    })),
    requested_escalation_reason: null,
  };
  return [
    `CONTRACT TEMPLATE: ${template.definition.template_id}`,
    `CONTRACT HASH: ${template.contract_hash}`,
    `TASK: ${task.objective}`,
    `QUESTION: ${task.question}`,
    `SNAPSHOT: ${snapshotManifest.snapshot_hash}`,
    `REQUIRED FINDINGS: ${acceptance.min_findings}-${acceptance.max_findings}`,
    `MAX CLAIM CHARACTERS: ${acceptance.max_claim_chars}`,
    `MAX EVIDENCE HANDLES PER FINDING: ${acceptance.max_evidence_per_finding}`,
    `TOTAL OUTPUT BUDGET: keep the complete JSON object below ${outputBudgetChars} characters`,
    '',
    'Use repo_list, repo_grep, and repo_read to inspect only the bounded snapshot.',
    usesEvidenceRefs
      ? 'For every finding, call repo_excerpt for each final cited line range and copy only its evidence_id string exactly into evidence. Never reproduce or alter path, range, or hash fields.'
      : 'For every finding, call repo_excerpt for each final cited line range and copy its handle exactly into evidence.',
    'Do not cite a hash from the inventory as excerpt evidence. Do not propose edits or select a strategy.',
    'Return exactly one JSON object with no Markdown fence or prose.',
    JSON.stringify(example, null, 2),
    '',
  ].join('\n');
}

function evidenceFromToolCalls(toolCalls) {
  const handles = new Set();
  const references = new Map();
  for (const call of toolCalls || []) {
    if (call.name !== 'repo_excerpt' || call.status !== 'completed') continue;
    for (const item of call.result?.content || []) {
      if (typeof item?.text !== 'string') continue;
      try {
        const value = JSON.parse(item.text);
        if (value?.handle) {
          handles.add(canonical(value.handle));
          const expectedId = `E-${sha256(canonical(value.handle)).slice(0, 16)}`;
          if (value.evidence_id === expectedId) references.set(expectedId, value.handle);
        }
      } catch {}
    }
  }
  return { handles, references };
}

export async function evaluateRepoScoutCompletion({ text, snapshotRoot, template, task = {}, semanticRubric = null, delegationId, toolCalls, outputBudgetChars }) {
  const usesEvidenceRefs = template.definition.verifier.kind === 'repo_excerpt_refs_v1';
  const evaluation = {
    schema_version: 1,
    kind: 'controller-evaluation',
    evaluator_version: semanticRubric?.evaluator_version || (usesEvidenceRefs ? 'repo-scout-evidence-ref-v2' : 'repo-scout-evidence-v1'),
    delegation_id: delegationId,
    contract_complete: false,
    schema_valid: false,
    binding_valid: true,
    verifier_executed: false,
    verifier_passed: false,
    repair_required: false,
    accepted: false,
    failure_class: null,
    verified_handles: 0,
    errors: [],
  };
  let output;
  try {
    output = parseStructuredResult(text);
  } catch (error) {
    evaluation.failure_class = 'schema';
    evaluation.errors.push(error.message);
    return seal(evaluation);
  }
  if (Array.from(JSON.stringify(output)).length > outputBudgetChars) {
    evaluation.failure_class = 'output_budget';
    evaluation.errors.push('structured result exceeds output budget');
    return seal(evaluation);
  }
  const schemaErrors = validateSchema(usesEvidenceRefs ? outputRefSchema : outputSchema, output);
  if (schemaErrors.length) {
    evaluation.failure_class = 'schema';
    evaluation.errors.push(...schemaErrors);
    return seal(evaluation);
  }
  evaluation.schema_valid = true;
  const acceptance = {
    min_findings: task.acceptance?.min_findings ?? template.definition.acceptance.min_findings,
    max_findings: task.acceptance?.max_findings ?? template.definition.acceptance.max_findings,
    max_claim_chars: task.acceptance?.max_claim_chars ?? 500,
    max_evidence_per_finding: task.acceptance?.max_evidence_per_finding ?? 6,
  };
  evaluation.contract_complete = output.findings.length >= acceptance.min_findings
    && output.findings.length <= acceptance.max_findings
    && output.findings.every(finding => Array.from(finding.claim).length <= acceptance.max_claim_chars
      && finding.evidence.length <= acceptance.max_evidence_per_finding);
  if (!evaluation.contract_complete) {
    evaluation.failure_class = 'contract';
    evaluation.errors.push('result violates task-level finding, claim, or evidence bounds');
    return seal(evaluation);
  }
  const generated = evidenceFromToolCalls(toolCalls);
  let verifiedOutput = output;
  if (usesEvidenceRefs) {
    const unresolved = [];
    verifiedOutput = {
      ...output,
      findings: output.findings.map(finding => ({
        ...finding,
        evidence: finding.evidence.map(evidenceId => {
          const handle = generated.references.get(evidenceId);
          if (!handle) unresolved.push(`${finding.finding_id}: unknown controller evidence ID ${evidenceId}`);
          return handle;
        }),
      })),
    };
    if (unresolved.length) {
      evaluation.binding_valid = false;
      evaluation.failure_class = 'binding';
      evaluation.errors.push(...unresolved);
      return seal(evaluation);
    }
  } else {
    for (const finding of output.findings) {
      for (const evidence of finding.evidence) {
        if (!generated.handles.has(canonical(evidence))) evaluation.errors.push(`${finding.finding_id}: evidence handle was not returned by repo_excerpt`);
      }
    }
  }
  const verification = await verifyRepoScoutOutput({ output: verifiedOutput, snapshotRoot });
  evaluation.verifier_executed = true;
  evaluation.verified_handles = verification.verified_handles;
  evaluation.errors.push(...verification.errors);
  evaluation.verifier_passed = verification.pass && evaluation.errors.length === 0;
  if (!evaluation.verifier_passed) {
    evaluation.failure_class = 'candidate';
    evaluation.repair_required = template.definition.repair_round_limit > 0;
    return seal(evaluation);
  }
  if (semanticRubric) {
    evaluation.evidence_verifier_passed = true;
    evaluation.semantic = evaluateSemanticRubric({ output: verifiedOutput, rubric: semanticRubric });
    evaluation.accuracy_score = evaluation.semantic.accuracy_score;
    if (!evaluation.semantic.accepted) {
      evaluation.verifier_passed = false;
      evaluation.failure_class = 'candidate';
      evaluation.repair_required = template.definition.repair_round_limit > 0;
      evaluation.errors.push(`semantic accuracy ${evaluation.accuracy_score} is below ${semanticRubric.minimum_accuracy}`);
      return seal(evaluation);
    }
  }
  evaluation.accepted = true;
  return seal(evaluation);
}

function seal(value) {
  value.evaluation_hash = hashObject(value, ['evaluation_hash']);
  return value;
}
