import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');

export const SOURCE_VOCABULARY_PREFLIGHT = Object.freeze({
  s2_kp002_schemas: [
    'artifact-transfer-artifact.schema.json',
    'artifact-transfer-observation.schema.json',
    'atom.schema.json',
    'benchmark-adapter-observation.schema.json',
    'complete-cost-vector.schema.json',
    'context-manifest.schema.json',
    'contract-registry.schema.json',
    'controlled-egress-receipt.schema.json',
    'event.schema.json',
    'execution-receipt.schema.json',
    'external-platform-receipt.schema.json',
    'external-task-admission-receipt.schema.json',
    'external-task-admission-receipt-v2.schema.json',
    'human-attention-allocation.schema.json',
    'pi-policy-artifact.schema.json',
    'policy-joint-registry.schema.json',
    'repo-scout-output.schema.json',
    'repo-scout-output-ref.schema.json',
    'repo-scout-task.schema.json',
    'semantic-replay-fixture.schema.json',
    'semantic-replay-protocol.schema.json',
    'semantic-rubric.schema.json',
    'semantic-rubric-v2.schema.json',
    'think-protocol.schema.json',
    'worker-result.schema.json',
  ],
  s2_kp007_schemas: [
    'action-set-record.schema.json',
    'admission-trace.schema.json',
    'candidate-telemetry-envelope.schema.json',
    'context-selection-record.schema.json',
    'contract-selection-record.schema.json',
    'decomposition-record.schema.json',
    'disposition-record.schema.json',
    'integration-record.schema.json',
    'routing-record.schema.json',
    'task-feature-record.schema.json',
  ],
  s2_excluded_schemas: [
    'knowledge-packets/kp-002-delegation-economics/contracts/product-comparison-cost-vector.schema.json',
    'knowledge-packets/kp-007-delegation-instrumentation/contracts/atom.schema.json',
  ],
  s3_json: [
    'config/normalized-provider-cost-v1.json',
    'knowledge-packets/kp-002-delegation-economics/evidence/benchmark-readiness-v1/policy-joint-registry.json',
    'config/contract-registry.json',
    'config/driver-runtime-policy.json',
    'config/runtime-policy.json',
    'config/repository-policy.json',
    'config/large-artifact-policy-v1.json',
    'config/cost-policy.json',
    'config/complete-cost-policy-014.json',
    'config/paper-lift-tensor-environment-lock-v1.json',
    'config/artifact-transfer-environment-lock-v1.json',
    'config/benchmark-readiness-environment-lock-v1.json',
    'config/swe-bench-census-environment-lock-v1.json',
    'config/swe-bench-calibration-environment-lock-v1.json',
  ],
  s3_markdown: [
    'config/paired-driver-role.md',
    'config/adaptive-driver-role.md',
  ],
});

function unique(values) {
  return [...new Set(values)];
}

function sameArray(actual, expected) {
  return Array.isArray(actual)
    && actual.length === expected.length
    && actual.every((value, index) => value === expected[index]);
}

