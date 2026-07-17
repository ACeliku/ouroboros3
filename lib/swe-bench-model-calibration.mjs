import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { verifyExecutionReceipt } from './execution-receipt.mjs';
import { verifyLedger } from './event-ledger.mjs';
import { evaluateAdaptiveOutput } from './structured-worker-output.mjs';
import { projectOmpReceiptUsage, validateNormalizedProviderCostPolicy } from './normalized-provider-cost.mjs';
import { independentlyGradeDjangoOutput } from './swe-bench-calibration-replay.mjs';
import {
  buildDjangoEvalScript, deriveDjangoDirectives, deriveTestFiles,
} from './swe-bench-calibration.mjs';
import { verifyVerifierOwnedStateTransition } from './verifier-owned-state.mjs';

export const SWE_MODEL_PROTOCOL_REF = 'config/e1-swe-bench-model-calibration-061.json';
export const SWE_MODEL_SUCCESSOR_PROTOCOL_REF = 'config/e1-swe-bench-model-calibration-062.json';
export const SWE_MODEL_INSTANCE_ID = 'django__django-14631';
export const SWE_MODEL_IMAGE_DIGEST = 'sha256:d94b6b8f16628752c95ddbbd97a303a905c3b6b695f49e83efdbb5e50979e2d3';
export const SWE_MODEL_PROBLEM_SHA256 = '1d3f964a6347e618040724052803c6e2011af7a3288f08293494b40da803118d';
const TEST_PATCH_SHA256 = 'e772038448f76dd6e393700751d8b84d4e607e6fd6ed1efcf6e030f3b401e20b';
const HASH = /^[a-f0-9]{64}$/;
const GIT_HASH = /^[a-f0-9]{40}$/;

function unique(values) { return [...new Set(values)]; }

export function validateSweModelProtocol(protocol) {
  const errors = [];
  const identity = {
    'e1-061-swe-bench-single-model-calibration': {
      baseline: '353f40f5a35bd8028fb2405d3068ce1208bc7f7c', predecessor: '595167733af19276e19ac1935434300ab533b37972036ac7cf29eb2e0c4e0e28',
      disposition: 'VALID_ZERO_MODEL_PLUMBING', evidence: 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-model-calibration-v1',
      external: '../MythiPiPhonenix-cache/e1-061', attempt: 'e1-061-model-attempt-001',
    },
    'e1-062-swe-bench-single-model-calibration': {
      baseline: '1359eee5609134565216e83a0601c1f27f2289bd', predecessor: 'c411fe6c6c8069e81c0db101d730ee4f03b6d3f2a902a6826344201589af42a9',
      disposition: 'PRESERVED_MODEL_CALIBRATION_FAILURE', evidence: 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-model-calibration-v2',
      external: '../MythiPiPhonenix-cache/e1-062', attempt: 'e1-062-model-attempt-001',
    },
  }[protocol?.experiment_id];
  if (protocol?.schema_version !== 1 || protocol?.kind !== 'swe-bench-single-model-calibration-v1'
    || !identity) errors.push('protocol identity mismatch');
  if (!identity || protocol?.baseline_commit !== identity.baseline
    || protocol?.predecessor?.manifest_hash !== identity.predecessor
    || protocol?.predecessor?.disposition !== identity.disposition) errors.push('predecessor binding mismatch');
  if (protocol?.task?.instance_id !== SWE_MODEL_INSTANCE_ID
    || protocol?.task?.base_commit !== '84400d2e9db7c51fee4e9bb04c028f665b8e7624'
    || protocol?.task?.problem_statement_sha256 !== SWE_MODEL_PROBLEM_SHA256
    || protocol?.task?.problem_statement_bytes !== 1405) errors.push('task identity mismatch');
  if (protocol?.image?.digest !== SWE_MODEL_IMAGE_DIGEST
    || !String(protocol?.image?.immutable_ref || '').endsWith(`@${SWE_MODEL_IMAGE_DIGEST}`)) errors.push('image identity mismatch');
  const model = protocol?.model || {};
  if (model.profile !== 'phoenix_implementer' || model.provider !== 'openai-codex'
    || model.model !== 'gpt-5.6-luna' || model.effort !== 'high'
    || model.runtime !== 'omp/16.4.6') errors.push('model route mismatch');
  const execution = protocol?.execution || {};
  if (execution.model_requests !== 1 || execution.outcome_retries !== 0
    || execution.delegation_enabled !== false || canonical(execution.host_tools) !== canonical(['container_exec'])
    || execution.container_exec_calls_max !== 32 || execution.container_network !== 'none'
    || execution.cpus !== 4 || execution.memory_bytes !== 8589934592 || execution.pids !== 4096
    || execution.working_directory !== '/testbed') errors.push('execution boundary mismatch');
  if (protocol?.verifier?.test_patch_sha256 !== TEST_PATCH_SHA256
    || protocol?.verifier?.protected_until_model_completion !== true
    || protocol?.verifier?.fail_to_pass_count !== 2 || protocol?.verifier?.pass_to_pass_count !== 117) errors.push('verifier boundary mismatch');
  if (!identity || protocol?.archive?.evidence_root !== identity.evidence
    || protocol?.archive?.external_root !== identity.external || protocol?.archive?.attempt_id !== identity.attempt
    || protocol?.archive?.global_prune !== false
    || protocol?.stopping_rule !== 'Execute exactly one outcome-bearing model request. Never retry based on output or reward. Preserve empty, invalid, failing, negative, excluded, and successful outcomes.') errors.push('archive or stopping rule mismatch');
  if (protocol?.experiment_id === 'e1-062-swe-bench-single-model-calibration'
    && (protocol?.repair?.scope_expansion !== false
      || protocol?.repair?.failure_stage !== 'pre_pull' || protocol?.repair?.predecessor_model_requests !== 0
      || protocol?.repair?.change !== 'Omit the child-process signal option when no AbortSignal exists; preserve it unchanged when a signal is supplied.')) {
    errors.push('E1-062 repair boundary mismatch');
  }
  return unique(errors);
}

