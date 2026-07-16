import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { canonical } from '../lib/canonical.mjs';
import { getContractTemplate } from '../lib/contract-registry.mjs';
import {
  buildRepoScoutPrompt, classifyRepoScoutReceiptErrors, createRepositorySnapshot, createRepoScoutHostTools,
  evaluateRepoScoutCompletion, validateRepoScoutTask, verifyRepositorySnapshot,
} from '../lib/repo-scout-runner.mjs';

test('scout audit policy retains output-budget failure without admitting integrity errors', () => {
  assert.deepEqual(classifyRepoScoutReceiptErrors(['result exceeded output budget']), {
    retained_failure: 'output_budget',
    retained_failure_errors: ['result exceeded output budget'],
    integrity_errors: [],
  });
  assert.deepEqual(classifyRepoScoutReceiptErrors(['receipt hash mismatch']), {
    retained_failure: null,
    retained_failure_errors: [],
    integrity_errors: ['receipt hash mismatch'],
  });
});

test('task-level scout bounds narrow the registry contract and fail closed', async () => {
  const template = await getContractTemplate('repo-scout-evidence-v1');
  const task = JSON.parse(await readFile(new URL('../config/e1-scout-task-002.json', import.meta.url), 'utf8'));
  assert.equal(validateRepoScoutTask(task, template), task);
  const prompt = buildRepoScoutPrompt({ task, template, snapshotManifest: { snapshot_hash: 'a'.repeat(64) }, outputBudgetChars: 4000 });
  assert.match(prompt, /REQUIRED FINDINGS: 3-3/);
  assert.match(prompt, /MAX CLAIM CHARACTERS: 280/);
  const output = {
    task_status: 'completed',
    findings: [{
      finding_id: 'F001', disposition: 'supported', claim: 'Too few findings.',
      evidence: [{ kind: 'repo_excerpt_v1', path: 'notes.md', line_start: 1, line_end: 1, excerpt_sha256: 'a'.repeat(64) }],
    }],
    requested_escalation_reason: null,
  };
  const evaluation = await evaluateRepoScoutCompletion({
    text: JSON.stringify(output), snapshotRoot: '.', template, task, delegationId: 'delegation-test', toolCalls: [], outputBudgetChars: 4000,
  });
  assert.equal(evaluation.accepted, false);
  assert.equal(evaluation.failure_class, 'contract');
  assert.match(evaluation.errors[0], /task-level/);
});

test('repository scout tools produce verifier-admissible excerpt handles', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'mythipi-scout-runner-'));
  try {
    const repositoryRoot = path.join(temp, 'repo');
    const snapshotRoot = path.join(temp, 'snapshot');
    await mkdir(repositoryRoot);
    await writeFile(path.join(repositoryRoot, 'notes.md'), 'alpha\nbeta\ngamma\n');
    const manifest = await createRepositorySnapshot({ repositoryRoot, snapshotRoot, repositoryCommit: 'a'.repeat(40), paths: ['notes.md'] });
    assert.equal((await verifyRepositorySnapshot({ snapshotRoot, manifest })).pass, true);
    const tools = createRepoScoutHostTools(snapshotRoot, manifest);
    const excerptTool = tools.find(tool => tool.name === 'repo_excerpt');
    const generated = JSON.parse(await excerptTool.execute({ path: 'notes.md', line_start: 2, line_end: 2 }));
    assert.match(generated.evidence_id, /^E-[a-f0-9]{16}$/);
    const toolCalls = [{
      name: 'repo_excerpt', status: 'completed',
      result: { content: [{ type: 'text', text: JSON.stringify(generated) }] },
    }];
    const output = {
      task_status: 'completed',
      findings: [{ finding_id: 'F001', disposition: 'supported', claim: 'Beta is present.', evidence: [generated.handle] }],
      requested_escalation_reason: null,
    };
    const template = await getContractTemplate('repo-scout-evidence-v1');
    const evaluation = await evaluateRepoScoutCompletion({
      text: JSON.stringify(output), snapshotRoot, template, delegationId: 'delegation-test', toolCalls, outputBudgetChars: 4000,
    });
    assert.equal(evaluation.accepted, true);
    assert.equal(evaluation.verified_handles, 1);

    toolCalls[0].result.content[0].text = JSON.stringify({ handle: { ...generated.handle, excerpt_sha256: '0'.repeat(64) } });
    const unattested = await evaluateRepoScoutCompletion({
      text: JSON.stringify(output), snapshotRoot, template, delegationId: 'delegation-test', toolCalls, outputBudgetChars: 4000,
    });
    assert.equal(unattested.accepted, false);
    assert.match(canonical(unattested.errors), /not returned by repo_excerpt/);

    toolCalls[0].result.content[0].text = JSON.stringify(generated);
    const referenceTemplate = await getContractTemplate('repo-scout-evidence-ref-v2');
    const referenceOutput = {
      task_status: 'completed',
      findings: [{ finding_id: 'F001', disposition: 'supported', claim: 'Beta is present.', evidence: [generated.evidence_id] }],
      requested_escalation_reason: null,
    };
    const referenced = await evaluateRepoScoutCompletion({
      text: JSON.stringify(referenceOutput), snapshotRoot, template: referenceTemplate,
      delegationId: 'delegation-test', toolCalls, outputBudgetChars: 4000,
    });
    assert.equal(referenced.accepted, true);
    assert.equal(referenced.verified_handles, 1);
    referenceOutput.findings[0].evidence[0] = 'E-0000000000000000';
    const unknownReference = await evaluateRepoScoutCompletion({
      text: JSON.stringify(referenceOutput), snapshotRoot, template: referenceTemplate,
      delegationId: 'delegation-test', toolCalls, outputBudgetChars: 4000,
    });
    assert.equal(unknownReference.accepted, false);
    assert.equal(unknownReference.failure_class, 'binding');
    assert.equal(unknownReference.verifier_executed, false);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
