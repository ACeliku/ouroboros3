import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDriverReviewPrompt, evaluateDriverReview } from '../lib/paired-driver.mjs';

const scoutReceipt = { receipt_hash: 'a'.repeat(64) };
const scoutEvaluation = { evaluation_hash: 'b'.repeat(64), accepted: true };

test('Driver review accepts only the controller-bound scout disposition', () => {
  const prompt = buildDriverReviewPrompt({ scoutReceipt, scoutEvaluation, outputBudgetChars: 1000 });
  assert.match(prompt, new RegExp(scoutReceipt.receipt_hash));
  const text = JSON.stringify({
    schema_version: 1,
    decision: 'accept',
    scout_receipt_hash: scoutReceipt.receipt_hash,
    scout_evaluation_hash: scoutEvaluation.evaluation_hash,
    reason: 'The controller evaluation passed.',
  });
  const accepted = evaluateDriverReview({ text, executionId: 'driver-review', scoutReceipt, scoutEvaluation, outputBudgetChars: 1000 });
  assert.equal(accepted.accepted, true);
  const rejected = evaluateDriverReview({
    text: text.replace('"accept"', '"reject"'), executionId: 'driver-review', scoutReceipt, scoutEvaluation, outputBudgetChars: 1000,
  });
  assert.equal(rejected.accepted, false);
  assert.match(rejected.errors.join('\n'), /contradicts controller evaluation/);
});
