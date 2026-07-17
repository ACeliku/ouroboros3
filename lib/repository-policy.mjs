import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POLICY_PATH = fileURLToPath(new URL('../registry/repository-policy.json', import.meta.url));
const policy = JSON.parse(readFileSync(POLICY_PATH, 'utf8'));

function uniqueStrings(values) {
  return Array.isArray(values)
    && values.every(value => typeof value === 'string' && value.length > 0)
    && new Set(values).size === values.length;
}

if (policy.schema_version !== 2 || policy.policy_id !== 'ouroboros3-repository-surface-v2'
  || policy.default !== 'deny' || !uniqueStrings(policy.root_files)
  || !uniqueStrings(policy.allowed_roots) || !uniqueStrings(policy.forbidden_surfaces)
  || policy.symlinks !== 'forbidden' || policy.text_eol !== 'lf'
  || policy.windows_launcher_eol !== 'lf') {
  throw new Error('canonical repository policy is invalid');
}

const ROOT_FILES = new Set(policy.root_files);
const ROOTS = Object.freeze([...policy.allowed_roots]);

function escapeRegex(value) {
  return value.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
}

function forbiddenPattern(value) {
  const directory = value.endsWith('/');
  const bare = directory ? value.slice(0, -1) : value;
  const body = escapeRegex(bare).replaceAll('*', '[^/]*');
  return new RegExp(`(?:^|/)${body}${directory ? '(?:/|$)' : '(?:$|/)'}`, 'i');
}

const FORBIDDEN = policy.forbidden_surfaces.map(forbiddenPattern);

export function isAllowedTrackedPath(value) {
  const normalized = String(value).replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || normalized.includes('/../')
    || normalized.startsWith('../') || normalized.includes('//')
    || FORBIDDEN.some(pattern => pattern.test(normalized))) return false;
  return ROOT_FILES.has(normalized) || ROOTS.some(root => normalized.startsWith(root));
}

export function scanSecretText(text) {
  const findings = [];
  const patterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    /\b(?:OPENAI|ANTHROPIC|AZURE_OPENAI|GEMINI|GITHUB|AWS)_?[A-Z_]*(?:KEY|TOKEN|SECRET|PASSWORD)\s*[:=]\s*["']?([^\s"']{8,})/gi,
    /\bsk-[A-Za-z0-9_-]{16,}\b/g,
    /\bghp_[A-Za-z0-9]{20,}\b/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const found = match[1] || match[0];
      if (/<(?:redacted|placeholder)>/i.test(found) || /example|dummy|test-value/i.test(found)) continue;
      findings.push({ index: match.index, pattern: pattern.source });
    }
  }
  return findings;
}

export function verifyEol(file, bytes) {
  if (bytes.includes(0)) return [];
  const text = bytes.toString('utf8');
  const errors = [];
  const crlf = /\r\n/.test(text);
  const bareCr = /\r(?!\n)/.test(text);
  if (bareCr) errors.push(`${file}: bare CR is forbidden`);
  if (crlf) errors.push(`${file}: CRLF is forbidden; tracked text uses LF`);
  return errors;
}

export const DEFAULT_REPOSITORY_POLICY = Object.freeze({
  ...policy,
  root_files: Object.freeze([...policy.root_files]),
  allowed_roots: ROOTS,
  forbidden_surfaces: Object.freeze([...policy.forbidden_surfaces]),
});
