import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '../lib/canonical.mjs';
import {
  buildWorkspaceSanitizerScript,
  sealSanitizationReceipt,
  summarizeReachableCommits,
  validateSanitizationReceipt,
} from '../lib/swe-workspace-sanitization.mjs';

function validReceipt() {
  const base = '1'.repeat(40);
  const digest = `sha256:${'2'.repeat(64)}`;
  return sealSanitizationReceipt({
    schema_version: 1,
    kind: 'swe-workspace-zero-model-sanitization-receipt-v1',
    sanitizer_version: 'swe-workspace-sanitizer-v1',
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
    'rm -rf "$git_dir/logs"',
    'ORIG_HEAD', 'git gc --prune=now', 'git repack -Ad', 'git prune-packed',
    'git fsck --no-reflogs --unreachable', 'sanitizer_fsck_nonempty',
    'sanitizer_failed_line=', '! git cat-file -e', '/root/gold.patch',
  ]) assert.match(script, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(script, /git clean -ff|curl|wget|gold\.patch.*cp/);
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