async function actualFiles(root) {
  const rows = [];
  async function visit(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await visit(path.join(directory, entry.name), relative);
      else if (entry.isFile()) rows.push(relative);
      else throw new Error(`archive entry is not regular: ${relative}`);
    }
  }
  await visit(root);
  return rows.sort();
}

export async function independentlyVerifySweModelArchive({ archiveRoot, observation }) {
  const bytes = await readFile(path.join(archiveRoot, 'pre-cleanup-manifest.json'));
  const manifest = JSON.parse(bytes);
  if (manifest.archive_manifest_hash !== hashObject(manifest, ['archive_manifest_hash'])) throw new Error('archive manifest hash mismatch');
  const seen = new Set();
  for (const row of manifest.files || []) {
    if (typeof row.ref !== 'string' || row.ref.includes('..') || path.isAbsolute(row.ref) || seen.has(row.ref)) throw new Error('archive path invalid');
    seen.add(row.ref);
    const file = await readFile(path.join(archiveRoot, ...row.ref.split('/')));
    if (file.length !== row.bytes || sha256(file) !== row.sha256) throw new Error(`archive drift: ${row.ref}`);
  }
  const expected = [...seen, 'cleanup.json', 'pre-cleanup-manifest.json'].sort();
  if (canonical(await actualFiles(archiveRoot)) !== canonical(expected)) throw new Error('archive file set drift');
  if (sha256(bytes) !== observation.archive.pre_cleanup_manifest_sha256
    || bytes.length !== observation.archive.pre_cleanup_manifest_bytes
    || manifest.archive_manifest_hash !== observation.archive.pre_cleanup_manifest_hash) throw new Error('observation archive binding mismatch');
  const cleanup = JSON.parse(await readFile(path.join(archiveRoot, 'cleanup.json')));
  if (canonical(cleanup) !== canonical(observation.cleanup)) throw new Error('cleanup binding mismatch');
  return { file_count: manifest.files.length, file_set_hash: sha256(canonical(manifest.files)) };
}

