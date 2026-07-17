import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hashObject, sha256 } from '../lib/canonical.mjs';
import {
  buildWorkspaceSanitizerScript,
  classifySanitizerFsck,
  sealSanitizationReceipt,
  summarizeReachableCommits,
  summarizeTaskEvaluationReplay,
  taskEvaluationFixture,
  validateSanitizationReceipt,
} from '../lib/swe-workspace-sanitization.mjs';

const sphinxReplayCalls = [
  ...Array(2).fill({ method: 'GET', url: 'http://www.sphinx-doc.org/en/1.7/intro.html' }),
  ...Array(2).fill({ method: 'GET', url: 'https://www.google.com/' }),
  ...Array(2).fill({ method: 'GET', url: 'https://www.google.com/image.png' }),
  ...Array(2).fill({ method: 'GET', url: 'https://www.google.com/image2.png' }),
  ...Array(3).fill({ method: 'GET', url: 'https://www.w3.org/TR/2006/REC-xml-names-20060816/' }),
  ...Array(3).fill({ method: 'HEAD', url: 'https://www.google.com' }),
  ...Array(4).fill({ method: 'HEAD', url: 'https://www.google.com/' }),
  ...Array(2).fill({ method: 'HEAD', url: 'https://www.google.com/image.png' }),
  ...Array(2).fill({ method: 'HEAD', url: 'https://www.google.com/image2.png' }),
];

function replayText(calls = sphinxReplayCalls) {
  return `${calls.map(call => JSON.stringify(call)).join('\n')}\n`;
}

function validReceipt() {
  const base = '1'.repeat(40);
  const digest = `sha256:${'2'.repeat(64)}`;
  return sealSanitizationReceipt({
    schema_version: 1,
    kind: 'swe-workspace-zero-model-sanitization-receipt-v2',
    sanitizer_version: 'swe-workspace-sanitizer-v2',
    task_id: 'repo__repo-1',
    task_digest: sha256('task'),
    image: {
      tag: 'example/task:latest',
      immutable_ref: `example/task@${digest}`,
      digest,
      platform: 'linux/amd64',
      preexisting: false,
    },
    git: {
      base_commit: base,
      base_tree: '3'.repeat(40),
      original_head: '4'.repeat(40),
      sanitized_head: base,
      sanitized_tree: '3'.repeat(40),
      reachable_commit_count: 2,
      reachable_commits_sha256: sha256('commits'),
      show_ref_empty: true,
      remotes_empty: true,
      reflogs_absent: true,
      unreachable_objects_empty: true,
      post_base_head_inaccessible: true,
    },
    protected_material: {
      absent_before_verification: true,
      gold_patch_copied_only_to_gold_arm: true,
      eval_script_copied_after_candidate_seal: true,
    },
    verification: {
      base: { resolved: false, replay_agrees: true },
      gold: { resolved: true, replay_agrees: true },
    },
    resources: { container_concurrency: 1, network: 'none' },
    cleanup: { containers_removed: true, image_removed_or_preexisting: true, global_prune: false },
    model_requests: 0,
    provider_requests: 0,
    disposition: 'admitted',
    admission_failures: [],
    failure: null,
    receipt_hash: '',
  });
}

