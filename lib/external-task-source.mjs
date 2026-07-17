import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { canonical, sha256 } from './canonical.mjs';

async function walk(root, relative = '') {
  const current = path.join(root, ...relative.split('/').filter(Boolean));
  const entries = (await readdir(current, { withFileTypes: true }))
    .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  const files = [];
  for (const entry of entries) {
    const next = relative ? `${relative}/${entry.name}` : entry.name;
    const full = path.join(root, ...next.split('/'));
    const stat = await lstat(full);
    if (stat.isSymbolicLink()) throw new Error(`${next}: task source symlinks are forbidden`);
    if (stat.isDirectory()) files.push(...await walk(root, next));
    else if (stat.isFile()) {
      const bytes = await readFile(full);
      files.push({ path: next, bytes: bytes.length, sha256: sha256(bytes) });
    } else throw new Error(`${next}: task source must contain only regular files and directories`);
  }
  return files;
}

function section(text, name) {
  const match = new RegExp(`(?:^|\\n)\\[${name.replaceAll('.', '\\.')}\\]\\r?\\n([\\s\\S]*?)(?=\\r?\\n\\[|$)`).exec(text);
  if (!match) throw new Error(`task.toml is missing [${name}]`);
  return match[1];
}

function stringValue(text, key) {
  const match = new RegExp(`(?:^|\\n)${key} = "([^"]+)"`, 'm').exec(text);
  if (!match) throw new Error(`task.toml is missing ${key}`);
  return match[1];
}

function numberValue(text, key) {
  const match = new RegExp(`(?:^|\\n)${key} = ([0-9]+(?:\\.[0-9]+)?)`, 'm').exec(text);
  if (!match) throw new Error(`task.toml is missing ${key}`);
  return Number(match[1]);
}

function booleanValue(text, key) {
  const match = new RegExp(`(?:^|\\n)${key} = (true|false)`, 'm').exec(text);
  if (!match) throw new Error(`task.toml is missing ${key}`);
  return match[1] === 'true';
}

export function parseExternalTaskConfig(bytes) {
  const text = Buffer.from(bytes).toString('utf8');
  const task = section(text, 'task');
  const metadata = section(text, 'metadata');
  const verifier = section(text, 'verifier');
  const agent = section(text, 'agent');
  const environment = section(text, 'environment');
  return {
    name: stringValue(task, 'name'),
    difficulty: stringValue(metadata, 'difficulty'),
    category: stringValue(metadata, 'category'),
    expert_time_estimate_min: numberValue(metadata, 'expert_time_estimate_min'),
    agent_timeout_sec: numberValue(agent, 'timeout_sec'),
    verifier_timeout_sec: numberValue(verifier, 'timeout_sec'),
    image_ref: stringValue(environment, 'docker_image'),
    cpus: numberValue(environment, 'cpus'),
    memory_mb: numberValue(environment, 'memory_mb'),
    storage_mb: numberValue(environment, 'storage_mb'),
    gpus: numberValue(environment, 'gpus'),
    allow_internet: booleanValue(environment, 'allow_internet'),
  };
}

export async function buildExternalTaskSourceManifest({
  sourceRoot,
  sourceRepository,
  sourceCommit,
  sourceClean,
  license,
  candidate,
  treeOid,
}) {
  const taskRoot = path.join(sourceRoot, candidate.task_id);
  const files = (await walk(taskRoot))
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const treeBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const file = relative => files.find(entry => entry.path === relative);
  const taskConfigBytes = await readFile(path.join(taskRoot, 'task.toml'));
  const taskConfig = parseExternalTaskConfig(taskConfigBytes);
  const tests = files.filter(entry => entry.path.startsWith('tests/'));
  if (!file('instruction.md') || !file('solution/solve.sh') || !file('task.toml') || !tests.length) {
    throw new Error(`${candidate.task_id}: required instruction, task, solution, or tests are missing`);
  }
  const manifest = {
    source_repository: sourceRepository,
    source_commit: sourceCommit,
    source_clean: sourceClean,
    license: structuredClone(license),
    task_id: candidate.task_id,
    tree_oid: treeOid,
    tree_bytes: treeBytes,
    tree_sha256: sha256(canonical(files)),
    files,
    task_config: taskConfig,
    instruction_sha256: file('instruction.md').sha256,
    solution: { path: 'solution/solve.sh', sha256: file('solution/solve.sh').sha256 },
    tests: { files: tests, tree_sha256: sha256(canonical(tests)) },
  };
  if (treeOid !== candidate.source_tree_oid || treeBytes !== candidate.task_tree_bytes
    || taskConfig.name !== `terminal-bench/${candidate.task_id}`
    || taskConfig.image_ref !== candidate.image_ref
    || taskConfig.agent_timeout_sec !== candidate.agent_timeout_sec
    || taskConfig.verifier_timeout_sec !== candidate.verifier_timeout_sec
    || taskConfig.expert_time_estimate_min !== candidate.expert_time_estimate_min) {
    throw new Error(`${candidate.task_id}: source manifest differs from the frozen candidate`);
  }
  return manifest;
}

