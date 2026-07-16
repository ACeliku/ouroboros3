import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateWorkerResult, parseStructuredResult } from '../lib/evaluator.mjs';

const contractHash = 'a'.repeat(64);
const contextHash = 'b'.repeat(64);
const delegationId = 'delegation-1';

function result() {
  return {
    schema_version: 1,
    delegation_id: delegationId,
    contract_hash: contractHash,
    context_hash: contextHash,
    status: 'completed',
    summary: 'The changed evidence makes both dependent records suspect.',
    outputs: [{ answer: 'not_verified', reason_codes: ['evidence_changed', 'atom_suspect'] }],
    claims: [], evidence: [], uncertainties: [], requested_escalation: null,
  };
}

const schema = JSON.parse(await readFile(new URL('../contracts/worker-result.schema.json', import.meta.url), 'utf8'));
const frozenVerifier = output => ({ pass: output.answer === 'not_verified' && output.reason_codes.includes('evidence_changed') && output.reason_codes.includes('atom_suspect'), errors: [] });

test('schema, binding, and frozen verifier jointly authorize acceptance', () => {
  const evaluation = evaluateWorkerResult({ result: result(), schema, delegationId, contractHash, contextHash, outputBudgetChars: 4000, frozenVerifier });
  assert.equal(evaluation.accepted, true);
  assert.equal(evaluation.failure_class, null);
});

test('schema rejection, binding mismatch, and verifier failure remain distinct', () => {
  const extra = result(); extra.untrusted_usage = { input: 0 };
  assert.equal(evaluateWorkerResult({ result: extra, schema, delegationId, contractHash, contextHash, outputBudgetChars: 4000, frozenVerifier }).failure_class, 'schema');
  const mismatch = result(); mismatch.context_hash = 'c'.repeat(64);
  assert.equal(evaluateWorkerResult({ result: mismatch, schema, delegationId, contractHash, contextHash, outputBudgetChars: 4000, frozenVerifier }).failure_class, 'binding');
  const wrong = result(); wrong.outputs[0].answer = 'verified'; wrong.outputs[0].reason_codes = [];
  assert.equal(evaluateWorkerResult({ result: wrong, schema, delegationId, contractHash, contextHash, outputBudgetChars: 4000, frozenVerifier }).failure_class, 'candidate');
});

test('structured completion parser rejects prose around the JSON object', () => {
  assert.deepEqual(parseStructuredResult('{"ok":true}'), { ok: true });
  assert.deepEqual(parseStructuredResult('```json\n{"ok":true}\n```'), { ok: true });
  assert.throws(() => parseStructuredResult('Result: {"ok":true}'), /exactly one JSON object/);
});
