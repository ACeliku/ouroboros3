import { execFileSync } from 'node:child_process';
import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import { independentlyReplayCompleteCostVector } from './complete-cost-replay.mjs';
import { buildAuditedCompleteCostVector, sumToolCallLatency } from './complete-cost-vector.mjs';
import { verifyCompleteCostVector } from './complete-cost.mjs';
import { verifyExecutionReceipt } from './execution-receipt.mjs';
import { usageFromRawFrames } from './execution-runtime.mjs';
import {
  buildExecutablePairRecord,
  buildExecutableStageContract,
  buildExecutableStageContext,
  evaluateExecutableStageOutput,
  executableStagePlan,
  executableTaskHash,
  projectExecutablePair,
} from './executable-think-pair.mjs';
import { verifyLedger } from './event-ledger.mjs';

const derivedFiles = new Set([
  'audit.json',
  'complete-cost-vector.json',
  'projection-row.json',
  'result.json',
]);

async function json(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

function runPath(runRoot, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative)) {
    throw new Error(`invalid run-relative artifact ref ${relative}`);
  }
  const resolved = path.resolve(runRoot, ...relative.replaceAll('\\', '/').split('/'));
  const prefix = `${path.resolve(runRoot)}${path.sep}`;
  if (!resolved.startsWith(prefix)) throw new Error(`artifact ref escapes run root: ${relative}`);
  return resolved;
}

async function artifactManifest(root) {
  const files = [];
  async function walk(directory, prefix = '') {
    const entries = (await readdir(directory, { withFileTypes: true }))
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(directory, entry.name);
      const stat = await lstat(full);
      if (stat.isSymbolicLink()) throw new Error(`run artifact contains symlink: ${relative}`);
      if (stat.isDirectory()) await walk(full, relative);
      else if (stat.isFile() && !derivedFiles.has(relative)) {
        const bytes = await readFile(full);
        files.push({ path: relative, bytes: bytes.length, sha256: sha256(bytes) });
      } else if (!stat.isFile()) throw new Error(`run artifact is not a regular file: ${relative}`);
    }
  }
  await walk(root);
  return files;
}

function committedBytes(root, commit, relative) {
  return execFileSync('git', ['show', `${commit}:${relative}`], { cwd: root });
}

function exactUsage(receipt, rawText) {
  const rows = rawText.trimEnd().split('\n').filter(Boolean).map(line => JSON.parse(line));
  return {
    rows,
    valid: sha256(rawText) === receipt.raw_events.sha256
      && rows.length === receipt.raw_events.count
      && canonical(usageFromRawFrames(rows)) === canonical(receipt.usage),
  };
}

function credentialFreeInspect(inspect, stage) {
  const errors = [];
  const env = inspect?.Config?.Env || [];
  const mounts = inspect?.Mounts || [];
  const credentialName = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;
  const forbiddenEnv = env.map(value => String(value).split('=', 1)[0]).filter(name => credentialName.test(name));
  const hostMounts = mounts.filter(mount => mount.Type !== 'tmpfs');
  if (inspect?.Image !== stage.image_id) errors.push('container image ID mismatch');
  if (!['bridge', 'default'].includes(inspect?.HostConfig?.NetworkMode)) errors.push('container network is not Docker bridge');
  if (hostMounts.length) errors.push('container has a host-backed mount');
  if (forbiddenEnv.length) errors.push('container environment contains credential-like names');
  if (Boolean(inspect?.HostConfig?.ReadonlyRootfs) !== stage.read_only) errors.push('container read-only mode mismatch');
  const tmpfs = inspect?.HostConfig?.Tmpfs || {};
  if (stage.read_only && !Object.hasOwn(tmpfs, '/tmp')) errors.push('read-only analysis container lacks Docker-managed /tmp');
  if ((inspect?.Config?.WorkingDir || null) !== stage.working_directory) errors.push('container working directory mismatch');
  return errors;
}

