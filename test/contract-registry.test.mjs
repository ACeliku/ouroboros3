import test from 'node:test';
import assert from 'node:assert/strict';
import { getContractTemplate, loadContractRegistry, policyRecordFromTemplate } from '../lib/contract-registry.mjs';

test('contract registry loads a hash-pinned scout template with a policy record', async () => {
  const registry = await loadContractRegistry();
  assert.equal(registry.registry_id, 'contract-registry-v1');
  assert.equal(registry.templates.length, 2);
  const template = await getContractTemplate('repo-scout-evidence-v1');
  assert.equal(template.definition.template_id, 'repo-scout-evidence-v1');
  assert.match(template.contract_hash, /^[a-f0-9]{64}$/);
  assert.equal(template.policy_version_id, template.contract_hash);
  const policy = policyRecordFromTemplate(template);
  assert.deepEqual(policy, {
    policy_version_id: template.contract_hash,
    policy_kind: 'contract',
    content_hash: template.contract_hash,
    definition_json: template.definition_json,
    created_at: '2026-07-12T22:15:00.000Z',
  });
  const referenceTemplate = await getContractTemplate('repo-scout-evidence-ref-v2');
  assert.equal(referenceTemplate.definition.verifier.kind, 'repo_excerpt_refs_v1');
  assert.notEqual(referenceTemplate.contract_hash, template.contract_hash);
});