function duplicateValues(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  return values.filter(value => seen.has(value) || !seen.add(value));
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function allRelationTypes(vocabulary) {
  return unique([
    ...(vocabulary.relation_types?.inherited || []),
    ...(vocabulary.relation_types?.added_by_charter || []),
  ]);
}

export function allHashFields(vocabulary) {
  return unique([
    ...(vocabulary.hash_fields?.canonical || []),
    ...Object.values(vocabulary.hash_fields?.aliases || {}).flat(),
  ]);
}

function requireUniqueArray(vocabulary, key, errors) {
  const value = vocabulary[key];
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${key} must be a non-empty array`);
    return;
  }
  for (const duplicate of duplicateValues(value)) errors.push(`${key} duplicates ${duplicate}`);
}

export function validateVocabulary(vocabulary) {
  const errors = [];
  for (const key of [
    'joint_ids',
    'decision_gates',
    'event_kinds',
    'event_gate_types',
    'atom_types',
    'effort_levels',
    'profile_names',
    'complete_cost_components',
    'telemetry_record_names',
    'authority_stages',
    'question_statuses',
  ]) requireUniqueArray(vocabulary, key, errors);

  for (const key of ['inherited', 'added_by_charter', 'reaffirmed_existing']) {
    const values = vocabulary.relation_types?.[key];
    if (!Array.isArray(values)) errors.push(`relation_types.${key} must be an array`);
    for (const duplicate of duplicateValues(values)) errors.push(`relation_types.${key} duplicates ${duplicate}`);
  }
  if (!sameArray(vocabulary.relation_types?.added_by_charter, ['measured_under', 'binds_evidence'])) {
    errors.push('only measured_under and binds_evidence may be net-new relation types');
  }
  if (!vocabulary.relation_types?.inherited?.includes('supersedes')) {
    errors.push('supersedes must remain inherited from v1');
  }
  if (!sameArray(vocabulary.relation_types?.reaffirmed_existing, ['supersedes'])) {
    errors.push('supersedes must be the explicitly reaffirmed existing relation');
  }

  const canonicalHashFields = vocabulary.hash_fields?.canonical;
  if (!Array.isArray(canonicalHashFields) || canonicalHashFields.length === 0) {
    errors.push('hash_fields.canonical must be a non-empty array');
  }
  for (const duplicate of duplicateValues(canonicalHashFields)) {
    errors.push(`hash_fields.canonical duplicates ${duplicate}`);
  }
  for (const [canonical, aliases] of Object.entries(vocabulary.hash_fields?.aliases || {})) {
    if (!canonicalHashFields?.includes(canonical)) errors.push(`hash alias target is not canonical: ${canonical}`);
    if (!Array.isArray(aliases) || aliases.length === 0) errors.push(`hash aliases missing for ${canonical}`);
    for (const duplicate of duplicateValues(aliases)) errors.push(`hash aliases for ${canonical} duplicate ${duplicate}`);
  }
  const rawHashFields = [
    ...(vocabulary.hash_fields?.canonical || []),
    ...Object.values(vocabulary.hash_fields?.aliases || {}).flat(),
  ];
  for (const duplicate of duplicateValues(rawHashFields)) {
    errors.push(`hash field appears in multiple vocabulary positions: ${duplicate}`);
  }
  const recordedAliases = Object.values(vocabulary.hash_fields?.aliases || {}).flat();
  const aliasEvidence = vocabulary.source_bindings?.hash_alias_evidence;
  if (!Array.isArray(aliasEvidence)) errors.push('source_bindings.hash_alias_evidence must be an array');
  else if (!sameArray(aliasEvidence.map(item => item.alias), recordedAliases)) {
    errors.push('hash alias evidence differs from the aliases map');
  }

  if (vocabulary.profile_names?.length !== 6) errors.push('exactly six profile names are required');
  if (vocabulary.complete_cost_components?.length !== 10) errors.push('exactly ten complete-cost components are required');
  if (vocabulary.telemetry_record_names?.length !== 9) errors.push('exactly nine telemetry record names are required');
  if (!sameArray(vocabulary.question_statuses, ['open', 'answered', 'killed'])) {
    errors.push('question statuses must be open, answered, killed in order');
  }
  return unique(errors);
}

function vocabularySets(vocabulary) {
  return {
    joints: new Set(vocabulary.joint_ids),
    decisionGates: new Set(vocabulary.decision_gates),
    eventKinds: new Set(vocabulary.event_kinds),
    eventGates: new Set(vocabulary.event_gate_types),
    atomTypes: new Set(vocabulary.atom_types),
    relations: new Set(allRelationTypes(vocabulary)),
    efforts: new Set(vocabulary.effort_levels),
    profiles: new Set(vocabulary.profile_names),
    costs: new Set(vocabulary.complete_cost_components),
    telemetry: new Set(vocabulary.telemetry_record_names),
    hashes: new Set(allHashFields(vocabulary)),
  };
}

function enumFieldFromPath(location) {
  const parts = location.split('.');
  for (let index = parts.length - 2; index >= 0; index -= 1) {
    if (parts[index] === 'properties') return parts[index + 1];
  }
  return null;
}

function validateNamedValue(field, value, location, sets, errors) {
  if (typeof value !== 'string') return;
  let admitted = null;
  let label = field;
  if (field === 'joint_id' || field === 'changed_joint' || field === 'joint_ids' || field === 'priority') {
    admitted = sets.joints;
    label = 'joint';
  }
  else if (field === 'decision_gate') admitted = sets.decisionGates;
  else if (field === 'event_kind') admitted = sets.eventKinds;
  else if (field === 'gate_type') admitted = sets.eventGates;
  else if (field === 'record_type' || field === 'telemetry_record_name') admitted = sets.telemetry;
  else if (field === 'profile_name' || field === 'worker_profile') admitted = sets.profiles;
  else if (field === 'effort' || field === 'configured_effort' || field === 'actual_effort' || field === 'thinkingLevel') admitted = sets.efforts;
  else if (field === 'relation_type') admitted = sets.relations;
  else if (field === 'complete_cost_component') admitted = sets.costs;
  else if (field === 'type' && location.includes('.enum[')) {
    admitted = location.includes('.relations.') ? sets.relations : sets.atomTypes;
    label = location.includes('.relations.') ? 'relation type' : 'atom type';
  }
  if (admitted && !admitted.has(value)) errors.push(`${location}: unknown ${label} ${value}`);
}

export function lintJsonDocument(document, vocabulary, label = 'document') {
  const errors = [];
  const sets = vocabularySets(vocabulary);

  function visit(value, location, parentKey = null) {
    if (Array.isArray(value)) {
      const enumField = parentKey === 'enum' ? enumFieldFromPath(location) : null;
      value.forEach((item, index) => {
        if (enumField) validateNamedValue(enumField, item, `${location}[${index}]`, sets, errors);
        else if (parentKey) validateNamedValue(parentKey, item, `${location}[${index}]`, sets, errors);
        visit(item, `${location}[${index}]`, null);
      });
      return;
    }
    if (!value || typeof value !== 'object') return;
    const atomObject = typeof value.atom_id === 'string' && typeof value.kp_id === 'string';
    const relationObject = typeof value.target === 'string' && typeof value.type === 'string';
    for (const [key, child] of Object.entries(value)) {
      const childLocation = `${location}.${key}`;
      if (/(?:hash|sha256)$/.test(key) && !sets.hashes.has(key)) {
        errors.push(`${childLocation}: unknown hash field ${key}`);
      }
      if (key === 'type' && typeof child === 'string' && atomObject) {
        if (!sets.atomTypes.has(child)) errors.push(`${childLocation}: unknown atom type ${child}`);
      } else if (key === 'type' && typeof child === 'string' && relationObject) {
        if (!sets.relations.has(child)) errors.push(`${childLocation}: unknown relation type ${child}`);
      } else if (Array.isArray(child)) {
        visit(child, childLocation, key);
      } else {
        validateNamedValue(key, child, childLocation, sets, errors);
        visit(child, childLocation, key);
      }
    }
  }

  visit(document, label);
  return unique(errors);
}

export function lintMarkdown(markdown, vocabulary, label = 'document') {
  const errors = [];
  const sets = vocabularySets(vocabulary);
  for (const [lineIndex, line] of markdown.split(/\r?\n/).entries()) {
    for (const match of line.matchAll(/`([^`\r\n]+)`/g)) {
      const token = match[1];
      const location = `${label}:${lineIndex + 1}`;
      if (token.startsWith('INVALID:')) continue;
      if (/^D[0-9]/.test(token) && !sets.joints.has(token)) errors.push(`${location}: unknown joint ${token}`);
      if (/^phoenix_[a-z_]+$/.test(token) && !sets.profiles.has(token)) errors.push(`${location}: unknown profile ${token}`);
      if (/^[a-z][a-z0-9_]*(?:_record|_trace)$/.test(token) && !sets.telemetry.has(token)) {
        errors.push(`${location}: unknown telemetry record ${token}`);
      }
      if (/^[a-z][a-z0-9_]*(?:hash|sha256)$/.test(token) && !sets.hashes.has(token)) {
        errors.push(`${location}: unknown hash field ${token}`);
      }
    }
  }
  return unique(errors);
}