test('sanitizer script removes post-base discovery surfaces and preserves the base', () => {
  const script = buildWorkspaceSanitizerScript({ baseCommit: '1'.repeat(40), originalHead: '2'.repeat(40) }).toString();
  for (const required of [
    'git checkout --detach', 'git rev-parse --absolute-git-dir',
    'git rev-parse --path-format=absolute --git-common-dir', 'git clean -fdx',
    'git symbolic-ref -d', 'git remote remove', 'git for-each-ref',
    'rm -rf "$git_dir/refs/remotes" "$common_dir/refs/remotes"',
    'rm -rf "$git_dir/logs"',
    'ORIG_HEAD', 'git gc --prune=now', 'git repack -Ad', 'git prune-packed',
    'git fsck --no-reflogs --unreachable', 'sanitizer_fsck_nonempty',
    'sanitizer_fsck_allowed_warning', 'zeroPaddedFilemode',
    'sanitizer_failed_line=', '! git cat-file -e', '/root/gold.patch',
  ]) assert.match(script, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(script.indexOf('git symbolic-ref -d') < script.indexOf('rm -rf "$git_dir/refs/remotes"'));
  assert.ok(script.indexOf('rm -rf "$git_dir/refs/remotes"') < script.indexOf('git remote remove'));
  assert.match(script, /if grep -Ev/);
  assert.doesNotMatch(script, /set \+e/);
  assert.doesNotMatch(script, /git clean -ff|curl|wget|gold\.patch.*cp/);
});

test('fsck classification allows only the exact reachable legacy-tree warning', () => {
  const warning = 'warning in tree ' + 'a'.repeat(40)
    + ': zeroPaddedFilemode: contains zero-padded file modes';
  assert.deepEqual(classifySanitizerFsck('', 0), {
    exit_code: 0,
    allowed_warnings: [],
    unexpected: [],
    unreachable_objects_empty: true,
  });
  assert.deepEqual(classifySanitizerFsck(warning + '\n', 0), {
    exit_code: 0,
    allowed_warnings: [warning],
    unexpected: [],
    unreachable_objects_empty: true,
  });
  assert.equal(classifySanitizerFsck('unreachable blob ' + 'b'.repeat(40) + '\n', 0).unreachable_objects_empty, false);
  assert.equal(classifySanitizerFsck(warning + '\nwarning: other\n', 0).unreachable_objects_empty, false);
  assert.equal(classifySanitizerFsck('', 1).unreachable_objects_empty, false);
  assert.throws(() => classifySanitizerFsck('', null), /integer/);
});

test('Sphinx evaluation replay is task-scoped and rejects unlisted public traffic', () => {
  assert.equal(taskEvaluationFixture('django__django-16612'), null);
  const fixture = taskEvaluationFixture('sphinx-doc__sphinx-7985');
  assert.equal(fixture.module_name, 's6_http_replay');
  assert.equal(fixture.pytest_addopts, '-rA -p s6_http_replay');
  assert.equal(fixture.plugin_sha256, sha256(fixture.plugin));
  const source = fixture.plugin.toString('utf8');
  for (const required of [
    'requests.sessions.Session.request = _request',
    'S6 replay rejected unlisted public URL',
    'target.hostname not in',
    '"localhost", "127.0.0.1", "::1"',
    '/tmp/s6-http-replay-calls.jsonl',
    'https://www.w3.org/TR/2006/REC-xml-names-20060816/',
    'http://www.sphinx-doc.org/en/1.7/intro.html',
    'https://www.google.com/image2.png',
  ]) assert.match(source, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(source, /1\.4\.8|http\.server|socket\.socket|urllib\.request/);
});

test('Sphinx evaluation replay summary binds the exact request multiset', async t => {
  const text = replayText();
  const summary = summarizeTaskEvaluationReplay('sphinx-doc__sphinx-7985', text);
  assert.equal(summary.call_count, 22);
  assert.equal(summary.network, 'none');
  assert.equal(summary.calls_sha256, sha256(Buffer.from(text)));
  assert.equal(summary.replay_hash, hashObject(summary, ['replay_hash', 'calls_sha256']));
  const reordered = summarizeTaskEvaluationReplay(
    'sphinx-doc__sphinx-7985', replayText([...sphinxReplayCalls].reverse()),
  );
  assert.equal(reordered.replay_hash, summary.replay_hash);
  assert.notEqual(reordered.calls_sha256, summary.calls_sha256);

  const mutations = [
    ['missing call', sphinxReplayCalls.slice(1)],
    ['extra call', [...sphinxReplayCalls, sphinxReplayCalls[0]]],
    ['wrong method', [{ ...sphinxReplayCalls[0], method: 'POST' }, ...sphinxReplayCalls.slice(1)]],
    ['wrong URL', [{ ...sphinxReplayCalls[0], url: 'https://example.com/' }, ...sphinxReplayCalls.slice(1)]],
  ];
  for (const [name, calls] of mutations) {
    await t.test(name, () => {
      assert.throws(() => summarizeTaskEvaluationReplay('sphinx-doc__sphinx-7985', replayText(calls)));
    });
  }
  assert.throws(() => summarizeTaskEvaluationReplay('sphinx-doc__sphinx-7985', 'not-json\n'), /not JSON/);
  assert.throws(() => summarizeTaskEvaluationReplay('django__django-16612', text), /no evaluation replay/);
});

test('sanitization receipts fail closed on every load-bearing boundary', async t => {
  assert.deepEqual(validateSanitizationReceipt(validReceipt()), []);
  const mutations = [
    ['post-base reachable', value => { value.git.post_base_head_inaccessible = false; }],
    ['tree drift', value => { value.git.sanitized_tree = '5'.repeat(40); }],
    ['protected early', value => { value.protected_material.absent_before_verification = false; }],
    ['base resolves', value => { value.verification.base.resolved = true; }],
    ['gold fails', value => { value.verification.gold.resolved = false; }],
    ['parallel', value => { value.resources.container_concurrency = 2; }],
    ['network', value => { value.resources.network = 'bridge'; }],
    ['model request', value => { value.model_requests = 1; }],
    ['cleanup', value => { value.cleanup.containers_removed = false; }],
    ['image cleanup', value => { value.cleanup.image_removed_or_preexisting = false; }],
  ];
  for (const [name, mutate] of mutations) {
    await t.test(name, () => {
      const changed = structuredClone(validReceipt());
      mutate(changed);
      changed.receipt_hash = sha256('forged');
      assert.notDeepEqual(validateSanitizationReceipt(changed), []);
    });
  }
});

test('reachable commit summary is deterministic and rejects malformed history', () => {
  const commits = `${'1'.repeat(40)}\n${'2'.repeat(40)}\n`;
  assert.deepEqual(summarizeReachableCommits(commits), {
    count: 2,
    sha256: sha256(Buffer.from(commits)),
  });
  assert.throws(() => summarizeReachableCommits('not-a-commit\n'), /invalid/);
});

test('runner preserves evaluator marker and test-output stream order for grading', () => {
  const runner = readFileSync(new URL('../scripts/run-swe-workspace-sanitization.mjs', import.meta.url), 'utf8');
  assert.match(runner, /'--env', 'PIP_NO_BUILD_ISOLATION=0', '--env', 'PIP_NO_INDEX=1'/);
  assert.match(runner, /PYTEST_ADDOPTS=/);
  assert.match(runner, /collectTaskEvaluationReplay/);
  assert.match(runner, /base\/gold evaluation replay profiles disagree/);
  assert.match(runner, /candidate-seal\.json'[\s\S]+installTaskEvaluationFixture[\s\S]+protected', 'eval\.sh'/);
  assert.match(runner, /'\/bin\/bash', '-lc', '\/bin\/bash \/eval\.sh 2>&1'/);
  assert.doesNotMatch(runner, /'\/bin\/bash', '\/eval\.sh'/);
});

test('runner installs only hash-bound offline build tools without a container network route', () => {
  const runner = readFileSync(new URL('../scripts/run-swe-workspace-sanitization.mjs', import.meta.url), 'utf8');
  const manifest = JSON.parse(readFileSync(new URL(
    '../packets/kp-007-phase-c-sanitizer-repair/evidence/offline-build-tools-v1/manifest.json', import.meta.url,
  )));
  assert.equal(manifest.bundle_hash, hashObject(manifest, ['bundle_hash']));
  assert.deepEqual(manifest.applicable_task_ids, ['astropy__astropy-14539']);
  for (const tool of manifest.tools) {
    const bytes = readFileSync(new URL(`../${tool.cas_ref}`, import.meta.url));
    assert.equal(bytes.length, tool.bytes);
    assert.equal(sha256(bytes), tool.sha256);
  }
  assert.match(runner, /python -m pip install --disable-pip-version-check --no-index --no-deps/);
  assert.match(runner, /offline build-tool bytes differ/);
  assert.doesNotMatch(runner, /pip download|files\.pythonhosted\.org/);
});
