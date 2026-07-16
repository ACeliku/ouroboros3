import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical } from '../lib/canonical.mjs';
import {
  SUPPORTED_SCHEMA_FORMATS,
  SUPPORTED_SCHEMA_KEYWORDS,
} from '../lib/json-schema.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema';
const KEYWORDS = new Set(SUPPORTED_SCHEMA_KEYWORDS);
const TYPES = new Set(['array', 'boolean', 'integer', 'null', 'number', 'object', 'string']);
const SCHEMA_MAPS = new Set(['$defs', 'definitions', 'properties']);
const SCHEMA_ARRAYS = new Set(['allOf', 'oneOf', 'prefixItems']);
const SCHEMA_VALUES = new Set(['contains', 'else', 'if', 'items', 'not', 'then']);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function unique(values) {
  return new Set(values).size === values.length;
}

function resolvePointer(root, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#/')) throw new Error('only local JSON Pointer refs are supported');
  let value = root;
  for (const encoded of ref.slice(2).split('/')) {
    const key = encoded.replaceAll('~1', '/').replaceAll('~0', '~');
    if (!isObject(value) || !Object.hasOwn(value, key)) throw new Error('local JSON Pointer does not resolve');
    value = value[key];
  }
  return value;
}

function inspectNode(schema, root, at, errors, activeKeywords, localRefs) {
  if (!isObject(schema)) {
    errors.push(`${at}: boolean and non-object schema nodes are outside the supported subset`);
    return;
  }

  for (const [keyword, value] of Object.entries(schema)) {
    if (!KEYWORDS.has(keyword)) {
      errors.push(`${at}.${keyword}: unsupported schema keyword`);
      continue;
    }
    activeKeywords.add(keyword);

    if (SCHEMA_MAPS.has(keyword)) {
      if (!isObject(value)) errors.push(`${at}.${keyword}: expected a schema map`);
      else for (const [name, child] of Object.entries(value)) inspectNode(child, root, `${at}.${keyword}.${name}`, errors, activeKeywords, localRefs);
    } else if (SCHEMA_ARRAYS.has(keyword)) {
      if (!Array.isArray(value) || value.length === 0) errors.push(`${at}.${keyword}: expected a non-empty schema array`);
      else value.forEach((child, index) => inspectNode(child, root, `${at}.${keyword}[${index}]`, errors, activeKeywords, localRefs));
    } else if (SCHEMA_VALUES.has(keyword)) {
      inspectNode(value, root, `${at}.${keyword}`, errors, activeKeywords, localRefs);
    } else if (keyword === 'additionalProperties') {
      if (typeof value !== 'boolean') inspectNode(value, root, `${at}.${keyword}`, errors, activeKeywords, localRefs);
    } else if (keyword === '$ref') {
      try {
        const target = resolvePointer(root, value);
        if (!isObject(target)) errors.push(`${at}.$ref: resolved target is outside the supported subset`);
        localRefs.add(value);
      } catch (error) {
        errors.push(`${at}.$ref: ${error.message}`);
      }
    } else if (keyword === '$schema') {
      if (value !== DRAFT_2020_12) errors.push(`${at}.$schema: expected ${DRAFT_2020_12}`);
    } else if (keyword === '$id' || keyword === 'title' || keyword === '$comment') {
      if (typeof value !== 'string' || value.length === 0) errors.push(`${at}.${keyword}: expected a non-empty string`);
    } else if (keyword === 'enum') {
      if (!Array.isArray(value) || value.length === 0) errors.push(`${at}.enum: expected a non-empty array`);
      else if (!unique(value.map(canonical))) errors.push(`${at}.enum: values must be unique`);
    } else if (keyword === 'type') {
      const values = Array.isArray(value) ? value : [value];
      if (values.length === 0 || !unique(values) || values.some(item => !TYPES.has(item))) {
        errors.push(`${at}.type: expected unique supported JSON types`);
      }
    } else if (keyword === 'format') {
      if (!SUPPORTED_SCHEMA_FORMATS.includes(value)) errors.push(`${at}.format: unsupported format ${value}`);
    } else if (keyword === 'pattern') {
      if (typeof value !== 'string') errors.push(`${at}.pattern: expected a string`);
      else {
        try { new RegExp(value); } catch { errors.push(`${at}.pattern: invalid regular expression`); }
      }
    } else if (keyword === 'required') {
      if (!Array.isArray(value) || !unique(value) || value.some(item => typeof item !== 'string')) {
        errors.push(`${at}.required: expected unique string property names`);
      }
    } else if (keyword === 'uniqueItems') {
      if (typeof value !== 'boolean') errors.push(`${at}.uniqueItems: expected a boolean`);
    } else if (['minLength', 'maxLength', 'minItems', 'maxItems', 'minContains'].includes(keyword)) {
      if (!Number.isInteger(value) || value < 0) errors.push(`${at}.${keyword}: expected a non-negative integer`);
    } else if (keyword === 'minimum' || keyword === 'maximum') {
      if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`${at}.${keyword}: expected a finite number`);
    }
  }

  if (schema.then !== undefined && schema.if === undefined) errors.push(`${at}.then: requires if`);
  if (schema.else !== undefined && schema.if === undefined) errors.push(`${at}.else: requires if`);
  if (schema.minContains !== undefined && schema.contains === undefined) errors.push(`${at}.minContains: requires contains`);
  if (schema.minLength !== undefined && schema.maxLength !== undefined && schema.minLength > schema.maxLength) {
    errors.push(`${at}: minLength exceeds maxLength`);
  }
  if (schema.minItems !== undefined && schema.maxItems !== undefined && schema.minItems > schema.maxItems) {
    errors.push(`${at}: minItems exceeds maxItems`);
  }
  if (schema.minimum !== undefined && schema.maximum !== undefined && schema.minimum > schema.maximum) {
    errors.push(`${at}: minimum exceeds maximum`);
  }
}

