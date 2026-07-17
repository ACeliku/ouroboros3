import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { sha256 } from '../lib/canonical.mjs';
import {
  ensureAdmittedSourceCheckout,
  validateAdmittedSourceProtocol,
} from '../lib/admitted-source-bootstrap.mjs';
import { LARGE_ARTIFACT_POLICY_REF } from '../lib/durability-audit.mjs';
import {
  DEFAULT_REPOSITORY_POLICY,
  isAllowedTrackedPath,
} from '../lib/repository-policy.mjs';
import * as structuredOutput from '../lib/structured-worker-output.mjs';

const closure = JSON.parse(readFileSync('packets/kp-005-campaign-benchmark/source-closure.json', 'utf8'));

test('canonical repository policy admits Ouroboros3 paths and rejects v1 surfaces', () => {
  assert.equal(DEFAULT_REPOSITORY_POLICY.policy_id, 'ouroboros3-repository-surface-v2');
  for (const ref of ['STATE.json', 'packets/kp-005-campaign-benchmark/packet.json',
    'registry/repository-policy.json', 'contracts/worker-result.schema.json', 'cas/example.manifest.json']) {
    assert.equal(isAllowedTrackedPath(ref), true, ref);
  }
  for (const ref of ['knowledge-packets/kp-002/evidence.json', 'runtime/receipt.json',
    'private/token.txt', '.env.production', 'surprise-root.bin']) {
    assert.equal(isAllowedTrackedPath(ref), false, ref);
  }
});

test('excluded adaptive and native pilot families are absent from the target graph', () => {
  for (const ref of [
    'lib/adaptive-omp-calibration.mjs',
    'scripts/run-adaptive-omp-calibration.mjs',
    'scripts/audit-adaptive-omp-calibration.mjs',
    'test/adaptive-omp-calibration.test.mjs',
  ]) assert.equal(existsSync(ref), false, ref);
  const sources = closure.admitted_files.filter(row => /\.(?:mjs|py)$/.test(row.target_path))
    .map(row => readFileSync(row.target_path, 'utf8')).join('\n');
  assert.doesNotMatch(sources, /(?:\.\/|\.\.\/)adaptive-omp-calibration\.mjs|native-codex-pilot\.mjs/);
});

test('product-family code is replaced only by the bounded committed-task helper', () => {
  assert.equal(existsSync('lib/product-cohort.mjs'), false);
  const source = readFileSync('lib/admitted-source-bootstrap.mjs', 'utf8');
  assert.doesNotMatch(source, /from ['"]\.\/product-cohort\.mjs['"]/);
  assert.match(source, /buildCommittedProductTaskSourceManifest/);
  assert.match(source, /parseExternalTaskConfig/);
});

test('structured worker extraction exports only the two admitted helper functions', () => {
  assert.deepEqual(Object.keys(structuredOutput).sort(), ['buildAdaptivePrompt', 'evaluateAdaptiveOutput']);
  const source = readFileSync('lib/structured-worker-output.mjs', 'utf8');
  assert.doesNotMatch(source, /native-codex|adaptive-omp-calibration|\.omp\/agents/);
});

test('sanitizer code preserves the prospective S6 repair lifecycle', () => {
  const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
  const s6Status = state.current_slice === 'S6' ? state.verification?.s6?.status : null;
  const blockerStatus = s6Status === 'target-frozen' ? 'repair-in-progress'
    : s6Status === 'candidate-pass' ? 'candidate-pass'
      : s6Status === 'pass' ? 'pass' : 'blocked-until-s6';
  assert.equal(existsSync('lib/swe-workspace-sanitization.mjs'), true);
  assert.equal(existsSync('scripts/run-swe-workspace-sanitization.mjs'), true);
  assert.equal(existsSync('test/swe-workspace-sanitization.test.mjs'), true);
  assert.deepEqual(state.blocked_repairs.find(row => row.id === 'phase-c-swe-workspace-sanitizer'), {
    id: 'phase-c-swe-workspace-sanitizer',
    source_packet: 'kp-008-task-substrate',
    repair_volume: 'ouroboros3',
    earliest_slice: 'S6',
    status: blockerStatus,
  });
  assert.equal(closure.adaptation_contract.sanitizer_boundary.docker_runs, 0);
  assert.equal(closure.adaptation_contract.sanitizer_boundary.fresh_sanitization_evidence, false);
});

test('source bootstrap and historical durability fixture preserve distinct boundaries', () => {
  const protocol = JSON.parse(readFileSync('config/e1-executable-task-admission-017.json', 'utf8'));
  assert.doesNotThrow(() => validateAdmittedSourceProtocol(protocol));
  const source = ensureAdmittedSourceCheckout(process.cwd(), { allowNetwork: false });
  assert.equal(source.action, 'verified_existing');
  assert.equal(source.model_requests, 0);
  assert.equal(source.benchmark_runs, 0);

  assert.equal(LARGE_ARTIFACT_POLICY_REF, 'fixtures/s4c-durability/large-artifact-policy-v1.json');
  const historical = readFileSync(LARGE_ARTIFACT_POLICY_REF);
  const current = readFileSync('registry/large-artifact-policy.json');
  assert.equal(sha256(historical), 'b8d6191b9d1a3db4b179a3c82140096e38dfcacfe1c753269f2ef14d338722fd');
  assert.notEqual(sha256(current), sha256(historical));
  assert.equal(JSON.parse(current).schema_version, 2);
});