export function parseQuestionRows(markdown) {
  return markdown.split(/\r?\n/)
    .filter(line => /^\| Q[0-9]+ \|/.test(line))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
}

export function validateQuestions(markdown, vocabulary) {
  const errors = [];
  const rows = parseQuestionRows(markdown);
  const expectedIds = Array.from({ length: 9 }, (_, index) => `Q${index}`);
  const ids = rows.map(row => row[0]);
  if (!sameArray(ids, expectedIds)) errors.push(`question IDs must be exactly ${expectedIds.join(', ')}`);
  for (const row of rows) {
    if (row.length !== 6) {
      errors.push(`${row[0] || 'unknown question'} must have six table fields`);
      continue;
    }
    const [id, question, changedJoint, authorityGate, status, evidenceRef] = row;
    if (!question) errors.push(`${id} has no estimand`);
    if (!changedJoint) errors.push(`${id} has no changed joint`);
    if (!authorityGate) errors.push(`${id} has no authority gate`);
    if (!vocabulary.question_statuses.includes(status)) errors.push(`${id} has invalid status ${status}`);
    if (!evidenceRef) errors.push(`${id} has no evidence reference`);
  }
  errors.push(...lintMarkdown(markdown, vocabulary, 'QUESTIONS.md'));
  return unique(errors);
}