export function inspectSchemaSubset(schema, label = 'schema') {
  const errors = [];
  const activeKeywords = new Set();
  const localRefs = new Set();
  inspectNode(schema, schema, label, errors, activeKeywords, localRefs);
  if (isObject(schema) && schema.$schema !== DRAFT_2020_12) errors.push(`${label}: root draft binding differs`);
  if (isObject(schema) && (typeof schema.$id !== 'string' || schema.$id.length === 0)) errors.push(`${label}: root $id is required`);
  return {
    errors: [...new Set(errors)],
    active_keywords: [...activeKeywords].sort(),
    local_refs: [...localRefs].sort(),
  };
}

export function verifySchemaSubsetRepository(root = DEFAULT_ROOT) {
  const contracts = path.join(root, 'contracts');
  if (!existsSync(contracts)) return { errors: ['contracts directory is missing'], counts: {} };
  const files = readdirSync(contracts).filter(name => name.endsWith('.schema.json')).sort();
  const errors = [];
  const activeKeywords = new Set();
  const ids = new Map();
  let localRefCount = 0;

  for (const file of files) {
    let schema;
    try { schema = JSON.parse(readFileSync(path.join(contracts, file), 'utf8')); }
    catch (error) { errors.push(`${file}: invalid JSON: ${error.message}`); continue; }
    const result = inspectSchemaSubset(schema, file);
    errors.push(...result.errors);
    result.active_keywords.forEach(keyword => activeKeywords.add(keyword));
    localRefCount += result.local_refs.length;
    if (ids.has(schema.$id)) errors.push(`${file}: duplicate $id also used by ${ids.get(schema.$id)}`);
    else ids.set(schema.$id, file);
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      schemas: files.length,
      active_keywords: activeKeywords.size,
      supported_keywords: SUPPORTED_SCHEMA_KEYWORDS.length,
      local_refs: localRefCount,
      external_refs: 0,
    },
  };
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = verifySchemaSubsetRepository(root);
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
