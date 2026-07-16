import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, sha256 } from './canonical.mjs';
import { assertSchema } from './json-schema.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const legacyOutputSchemaPrefix = 'knowledge-packets/kp-002-delegation-economics/contracts/';
const registrySchema = JSON.parse(await readFile(
  path.join(root, 'contracts', 'contract-registry.schema.json'),
  'utf8',
));

function localOutputSchemaPath(reference) {
  if (!reference.startsWith(legacyOutputSchemaPrefix)) throw new Error(`unsupported output schema reference ${reference}`);
  const filename = reference.slice(legacyOutputSchemaPrefix.length);
  if (!filename || filename.includes('/') || filename.includes('\\')) throw new Error(`invalid output schema reference ${reference}`);
  return path.join(root, 'contracts', filename);
}

function materializeTemplate(definition) {
  const definitionJson = canonical(definition);
  return {
    template_id: definition.template_id,
    version: definition.version,
    contract_hash: sha256(definitionJson),
    policy_version_id: sha256(definitionJson),
    definition,
    definition_json: definitionJson,
    output_schema_path: localOutputSchemaPath(definition.verifier.output_schema_ref),
  };
}

export async function loadContractRegistry(registryPath = path.join(root, 'registry', 'contract-registry.json')) {
  const registry = JSON.parse(await readFile(registryPath, 'utf8'));
  assertSchema(registrySchema, registry, 'contract registry');
  const seen = new Set();
  const templates = [];
  for (const definition of registry.templates) {
    const key = `${definition.template_id}:${definition.version}`;
    if (seen.has(key)) throw new Error(`duplicate contract template ${key}`);
    seen.add(key);
    const template = materializeTemplate(definition);
    JSON.parse(await readFile(template.output_schema_path, 'utf8'));
    templates.push(template);
  }
  return {
    schema_version: registry.schema_version,
    registry_id: registry.registry_id,
    templates,
  };
}

export async function getContractTemplate(templateId, registryPath) {
  const registry = await loadContractRegistry(registryPath);
  const template = registry.templates.find(candidate => candidate.template_id === templateId);
  if (!template) throw new Error(`unknown contract template ${templateId}`);
  return template;
}

export function policyRecordFromTemplate(template) {
  return {
    policy_version_id: template.policy_version_id,
    policy_kind: template.definition.policy_kind,
    content_hash: template.contract_hash,
    definition_json: template.definition_json,
    created_at: template.definition.registered_at,
  };
}
