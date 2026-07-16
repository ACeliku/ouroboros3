import { canonical } from './canonical.mjs';

export const SCHEMA_KEYWORD_GROUPS = Object.freeze({
  annotations: Object.freeze(['$comment', '$id', '$schema', 'title']),
  definitions: Object.freeze(['$defs', 'definitions']),
  applicators: Object.freeze([
    '$ref', 'additionalProperties', 'allOf', 'contains', 'else', 'if',
    'items', 'not', 'oneOf', 'prefixItems', 'properties', 'then',
  ]),
  assertions: Object.freeze([
    'const', 'enum', 'format', 'maxItems', 'maxLength', 'maximum',
    'minContains', 'minItems', 'minLength', 'minimum', 'pattern', 'required',
    'type', 'uniqueItems',
  ]),
});

export const SUPPORTED_SCHEMA_KEYWORDS = Object.freeze(
  Object.values(SCHEMA_KEYWORD_GROUPS).flat().sort(),
);

export const SUPPORTED_SCHEMA_FORMATS = Object.freeze(['date-time']);

function typeMatches(type, value) {
  if (type === 'null') return value === null;
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === type;
}

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`unsupported schema ref: ${ref}`);
  return ref.slice(2).split('/').reduce((value, part) => value?.[part.replace(/~1/g, '/').replace(/~0/g, '~')], root);
}

export function validateSchema(schema, value) {
  const errors = [];
  visit(schema, value, '$', schema, errors);
  return errors;
}

function visit(schema, value, at, root, errors) {
  if (!schema || typeof schema !== 'object') { errors.push(`${at}: invalid schema node`); return; }
  if (schema.$ref) visit(resolveRef(root, schema.$ref), value, at, root, errors);
  if (schema.allOf) {
    for (const branch of schema.allOf) visit(branch, value, at, root, errors);
  }
  if (schema.if) {
    const conditionErrors = [];
    visit(schema.if, value, at, root, conditionErrors);
    const branch = conditionErrors.length === 0 ? schema.then : schema.else;
    if (branch) visit(branch, value, at, root, errors);
  }
  if (schema.not) {
    const branchErrors = [];
    visit(schema.not, value, at, root, branchErrors);
    if (branchErrors.length === 0) errors.push(`${at}: must not match excluded schema`);
  }
  if (schema.oneOf) {
    const branches = schema.oneOf.map(branch => {
      const branchErrors = [];
      visit(branch, value, at, root, branchErrors);
      return branchErrors;
    });
    if (branches.filter(branch => branch.length === 0).length !== 1) errors.push(`${at}: must match exactly one schema branch`);
  }
  if ('const' in schema && canonical(value) !== canonical(schema.const)) errors.push(`${at}: must equal ${canonical(schema.const)}`);
  if (schema.enum && !schema.enum.some(item => canonical(item) === canonical(value))) errors.push(`${at}: is not an admitted enum value`);
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(type => typeMatches(type, value))) { errors.push(`${at}: expected ${types.join('|')}`); return; }
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${at}: shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${at}: longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${at}: does not match ${schema.pattern}`);
    if (schema.format === 'date-time' && (!Number.isFinite(Date.parse(value)) || !/T/.test(value))) errors.push(`${at}: invalid date-time`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${at}: below minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${at}: above maximum ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${at}: too few items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${at}: too many items`);
    if (schema.uniqueItems && new Set(value.map(canonical)).size !== value.length) errors.push(`${at}: items must be unique`);
    if (schema.prefixItems) {
      schema.prefixItems.slice(0, value.length).forEach((itemSchema, index) => {
        visit(itemSchema, value[index], `${at}[${index}]`, root, errors);
      });
    }
    if (schema.items) {
      const firstItem = schema.prefixItems?.length || 0;
      value.slice(firstItem).forEach((item, index) => visit(schema.items, item, `${at}[${index + firstItem}]`, root, errors));
    }
    if (schema.contains) {
      const matches = value.filter((item, index) => {
        const branchErrors = [];
        visit(schema.contains, item, `${at}[${index}]`, root, branchErrors);
        return branchErrors.length === 0;
      }).length;
      const minimumMatches = schema.minContains ?? 1;
      if (matches < minimumMatches) errors.push(`${at}: fewer than ${minimumMatches} items match contains`);
    }
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required || []) if (!(key in value)) errors.push(`${at}: missing required property ${key}`);
    const properties = schema.properties || {};
    for (const [key, item] of Object.entries(value)) {
      if (properties[key]) visit(properties[key], item, `${at}.${key}`, root, errors);
      else if (schema.additionalProperties === false) errors.push(`${at}: additional property ${key}`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') visit(schema.additionalProperties, item, `${at}.${key}`, root, errors);
    }
  }
}

export function assertSchema(schema, value, label = 'value') {
  const errors = validateSchema(schema, value);
  if (errors.length) throw new Error(`${label} failed schema validation:\n${errors.join('\n')}`);
  return value;
}
