import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical, hashObject } from '../lib/canonical.mjs';
import { validateSchema } from '../lib/json-schema.mjs';
import {
  validateS3Closure,
  verifyS3SourceClosure,
} from './verify-s3-freeze.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');

const POLICY_JOINT_IDS = Object.freeze([
  'D1_context',
  'D2_instructions',
  'D3_model_routing',
  'D4_effort_routing',
  'D5_tools',
  'D6_budgets',
  'D7_topology_and_delegation',
  'D8_disposition_verification_repair',
  'D9_session_and_cache',
]);

const S3_REGISTRY_BINDINGS = Object.freeze({
  adaptive_driver_role: 'registry/adaptive-driver-role.md',
  artifact_transfer_environment_lock_v1: 'registry/artifact-transfer-environment-lock-v1.json',
  benchmark_readiness_environment_lock_v1: 'registry/benchmark-readiness-environment-lock-v1.json',
  complete_cost_policy_014: 'registry/complete-cost-policy-014.json',
  contract_registry: 'registry/contract-registry.json',
  cost_policy: 'registry/cost-policy.json',
  driver_runtime_policy: 'registry/driver-runtime-policy.json',
  frozen: 'registry/frozen.json',
  large_artifact_policy: 'registry/large-artifact-policy.json',
  paired_driver_role: 'registry/paired-driver-role.md',
  paper_lift_tensor_environment_lock_v1: 'registry/paper-lift-tensor-environment-lock-v1.json',
  policy_joint_registry: 'registry/policy-joint-registry.json',
  repository_policy: 'registry/repository-policy.json',
  routes: 'registry/routes.json',
  runtime_policy: 'registry/runtime-policy.json',
  swe_bench_calibration_environment_lock_v1: 'registry/swe-bench-calibration-environment-lock-v1.json',
  swe_bench_census_environment_lock_v1: 'registry/swe-bench-census-environment-lock-v1.json',
});

const S4D_SUCCESSOR_REASONS = Object.freeze({
  'lib/benchmark-readiness-policy.mjs': 'Refresh the S4c canonical Driver-policy binding after the S4d Driver role-contract relocation.',
  'registry/contract-registry.json': 'Retarget contract output-schema references to the canonical root contracts for S4d.',
  'registry/driver-runtime-policy.json': 'Retain the S3 OMP tool wall and retarget the Driver role contract to canonical registry law.',
});

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function hashFile(file) {
  return sha256(readFileSync(file));
}

function serializeJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameStrings(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function mapPaths(markdown) {
  return markdown.split(/\r?\n/)
    .map(line => line.match(/^\| `([^`]+)` \|/)?.[1])
    .filter(Boolean);
}

function listFiles(directory, root = directory) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full, root));
    else files.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return files;
}

function schemaErrors(schema, value, label) {
  return validateSchema(schema, value).map(error => `${label}: ${error}`);
}

function sourceRow(closure, targetPath) {
  return closure.admitted_files.find(row => row.target_path === targetPath);
}

function hasS8Successor(state) {
  const s8 = state.verification?.s8;
  const admitted = s8?.status === 'pass';
  return ['candidate-pass', 'pass'].includes(s8?.status)
    && state.current_slice === 'S8' && state.slice_status === s8.status
    && state.active_packet === 'packets/kp-009-cutover'
    && s8.canonical_packet === 'packets/kp-009-cutover'
    && s8.source_closure_ref === 'packets/kp-009-cutover/source-closure.json'
    && s8.s8_admitted === admitted && state.admitted_slices?.includes('S8') === admitted
    && state.verification?.s7?.status === 'pass' && state.verification?.s7?.s7_admitted === true
    && state.admitted_slices?.includes('S7');
}

function hasS6Successor(state) {
  const s6 = state.verification?.s6;
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const expectedBlocker = s6?.status === 'target-frozen' ? 'repair-in-progress'
    : s6?.status === 'candidate-pass' ? 'candidate-pass'
      : s6?.status === 'pass' ? 'pass' : null;
  const admitted = s6?.status === 'pass';
  const currentS6 = state.current_slice === 'S6' && state.slice_status === s6?.status
    && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair';
  return (currentS6 || hasS8Successor(state))
    && s6?.canonical_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.source_closure_ref === 'packets/kp-007-phase-c-sanitizer-repair/source-closure.json'
    && expectedBlocker !== null && s6?.s6_admitted === admitted
    && state.admitted_slices?.includes('S6') === admitted
    && state.verification?.s5?.status === 'pass' && state.verification?.s5?.s5_admitted === true
    && state.admitted_slices?.includes('S4') && state.admitted_slices?.includes('S5')
    && state.owner_gates?.phase_c_blocked_port === 'approved'
    && blocker?.earliest_slice === 'S6' && blocker?.status === expectedBlocker;
}

function hasS4dSuccessor(state) {
  const s4 = state.verification?.s4;
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  return (state.current_slice === 'S4' || s5Successor || hasS6Successor(state)) && (
    (state.active_packet === 'packets/kp-006-verify-chain-omp'
      && s4?.active_sub_slice === 'S4d'
      && ['source-frozen', 'candidate-pass'].includes(s4?.s4d?.status))
    || (s4?.completed_sub_slices?.includes('S4d') && s4?.s4d?.status === 'pass')
  );
}

function activeS4cClosure(root, state) {
  try {
    const s4 = state.verification?.s4;
    const s4cCurrent = state.current_slice === 'S4'
      && state.active_packet === 'packets/kp-005-campaign-benchmark'
      && s4?.active_sub_slice === 'S4c';
    const s4cCompleted = s4?.completed_sub_slices?.includes('S4c');
    if (!s4cCurrent && !s4cCompleted) return null;
    return readJson(path.join(
      root,
      'packets/kp-005-campaign-benchmark/source-closure.json',
    ));
  } catch {
    return null;
  }
}

function exactS4cSuccessorRow(root, state, s3Source, s4cClosure) {
  const successor = s4cClosure?.admitted_files?.find(row => row.target_path === s3Source.target_path);
  if (s3Source.target_path === 'registry/repository-policy.json') {
    const expected = s4cClosure?.adaptation_contract?.repository_policy_successor?.target_document;
    const actual = readJson(path.join(root, s3Source.target_path));
    return expected && canonical(actual) === canonical(expected)
      ? { class: 'adapted', reason: 'Replace the v1 repository surface with the frozen S4c Ouroboros3 canonical-path successor.' }
      : null;
  }
  if (s3Source.target_path !== 'lib/benchmark-readiness-policy.mjs' || successor?.class !== 'adapted') return null;
  const archive = readJson(path.join(root, 'archive.json'));
  let expected = readFileSync(path.join(archive.local_path, s3Source.v1_path), 'utf8');
  const currentDriverHash = hashFile(path.join(root, 'registry/driver-runtime-policy.json'));
  const replacements = [
    ['config/driver-runtime-policy.json', 'registry/driver-runtime-policy.json'],
    [expected.match(/binding_sha256: '([a-f0-9]{64})'/)?.[1], currentDriverHash],
    ['config/paired-driver-role.md', 'registry/paired-driver-role.md'],
  ];
  for (const [from, to] of replacements) {
    if (!from || expected.split(from).length !== 2) return null;
    expected = expected.replace(from, to);
  }
  return expected === readFileSync(path.join(root, s3Source.target_path), 'utf8') ? successor : null;
}

function exactS4dSuccessorRow(root, state, s3Source) {
  const reason = S4D_SUCCESSOR_REASONS[s3Source.target_path];
  if (!reason || !hasS4dSuccessor(state)) return null;
  const archive = readJson(path.join(root, 'archive.json'));
  const sourcePath = path.join(archive.local_path, s3Source.v1_path);
  let expected = readFileSync(sourcePath, 'utf8');
  if (s3Source.target_path === 'registry/contract-registry.json') {
    const from = 'knowledge-packets/kp-002-delegation-economics/contracts/';
    if (expected.split(from).length !== 3) return null;
    expected = expected.split(from).join('contracts/');
  } else if (s3Source.target_path === 'registry/driver-runtime-policy.json') {
    const value = JSON.parse(expected);
    value.controller_extension = '.omp/extensions/runtime-tool-wall.ts';
    value.role_contract = 'registry/paired-driver-role.md';
    expected = serializeJson(value);
  } else {
    const currentDriverHash = hashFile(path.join(root, 'registry/driver-runtime-policy.json'));
    const replacements = [
      ['config/driver-runtime-policy.json', 'registry/driver-runtime-policy.json'],
      [expected.match(/binding_sha256: '([a-f0-9]{64})'/)?.[1], currentDriverHash],
      ['config/paired-driver-role.md', 'registry/paired-driver-role.md'],
    ];
    for (const [from, to] of replacements) {
      if (!from || expected.split(from).length !== 2) return null;
      expected = expected.replace(from, to);
    }
  }
  return expected === readFileSync(path.join(root, s3Source.target_path), 'utf8')
    ? { class: 'adapted', reason }
    : null;
}

function reconstructRuntimeSource(target, closure, targetPath, state) {
  const reconstructed = structuredClone(target);
  if (targetPath === 'registry/driver-runtime-policy.json' && hasS4dSuccessor(state)) {
    if (reconstructed.role_contract !== 'registry/paired-driver-role.md') return null;
    reconstructed.role_contract = 'config/paired-driver-role.md';
  }
  reconstructed.controller_extension = closure.adaptation_contract.runtime_tool_wall.source;
  return sha256(serializeJson(reconstructed));
}

function expectedArchiveBinding(closure) {
  const source = closure.adaptation_contract.archive_source_registry;
  return {
    registry_id: 'policy-joint-registry-v1',
    path: source.path,
    source_record_sha256: source.v1_sha256,
    registry_hash: source.registry_hash,
  };
}

function validateArchiveSchema(schema) {
  const errors = [];
  if (!schema.required?.includes('source_registry_bindings')) {
    errors.push('archive schema does not require source_registry_bindings');
  }
  const bindings = schema.properties?.source_registry_bindings;
  if (bindings?.type !== 'array' || bindings?.minItems !== 1
      || bindings?.uniqueItems !== true || bindings?.items?.$ref !== '#/definitions/source_registry_binding') {
    errors.push('archive source-registry binding schema differs');
  }
  const binding = schema.definitions?.source_registry_binding;
  const required = ['registry_id', 'path', 'source_record_sha256', 'registry_hash'];
  if (binding?.type !== 'object' || binding?.additionalProperties !== false
      || !sameStrings(binding?.required || [], required)) {
    errors.push('archive source-registry item schema differs');
  }
  return errors;
}

export function validateS3TargetDocuments(documents) {
  const {
    closure,
    routes,
    routesSchema,
    policyJoint,
    policyJointSchema,
    contractRegistry,
    contractRegistrySchema,
    driverRuntime,
    runtime,
    largeArtifact,
    frozen,
    frozenSchema,
    archive,
    archiveSchema,
    state,
    configE1Targets = [],
    deferredModuleExists = false,
    generatorSource = '',
  } = documents;
  const errors = [];

  if (canonical(routes) !== canonical(closure.adaptation_contract.routes)) {
    errors.push('routes differ from the frozen tariff registry');
  }
  errors.push(...schemaErrors(routesSchema, routes, 'routes.json'));

  if (policyJoint.registry_hash !== closure.adaptation_contract.policy_joint_registry.registry_hash) {
    errors.push('policy-joint registry hash differs');
  }
  if (policyJoint.registry_hash !== hashObject(policyJoint, ['registry_hash'])) {
    errors.push('policy-joint semantic content does not seal to registry_hash');
  }
  if (JSON.stringify(policyJoint.joints?.map(row => row.joint_id)) !== JSON.stringify(POLICY_JOINT_IDS)) {
    errors.push('policy-joint D1-D9 set or order differs');
  }
  errors.push(...schemaErrors(policyJointSchema, policyJoint, 'policy-joint-registry.json'));
  errors.push(...schemaErrors(contractRegistrySchema, contractRegistry, 'contract-registry.json'));

  const targetToolWall = closure.adaptation_contract.runtime_tool_wall.target;
  for (const [label, value, targetPath] of [
    ['driver-runtime-policy.json', driverRuntime, 'registry/driver-runtime-policy.json'],
    ['runtime-policy.json', runtime, 'registry/runtime-policy.json'],
  ]) {
    if (value.controller_extension !== targetToolWall) errors.push(`${label} tool-wall path differs`);
    if (reconstructRuntimeSource(value, closure, targetPath, state) !== sourceRow(closure, targetPath).v1_sha256) {
      errors.push(`${label} changes more than controller_extension`);
    }
  }

  if (canonical(largeArtifact) !== canonical(closure.adaptation_contract.large_artifact_policy)) {
    errors.push('large-artifact policy differs from the frozen CAS/LFS policy');
  }
  errors.push(...schemaErrors(frozenSchema, frozen, 'frozen.json'));

  const archiveBinding = expectedArchiveBinding(closure);
  const matchingArchiveBindings = archive.source_registry_bindings
    ?.filter(binding => canonical(binding) === canonical(archiveBinding)) || [];
  if (matchingArchiveBindings.length !== 1) {
    errors.push('archive source-registry binding differs');
  }
  errors.push(...validateArchiveSchema(archiveSchema));
  errors.push(...schemaErrors(archiveSchema, archive, 'archive.json'));

  const s3Closed = state.verification?.s3?.status === 'pass';
  const s3Candidate = state.verification?.s3?.implementation_candidate?.status === 'candidate-pass';
  if (!s3Closed && !s3Candidate) errors.push('STATE lacks an S3 candidate or closure result');
  if (s3Closed) {
    if (!state.admitted_slices?.includes('S3')) errors.push('closed S3 is not admitted in STATE');
    if (!sameStrings(state.admitted_routes || [], ['luna', 'terra', 'sol'])) {
      errors.push('closed S3 route admissions differ');
    }
  } else if (s3Candidate) {
    if (state.slice_status !== 'implementation-candidate') errors.push('S3 candidate slice status differs');
    if (state.admitted_slices?.includes('S3')) errors.push('unreconstructed S3 candidate is already admitted');
    if ((state.admitted_routes || []).length !== 0) errors.push('unreconstructed S3 candidate admits routes');
  }

  if (state.current_slice === 'S3') {
    if (canonical(frozen) !== canonical(closure.adaptation_contract.frozen_ledger)) {
      errors.push('freeze ledger is not the empty unsigned S3 ledger');
    }
    if (archive.source_registry_bindings?.length !== 1) {
      errors.push('S3 archive has an unplanned source-registry binding');
    }
    if (configE1Targets.length !== 0) errors.push('S3 admits deferred e1 protocol targets');
    if (deferredModuleExists) errors.push('S3 admits the deferred benchmark-readiness runtime');
  } else if (state.owner_gates?.e1_064_measurement_lane === 'pending' && frozen.entries?.length !== 0) {
    errors.push('freeze ledger changed before its owner-signed measurement lane');
  }
  if (/\b[A-Z][A-Z0-9_]*_SHA256\b/.test(generatorSource)) {
    errors.push('S3 generator introduces a code-level *_SHA256 pin');
  }

  return [...new Set(errors)];
}

function requiredTargetPaths(closure) {
  return [
    ...closure.admitted_files.map(row => row.target_path),
    ...closure.new_targets.map(row => row.target_path),
  ];
}

export function loadS3TargetDocuments(root = DEFAULT_ROOT, closure = null) {
  const activeClosure = closure || readJson(path.join(
    root,
    'packets/kp-002-registries-and-pinned-data/source-closure.json',
  ));
  const json = relative => readJson(path.join(root, relative));
  return {
    closure: activeClosure,
    routes: json('registry/routes.json'),
    routesSchema: json('contracts/routes.schema.json'),
    policyJoint: json('registry/policy-joint-registry.json'),
    policyJointSchema: json('contracts/policy-joint-registry.schema.json'),
    contractRegistry: json('registry/contract-registry.json'),
    contractRegistrySchema: json('contracts/contract-registry.schema.json'),
    driverRuntime: json('registry/driver-runtime-policy.json'),
    runtime: json('registry/runtime-policy.json'),
    largeArtifact: json('registry/large-artifact-policy.json'),
    frozen: json('registry/frozen.json'),
    frozenSchema: json('contracts/frozen.schema.json'),
    archive: json('archive.json'),
    archiveSchema: json('contracts/archive-ref.schema.json'),
    state: json('STATE.json'),
    configE1Targets: listFiles(path.join(root, 'config'))
      .filter(relative => /^e1-.*\.json$/.test(relative))
      .map(relative => `config/${relative}`),
    deferredModuleExists: existsSync(path.join(root, 'lib/benchmark-readiness.mjs')),
    generatorSource: readFileSync(path.join(root, 'lib/benchmark-readiness-policy.mjs'), 'utf8'),
  };
}

export async function verifyS3Target(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const frozen = validateS3Closure(root);
  const errors = [...frozen.errors];
  if (sourceBound) {
    const source = await verifyS3SourceClosure(root);
    errors.push(...source.errors);
  }
  if (!frozen.closure) return { errors: [...new Set(errors)], counts: {} };

  const { closure } = frozen;
  const required = requiredTargetPaths(closure);
  const missing = required.filter(relative => !existsSync(path.join(root, relative)));
  errors.push(...missing.map(relative => `S3 target is missing: ${relative}`));
  if (missing.length > 0) {
    return {
      errors: [...new Set(errors)],
      counts: {
        source_targets: closure.admitted_files.length,
        byte_targets: closure.counts.byte_targets,
        adapted_targets: closure.counts.adapted_targets,
        new_targets: closure.counts.new_targets,
        missing_targets: missing.length,
      },
    };
  }

  const documents = loadS3TargetDocuments(root, closure);
  errors.push(...validateS3TargetDocuments(documents));
  const s4cClosure = activeS4cClosure(root, documents.state);
  const s4cSuccessors = new Map(closure.admitted_files
    .map(source => [source.target_path, exactS4cSuccessorRow(root, documents.state, source, s4cClosure)])
    .filter(([, successor]) => successor));
  const successors = new Map(s4cSuccessors);
  for (const source of closure.admitted_files) {
    const successor = exactS4dSuccessorRow(root, documents.state, source);
    if (successor) successors.set(source.target_path, successor);
  }

  for (const row of closure.admitted_files.filter(item => item.class === 'byte')) {
    if (successors.has(row.target_path)) continue;
    if (hashFile(path.join(root, row.target_path)) !== row.v1_sha256) {
      errors.push(`S3 byte target differs: ${row.target_path}`);
    }
  }
  const policyRow = sourceRow(closure, 'registry/policy-joint-registry.json');
  if (hashFile(path.join(root, policyRow.target_path)) !== policyRow.v1_sha256) {
    errors.push('regenerated policy-joint bytes differ from the pinned source result');
  }

  const manifest = readJson(path.join(root, 'PORT-MANIFEST.json'));
  for (const source of closure.admitted_files) {
    const rows = manifest.files.filter(row => row.target_path === source.target_path);
    if (rows.length !== 1) {
      errors.push(`PORT-MANIFEST S3 row count differs: ${source.target_path}`);
      continue;
    }
    const row = rows[0];
    const successor = successors.get(source.target_path);
    if (row.v1_path !== source.v1_path || row.v1_sha256 !== source.v1_sha256
        || (!successor && row.class !== source.class)
        || (successor && (row.class !== successor.class || row.reason !== successor.reason))) {
      errors.push(`PORT-MANIFEST S3 provenance differs: ${source.target_path}`);
    }
    if (row.target_sha256 !== hashFile(path.join(root, source.target_path))) {
      errors.push(`PORT-MANIFEST S3 target hash differs: ${source.target_path}`);
    }
    if (source.class === 'adapted' && row.reason !== (successor?.reason || source.reason)) {
      errors.push(`PORT-MANIFEST S3 adaptation reason differs: ${source.target_path}`);
    }
  }

  const state = documents.state;
  for (const [name, relative] of Object.entries(S3_REGISTRY_BINDINGS)) {
    const binding = state.registry_hashes?.[name];
    if (binding?.path !== relative) errors.push(`STATE registry path differs: ${name}`);
    else if (binding.sha256 !== hashFile(path.join(root, relative))) {
      errors.push(`STATE registry hash differs: ${name}`);
    }
  }
  const registryFiles = listFiles(path.join(root, 'registry'))
    .map(relative => `registry/${relative}`);
  const boundRegistryPaths = Object.values(state.registry_hashes || {})
    .map(binding => binding?.path)
    .filter(relative => typeof relative === 'string' && relative.startsWith('registry/'));
  for (const relative of registryFiles) {
    if (!boundRegistryPaths.includes(relative)) errors.push(`STATE omits registry hash: ${relative}`);
  }
  if (state.current_slice === 'S3' && !sameStrings(registryFiles, Object.values(S3_REGISTRY_BINDINGS))) {
    errors.push('S3 registry file set differs');
  }

  const mapped = mapPaths(readFileSync(path.join(root, 'MAP.md'), 'utf8'));
  for (const relative of [
    ...required,
    'scripts/verify-s3-target.mjs',
    'test/s3-target.test.mjs',
  ]) {
    if (!mapped.includes(relative)) errors.push(`MAP omits S3 target surface: ${relative}`);
  }

  const attributes = readFileSync(path.join(root, '.gitattributes'), 'utf8');
  if (!/^cas\/\*\* filter=lfs diff=lfs merge=lfs -text$/m.test(attributes)
      || !/^\*\.zip filter=lfs diff=lfs merge=lfs -text$/m.test(attributes)) {
    errors.push('Git LFS routing does not cover CAS and archives');
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      source_targets: closure.admitted_files.length,
      byte_targets: closure.counts.byte_targets,
      adapted_targets: closure.counts.adapted_targets,
      new_targets: closure.counts.new_targets,
      registry_files: registryFiles.length,
      state_registry_hashes: Object.keys(S3_REGISTRY_BINDINGS).length,
      policy_joints: documents.policyJoint.joints.length,
      deferred_e1_targets: documents.configE1Targets.length,
      code_hash_pins: (documents.generatorSource.match(/\b[A-Z][A-Z0-9_]*_SHA256\b/g) || []).length,
    },
  };
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = await verifyS3Target(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
