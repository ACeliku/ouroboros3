import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from './canonical.mjs';
import { BoundedTree } from './context-authority.mjs';
import { validateSchema } from './json-schema.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputSchema = JSON.parse(await readFile(
  path.join(root, 'contracts', 'repo-scout-output.schema.json'),
  'utf8',
));

function excerptLines(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

export function excerptText(text, lineStart, lineEnd) {
  if (!Number.isInteger(lineStart) || !Number.isInteger(lineEnd) || lineStart < 1 || lineEnd < lineStart) {
    throw new Error(`invalid excerpt range ${lineStart}-${lineEnd}`);
  }
  const lines = excerptLines(text);
  if (lineEnd > lines.length) throw new Error(`excerpt range ${lineStart}-${lineEnd} exceeds file length ${lines.length}`);
  return lines.slice(lineStart - 1, lineEnd).join('\n');
}

export async function createRepoExcerpt(snapshotRoot, relativePath, lineStart, lineEnd) {
  const tree = new BoundedTree(snapshotRoot, { maxBytes: 1024 * 1024 });
  const text = await tree.read(relativePath);
  return {
    kind: 'repo_excerpt_v1',
    path: relativePath.replace(/\\/g, '/'),
    line_start: lineStart,
    line_end: lineEnd,
    excerpt_sha256: sha256(excerptText(text, lineStart, lineEnd)),
  };
}

export async function verifyRepoScoutOutput({ output, snapshotRoot }) {
  const errors = validateSchema(outputSchema, output);
  const findingIds = new Set();
  let verified_handles = 0;
  if (errors.length === 0) {
    for (const finding of output.findings) {
      if (findingIds.has(finding.finding_id)) errors.push(`duplicate finding_id ${finding.finding_id}`);
      findingIds.add(finding.finding_id);
      for (const evidence of finding.evidence) {
        try {
          const expected = await createRepoExcerpt(snapshotRoot, evidence.path, evidence.line_start, evidence.line_end);
          if (expected.excerpt_sha256 !== evidence.excerpt_sha256) {
            errors.push(`${finding.finding_id}: excerpt hash mismatch for ${evidence.path}:${evidence.line_start}-${evidence.line_end}`);
          } else {
            verified_handles += 1;
          }
        } catch (error) {
          errors.push(`${finding.finding_id}: ${error.message}`);
        }
      }
    }
  }
  return { pass: errors.length === 0, errors: [...new Set(errors)], verified_handles };
}