function normalizedTests(manifest) {
  return (manifest?.files || []).map(item => ({
    path: item.path.replace(/^\/tests\//, 'tests/'),
    bytes: item.bytes,
    sha256: item.sha256,
  })).sort((left, right) => left.path.localeCompare(right.path));
}

function assertEqual(errors, actual, expected, label) {
  if (canonical(actual) !== canonical(expected)) errors.push(`${label} mismatch`);
}

export async function auditExecutableThinkRun({ root, runRoot, workerSchema }) {
  const raw = await json(path.join(runRoot, 'raw-report.json'));
  const errors = [];
  const protocolBytes = await readFile(path.join(runRoot, 'protocol.json'));
  const protocol = JSON.parse(protocolBytes.toString('utf8'));
  const cohort = await json(path.join(runRoot, 'cohort-protocol.json'));
  const candidate = await json(path.join(runRoot, 'candidate.json'));
  const sourceManifest = await json(path.join(runRoot, 'source-manifest.json'));
  const instructionBytes = await readFile(path.join(runRoot, 'instruction.md'));
  const policyBytes = await readFile(path.join(runRoot, 'cost-policy.json'));
  const policy = JSON.parse(policyBytes.toString('utf8'));
  const humanBytes = await readFile(path.join(runRoot, 'human-input.json'));
  const human = JSON.parse(humanBytes.toString('utf8'));
  const protocolHash = sha256(canonical(protocol));

  if (raw.kind !== 'e1-020-executable-raw-run-v1' || raw.model_requests !== 5
    || raw.retry_count !== 0 || raw.repair_count !== 0 || raw.human_corrections !== 0) {
    errors.push('raw run identity or request policy mismatch');
  }
  if (raw.repository_commit !== execFileSync('git', ['rev-parse', raw.repository_commit], { cwd: root, encoding: 'utf8' }).trim()) {
    errors.push('execution repository commit is unavailable');
  }
  if (sha256(committedBytes(root, raw.repository_commit, raw.protocol_ref)) !== sha256(protocolBytes)) {
    errors.push('protocol bytes differ from the execution commit');
  }
  if (protocolHash !== raw.protocol_hash) errors.push('protocol canonical hash mismatch');
  if (sha256(canonical(cohort)) !== protocol.source.cohort_protocol_canonical_sha256) errors.push('cohort protocol hash mismatch');
  if (candidate.task_id !== raw.task_id || cohort.source?.commit !== protocol.source.repository_commit) {
    errors.push('candidate or source commit binding mismatch');
  }
  if (sourceManifest.source_commit !== protocol.source.repository_commit || sourceManifest.source_clean !== true
    || sourceManifest.task_id !== candidate.task_id || sourceManifest.tree_oid !== candidate.source_tree_oid
    || sourceManifest.tree_sha256 !== raw.source_tree_sha256
    || sha256(instructionBytes) !== sourceManifest.instruction_sha256) {
    errors.push('source manifest or instruction binding mismatch');
  }
  const taskHash = executableTaskHash({ candidate, sourceManifest });
  if (taskHash !== raw.task_hash) errors.push('executable task hash mismatch');
  if (sha256(canonical(policy)) !== protocol.cost.policy_canonical_sha256) errors.push('cost policy hash mismatch');
  if (sha256(humanBytes) !== protocol.cost.human_input_sha256) errors.push('human input byte hash mismatch');

  const plan = executableStagePlan(protocol, candidate.task_id);
  assertEqual(errors, raw.stage_order, plan.map(stage => stage.stage_id), 'stage order');
  if (!Array.isArray(raw.stages) || raw.stages.length !== 5) errors.push('raw run does not contain five stages');
  const predecessorArtifacts = new Map();
  const stageChecks = [];
  const receipts = new Map();

  for (const stage of plan) {
    const observed = raw.stages?.find(item => item.stage_id === stage.stage_id);
    if (!observed) {
      errors.push(`${stage.stage_id}: raw stage is missing`);
      continue;
    }
    const stageErrors = [];
    const roleBytes = committedBytes(root, raw.repository_commit, stage.role_ref);
    if (sha256(roleBytes) !== observed.role_contract_hash) stageErrors.push('role contract hash mismatch');
    const contract = await json(runPath(runRoot, observed.contract_ref));
    const expectedContract = buildExecutableStageContract({ protocolHash, taskHash, stage });
    assertEqual(stageErrors, contract, expectedContract, 'stage contract');
    if (sha256(canonical(contract)) !== observed.contract_hash) stageErrors.push('stage contract hash mismatch');
    const manifest = await json(runPath(runRoot, observed.context_manifest_ref));
    const contextText = await readFile(runPath(runRoot, observed.context_ref), 'utf8');
    const rebuiltContext = buildExecutableStageContext({
      runId: raw.run_id,
      delegationId: observed.delegation_id,
      repositoryCommit: raw.repository_commit,
      protocolHash,
      taskHash,
      candidate,
      sourceManifest,
      instruction: instructionBytes.toString('utf8'),
      workingDir: observed.working_directory,
      stage,
      contractHash: observed.contract_hash,
      predecessorArtifacts,
      createdAt: manifest.created_at,
    });
    if (contextText !== rebuiltContext.rendered) stageErrors.push('rendered context mismatch');
    assertEqual(stageErrors, manifest, rebuiltContext.manifest, 'context manifest');
    if (rebuiltContext.contextHash !== observed.context_hash
      || rebuiltContext.manifestHash !== observed.context_manifest_hash) stageErrors.push('context hash mismatch');

    const authority = await json(runPath(runRoot, observed.authority_ref));
    if (sha256(canonical(authority)) !== observed.authority_hash) stageErrors.push('authority hash mismatch');
    if (authority.host_tools?.length !== 1 || authority.host_tools[0]?.name !== 'container_exec'
      || authority.built_in_tools !== false || authority.workspace_tree !== false
      || authority.session_persistence !== false || authority.auto_retry !== false
      || authority.auto_compaction !== false) stageErrors.push('stage authority is broader than the frozen tool wall');
    const expectedToolsHash = sha256(canonical(authority.host_tools));

    const receiptBytes = await readFile(runPath(runRoot, observed.receipt_ref));
    const receipt = JSON.parse(receiptBytes.toString('utf8'));
    const receiptCheck = verifyExecutionReceipt(receipt, {
      delegation_id: observed.delegation_id,
      profile: stage.profile,
      provider: stage.provider,
      model: stage.model,
      thinking: stage.thinking,
      role_contract_hash: observed.role_contract_hash,
      contract_hash: observed.contract_hash,
      context_manifest_hash: observed.context_manifest_hash,
      context_hash: observed.context_hash,
      tools_hash: expectedToolsHash,
      authority_hash: observed.authority_hash,
      output_budget_chars: stage.output_budget_chars,
      observed_tools: ['container_exec'],
    });
    stageErrors.push(...receiptCheck.errors.map(error => `receipt: ${error}`));
    const rawText = await readFile(runPath(runRoot, observed.raw_events_ref), 'utf8');
    const usageCheck = exactUsage(receipt, rawText);
    if (!usageCheck.valid) stageErrors.push('raw OMP usage or event binding mismatch');
    if (receipt.tool_calls.length > stage.tool_call_limit
      || receipt.tool_calls.some(call => call.name !== 'container_exec')) stageErrors.push('tool call authority or count mismatch');

    const inspect = (await json(runPath(runRoot, observed.pre_inspect_ref)))[0];
    stageErrors.push(...credentialFreeInspect(inspect, {
      image_id: candidate.image_id,
      read_only: stage.read_only,
      working_directory: observed.working_directory,
    }));
    const preProtected = await json(runPath(runRoot, observed.pre_protected_ref));
    const postProtected = await json(runPath(runRoot, observed.post_protected_ref));
    if (preProtected.tests !== 'absent' || preProtected.solution !== 'absent'
      || postProtected.tests !== 'absent' || postProtected.solution !== 'absent') {
      stageErrors.push('protected test or solution path was present during model execution');
    }
    const cleanup = await json(runPath(runRoot, observed.cleanup_ref));
    if (cleanup.container_id !== observed.container_id || cleanup.removed !== true) stageErrors.push('container cleanup is incomplete');

    const evaluated = evaluateExecutableStageOutput({
      text: receipt.result.text,
      workerSchema,
      stage,
      delegationId: observed.delegation_id,
      contractHash: observed.contract_hash,
      contextHash: observed.context_hash,
    });
    const storedEvaluation = await json(runPath(runRoot, observed.evaluation_ref));
    const storedArtifact = await json(runPath(runRoot, observed.artifact_ref));
    assertEqual(stageErrors, storedEvaluation, evaluated.evaluation, 'stage output evaluation');
    assertEqual(stageErrors, storedArtifact, evaluated.artifact, 'predecessor artifact');
    predecessorArtifacts.set(stage.stage_id, evaluated.artifact);
    receipts.set(stage.stage_id, {
      receipt,
      ref: observed.receipt_ref,
      artifact_sha256: sha256(receiptBytes),
      admitted: receiptCheck.ok && usageCheck.valid,
      stage_id: stage.stage_id,
    });
    errors.push(...stageErrors.map(error => `${stage.stage_id}: ${error}`));
    stageChecks.push({
      stage_id: stage.stage_id,
      profile: stage.profile,
      receipt_hash: receipt.receipt_hash,
      receipt_artifact_sha256: sha256(receiptBytes),
      raw_events_sha256: sha256(rawText),
      output_evaluation_hash: evaluated.evaluation.evaluation_hash,
      output_contract_valid: evaluated.evaluation.accepted,
      tool_calls: receipt.tool_calls.length,
      usage: structuredClone(receipt.usage),
      errors: stageErrors,
    });
  }

  const verifierResults = {};
  for (const [branch, stageId] of [['direct', 'direct'], ['think', 'think_synthesis']]) {
    const observed = raw.verifiers?.[branch];
    const verifierErrors = [];
    if (!observed || observed.stage_id !== stageId) {
      errors.push(`${branch}: verifier record is missing`);
      continue;
    }
    const lifecycle = await json(runPath(runRoot, observed.lifecycle_ref));
    const tests = await json(runPath(runRoot, observed.tests_ref));
    const rewardText = (await readFile(runPath(runRoot, observed.reward_ref), 'utf8')).trim();
    const reward = Number(rewardText);
    if (lifecycle.exit_code !== 0 || lifecycle.timed_out !== false || !Number.isInteger(lifecycle.elapsed_ms)
      || lifecycle.elapsed_ms < 0) verifierErrors.push('verifier lifecycle is incomplete');
    if (reward !== 0 && reward !== 1) verifierErrors.push('verifier reward is not binary');
    assertEqual(verifierErrors, normalizedTests(tests), normalizedTests(sourceManifest.tests), 'protected test manifest');
    errors.push(...verifierErrors.map(error => `${branch}: ${error}`));
    verifierResults[branch] = {
      stage_id: stageId,
      reward,
      lifecycle,
      tests_tree_sha256: tests.tree_sha256,
      stdout_sha256: sha256(await readFile(runPath(runRoot, observed.stdout_ref))),
      stderr_sha256: sha256(await readFile(runPath(runRoot, observed.stderr_ref))),
      errors: verifierErrors,
    };
  }

  const ledgerCheck = await verifyLedger(path.join(runRoot, 'events.jsonl'));
  const startEvent = ledgerCheck.events[0];
  const endEvent = ledgerCheck.events.at(-1);
  if (startEvent?.event_kind !== 'gate_opened' || endEvent?.event_kind !== 'run_finished'
    || startEvent.run_id !== raw.run_id || endEvent.run_id !== raw.run_id) errors.push('ledger task boundary mismatch');
  const artifacts = await artifactManifest(runRoot);
  const audit = {
    schema_version: 1,
    kind: 'e1-020-independent-task-audit-v1',
    run_id: raw.run_id,
    repository_commit: raw.repository_commit,
    protocol_hash: protocolHash,
    task_id: candidate.task_id,
    task_hash: taskHash,
    model_requests: receipts.size,
    retry_count: raw.retry_count,
    human_corrections: raw.human_corrections,
    stage_checks: stageChecks,
    verifier_results: verifierResults,
    ledger: {
      event_count: ledgerCheck.count,
      tail_hash: ledgerCheck.tail_hash,
      ledger_sha256: ledgerCheck.ledger_sha256,
    },
    artifact_manifest: artifacts,
    artifact_manifest_sha256: sha256(canonical(artifacts)),
    valid: errors.length === 0 && receipts.size === 5 && Object.keys(verifierResults).length === 2,
    errors: [...new Set(errors)],
  };
  audit.audit_hash = hashObject(audit, ['audit_hash']);
  if (!audit.valid) return { audit, vector: null, record: null };

  const directReceipt = receipts.get('direct');
  const synthesisReceipt = receipts.get('think_synthesis');
  const workerReceipts = ['think_scout', 'think_falsifier', 'think_test_adversary'].map(stageId => receipts.get(stageId));
  const delegatedToolCalls = ['think_scout', 'think_falsifier', 'think_test_adversary', 'think_synthesis']
    .flatMap(stageId => receipts.get(stageId).receipt.tool_calls);
  const humanAllocation = human.allocations.find(item => item.task_id === `e1-020-${candidate.task_id}`);
  if (!humanAllocation || humanAllocation.seconds !== 0) throw new Error('task human-attention allocation is missing or nonzero');
  const vector = buildAuditedCompleteCostVector({
    topology: 'paired',
    runId: raw.run_id,
    taskId: `e1-020-${candidate.task_id}`,
    taskHash,
    repositoryCommit: raw.repository_commit,
    runAuditHash: audit.audit_hash,
    policy,
    boundary: { startEvent, endEvent },
    providerComponents: {
      direct_driver_inference: directReceipt,
      delegated_worker_inference: {
        ref: workerReceipts.map(item => item.ref).join(','),
        receipts: workerReceipts,
      },
      delegated_driver_integration: synthesisReceipt,
    },
    controllerComponents: {
      direct_controller_tools: {
        ref: directReceipt.ref,
        latency_ms: sumToolCallLatency(directReceipt.receipt.tool_calls),
        measurement: { stage_id: 'direct', tool_calls: directReceipt.receipt.tool_calls.length },
      },
      direct_verification: {
        ref: raw.verifiers.direct.lifecycle_ref,
        latency_ms: verifierResults.direct.lifecycle.elapsed_ms,
        measurement: verifierResults.direct,
      },
      delegated_controller_tools: {
        ref: 'raw-report.json#think-tool-calls',
        latency_ms: sumToolCallLatency(delegatedToolCalls),
        measurement: {
          stages: ['think_scout', 'think_falsifier', 'think_test_adversary', 'think_synthesis'],
          tool_calls: delegatedToolCalls.length,
        },
      },
      delegated_verification: {
        ref: raw.verifiers.think.lifecycle_ref,
        latency_ms: verifierResults.think.lifecycle.elapsed_ms,
        measurement: verifierResults.think,
      },
    },
    humanInput: {
      seconds: humanAllocation.seconds,
      inputHash: sha256(humanBytes),
      ref: 'human-input.json',
      allocation: humanAllocation,
      cohortId: human.cohort_id,
      ownerSourceRef: human.owner_source_ref,
    },
  });
  const expectedCost = {
    runId: raw.run_id,
    taskId: `e1-020-${candidate.task_id}`,
    taskHash,
    repositoryCommit: raw.repository_commit,
    runAuditHash: audit.audit_hash,
  };
  const primaryCost = verifyCompleteCostVector(vector, policy, expectedCost);
  const independentCost = independentlyReplayCompleteCostVector(vector, policy, expectedCost);
  if (!primaryCost.valid || !independentCost.valid
    || primaryCost.direct_usd !== independentCost.direct_usd
    || primaryCost.delegated_usd !== independentCost.delegated_usd) {
    throw new Error(`complete-cost replay failed: ${canonical({ primaryCost, independentCost })}`);
  }
  const record = buildExecutablePairRecord({
    protocolRef: raw.protocol_ref,
    protocolHash,
    runId: raw.run_id,
    repositoryCommit: raw.repository_commit,
    candidate,
    taskHash,
    sourceManifest,
    stageResults: stageChecks.map(({ errors: ignored, ...item }) => item),
    verifierResults,
    auditHash: audit.audit_hash,
    ledger: audit.ledger,
    completeCostVector: vector,
  });
  if (canonical(record.sql_pair) !== canonical(projectExecutablePair(record))) {
    throw new Error('SQL pair projection replay mismatch');
  }
  return { audit, vector, record };
}

export function verifyExecutablePairEvidence({ record, audit, policy }) {
  const errors = [];
  if (record?.record_hash !== hashObject(record, ['record_hash'])) errors.push('record hash mismatch');
  if (record?.audit_hash !== audit?.audit_hash || audit?.audit_hash !== hashObject(audit, ['audit_hash']) || audit?.valid !== true) {
    errors.push('independent audit binding mismatch');
  }
  if (canonical(record?.sql_pair) !== canonical(projectExecutablePair(record))) errors.push('SQL projection mismatch');
  const expected = {
    runId: record?.run_id,
    taskId: record?.experiment_id,
    taskHash: record?.task_hash,
    repositoryCommit: record?.repository_commit,
    runAuditHash: record?.audit_hash,
  };
  const primary = verifyCompleteCostVector(record?.complete_cost_vector, policy, expected);
  const independent = independentlyReplayCompleteCostVector(record?.complete_cost_vector, policy, expected);
  errors.push(...primary.errors.map(error => `primary cost: ${error}`));
  errors.push(...independent.errors.map(error => `independent cost: ${error}`));
  if (primary.valid && independent.valid
    && (primary.direct_usd !== independent.direct_usd || primary.delegated_usd !== independent.delegated_usd)) {
    errors.push('cost replay total mismatch');
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}
