import { canonical, hashObject, sha256 } from './canonical.mjs';

export const SWE_CENSUS_PROTOCOL_REF = 'config/e1-swe-bench-source-data-census-056.json';
export const SWE_CENSUS_PROTOCOL_BYTES = 13147;
export const SWE_CENSUS_PROTOCOL_FILE_SHA256 = '01709dd803919b18d4ba44e37600eff9ef03bd9270cb01590100d26d97189e5b';
export const SWE_CENSUS_PROTOCOL_HASH = '41a160fe734c9abf6a5a5b89c434e8f2354676659b9a8ab295eeb88c39385e9a';
export const SWE_CENSUS_BASELINE_COMMIT = 'cdb05419ad7bfcf7ed0d9cdca7cf11d8caa51553';
export const SWE_HARNESS_COMMIT = '726c5461e2ef52d83cf1ea2107870a8bb3328d57';
export const SWE_DATASET_REVISION = 'c104f840cc67f8b6eec6f759ebc8b2693d585d4a';
export const SWE_CALIBRATION_SEED = 'phoenix-e1-056-swe-bench-verified-calibration-v1';
export const SWE_EXPECTED_ROWS = 500;

export const REQUIRED_DATASET_COLUMNS = Object.freeze([
  'repo',
  'instance_id',
  'base_commit',
  'patch',
  'test_patch',
  'problem_statement',
  'hints_text',
  'created_at',
  'version',
  'FAIL_TO_PASS',
  'PASS_TO_PASS',
  'environment_setup_commit',
]);

const CONTENT_FIELDS = Object.freeze(['problem_statement', 'hints_text', 'patch', 'test_patch']);
const TEST_FIELDS = Object.freeze(['FAIL_TO_PASS', 'PASS_TO_PASS']);
const HASH = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

function assertExactKeys(value, keys, label) {
  assertObject(value, label);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (canonical(actual) !== canonical(expected)) {
    throw new Error(`${label} fields differ: ${actual.join(',')}`);
  }
}

