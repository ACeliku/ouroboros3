import process from 'node:process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getContractTemplate, loadContractRegistry, policyRecordFromTemplate } from '../lib/contract-registry.mjs';
import { canonical, sha256 } from '../lib/canonical.mjs';
import { completeCostPolicyHash, loadCompleteCostPolicy } from '../lib/complete-cost.mjs';
import { validateRepoScoutTask } from '../lib/repo-scout-runner.mjs';
import { createRepoExcerpt, verifyRepoScoutOutput } from '../lib/repo-scout-verifier.mjs';
import { parseBoundSemanticRubric } from '../lib/semantic-rubric.mjs';
import { verifyExternalTaskAdmissionProtocol } from '../lib/external-task-source.mjs';
import { verifyControlledEgressProtocol } from '../lib/controlled-egress-receipt.mjs';

const root = process.cwd();
const schemas = {};
for (const name of [
  'complete-cost-vector.schema.json',
  'controlled-egress-receipt.schema.json',
  'external-platform-receipt.schema.json',
  'external-task-admission-receipt.schema.json',
  'external-task-admission-receipt-v2.schema.json',
  'human-attention-allocation.schema.json',
]) {
  schemas[name] = JSON.parse(await readFile(path.join(root, 'contracts', name), 'utf8'));
}
const expectedSchemaIds = {
  'complete-cost-vector.schema.json': 'mythipi://schemas/phase2-complete-cost-vector-v1',
  'controlled-egress-receipt.schema.json': 'mythipi://schemas/controlled-egress-probe-receipt-v1',
  'external-platform-receipt.schema.json': 'mythipi://schemas/external-platform-probe-receipt-v1',
  'external-task-admission-receipt.schema.json': 'mythipi://schemas/external-task-admission-receipt-v1',
  'external-task-admission-receipt-v2.schema.json': 'mythipi://schemas/external-task-admission-receipt-v2',
  'human-attention-allocation.schema.json': 'mythipi://schemas/human-attention-allocation-v1',
};
for (const [name, id] of Object.entries(expectedSchemaIds)) {
  if (schemas[name].$id !== id) throw new Error(`${name}: schema identity differs`);
}

const costPolicy = await loadCompleteCostPolicy('registry/complete-cost-policy-014.json');
const externalTask = JSON.parse(await readFile(path.join(root, 'config', 'e1-executable-task-admission-017.json'), 'utf8'));
const directEgress = JSON.parse(await readFile(path.join(root, 'config', 'e1-executable-task-admission-019.json'), 'utf8'));
const controlledEgress = JSON.parse(await readFile(path.join(root, 'config', 'e1-controlled-egress-audit-018.json'), 'utf8'));
if (verifyExternalTaskAdmissionProtocol(externalTask).length > 0) throw new Error('E1-017 static protocol verification failed');
if (verifyExternalTaskAdmissionProtocol(directEgress, { inheritedProtocol: externalTask }).length > 0) {
  throw new Error('E1-019 static protocol verification failed');
}
if (verifyControlledEgressProtocol(controlledEgress).length > 0) throw new Error('E1-018 static protocol verification failed');

const registry = await loadContractRegistry();
const template = await getContractTemplate('repo-scout-evidence-v1');
const referenceTemplate = await getContractTemplate('repo-scout-evidence-ref-v2');
const policy = policyRecordFromTemplate(template);
for (const candidate of [template, referenceTemplate]) {
  if (!candidate.definition.verifier.output_schema_ref.startsWith('contracts/')) {
    throw new Error(`${candidate.template_id}: output schema is not canonical`);
  }
}

const taskFile = 'config/e1-scout-task-002.json';
const task = JSON.parse(await readFile(path.join(root, taskFile), 'utf8'));
validateRepoScoutTask(task, await getContractTemplate(task.contract_template));
if (task.semantic_rubric) {
  parseBoundSemanticRubric({ task, bytes: await readFile(path.join(root, task.semantic_rubric.ref)) });
}

const evidence = await createRepoExcerpt(root, 'registry/contract-registry.json', 1, 8);
const output = {
  task_status: 'completed',
  findings: [{
    finding_id: 'F001',
    disposition: 'supported',
    claim: 'The canonical registry declares a bounded scout contract.',
    evidence: [evidence],
  }],
  requested_escalation_reason: null,
};
const positive = await verifyRepoScoutOutput({ snapshotRoot: root, output });
const negative = await verifyRepoScoutOutput({
  snapshotRoot: root,
  output: {
    ...output,
    findings: [{ ...output.findings[0], evidence: [{ ...evidence, excerpt_sha256: 'f'.repeat(64) }] }],
  },
});
if (!positive.pass || negative.pass) throw new Error('delegation contract verifier self-test failed');

process.stdout.write(`${JSON.stringify({
  status: 'pass',
  registry_id: registry.registry_id,
  templates: registry.templates.length,
  contract_template: template.template_id,
  contract_hash: template.contract_hash,
  policy_version_id: policy.policy_version_id,
  task_preregistrations: 1,
  historical_evidence_replays: 0,
  static_protocols: 3,
  complete_cost_policy_hash: completeCostPolicyHash(costPolicy),
  schema_set_hash: sha256(canonical(Object.fromEntries(
    Object.entries(schemas).map(([name, schema]) => [name, sha256(canonical(schema))]),
  ))),
  verifier_self_test: 'pass',
})}\n`);