export function validateConstitution(markdown, vocabulary = null) {
  const errors = [];
  const normalized = markdown.replace(/\s+/g, ' ');
  const sectionAnchors = [
    'A favorable ratio cannot make an unacceptable result admissible.',
    'Sol owns problem representation, decomposition, routing, fan-out, contradiction resolution, trajectory judgment, integration, acceptance, escalation, and final claims.',
    'Local completion is insufficient unless the overall goal advanced.',
    'Atoms describe current belief state, not metaphysical truth.',
    'A worker cannot authorize another worker',
    'A proposer is never its final verifier.',
    'Cache savings never excuse an unnecessary request.',
    'It does not mutate model weights, this constitution, evaluators, protected tests, or ontology.',
    'Read-only is not equivalent to private.',
    'every amendment identifies the observed failure, cheapest disconfirmation',
  ];
  for (let section = 1; section <= 10; section += 1) {
    if (!new RegExp(`^## ${section}\\.`, 'm').test(markdown)) errors.push(`constitution missing section ${section}`);
    if (!normalized.includes(sectionAnchors[section - 1])) errors.push(`constitution missing inherited section ${section} anchor`);
  }
  const amendmentAnchors = [
    /owner signature pre-authorizes only the bounded family, cap, stopping rule, and verifier/i,
    /All archives and blobs of at least 1 MiB use SHA-256 names in `cas\/`, Git LFS storage, and Git-tracked manifests\./,
    /Every governed joint, gate, profile, effort, telemetry record, relation, cost component, hash field, and enum value/,
    /strict zero-dependency baseline and owner-gated vendoring exception/,
    /Prior volumes are immutable archive inputs bound through `archive\.json`/,
    /Evidence is always hashed\. Protocols and law freeze only at a signed lane/,
    /Every packet opens with three to five external primary sources/,
    /One packet closes one milestone\. A packet open for roughly one week or fifteen atoms splits/,
  ];
  for (let amendment = 1; amendment <= 8; amendment += 1) {
    if (!new RegExp(`^### A${amendment}\\.`, 'm').test(markdown)) errors.push(`constitution missing A${amendment}`);
    if (!amendmentAnchors[amendment - 1].test(normalized)) errors.push(`constitution missing A${amendment} boundary`);
  }
  if (!/Every experiment record must name exactly one primary question/.test(markdown)) errors.push('constitution missing question mandate');
  if (vocabulary) {
    const costVector = `The canonical complete-cost vector has exactly ten components: ${vocabulary.complete_cost_components.map(value => `\`${value}\``).join(', ')}.`;
    if (!normalized.includes(costVector)) errors.push('constitution complete-cost vector differs from vocabulary');
  }
  return errors;
}

export function validateS1Authority(state, vocabulary, constitution) {
  const errors = [];
  const gate = state.owner_gates?.s1_constitution;
  if (gate === 'pending') {
    if (state.current_slice !== 'S1' || state.slice_status !== 'candidate-awaiting-owner-ratification') {
      errors.push('pending S1 authority requires the candidate S1 state');
    }
    if (vocabulary.status !== 'candidate-pending-s1-ratification') {
      errors.push('pending S1 authority requires candidate vocabulary status');
    }
    if (!/^Status: founding candidate pending explicit owner ratification at the S1 gate\.$/m.test(constitution)
      || !/Ratification authority: owner\. Current status: pending\./.test(constitution)) {
      errors.push('pending S1 authority requires candidate constitution status');
    }
  } else if (gate === 'approved') {
    const sliceMatch = state.current_slice?.match(/^S([1-8])$/);
    const sliceNumber = sliceMatch ? Number(sliceMatch[1]) : 0;
    if (sliceNumber < 1
      || (sliceNumber === 1 && state.slice_status !== 'complete-owner-ratified')
      || state.verification?.s1?.status !== 'pass-owner-ratified') {
      errors.push('approved S1 authority requires completed ratified S1 state');
    }
    if (vocabulary.status !== 'current') errors.push('approved S1 authority requires current vocabulary status');
    if (!/^Status: founding constitution ratified by explicit owner decision at the S1 gate\.$/m.test(constitution)
      || !/Ratification authority: owner\. Current status: ratified\./.test(constitution)) {
      errors.push('approved S1 authority requires ratified constitution status');
    }
    const marker = constitution.match(/Ratified candidate:\s+SHA-256\s+`([a-f0-9]{64})`\s+at repository commit `([a-f0-9]{40})`\./);
    const ratification = state.verification?.s1?.ratification;
    if (!marker || ratification?.artifact !== 'constitution.md'
      || ratification.sha256 !== marker[1] || ratification.commit !== marker[2]) {
      errors.push('approved S1 authority requires matching candidate hash and commit evidence');
    }
    const silence = state.owner_gate_policy?.handoff_silence;
    if (silence?.unanswered_continuations_before_approval !== 2
      || silence.result !== 'approved' || silence.status !== 'active'
      || !silence.owner_decision_ref) {
      errors.push('owner handoff silence policy differs from the recorded decision');
    }
  } else {
    errors.push(`unknown S1 constitution gate status: ${gate || '<missing>'}`);
  }
  return errors;
}

function walkFiles(directory) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) files.push(...walkFiles(full));
    else files.push(full);
  }
  return files;
}

function compareArray(label, actual, expected, errors) {
  if (!sameArray(actual, expected)) errors.push(`${label} differs from source`);
}

function verifyBinding(root, binding, label, errors) {
  const file = path.resolve(root, binding.path);
  if (!existsSync(file)) {
    errors.push(`${label} source is missing: ${binding.path}`);
    return null;
  }
  const actual = sha256File(file);
  if (actual !== binding.sha256) errors.push(`${label} source hash differs: ${actual}`);
  return file;
}

export function verifySourceBindings(vocabulary, sourceRoot, questionsPreviewPath, targetQuestions) {
  const errors = [];
  const bindings = vocabulary.source_bindings;
  const files = {};
  for (const [name, binding] of Object.entries(bindings)) {
    if (name === 'question_preview' || name === 'agent_profiles' || name === 'hash_alias_evidence') continue;
    files[name] = verifyBinding(sourceRoot, binding, name, errors);
  }
  for (const profile of bindings.agent_profiles || []) {
    const file = verifyBinding(sourceRoot, profile, `profile ${profile.name}`, errors);
    if (!file) continue;
    const text = readFileSync(file, 'utf8');
    const sourceName = text.match(/^name:\s*([^\r\n]+)$/m)?.[1];
    const sourceEffort = text.match(/^thinkingLevel:\s*([^\r\n]+)$/m)?.[1];
    if (sourceName !== profile.name) errors.push(`${profile.path} profile name differs`);
    if (sourceEffort !== profile.effort) errors.push(`${profile.path} effort differs`);
  }
  for (const evidence of bindings.hash_alias_evidence || []) {
    const file = verifyBinding(sourceRoot, evidence, `hash alias ${evidence.alias}`, errors);
    if (file && !readFileSync(file, 'utf8').includes(evidence.alias)) {
      errors.push(`${evidence.path} does not contain hash alias ${evidence.alias}`);
    }
  }

  if (files.policy_joint_registry) {
    const policy = readJson(files.policy_joint_registry);
    compareArray('joint_ids', vocabulary.joint_ids, policy.joints.map(joint => joint.joint_id), errors);
    compareArray('decision_gates', vocabulary.decision_gates, unique(policy.joints.map(joint => joint.decision_gate)), errors);
    const sourceCosts = policy.joints[0]?.complete_cost_components || [];
    for (const joint of policy.joints) {
      if (!sameArray(joint.complete_cost_components, sourceCosts)) errors.push(`${joint.joint_id} cost components differ from source peers`);
    }
    compareArray('complete_cost_components', vocabulary.complete_cost_components, sourceCosts, errors);
  }
  if (files.event_schema) {
    const event = readJson(files.event_schema);
    compareArray('event_kinds', vocabulary.event_kinds, event.properties.event_kind.enum, errors);
    compareArray('event_gate_types', vocabulary.event_gate_types, event.properties.gate_type.enum, errors);
  }
  if (files.atom_schema) {
    const atom = readJson(files.atom_schema);
    compareArray('atom_types', vocabulary.atom_types, atom.properties.type.enum, errors);
    compareArray('inherited relation types', vocabulary.relation_types.inherited, atom.properties.relations.items.properties.type.enum, errors);
  }
  if (files.telemetry_envelope) {
    const telemetry = readJson(files.telemetry_envelope);
    compareArray('telemetry_record_names', vocabulary.telemetry_record_names, telemetry.properties.record_type.enum, errors);
  }
  if (files.telemetry_seal) {
    const seal = readJson(files.telemetry_seal);
    const entry = seal.entries?.find(item => item.path === 'contracts/candidate-telemetry-envelope.schema.json');
    if (entry?.sha256 !== bindings.telemetry_envelope.sha256) errors.push('kp-007 seal does not bind the telemetry envelope source hash');
  }

  compareArray('profile_names', vocabulary.profile_names, bindings.agent_profiles.map(profile => profile.name), errors);
  const design = files.question_design ? readFileSync(files.question_design, 'utf8') : '';
  for (const effort of vocabulary.effort_levels) {
    if (!new RegExp(`\\b${effort}\\b`, 'i').test(design)) errors.push(`effort ${effort} is absent from the bound design source`);
  }

  const preview = questionsPreviewPath || bindings.question_preview.path;
  if (!existsSync(preview)) errors.push(`question preview is missing: ${preview}`);
  else {
    const previewHash = sha256File(preview);
    if (previewHash !== bindings.question_preview.sha256) errors.push(`question preview hash differs: ${previewHash}`);
    const previewRows = parseQuestionRows(readFileSync(preview, 'utf8'));
    const targetRows = parseQuestionRows(targetQuestions);
    if (previewRows.length !== targetRows.length) errors.push('question preview and target row counts differ');
    for (let index = 0; index < Math.min(previewRows.length, targetRows.length); index += 1) {
      if (previewRows[index][0] !== targetRows[index][0]) errors.push(`question ID differs at row ${index + 1}`);
      if (previewRows[index][1] !== targetRows[index][1]) errors.push(`${targetRows[index][0]} estimand differs from architect preview`);
    }
  }
  return unique(errors);
}

export function verifyDownstreamVocabulary(vocabulary, sourceRoot) {
  const errors = [];
  const kp002Root = path.join(sourceRoot, 'knowledge-packets', 'kp-002-delegation-economics', 'contracts');
  const kp007Root = path.join(sourceRoot, 'knowledge-packets', 'kp-007-delegation-instrumentation', 'contracts');

  function lintJsonFile(file, label) {
    if (!existsSync(file)) {
      errors.push(`downstream vocabulary source is missing: ${label}`);
      return;
    }
    try {
      errors.push(...lintJsonDocument(readJson(file), vocabulary, label));
    } catch (error) {
      errors.push(`${label}: invalid JSON: ${error.message}`);
    }
  }

  for (const name of SOURCE_VOCABULARY_PREFLIGHT.s2_kp002_schemas) {
    lintJsonFile(path.join(kp002Root, name), `S2/kp-002/${name}`);
  }
  for (const name of SOURCE_VOCABULARY_PREFLIGHT.s2_kp007_schemas) {
    lintJsonFile(path.join(kp007Root, name), `S2/kp-007/${name}`);
  }
  for (const relative of SOURCE_VOCABULARY_PREFLIGHT.s2_excluded_schemas) {
    if (!existsSync(path.join(sourceRoot, relative))) errors.push(`explicit S2 exclusion is missing: ${relative}`);
  }
  for (const relative of SOURCE_VOCABULARY_PREFLIGHT.s3_json) {
    lintJsonFile(path.join(sourceRoot, relative), `S3/${relative}`);
  }
  for (const relative of SOURCE_VOCABULARY_PREFLIGHT.s3_markdown) {
    const file = path.join(sourceRoot, relative);
    if (!existsSync(file)) errors.push(`downstream vocabulary source is missing: S3/${relative}`);
    else errors.push(...lintMarkdown(readFileSync(file, 'utf8'), vocabulary, `S3/${relative}`));
  }

  return {
    errors: unique(errors),
    counts: {
      s2_schemas: SOURCE_VOCABULARY_PREFLIGHT.s2_kp002_schemas.length
        + SOURCE_VOCABULARY_PREFLIGHT.s2_kp007_schemas.length,
      s2_exclusions: SOURCE_VOCABULARY_PREFLIGHT.s2_excluded_schemas.length,
      s3_json: SOURCE_VOCABULARY_PREFLIGHT.s3_json.length,
      s3_markdown: SOURCE_VOCABULARY_PREFLIGHT.s3_markdown.length,
    },
  };
}

function parseArguments(argv) {
  const result = { root: DEFAULT_ROOT, sourceRoot: null, questionsPreview: null };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--root') result.root = path.resolve(argv[++index]);
    else if (value === '--source-root') result.sourceRoot = path.resolve(argv[++index]);
    else if (value === '--questions-preview') result.questionsPreview = path.resolve(argv[++index]);
    else throw new Error(`unknown argument: ${value}`);
  }
  return result;
}

export function verifyVocabularyRepository(root, options = {}) {
  const errors = [];
  const vocabularyPath = path.join(root, 'vocabulary.json');
  const vocabulary = readJson(vocabularyPath);
  const state = readJson(path.join(root, 'STATE.json'));
  errors.push(...validateVocabulary(vocabulary));

  const jsonFiles = [
    'STATE.json',
    'archive.json',
    'PORT-MANIFEST.json',
    'vocabulary.json',
  ].map(file => path.join(root, file));
  const markdownFiles = [
    'AGENTS.md',
    'MAP.md',
    'constitution.md',
    'QUESTIONS.md',
  ].map(file => path.join(root, file));
  for (const directory of ['contracts', 'registry', 'docs', 'packets']) {
    for (const file of walkFiles(path.join(root, directory))) {
      if (file.endsWith('.json')) jsonFiles.push(file);
      else if (file.endsWith('.md')) markdownFiles.push(file);
    }
  }

  for (const file of unique(jsonFiles)) {
    if (!existsSync(file)) {
      errors.push(`missing lint input ${path.relative(root, file)}`);
      continue;
    }
    try {
      errors.push(...lintJsonDocument(readJson(file), vocabulary, path.relative(root, file)));
    } catch (error) {
      errors.push(`${path.relative(root, file)}: invalid JSON: ${error.message}`);
    }
  }
  for (const file of unique(markdownFiles)) {
    if (!existsSync(file)) {
      errors.push(`missing lint input ${path.relative(root, file)}`);
      continue;
    }
    errors.push(...lintMarkdown(readFileSync(file, 'utf8'), vocabulary, path.relative(root, file)));
  }

  const questions = readFileSync(path.join(root, 'QUESTIONS.md'), 'utf8');
  const constitution = readFileSync(path.join(root, 'constitution.md'), 'utf8');
  errors.push(...validateQuestions(questions, vocabulary));
  errors.push(...validateConstitution(constitution, vocabulary));
  errors.push(...validateS1Authority(state, vocabulary, constitution));

  const hostilePath = path.join(root, 'test', 'fixtures', 'vocabulary-drift.json');
  if (!existsSync(hostilePath)) errors.push('missing hostile vocabulary fixture');
  else {
    const hostileErrors = lintJsonDocument(readJson(hostilePath), vocabulary, 'hostile-fixture');
    if (!hostileErrors.some(error => error.includes('unknown joint D10_context'))) {
      errors.push('hostile vocabulary fixture did not fail on D10_context');
    }
  }

  let downstream = null;
  if (options.sourceRoot) {
    errors.push(...verifySourceBindings(vocabulary, options.sourceRoot, options.questionsPreview, questions));
    downstream = verifyDownstreamVocabulary(vocabulary, options.sourceRoot);
    errors.push(...downstream.errors);
  }

  const packageJson = readJson(path.join(root, 'package.json'));
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    if (packageJson[key] && Object.keys(packageJson[key]).length > 0) errors.push(`package.json ${key} must remain empty`);
  }
  return {
    errors: unique(errors),
    counts: {
      joints: vocabulary.joint_ids.length,
      profiles: vocabulary.profile_names.length,
      telemetry_records: vocabulary.telemetry_record_names.length,
      questions: parseQuestionRows(questions).length,
      linted_json: unique(jsonFiles).length,
      linted_markdown: unique(markdownFiles).length,
      ...(downstream ? {
        source_preflight_s2_schemas: downstream.counts.s2_schemas,
        source_preflight_s2_exclusions: downstream.counts.s2_exclusions,
        source_preflight_s3_json: downstream.counts.s3_json,
        source_preflight_s3_markdown: downstream.counts.s3_markdown,
      } : {}),
    },
  };
}

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(JSON.stringify({ status: 'fail', errors: [error.message] }));
    process.exitCode = 1;
    return;
  }
  const result = verifyVocabularyRepository(options.root, options);
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