function assertString(value, label, nullable = false) {
  if (nullable && value === null) return;
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${label} must be nonempty text`);
}

function assertHash(value, label) {
  if (typeof value !== 'string' || !HASH.test(value)) throw new TypeError(`${label} must be SHA-256`);
}

function assertInteger(value, label, minimum = 0) {
  if (!Number.isInteger(value) || value < minimum) throw new TypeError(`${label} must be an integer >= ${minimum}`);
}

export function validateSweCensusProtocol(protocol) {
  const errors = [];
  if (sha256(canonical(protocol)) !== SWE_CENSUS_PROTOCOL_HASH
    || protocol?.experiment_id !== 'e1-056-swe-bench-source-data-census'
    || protocol?.baseline_commit !== SWE_CENSUS_BASELINE_COMMIT) {
    errors.push('E1-056 protocol identity mismatch');
  }
  if (protocol?.upstream_bindings?.harness?.peeled_commit !== SWE_HARNESS_COMMIT
    || protocol?.upstream_bindings?.dataset?.revision !== SWE_DATASET_REVISION
    || protocol?.upstream_bindings?.dataset?.expected_rows !== SWE_EXPECTED_ROWS) {
    errors.push('E1-056 upstream identity mismatch');
  }
  if (protocol?.sampling_contract?.seed_utf8 !== SWE_CALIBRATION_SEED
    || protocol?.sampling_contract?.preimage !== 'UTF8(seed_utf8) || 0x00 || UTF8(instance_id)'
    || protocol?.sampling_contract?.allowed_inputs?.length !== 2) {
    errors.push('E1-056 sampling boundary mismatch');
  }
  if (protocol?.dataset_contract?.operator_blinding?.includes('No command may print raw task') !== true
    || protocol?.source_census_contract?.donor_execution !== false) {
    errors.push('E1-056 no-execution or blinding boundary mismatch');
  }
  return [...new Set(errors)];
}

export function calibrationRank(instanceId, seed = SWE_CALIBRATION_SEED) {
  assertString(instanceId, 'instance_id');
  if (seed !== SWE_CALIBRATION_SEED) throw new Error('calibration seed drift');
  return sha256(Buffer.concat([
    Buffer.from(seed, 'utf8'),
    Buffer.from([0]),
    Buffer.from(instanceId, 'utf8'),
  ]));
}

export function parseLfsPointer(bytes) {
  const text = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes);
  const lines = text.replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (lines[0] !== 'version https://git-lfs.github.com/spec/v1') throw new Error('invalid Git LFS pointer version');
  const oid = lines.find(line => line.startsWith('oid sha256:'))?.slice('oid sha256:'.length);
  const sizeText = lines.find(line => line.startsWith('size '))?.slice('size '.length);
  if (!HASH.test(oid || '')) throw new Error('invalid Git LFS pointer oid');
  if (!/^[0-9]+$/.test(sizeText || '')) throw new Error('invalid Git LFS pointer size');
  const size = Number(sizeText);
  if (!Number.isSafeInteger(size) || size < 1) throw new Error('unsafe Git LFS pointer size');
  return { oid_sha256: oid, size };
}

export function parseGitTree(bytes) {
  const entries = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (entries.length === 0) throw new Error('empty Git tree listing');
  const result = entries.toString('utf8').split('\0').filter(Boolean).map((entry, index) => {
    const match = /^(\d{6}) (blob|tree|commit) ([a-f0-9]{40})\t(.+)$/.exec(entry);
    if (!match) throw new Error(`invalid Git tree entry ${index}`);
    return { mode: match[1], type: match[2], oid: match[3], path: match[4] };
  });
  if (new Set(result.map(row => row.path)).size !== result.length) throw new Error('duplicate Git tree paths');
  return result;
}

function validateContentMetadata(value, label) {
  assertExactKeys(value, ['bytes', 'sha256'], label);
  assertInteger(value.bytes, `${label}.bytes`);
  assertHash(value.sha256, `${label}.sha256`);
}

function validateTestMetadata(value, label) {
  assertExactKeys(value, ['bytes', 'count', 'sha256'], label);
  assertInteger(value.bytes, `${label}.bytes`);
  assertInteger(value.count, `${label}.count`);
  assertHash(value.sha256, `${label}.sha256`);
}

export function validateDatasetProjection(projection) {
  assertExactKeys(projection, ['schema_version', 'kind', 'parser', 'parquet', 'rows'], 'projection');
  if (projection.schema_version !== 1 || projection.kind !== 'swe-bench-parquet-solution-free-metadata-v1') {
    throw new Error('dataset projection identity mismatch');
  }
  assertExactKeys(projection.parser, ['pyarrow', 'python'], 'projection.parser');
  if (projection.parser.python !== '3.13.2' || projection.parser.pyarrow !== '22.0.0') {
    throw new Error('dataset parser environment mismatch');
  }
  assertExactKeys(projection.parquet, ['column_count', 'columns', 'row_count', 'row_group_count'], 'projection.parquet');
  assertInteger(projection.parquet.column_count, 'projection.parquet.column_count', 1);
  assertInteger(projection.parquet.row_count, 'projection.parquet.row_count', 1);
  assertInteger(projection.parquet.row_group_count, 'projection.parquet.row_group_count', 1);
  if (projection.parquet.row_count !== SWE_EXPECTED_ROWS || projection.rows.length !== SWE_EXPECTED_ROWS) {
    throw new Error(`dataset row count must equal ${SWE_EXPECTED_ROWS}`);
  }
  if (!Array.isArray(projection.parquet.columns)) throw new TypeError('projection.parquet.columns must be an array');
  const columns = projection.parquet.columns.map((column, index) => {
    assertExactKeys(column, ['name', 'nullable', 'type'], `projection.parquet.columns[${index}]`);
    assertString(column.name, `projection.parquet.columns[${index}].name`);
    assertString(column.type, `projection.parquet.columns[${index}].type`);
    if (typeof column.nullable !== 'boolean') throw new TypeError('column nullable must be boolean');
    return column.name;
  });
  for (const required of REQUIRED_DATASET_COLUMNS) {
    if (!columns.includes(required)) throw new Error(`required dataset column absent: ${required}`);
  }
  if (projection.parquet.column_count !== columns.length || new Set(columns).size !== columns.length) {
    throw new Error('dataset column identity mismatch');
  }

  const ids = new Set();
  for (const [index, row] of projection.rows.entries()) {
    assertExactKeys(row, ['content', 'identity', 'tests'], `projection.rows[${index}]`);
    assertExactKeys(row.identity, [
      'base_commit', 'created_at', 'environment_setup_commit', 'instance_id', 'repo', 'version',
    ], `projection.rows[${index}].identity`);
    for (const required of ['base_commit', 'instance_id', 'repo']) {
      assertString(row.identity[required], `projection.rows[${index}].identity.${required}`);
    }
    if (!COMMIT.test(row.identity.base_commit)) throw new Error(`row ${index} base_commit is not a Git commit`);
    for (const optional of ['created_at', 'environment_setup_commit', 'version']) {
      assertString(row.identity[optional], `projection.rows[${index}].identity.${optional}`, true);
    }
    if (ids.has(row.identity.instance_id)) throw new Error(`duplicate instance_id at row ${index}`);
    ids.add(row.identity.instance_id);
    assertExactKeys(row.content, CONTENT_FIELDS, `projection.rows[${index}].content`);
    for (const field of CONTENT_FIELDS) validateContentMetadata(row.content[field], `row ${index} ${field}`);
    assertExactKeys(row.tests, TEST_FIELDS, `projection.rows[${index}].tests`);
    for (const field of TEST_FIELDS) validateTestMetadata(row.tests[field], `row ${index} ${field}`);
  }
  return projection;
}

export function buildDatasetTaskIndex(projection) {
  validateDatasetProjection(projection);
  const tasks = projection.rows.map(row => ({
    ...structuredClone(row.identity),
    content: structuredClone(row.content),
    tests: structuredClone(row.tests),
    selection_rank: calibrationRank(row.identity.instance_id),
  })).sort((left, right) => left.instance_id.localeCompare(right.instance_id));
  const selection = [...tasks].sort((left, right) => left.selection_rank.localeCompare(right.selection_rank)
    || left.instance_id.localeCompare(right.instance_id))[0];
  return {
    index: sealRecord({
      schema_version: 1,
      kind: 'swe-bench-verified-task-index-v1',
      dataset_revision: SWE_DATASET_REVISION,
      split: 'test',
      task_count: tasks.length,
      raw_task_content_retained: false,
      tasks,
      index_hash: '',
    }, 'index_hash'),
    selection: sealRecord({
      schema_version: 1,
      kind: 'swe-bench-calibration-selection-v1',
      purpose: 'plumbing_only',
      dataset_revision: SWE_DATASET_REVISION,
      frame_task_count: tasks.length,
      seed: SWE_CALIBRATION_SEED,
      preimage: 'UTF8(seed) || 0x00 || UTF8(instance_id)',
      selected_instance_id: selection.instance_id,
      selected_rank: selection.selection_rank,
      selected_repo: selection.repo,
      selected_base_commit: selection.base_commit,
      selection_inputs: ['seed', 'instance_id'],
      excluded_inputs: [
        'task_content', 'tests', 'category', 'model_output', 'reward', 'runtime', 'cost', 'expected_success',
      ],
      selection_hash: '',
    }, 'selection_hash'),
  };
}

const MECHANIC_TOKENS = Object.freeze({
  image_naming: ['instance_image', 'sweb.eval', '_1776_'],
  prediction_patch: ['model_patch', 'predictions'],
  repository_reset: ['base_commit', 'reset'],
  protected_verifier: ['test_patch', 'eval_script'],
  reward_grading: ['FAIL_TO_PASS', 'PASS_TO_PASS', 'resolved'],
  execution_controls: ['max_workers', 'timeout', 'cache_level'],
  cleanup: ['clean', 'remove'],
  architecture: ['x86_64', 'arm64'],
  resource_guidance: ['memory', 'disk'],
});

export function scanHarnessMechanics(sourceFiles) {
  if (!Array.isArray(sourceFiles) || sourceFiles.length === 0) throw new TypeError('sourceFiles must be nonempty');
  const normalized = sourceFiles.map((file, index) => {
    assertExactKeys(file, ['bytes', 'path', 'sha256', 'text'], `sourceFiles[${index}]`);
    assertString(file.path, `sourceFiles[${index}].path`);
    assertHash(file.sha256, `sourceFiles[${index}].sha256`);
    assertInteger(file.bytes, `sourceFiles[${index}].bytes`);
    if (typeof file.text !== 'string' || sha256(Buffer.from(file.text)) !== file.sha256
      || Buffer.byteLength(file.text) !== file.bytes) {
      throw new Error(`source file byte binding mismatch: ${file.path}`);
    }
    return file;
  });

  const mechanics = {};
  for (const [id, tokens] of Object.entries(MECHANIC_TOKENS)) {
    const tokenEvidence = tokens.map(token => {
      const refs = [];
      for (const file of normalized) {
        const lines = file.text.split(/\r?\n/);
        for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
          if (!lines[lineNumber].toLowerCase().includes(token.toLowerCase())) continue;
          refs.push({
            path: file.path,
            line: lineNumber + 1,
            line_sha256: sha256(Buffer.from(lines[lineNumber], 'utf8')),
          });
          if (refs.length >= 12) break;
        }
        if (refs.length >= 12) break;
      }
      return { token, refs };
    });
    mechanics[id] = {
      status: tokenEvidence.every(row => row.refs.length > 0) ? 'located' : 'unknown',
      token_evidence: tokenEvidence,
    };
  }
  return mechanics;
}

export function deriveOfficialImageTag(instanceId, sourceFiles, architecture = 'x86_64') {
  assertString(instanceId, 'image instance_id');
  if (!['x86_64', 'arm64'].includes(architecture)) throw new Error('unsupported image architecture');
  const text = sourceFiles.map(file => file.text).join('\n');
  const hasFormula = text.includes('sweb.eval') && text.includes('instance_id.lower()') && text.includes('_1776_');
  const namespaceMatch = /(?:DOCKERHUB_NAMESPACE|NAMESPACE)\s*=\s*["']([^"']+)["']/.exec(text);
  if (!hasFormula || !namespaceMatch) return null;
  const normalized = instanceId.toLowerCase().replaceAll('__', '_1776_');
  return `${namespaceMatch[1]}/sweb.eval.${architecture}.${normalized}:latest`;
}

export function datasetCardLicense(readme) {
  if (typeof readme !== 'string') throw new TypeError('dataset README must be text');
  const frontMatter = /^---\s*\n([\s\S]*?)\n---/.exec(readme.replace(/\r\n/g, '\n'))?.[1] || '';
  const license = /^license:\s*([^\s#]+)\s*$/m.exec(frontMatter)?.[1] || null;
  return license;
}

export function sealRecord(value, hashField) {
  const result = structuredClone(value);
  result[hashField] = '';
  result[hashField] = hashObject(result, [hashField]);
  return result;
}

export function buildSweCensusManifest({ repositoryCommit, sources, artifacts, summary }) {
  if (!COMMIT.test(repositoryCommit)) throw new Error('manifest repository commit invalid');
  for (const [label, rows] of [['sources', sources], ['artifacts', artifacts]]) {
    if (!Array.isArray(rows) || rows.length === 0) throw new TypeError(`manifest ${label} must be nonempty`);
    for (const [index, row] of rows.entries()) {
      assertExactKeys(row, ['bytes', 'ref', 'sha256'], `manifest.${label}[${index}]`);
      assertString(row.ref, `manifest.${label}[${index}].ref`);
      assertInteger(row.bytes, `manifest.${label}[${index}].bytes`, 1);
      assertHash(row.sha256, `manifest.${label}[${index}].sha256`);
    }
    if (new Set(rows.map(row => row.ref)).size !== rows.length) throw new Error(`manifest ${label} duplicate refs`);
  }
  assertObject(summary, 'manifest summary');
  return sealRecord({
    schema_version: 1,
    kind: 'swe-bench-source-data-census-manifest-v1',
    protocol_ref: SWE_CENSUS_PROTOCOL_REF,
    protocol_canonical_sha256: SWE_CENSUS_PROTOCOL_HASH,
    repository_commit: repositoryCommit,
    sources: [...sources].sort((a, b) => a.ref.localeCompare(b.ref)),
    artifacts: [...artifacts].sort((a, b) => a.ref.localeCompare(b.ref)),
    summary,
    model_requests: 0,
    provider_requests: 0,
    docker_registry_requests: 0,
    image_pulls: 0,
    docker_runs: 0,
    benchmark_runs: 0,
    dependencies_admitted: 0,
    live_execution_authorized: false,
    manifest_hash: '',
  }, 'manifest_hash');
}