function verifyFrozenTaskSet(protocol, errors) {
  if (protocol?.source?.required_clean !== true || protocol?.source?.license !== 'Apache-2.0'
    || !/^[a-f0-9]{40}$/.test(protocol?.source?.commit || '')
    || !/^[a-f0-9]{64}$/.test(protocol?.source?.license_sha256 || '')) errors.push('protocol source boundary mismatch');
  const candidates = protocol?.candidates;
  if (!Array.isArray(candidates) || candidates.length !== 10 || protocol?.selection_rule?.take !== 10) {
    errors.push('protocol must freeze exactly ten candidates');
    return;
  }
  if (new Set(candidates.map(candidate => candidate.task_id)).size !== candidates.length) errors.push('candidate identities are not unique');
  const ordered = [...candidates].sort((left, right) => left.expert_time_estimate_min - right.expert_time_estimate_min
    || left.task_tree_bytes - right.task_tree_bytes || left.task_id.localeCompare(right.task_id));
  if (canonical(ordered) !== canonical(candidates)) errors.push('candidate order differs from the selection rule');
  for (const [index, candidate] of candidates.entries()) {
    if (candidate.ordinal !== index + 1 || !/^[a-f0-9]{40}$/.test(candidate.source_tree_oid || '')
      || candidate.task_tree_bytes > protocol.selection_rule.maximum_task_tree_bytes
      || candidate.image_size_bytes > protocol.selection_rule.maximum_image_size_bytes
      || !/^sha256:[a-f0-9]{64}$/.test(candidate.image_id || '')
      || !/^.+@sha256:[a-f0-9]{64}$/.test(candidate.image_digest || '')) errors.push(`${candidate.task_id}: frozen candidate binding is invalid`);
  }
}

function verifyThreshold(protocol, errors) {
  if (protocol?.effect_threshold?.baseline_reward_each !== 0
    || protocol?.effect_threshold?.oracle_reward_each !== 1
    || protocol?.effect_threshold?.tasks_admitted !== 10
    || protocol?.effect_threshold?.model_requests !== 0) errors.push('effect threshold mismatch');
}

export function resolveExternalTaskAdmissionProtocol(protocol, inheritedProtocol = null) {
  const errors = [];
  if (protocol?.experiment_id === 'e1-017-executable-task-admission') {
    if (protocol.model_requests !== 0) errors.push('protocol identity mismatch');
    verifyFrozenTaskSet(protocol, errors);
    if (protocol?.execution_contract?.candidate_network !== 'none'
      || protocol?.execution_contract?.candidate_mounts !== 'none'
      || protocol?.execution_contract?.candidate_credentials !== 'none'
      || protocol?.execution_contract?.candidate_protected_tests !== 'absent'
      || protocol?.execution_contract?.maximum_infrastructure_retries_per_attempt !== 1
      || protocol?.execution_contract?.candidate_failure_retries !== 0) errors.push('execution authority or retry policy mismatch');
    verifyThreshold(protocol, errors);
    return { errors: [...new Set(errors)], protocol: structuredClone(protocol), receipt_version: 1 };
  }

  if (protocol?.experiment_id !== 'e1-019-direct-egress-task-admission' || protocol?.model_requests !== 0
    || protocol?.benchmark_model_tasks !== 0) {
    return { errors: ['protocol identity mismatch'], protocol: structuredClone(protocol || {}), receipt_version: null };
  }
  if (!inheritedProtocol || inheritedProtocol.experiment_id !== 'e1-017-executable-task-admission') {
    errors.push('inherited cohort protocol is missing');
  } else {
    const inherited = resolveExternalTaskAdmissionProtocol(inheritedProtocol);
    errors.push(...inherited.errors.map(error => `inherited cohort: ${error}`));
    if (sha256(canonical(inheritedProtocol)) !== protocol?.frozen_cohort?.protocol_hash) errors.push('inherited cohort hash mismatch');
    if (protocol?.frozen_cohort?.protocol_ref !== 'config/e1-executable-task-admission-017.json'
      || protocol?.frozen_cohort?.source_commit !== inheritedProtocol?.source?.commit
      || protocol?.frozen_cohort?.tasks !== 10
      || protocol?.frozen_cohort?.identity_change_allowed !== false
      || protocol?.frozen_cohort?.order_change_allowed !== false) errors.push('inherited cohort authority mismatch');
  }
  if (protocol?.execution_contract?.candidate_network !== 'bridge'
    || protocol?.execution_contract?.candidate_mounts !== 'none'
    || protocol?.execution_contract?.candidate_credentials !== 'none'
    || protocol?.execution_contract?.candidate_protected_tests !== 'absent'
    || protocol?.execution_contract?.candidate_docker_socket !== 'absent'
    || protocol?.execution_contract?.candidate_host_aliases_added !== false
    || protocol?.execution_contract?.network_destination_observability !== 'unknown'
    || protocol?.execution_contract?.verifier_network !== 'same bridge attachment as candidate; no network transition'
    || protocol?.execution_contract?.maximum_infrastructure_retries_per_attempt !== 1
    || protocol?.execution_contract?.candidate_failure_retries !== 0) errors.push('execution authority or retry policy mismatch');
  if (protocol?.audit_contract?.candidate_network_state !== 'aggregate_only'
    || protocol?.audit_contract?.destination_claim !== 'unknown'
    || protocol?.audit_contract?.causal_prose_inferred !== false
    || protocol?.audit_contract?.primary_and_independent_replay_required !== true) errors.push('layered audit contract mismatch');
  verifyThreshold(protocol, errors);

  const effective = structuredClone(protocol);
  if (inheritedProtocol) {
    effective.source = structuredClone(inheritedProtocol.source);
    effective.selection_rule = structuredClone(inheritedProtocol.selection_rule);
    effective.candidates = structuredClone(inheritedProtocol.candidates);
  }
  effective.execution_contract.required_allow_internet = true;
  verifyFrozenTaskSet(effective, errors);
  return { errors: [...new Set(errors)], protocol: effective, receipt_version: 2 };
}

export function verifyExternalTaskAdmissionProtocol(protocol, { inheritedProtocol = null } = {}) {
  return resolveExternalTaskAdmissionProtocol(protocol, inheritedProtocol).errors;
}
