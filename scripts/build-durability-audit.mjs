import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  DURABILITY_PROTOCOL_CANONICAL_SHA256,
  DURABILITY_PROTOCOL_RAW_SHA256,
  DURABILITY_PROTOCOL_REF,
  DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256,
  DURABILITY_FIXTURE_ALLOWLIST_HASH,
  DURABILITY_FIXTURE_ALLOWLIST_RAW_SHA256,
  DURABILITY_FIXTURE_ALLOWLIST_REF,
  DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256,
  DURABILITY_FIXTURE_SUCCESSOR_RAW_SHA256,
  DURABILITY_FIXTURE_SUCCESSOR_REF,
  LARGE_ARTIFACT_POLICY_CANONICAL_SHA256,
  LARGE_ARTIFACT_POLICY_RAW_SHA256,
  LARGE_ARTIFACT_POLICY_REF,
  runDurabilityAudit,
  verifyRetainedDurabilityPackage,
} from '../lib/durability-audit.mjs';

const args = process.argv.slice(2);
if (args.some(arg => !['--retained-only'].includes(arg)) || args.length > 1) {
  throw new Error('usage: node scripts/build-durability-audit.mjs [--retained-only]');
}
const retainedOnly = args.includes('--retained-only');

const root = process.cwd();
const implementationRefs = [
  DURABILITY_PROTOCOL_REF,
  DURABILITY_FIXTURE_SUCCESSOR_REF,
  DURABILITY_FIXTURE_ALLOWLIST_REF,
  LARGE_ARTIFACT_POLICY_REF,
  'docs/large-artifact-storage.md',
  'lib/durability-audit.mjs',
  'scripts/build-durability-audit.mjs',
  'scripts/verify-clean-clone.mjs',
  'scripts/verify-repository.mjs',
  'test/durability-audit.test.mjs',
  'test/durability-replay.test.mjs',
  'config/e1-durability-replay-successor-051.json',
  'package.json',
];

const implementationStatus = execFileSync('git', ['status', '--porcelain', '--', ...implementationRefs], {
  cwd: root,
  encoding: 'utf8',
}).trim();
if (implementationStatus) throw new Error(`durability implementation must be committed before replay or current audit:\n${implementationStatus}`);

async function loadJson(ref) {
  const bytes = await readFile(path.resolve(root, ref));
  return { ref, bytes, value: JSON.parse(bytes.toString('utf8')) };
}

function verifySeal(loaded, canonicalHash, rawHash, label) {
  if (sha256(canonical(loaded.value)) !== canonicalHash) throw new Error(`${label} canonical SHA-256 drift`);
  if (sha256(loaded.bytes) !== rawHash) throw new Error(`${label} raw SHA-256 drift`);
}

const protocol = await loadJson(DURABILITY_PROTOCOL_REF);
const policy = await loadJson(LARGE_ARTIFACT_POLICY_REF);
const fixtureSuccessor = await loadJson(DURABILITY_FIXTURE_SUCCESSOR_REF);
const fixtureAllowlist = await loadJson(DURABILITY_FIXTURE_ALLOWLIST_REF);
verifySeal(protocol, DURABILITY_PROTOCOL_CANONICAL_SHA256, DURABILITY_PROTOCOL_RAW_SHA256, 'E1-045 protocol');
verifySeal(policy, LARGE_ARTIFACT_POLICY_CANONICAL_SHA256, LARGE_ARTIFACT_POLICY_RAW_SHA256, 'large-artifact policy');
verifySeal(fixtureSuccessor, DURABILITY_FIXTURE_SUCCESSOR_CANONICAL_SHA256, DURABILITY_FIXTURE_SUCCESSOR_RAW_SHA256, 'E1-046 successor');
verifySeal(fixtureAllowlist, DURABILITY_FIXTURE_ALLOWLIST_CANONICAL_SHA256, DURABILITY_FIXTURE_ALLOWLIST_RAW_SHA256, 'E1-046 allowlist');
if (fixtureAllowlist.value.allowlist_hash !== DURABILITY_FIXTURE_ALLOWLIST_HASH) throw new Error('E1-046 allowlist self-hash drift');
if (protocol.value.forward_only_policy.ordinary_git_max_bytes_exclusive !== policy.value.ordinary_git_max_bytes_exclusive
  || protocol.value.baseline.source_commit !== policy.value.grandfather_source_commit) {
  throw new Error('large-artifact policy differs from the E1-045 frozen boundary');
}

const retained = await verifyRetainedDurabilityPackage(root);
if (retainedOnly) {
  process.stdout.write(`${JSON.stringify({
    mode: 'retained_replay',
    ...retained,
    model_requests: 0,
    benchmark_runs: 0,
    network_requests: 0,
    docker_runs: 0,
    history_rewritten: false,
  }, null, 2)}\n`);
} else {
  const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const tempRoot = process.env.PHOENIX_DURABILITY_TEMP_ROOT || path.join(root, 'runtime', 'e1-045-audit-temp');
  const result = await runDurabilityAudit({
    root,
    protocol: protocol.value,
    policy: policy.value,
    tempRoot,
    fixtureSuccessor: fixtureSuccessor.value,
    fixtureAllowlist: fixtureAllowlist.value,
  });
  result.audit.repository_commit = repositoryCommit;
  result.audit.result_hash = hashObject(result.audit, ['result_hash']);
  process.stdout.write(`${JSON.stringify({
    mode: 'current_anchor_audit',
    status: result.audit.status,
    repository_commit: repositoryCommit,
    current_audit_result_hash: result.audit.result_hash,
    current_tracked_text_scan: result.audit.current_tracked_text_scan,
    current_reachable_history_scan: result.audit.reachable_history_scan,
    current_archive_inventory_hash: result.archives.result_hash,
    current_large_object_inventory_hash: result.largeObjects.result_hash,
    known_nonlive_finding_occurrences: result.archives.known_nonlive_finding_occurrence_count,
    unclassified_findings: result.archives.unclassified_finding_count,
    retained_package: retained,
    model_requests: 0,
    benchmark_runs: 0,
    network_requests: 0,
    docker_runs: 0,
    history_rewritten: false,
    public_release_cleared: false,
  }, null, 2)}\n`);
}
