import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');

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
  else if (field === 'profile' || field === 'profile_name' || field === 'worker_profile') admitted = sets.profiles;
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
  for (let section = 1; section <= 10; section += 1) {
    if (!new RegExp(`^## ${section}\\.`, 'm').test(markdown)) errors.push(`constitution missing section ${section}`);
  }
  for (let amendment = 1; amendment <= 8; amendment += 1) {
    if (!new RegExp(`^### A${amendment}\\.`, 'm').test(markdown)) errors.push(`constitution missing A${amendment}`);
  }
  if (!/pending explicit owner ratification/.test(markdown)) errors.push('constitution must remain pending owner ratification');
  if (!/Every experiment record must name exactly one primary question/.test(markdown)) errors.push('constitution missing question mandate');
  if (vocabulary) {
    const normalized = markdown.replace(/\s+/g, ' ');
    const costVector = `The canonical complete-cost vector has exactly ten components: ${vocabulary.complete_cost_components.map(value => `\`${value}\``).join(', ')}.`;
    if (!normalized.includes(costVector)) errors.push('constitution complete-cost vector differs from vocabulary');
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
  errors.push(...validateQuestions(questions, vocabulary));
  errors.push(...validateConstitution(readFileSync(path.join(root, 'constitution.md'), 'utf8'), vocabulary));

  const hostilePath = path.join(root, 'test', 'fixtures', 'vocabulary-drift.json');
  if (!existsSync(hostilePath)) errors.push('missing hostile vocabulary fixture');
  else {
    const hostileErrors = lintJsonDocument(readJson(hostilePath), vocabulary, 'hostile-fixture');
    if (!hostileErrors.some(error => error.includes('unknown joint D10_context'))) {
      errors.push('hostile vocabulary fixture did not fail on D10_context');
    }
  }

  if (options.sourceRoot) {
    errors.push(...verifySourceBindings(vocabulary, options.sourceRoot, options.questionsPreview, questions));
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
