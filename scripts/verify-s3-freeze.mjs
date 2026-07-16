import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { canonical } from '../lib/canonical.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-002-registries-and-pinned-data/source-closure.json';
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

const EXPECTED_TARGETS = Object.freeze([
  'lib/benchmark-readiness-policy.mjs',
  'registry/adaptive-driver-role.md',
  'registry/artifact-transfer-environment-lock-v1.json',
  'registry/benchmark-readiness-environment-lock-v1.json',
  'registry/complete-cost-policy-014.json',
  'registry/contract-registry.json',
  'registry/cost-policy.json',
  'registry/driver-runtime-policy.json',
  'registry/large-artifact-policy.json',
  'registry/paired-driver-role.md',
  'registry/paper-lift-tensor-environment-lock-v1.json',
  'registry/policy-joint-registry.json',
  'registry/repository-policy.json',
  'registry/routes.json',
  'registry/runtime-policy.json',
  'registry/swe-bench-calibration-environment-lock-v1.json',
  'registry/swe-bench-census-environment-lock-v1.json',
]);

const EXPECTED_ADAPTED = Object.freeze([
  'registry/driver-runtime-policy.json',
  'registry/large-artifact-policy.json',
  'registry/policy-joint-registry.json',
  'registry/routes.json',
  'registry/runtime-policy.json',
]);

const EXPECTED_DEFERRED = Object.freeze([
  'config/e1-benchmark-readiness-zero-request-055.json',
  'lib/benchmark-readiness.mjs',
]);

