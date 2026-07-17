import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SWE_CALIBRATION_SEED,
  buildDatasetTaskIndex,
  calibrationRank,
  datasetCardLicense,
  deriveOfficialImageTag,
  parseGitTree,
  parseLfsPointer,
  scanHarnessMechanics,
  validateDatasetProjection,
} from '../lib/swe-bench-census.mjs';
import { sha256 } from '../lib/canonical.mjs';

function metadata(text = '') {
  const bytes = Buffer.from(text);
  return { bytes: bytes.length, sha256: sha256(bytes) };
}

function testMetadata(values = []) {
  const source = JSON.stringify(values);
  return { bytes: Buffer.byteLength(source), count: values.length, sha256: sha256(Buffer.from(source)) };
}

function fixtureProjection(count = 500) {
  const required = [
    'repo', 'instance_id', 'base_commit', 'patch', 'test_patch', 'problem_statement', 'hints_text',
    'created_at', 'version', 'FAIL_TO_PASS', 'PASS_TO_PASS', 'environment_setup_commit',
  ];
  return {
    schema_version: 1,
    kind: 'swe-bench-parquet-solution-free-metadata-v1',
    parser: { python: '3.13.2', pyarrow: '22.0.0' },
    parquet: {
      column_count: required.length,
      columns: required.map(name => ({ name, nullable: true, type: 'string' })),
      row_count: count,
      row_group_count: 1,
    },
    rows: Array.from({ length: count }, (_, index) => ({
      identity: {
        base_commit: String(index).padStart(40, '0'),
        created_at: null,
        environment_setup_commit: null,
        instance_id: `repo__repo-${index}`,
        repo: 'repo/repo',
        version: '1',
      },
      content: {
        problem_statement: metadata(`problem-${index}`),
        hints_text: metadata(''),
        patch: metadata(`patch-${index}`),
        test_patch: metadata(`test-patch-${index}`),
      },
      tests: {
        FAIL_TO_PASS: testMetadata([`fail-${index}`]),
        PASS_TO_PASS: testMetadata([]),
      },
    })),
  };
}

test('calibration rank is seed-bound, NUL-delimited, and deterministic', () => {
  const id = 'django__django-1234';
  assert.equal(calibrationRank(id), sha256(Buffer.concat([
    Buffer.from(SWE_CALIBRATION_SEED), Buffer.from([0]), Buffer.from(id),
  ])));
  assert.throws(() => calibrationRank(id, 'different'), /seed drift/);
});

test('dataset selection is invariant to row order and retains no raw solution text', () => {
  const projection = fixtureProjection();
  const first = buildDatasetTaskIndex(projection);
  projection.rows.reverse();
  const second = buildDatasetTaskIndex(projection);
  assert.deepEqual(second, first);
  const serialized = JSON.stringify(first);
  assert.doesNotMatch(serialized, /problem-1|patch-1|test-patch-1|fail-1/);
  assert.equal(first.index.task_count, 500);
  assert.equal(first.selection.selection_inputs.join(','), 'seed,instance_id');
});

test('dataset validation rejects a partial frame, duplicate identity, and raw content', () => {
  const partial = fixtureProjection(499);
  assert.throws(() => validateDatasetProjection(partial), /row count/);
  const duplicate = fixtureProjection();
  duplicate.rows[1].identity.instance_id = duplicate.rows[0].identity.instance_id;
  assert.throws(() => validateDatasetProjection(duplicate), /duplicate instance_id/);
  const raw = fixtureProjection();
  raw.rows[0].content.patch.value = 'forbidden';
  assert.throws(() => validateDatasetProjection(raw), /fields differ/);
});

test('Git LFS and Git tree parsers fail closed', () => {
  assert.deepEqual(parseLfsPointer(Buffer.from(
    'version https://git-lfs.github.com/spec/v1\noid sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nsize 42\n',
  )), { oid_sha256: 'a'.repeat(64), size: 42 });
  assert.throws(() => parseLfsPointer('oid sha256:abc\nsize 1\n'), /version/);
  const tree = Buffer.from(`100644 blob ${'b'.repeat(40)}\tREADME.md\0`);
  assert.deepEqual(parseGitTree(tree), [{ mode: '100644', type: 'blob', oid: 'b'.repeat(40), path: 'README.md' }]);
  assert.throws(() => parseGitTree(Buffer.from('bad\0')), /invalid Git tree/);
});

test('source scan stores line hashes and derives image tags only with source evidence', () => {
  const text = [
    'DOCKERHUB_NAMESPACE = "swebench"',
    'instance_image = f"sweb.eval.{self.arch}.{self.instance_id.lower()}:latest".replace("__", "_1776_")',
    'model_patch predictions base_commit reset test_patch eval_script',
    'FAIL_TO_PASS PASS_TO_PASS resolved max_workers timeout cache_level clean remove',
    'x86_64 arm64 memory disk',
  ].join('\n');
  const file = { path: 'swebench/harness/test_spec.py', text, bytes: Buffer.byteLength(text), sha256: sha256(Buffer.from(text)) };
  const mechanics = scanHarnessMechanics([file]);
  assert.equal(Object.values(mechanics).every(row => row.status === 'located'), true);
  assert.equal(deriveOfficialImageTag('Django__Django-1', [file]), 'swebench/sweb.eval.x86_64.django_1776_django-1:latest');
  assert.equal(deriveOfficialImageTag('Django__Django-1', [{ ...file, text: 'none', bytes: 4, sha256: sha256('none') }]), null);
});

test('dataset card license is read only from YAML front matter', () => {
  assert.equal(datasetCardLicense('---\nlicense: cc-by-4.0\n---\n# Card\n'), 'cc-by-4.0');
  assert.equal(datasetCardLicense('# license: fake'), null);
});
