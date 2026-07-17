import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { canonical, sha256 } from '../lib/canonical.mjs';
import {
  SWE_MODEL_IMAGE_DIGEST, SWE_MODEL_INSTANCE_ID, SWE_MODEL_PROBLEM_SHA256,
  SWE_MODEL_PROTOCOL_REF, SWE_MODEL_SUCCESSOR_PROTOCOL_REF, validateSweModelProtocol,
} from '../lib/swe-bench-model-calibration.mjs';

const protocol = JSON.parse(readFileSync(SWE_MODEL_PROTOCOL_REF));
const successor = JSON.parse(readFileSync(SWE_MODEL_SUCCESSOR_PROTOCOL_REF));

test('E1-061 freezes one direct Luna/high model request on the E1-060 task', () => {
  assert.deepEqual(validateSweModelProtocol(protocol), []);
  assert.equal(protocol.task.instance_id, SWE_MODEL_INSTANCE_ID);
  assert.equal(protocol.task.problem_statement_sha256, SWE_MODEL_PROBLEM_SHA256);
  assert.equal(protocol.image.digest, SWE_MODEL_IMAGE_DIGEST);
  assert.equal(protocol.execution.model_requests, 1);
  assert.equal(protocol.execution.outcome_retries, 0);
  assert.equal(protocol.execution.delegation_enabled, false);
  assert.deepEqual(protocol.execution.host_tools, ['container_exec']);
  assert.match(sha256(canonical(protocol)), /^[a-f0-9]{64}$/);
});

test('E1-062 changes only implementation identity and paths after a zero-request exclusion', () => {
  assert.deepEqual(validateSweModelProtocol(successor), []);
  assert.equal(successor.repair.failure_stage, 'pre_pull');
  assert.equal(successor.repair.predecessor_model_requests, 0);
  assert.equal(successor.repair.scope_expansion, false);
  for (const field of ['task', 'image', 'model', 'execution', 'verifier', 'cost', 'stopping_rule']) {
    assert.deepEqual(successor[field], protocol[field]);
  }
});

test('E1-061 rejects route, delegation, retry, image, and verifier mutations', () => {
  const mutations = [
    value => { value.model.model = 'gpt-5.6-sol'; },
    value => { value.model.effort = 'xhigh'; },
    value => { value.execution.delegation_enabled = true; },
    value => { value.execution.host_tools.push('delegate'); },
    value => { value.execution.outcome_retries = 1; },
    value => { value.image.digest = `sha256:${'0'.repeat(64)}`; },
    value => { value.verifier.protected_until_model_completion = false; },
    value => { value.task.problem_statement_sha256 = '0'.repeat(64); },
  ];
  for (const mutate of mutations) {
    const candidate = structuredClone(protocol);
    mutate(candidate);
    assert.notDeepEqual(validateSweModelProtocol(candidate), []);
  }
});

test('model runner has no delegation tool and exposes only staged execution modes', () => {
  const source = readFileSync('scripts/run-swe-bench-model-calibration.mjs', 'utf8');
  assert.doesNotMatch(source, /name:\s*['"]delegate['"]/);
  assert.match(source, /\['container_exec'\]/);
  assert.match(source, /--static-062/);
  assert.match(source, /\.\.\.\(signal \? \{ signal \} : \{\}\)/);
  assert.match(source, /modelRequestsStarted \+= 1/);
  assert.doesNotMatch(source, /modelRequestsStarted \+= 2/);
});

test('task extractor binds the statement while keeping protected fields out of task mode', () => {
  const source = readFileSync('scripts/extract-swe-bench-calibration.py', 'utf8');
  assert.match(source, /PROBLEM_STATEMENT_SHA256 = "1d3f964a/);
  assert.match(source, /choices=\("task", "candidates", "verifier", "self_test"\)/);
  assert.match(source, /"problem_statement"/);
  assert.match(source, /task mode forbids arm and completion seal/);
});