const EXPECTED_GENERATOR_IMPORTS = Object.freeze([
  'lib/benchmark-readiness.mjs',
  'lib/canonical.mjs',
  'lib/json-schema.mjs',
]);

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameStrings(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function unique(values) {
  return new Set(values).size === values.length;
}

function git(sourceRoot, args, encoding = 'utf8') {
  return spawnSync('git', ['-C', sourceRoot, ...args], {
    encoding,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
}

function gitBlob(sourceRoot, commit, relative) {
  const result = git(sourceRoot, ['show', `${commit}:${relative}`], null);
  if (result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString('utf8') : String(result.stderr || '');
    throw new Error(`cannot read ${relative} from ${commit}: ${stderr.trim()}`);
  }
  return result.stdout;
}

function listE1Protocols(sourceRoot, commit) {
  const result = git(sourceRoot, ['ls-tree', '-r', '--name-only', commit, '--', 'config']);
  if (result.status !== 0) throw new Error(`cannot list source config tree: ${result.stderr.trim()}`);
  return result.stdout
    .split(/\r?\n/)
    .filter(value => /^config\/e1-.*\.json$/.test(value));
}

export function validateS3ClosureDocument(archive, closure) {
  const errors = [];
  const admitted = closure.admitted_files || [];
  const deferred = closure.deferred_inputs || [];
  const newTargets = closure.new_targets || [];
  const byteTargets = admitted.filter(row => row.class === 'byte');
  const adaptedTargets = admitted.filter(row => row.class === 'adapted');

  if (closure.kind !== 's3-source-closure') errors.push('S3 source closure kind differs');
  if (closure.archive_commit !== archive.archive_commit) errors.push('S3 source closure and archive commits differ');
  if (!unique(admitted.map(row => row.target_path))) errors.push('S3 source closure has duplicate target paths');
  if (!unique(admitted.map(row => row.v1_path))) errors.push('S3 source closure has duplicate source paths');
  if (!sameStrings(admitted.map(row => row.target_path), EXPECTED_TARGETS)) errors.push('S3 target source set differs');
  if (!sameStrings(adaptedTargets.map(row => row.target_path), EXPECTED_ADAPTED)) errors.push('S3 adapted target set differs');
  if (!sameStrings(deferred.map(row => row.v1_path), EXPECTED_DEFERRED)) errors.push('S3 deferred input set differs');

  for (const row of admitted) {
    if (!row.target_path || !row.v1_path) errors.push('S3 admitted source row lacks a path');
    if (!SHA256_PATTERN.test(row.v1_sha256 || '')) errors.push(`S3 admitted source hash is invalid: ${row.v1_path || '<missing>'}`);
    if (!['byte', 'adapted'].includes(row.class)) errors.push(`S3 admitted source class is invalid: ${row.v1_path || '<missing>'}`);
    if (row.class === 'adapted' && !row.reason) errors.push(`S3 adapted source row lacks reason: ${row.v1_path || '<missing>'}`);
  }
  for (const row of deferred) {
    if (!SHA256_PATTERN.test(row.v1_sha256 || '') || row.earliest_slice !== 'S4' || !row.reason) {
      errors.push(`S3 deferred input row is incomplete: ${row.v1_path || '<missing>'}`);
    }
  }

  const derivedCounts = {
    admitted_source_files: admitted.length,
    byte_targets: byteTargets.length,
    adapted_targets: adaptedTargets.length,
    new_targets: newTargets.length,
    target_registry_and_library_files: admitted.length + newTargets.length,
    deferred_e1_protocols: 66,
  };
  for (const [key, value] of Object.entries(derivedCounts)) {
    if (closure.counts?.[key] !== value) errors.push(`S3 source closure count differs: ${key}`);
  }

  if (newTargets.length !== 1 || newTargets[0]?.target_path !== 'registry/frozen.json') {
    errors.push('S3 new target set differs');
  }

  const routes = closure.adaptation_contract?.routes;
  if (routes?.routing_rule !== 'categorical-routes') errors.push('S3 route rule differs');
  if (!sameStrings(routes?.routes?.map(row => row.route_id) || [], ['luna', 'terra', 'sol'])) errors.push('S3 route IDs differ');
  const expectedRates = {
    luna: [1, 6, 0.1, 1.25],
    terra: [2.5, 15, 0.25, 3.125],
    sol: [5, 30, 0.5, 6.25],
  };
  for (const route of routes?.routes || []) {
    const actual = [route.rates?.input, route.rates?.output, route.rates?.cache_read, route.rates?.cache_write];
    if (JSON.stringify(actual) !== JSON.stringify(expectedRates[route.route_id])) errors.push(`S3 route tariff differs: ${route.route_id}`);
  }

  const policyJoint = closure.adaptation_contract?.policy_joint_registry;
  if (policyJoint?.registry_hash !== 'a6c5a3397ce0985881b782a3698e83e04865004710d3372ee03e104fbf5466eb') {
    errors.push('S3 source policy-joint registry hash differs');
  }
  if (policyJoint?.s3_target_import_executable !== false || policyJoint?.source_replay_required !== true) {
    errors.push('S3 generator execution boundary differs');
  }

  const toolWall = closure.adaptation_contract?.runtime_tool_wall;
  if (toolWall?.source !== 'scripts/runtime-tool-wall.ts'
      || toolWall?.target !== '.omp/extensions/runtime-tool-wall.ts'
      || toolWall?.only_changed_property !== 'controller_extension') {
    errors.push('S3 runtime tool-wall adaptation differs');
  }

  const large = closure.adaptation_contract?.large_artifact_policy;
  if (large?.schema_version !== 2
      || large?.content_address_algorithm !== 'sha256'
      || large?.cas_root !== 'cas/'
      || large?.ordinary_git_max_bytes_exclusive !== 1048576
      || large?.archives_always_governed !== true
      || large?.lfs_required !== true
      || large?.lfs_fsck_required !== true
      || large?.missing_object_disposition !== 'missing_evidence') {
    errors.push('S3 large-artifact adaptation differs');
  }

  const frozen = closure.adaptation_contract?.frozen_ledger;
  if (canonical(frozen) !== canonical({ schema_version: 1, kind: 'phoenix-frozen-ledger-v1', entries: [] })) {
    errors.push('S3 initial freeze ledger differs');
  }

  const generator = closure.generator_boundary;
  if (!sameStrings(generator?.required_local_imports || [], EXPECTED_GENERATOR_IMPORTS)
      || !sameStrings(generator?.present_by_end_of_s2 || [], ['lib/canonical.mjs', 'lib/json-schema.mjs'])
      || !sameStrings(generator?.deferred_to_s4c || [], [
        'config/e1-benchmark-readiness-zero-request-055.json',
        'lib/benchmark-readiness.mjs',
      ])
      || generator?.s3_target_import_executable !== false
      || generator?.deviation_grade !== 'L2') {
    errors.push('S3 generator boundary differs');
  }

  return { errors: [...new Set(errors)], counts: derivedCounts };
}

export function validateS3Closure(root = DEFAULT_ROOT) {
  const archivePath = path.join(root, 'archive.json');
  const closurePath = path.join(root, CLOSURE_PATH);
  if (!existsSync(archivePath)) return { errors: ['archive.json is missing'], counts: {} };
  if (!existsSync(closurePath)) return { errors: [`${CLOSURE_PATH} is missing`], counts: {} };
  const archive = readJson(archivePath);
  const closure = readJson(closurePath);
  return { ...validateS3ClosureDocument(archive, closure), archive, closure };
}

export async function verifyS3SourceClosure(root = DEFAULT_ROOT) {
  const result = validateS3Closure(root);
  const errors = [...result.errors];
  if (errors.length > 0) return { ...result, errors };

  const { archive, closure } = result;
  const sourceRoot = archive.local_path;
  if (!sourceRoot || !existsSync(sourceRoot)) return { ...result, errors: ['bound local v1 archive is unavailable'] };

  const head = git(sourceRoot, ['rev-parse', 'HEAD']);
  if (head.status !== 0 || head.stdout.trim() !== closure.archive_commit) errors.push('v1 archive HEAD differs from the S3 frozen commit');
  const status = git(sourceRoot, ['status', '--porcelain', '--untracked-files=all']);
  if (status.status !== 0 || status.stdout.trim() !== '') errors.push('v1 archive worktree is not clean for S3 replay');

  for (const row of [...closure.admitted_files, ...closure.deferred_inputs]) {
    try {
      if (sha256(gitBlob(sourceRoot, closure.archive_commit, row.v1_path)) !== row.v1_sha256) {
        errors.push(`S3 source object hash differs: ${row.v1_path}`);
      }
    } catch (error) {
      errors.push(error.message);
    }
  }

  try {
    const e1Protocols = listE1Protocols(sourceRoot, closure.archive_commit);
    if (e1Protocols.length !== closure.counts.deferred_e1_protocols) errors.push('S3 deferred e1 protocol count differs');
  } catch (error) {
    errors.push(error.message);
  }

  if (errors.length === 0) {
    try {
      const normalized = JSON.parse(gitBlob(sourceRoot, closure.archive_commit, 'config/normalized-provider-cost-v1.json').toString('utf8'));
      for (const route of closure.adaptation_contract.routes.routes) {
        const sourceRates = normalized.model_rates[route.model];
        if (canonical(sourceRates) !== canonical(route.rates)) errors.push(`S3 route source replay differs: ${route.route_id}`);
      }

      const sourceRegistry = JSON.parse(gitBlob(
        sourceRoot,
        closure.archive_commit,
        'knowledge-packets/kp-002-delegation-economics/evidence/benchmark-readiness-v1/policy-joint-registry.json',
      ).toString('utf8'));
      const protocol = JSON.parse(gitBlob(sourceRoot, closure.archive_commit, 'config/e1-benchmark-readiness-zero-request-055.json').toString('utf8'));
      const schema = JSON.parse(gitBlob(
        sourceRoot,
        closure.archive_commit,
        'knowledge-packets/kp-002-delegation-economics/contracts/policy-joint-registry.schema.json',
      ).toString('utf8'));
      const modulePath = path.join(sourceRoot, 'lib/benchmark-readiness-policy.mjs');
      const generator = await import(`${pathToFileURL(modulePath).href}?archive=${closure.archive_commit}`);
      const generated = generator.buildPolicyJointRegistry({
        protocol,
        schema,
        joints: generator.defaultPolicyJoints(),
      });
      if (canonical(generated) !== canonical(sourceRegistry)) errors.push('S3 policy-joint source regeneration differs');
      if (generated.registry_hash !== closure.adaptation_contract.policy_joint_registry.registry_hash) {
        errors.push('S3 regenerated policy-joint hash differs');
      }

      const generatorSource = gitBlob(sourceRoot, closure.archive_commit, 'lib/benchmark-readiness-policy.mjs').toString('utf8');
      const imports = [...generatorSource.matchAll(/from ['"]\.\/([^'"]+)['"]/g)]
        .map(match => `lib/${match[1]}`);
      if (!sameStrings(imports, EXPECTED_GENERATOR_IMPORTS)) errors.push('S3 generator local import closure differs');
    } catch (error) {
      errors.push(error.message);
    }
  }

  return { errors: [...new Set(errors)], counts: result.counts };
}

async function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const sourceBound = process.argv.includes('--source');
  const result = sourceBound ? await verifyS3SourceClosure(root) : validateS3Closure(root);
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result, archive: undefined, closure: undefined }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', source_bound: sourceBound, ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) await main();
