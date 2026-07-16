import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  validateS3Closure,
  validateS3ClosureDocument,
} from '../scripts/verify-s3-freeze.mjs';

const archive = JSON.parse(readFileSync('archive.json', 'utf8'));
const closure = JSON.parse(readFileSync(
  'packets/kp-002-registries-and-pinned-data/source-closure.json',
  'utf8',
));

test('S3 source closure freezes exact ports, adaptations, and protocol deferral', () => {
  const result = validateS3Closure(process.cwd());
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.counts, {
    admitted_source_files: 17,
    byte_targets: 12,
    adapted_targets: 5,
    new_targets: 1,
    target_registry_and_library_files: 18,
    deferred_e1_protocols: 66,
  });
  assert.equal(closure.generator_boundary.s3_target_import_executable, false);
  assert.equal(closure.generator_boundary.deviation_grade, 'L2');
});

test('S3 frozen adaptation boundaries fail closed on drift', () => {
  const mutations = [
    value => { value.adaptation_contract.routes.routes[0].rates.input = 0; },
    value => { value.adaptation_contract.runtime_tool_wall.target = 'scripts/runtime-tool-wall.ts'; },
    value => { value.adaptation_contract.large_artifact_policy.lfs_required = false; },
    value => { value.adaptation_contract.frozen_ledger.entries.push({ unsigned: true }); },
    value => { value.adaptation_contract.policy_joint_registry.registry_hash = '0'.repeat(64); },
    value => { value.generator_boundary.s3_target_import_executable = true; },
    value => { value.generator_boundary.deferred_to_s4c.pop(); },
    value => {
      value.admitted_files.push({
        target_path: 'config/e1-benchmark-readiness-zero-request-055.json',
        v1_path: 'config/e1-benchmark-readiness-zero-request-055.json',
        v1_sha256: value.deferred_inputs[1].v1_sha256,
        class: 'byte',
      });
    },
  ];

  for (const mutate of mutations) {
    const hostile = structuredClone(closure);
    mutate(hostile);
    assert.notDeepEqual(validateS3ClosureDocument(archive, hostile).errors, []);
  }
});