export async function independentlyReplaySweModelCalibration({ archiveRoot, observation, protocol }) {
  const errors = validateSweModelProtocol(protocol);
  const protocolBytes = await readFile(path.join(archiveRoot, 'protocol.json'));
  const archivedProtocol = JSON.parse(protocolBytes);
  const protocolHash = sha256(canonical(archivedProtocol));
  if (canonical(archivedProtocol) !== canonical(protocol) || observation.protocol_hash !== protocolHash) errors.push('protocol archive binding mismatch');
  const task = JSON.parse(await readFile(path.join(archiveRoot, 'task', 'task-seal.json')));
  const statement = await readFile(path.join(archiveRoot, 'task', 'problem-statement.md'));
  if (task.problem_statement_sha256 !== SWE_MODEL_PROBLEM_SHA256 || sha256(statement) !== SWE_MODEL_PROBLEM_SHA256
    || statement.length !== 1405 || task.raw_content_printed !== false) errors.push('task statement binding mismatch');
  const completion = JSON.parse(await readFile(path.join(archiveRoot, 'arm', 'candidate-completion.json')));
  const seal = JSON.parse(await readFile(path.join(archiveRoot, 'candidate-completion-seal.json')));
  const initialDiff = await readFile(path.join(archiveRoot, 'arm', 'initial-diff.bin'));
  const initialStatus = await readFile(path.join(archiveRoot, 'arm', 'initial-status.bin'));
  const candidateDiff = await readFile(path.join(archiveRoot, 'arm', 'candidate-diff.bin'));
  const candidateStatus = await readFile(path.join(archiveRoot, 'arm', 'candidate-status.bin'));
  const postDiff = await readFile(path.join(archiveRoot, 'arm', 'post-verifier-diff.bin'));
  const postStatus = await readFile(path.join(archiveRoot, 'arm', 'post-verifier-status.bin'));
  const testPatch = await readFile(path.join(archiveRoot, 'protected', 'test.patch'), 'utf8');
  let stateTransition = null;
  try {
    stateTransition = verifyVerifierOwnedStateTransition({
      candidateDiff, candidateStatus, postDiff, postStatus,
      verifierOwnedPaths: deriveTestFiles(testPatch),
    });
  } catch (error) {
    errors.push(`candidate state binding mismatch: ${error.message}`);
  }
  if (initialDiff.length || initialStatus.length || completion.candidate_diff_sha256 !== sha256(candidateDiff)
    || completion.candidate_status_sha256 !== sha256(candidateStatus)
    || !GIT_HASH.test(completion.image_head || '') || !GIT_HASH.test(completion.image_tree || '')
    || seal.all_candidates_completed !== true || seal.all_model_requests_completed !== true || seal.model_requests !== 1
    || seal.candidate_diff_sha256 !== completion.candidate_diff_sha256) errors.push('candidate state binding mismatch');
  const receipt = JSON.parse(await readFile(path.join(archiveRoot, observation.model.receipt_ref)));
  const contract = JSON.parse(await readFile(path.join(archiveRoot, 'arm', 'model', 'contract.json')));
  const context = await readFile(path.join(archiveRoot, 'arm', 'model', 'rendered-context.md'), 'utf8');
  const contextManifest = JSON.parse(await readFile(path.join(archiveRoot, 'arm', 'model', 'context-manifest.json')));
  const authority = JSON.parse(await readFile(path.join(archiveRoot, 'arm', 'model', 'authority.json')));
  const profileBytes = await readFile(path.join(archiveRoot, 'arm', 'model', 'profile.md'));
  const controllerExtensionBytes = await readFile(path.join(archiveRoot, 'arm', 'model', 'runtime-tool-wall.ts'));
  if (sha256(canonical(contract)) !== receipt.contract_hash
    || sha256(context) !== receipt.context_hash
    || sha256(canonical(contextManifest)) !== receipt.context_manifest_hash
    || sha256(canonical(authority)) !== receipt.authority_hash
    || sha256(canonical(authority.host_tools)) !== receipt.tools_hash
    || sha256(profileBytes) !== protocol.model.profile_sha256
    || sha256(controllerExtensionBytes) !== protocol.model.controller_extension_sha256
    || contract.child_delegation !== false || contract.retries !== 0
    || canonical(contract.allowed_tools) !== canonical(['container_exec'])
    || contextManifest.task_statement_sha256 !== SWE_MODEL_PROBLEM_SHA256
    || contextManifest.null_context !== true) errors.push('contract, context, or authority binding mismatch');
  const receiptCheck = verifyExecutionReceipt(receipt, {
    delegation_id: observation.model.delegation_id,
    profile: 'phoenix_implementer', provider: 'openai-codex', model: 'gpt-5.6-luna', thinking: 'high',
    role_contract_hash: observation.model.role_contract_hash,
    contract_hash: observation.model.contract_hash,
    context_manifest_hash: observation.model.context_manifest_hash,
    context_hash: observation.model.context_hash,
    tools_hash: observation.model.tools_hash,
    authority_hash: observation.model.authority_hash,
    output_budget_chars: 12000,
    observed_tools: ['container_exec'],
  });
  if (!receiptCheck.ok || receipt.receipt_hash !== observation.model.receipt_hash
    || receipt.tool_calls.some(call => call.name !== 'container_exec')
    || receipt.tool_calls.length > 32 || observation.model.model_requests !== 1) errors.push('model receipt disagreement');
  const rawEvents = await readFile(path.join(archiveRoot, observation.model.raw_events_ref));
  if (sha256(rawEvents) !== receipt.raw_events.sha256) errors.push('raw model events drift');
  const rawRows = rawEvents.toString('utf8').trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  const promptCount = rawRows.filter(row => row.direction === 'out' && row.frame?.type === 'prompt').length;
  if (promptCount !== 1) errors.push('raw RPC prompt count is not one');
  const indexText = await readFile(path.join(archiveRoot, 'arm', 'tool-output', 'index.jsonl'), 'utf8');
  const indexRows = indexText.trim() ? indexText.trim().split(/\r?\n/).map(line => JSON.parse(line)) : [];
  const completedCalls = receipt.tool_calls.filter(call => call.status === 'completed');
  if (indexRows.length !== completedCalls.length) errors.push('executed tool index count mismatch');
  for (let index = 0; index < Math.min(indexRows.length, completedCalls.length); index += 1) {
    const row = indexRows[index];
    const call = completedCalls[index];
    const stdout = await readFile(path.join(archiveRoot, row.stdout_ref));
    const stderr = await readFile(path.join(archiveRoot, row.stderr_ref));
    const lifecycle = JSON.parse(await readFile(path.join(archiveRoot, row.lifecycle_ref)));
    const resultText = call.result?.content?.find(item => item?.type === 'text')?.text;
    let result = null;
    try { result = JSON.parse(resultText); } catch { errors.push(`tool ${index + 1} result is not JSON`); }
    if (row.ordinal !== index + 1 || row.arguments_hash !== call.arguments_hash
      || row.command_sha256 !== sha256(call.arguments.command)
      || row.stdout_sha256 !== sha256(stdout) || row.stderr_sha256 !== sha256(stderr)
      || canonical(row.lifecycle) !== canonical(lifecycle)
      || result?.exit_code !== lifecycle.exit_code || result?.timed_out !== lifecycle.timed_out
      || result?.stdout_tail !== (stdout.length <= 12000 ? stdout : stdout.subarray(stdout.length - 12000)).toString('utf8')
      || result?.stderr_tail !== (stderr.length <= 4000 ? stderr : stderr.subarray(stderr.length - 4000)).toString('utf8')
      || result?.stdout_truncated !== (stdout.length > 12000)
      || result?.stderr_truncated !== (stderr.length > 4000)) errors.push(`tool ${index + 1} execution evidence mismatch`);
  }
  const workerSchema = JSON.parse(await readFile(path.join(archiveRoot, 'arm', 'model', 'worker-result.schema.json')));
  const evaluated = evaluateAdaptiveOutput({
    text: receipt.result.text, workerSchema, nodeId: 'model-null-context', delegationId: receipt.delegation_id,
    contractHash: receipt.contract_hash, contextHash: receipt.context_hash, outputBudgetChars: 12000,
  }).evaluation;
  const recordedEvaluation = JSON.parse(await readFile(path.join(archiveRoot, 'arm', 'model', 'output-evaluation.json')));
  if (canonical(evaluated) !== canonical(recordedEvaluation)
    || evaluated.accepted !== observation.model.output_contract_valid) errors.push('structured output evaluation drift');
  try { await verifyLedger(path.join(archiveRoot, 'events.jsonl')); }
  catch (error) { errors.push(`event ledger invalid: ${error.message}`); }
  const verifierSeal = JSON.parse(await readFile(path.join(archiveRoot, 'protected', 'verifier-seal.json')));
  const completionSealBytes = await readFile(path.join(archiveRoot, 'candidate-completion-seal.json'));
  const evalScript = await readFile(path.join(archiveRoot, 'protected', 'eval.sh'));
  const expectedEvalScript = Buffer.from(buildDjangoEvalScript({
    testPatch,
    baseCommit: protocol.task.base_commit,
    testFiles: deriveTestFiles(testPatch),
    directives: deriveDjangoDirectives(testPatch),
  }));
  if (verifierSeal.test_patch_sha256 !== TEST_PATCH_SHA256
    || sha256(testPatch) !== TEST_PATCH_SHA256
    || verifierSeal.candidate_completion_seal_sha256 !== sha256(completionSealBytes)
    || !evalScript.equals(expectedEvalScript)) errors.push('protected verifier binding mismatch');
  const grading = JSON.parse(await readFile(path.join(archiveRoot, 'protected', 'grading.json')));
  const combined = await readFile(path.join(archiveRoot, 'arm', 'combined-output.log'), 'utf8');
  let report = null;
  try { report = independentlyGradeDjangoOutput(combined, grading); }
  catch (error) { errors.push(`independent grading failed: ${error.message}`); }
  if (report && canonical(report) !== canonical(observation.verifier.report)) errors.push('primary and independent grading disagree');
  if (canonical(observation.candidate) !== canonical(completion)) errors.push('observation candidate binding mismatch');
  if (observation.observation_hash !== hashObject(observation, ['observation_hash'])) errors.push('observation self-hash mismatch');
  const costPolicyBytes = await readFile(path.join(archiveRoot, 'cost', 'normalized-policy.json'));
  const costSourceBytes = await readFile(path.join(archiveRoot, 'cost', 'tariff-source.json'));
  const costPolicy = JSON.parse(costPolicyBytes);
  const costErrors = validateNormalizedProviderCostPolicy(costPolicy, JSON.parse(costSourceBytes), sha256(costSourceBytes));
  errors.push(...costErrors.map(error => `normalized cost policy: ${error}`));
  const normalizedCost = projectOmpReceiptUsage(costPolicy, receipt);
  if (canonical(normalizedCost) !== canonical(observation.cost.normalized_provider)) errors.push('normalized provider cost drift');
  let archive = null;
  try { archive = await independentlyVerifySweModelArchive({ archiveRoot, observation }); }
  catch (error) { errors.push(error.message); }
  const replay = {
    schema_version: 1,
    kind: 'swe-bench-single-model-independent-replay-v1',
    experiment_id: protocol.experiment_id,
    valid: errors.length === 0,
    errors: unique(errors),
    protocol_hash: protocolHash,
    receipt_hash: receipt.receipt_hash,
    candidate_diff_sha256: completion.candidate_diff_sha256,
    evaluated_candidate_diff_sha256: stateTransition?.evaluated_candidate_diff_sha256 || null,
    candidate_state_transition: stateTransition,
    reward: report?.resolved === true ? 1 : 0,
    report,
    archive,
    replay_hash: '',
  };
  replay.replay_hash = hashObject(replay, ['replay_hash']);
  return replay;
}

export function sealSweModelRecord(value, field) {
  const result = structuredClone(value);
  result[field] = '';
  result[field] = hashObject(result, [field]);
  if (!HASH.test(result[field])) throw new Error('record hash failed');
  return result;
}
