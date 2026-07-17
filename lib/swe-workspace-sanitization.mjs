import { canonical, hashObject, sha256 } from './canonical.mjs';

export const SWE_SANITIZER_VERSION = 'swe-workspace-sanitizer-v2';
export const SWE_SANITIZER_IMAGE_LABEL = 'org.phoenix.phase=s6-swe-sanitization';

const HASH = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const ALLOWED_FSCK_WARNING = /^warning in tree [a-f0-9]{40}: zeroPaddedFilemode: contains zero-padded file modes$/;
const SPHINX_LINKCHECK_TASK = 'sphinx-doc__sphinx-7985';
const SPHINX_REPLAY_CALL_COUNTS = [
  { method: 'GET', url: 'http://www.sphinx-doc.org/en/1.7/intro.html', count: 2 },
  { method: 'GET', url: 'https://www.google.com/', count: 2 },
  { method: 'GET', url: 'https://www.google.com/image.png', count: 2 },
  { method: 'GET', url: 'https://www.google.com/image2.png', count: 2 },
  { method: 'GET', url: 'https://www.w3.org/TR/2006/REC-xml-names-20060816/', count: 3 },
  { method: 'HEAD', url: 'https://www.google.com', count: 3 },
  { method: 'HEAD', url: 'https://www.google.com/', count: 4 },
  { method: 'HEAD', url: 'https://www.google.com/image.png', count: 2 },
  { method: 'HEAD', url: 'https://www.google.com/image2.png', count: 2 },
];

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

function assertExactKeys(value, keys, label) {
  assertObject(value, label);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (canonical(actual) !== canonical(expected)) throw new Error(`${label} fields differ: ${actual.join(',')}`);
}

function assertHash(value, label) {
  if (typeof value !== 'string' || !HASH.test(value)) throw new TypeError(`${label} must be SHA-256`);
}

function assertCommit(value, label) {
  if (typeof value !== 'string' || !COMMIT.test(value)) throw new TypeError(`${label} must be a commit hash`);
}

export function classifySanitizerFsck(text, exitCode) {
  if (!Number.isInteger(exitCode)) throw new TypeError('fsck exit code must be an integer');
  const lines = String(text).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const allowedWarnings = lines.filter(line => ALLOWED_FSCK_WARNING.test(line));
  const unexpected = lines.filter(line => !ALLOWED_FSCK_WARNING.test(line));
  return {
    exit_code: exitCode,
    allowed_warnings: allowedWarnings,
    unexpected,
    unreachable_objects_empty: exitCode === 0 && unexpected.length === 0,
  };
}

function buildSphinxLinkcheckReplayPlugin() {
  const source = String.raw`import json
import threading
from pathlib import Path
from urllib.parse import urlsplit

import requests


_ORIGINAL_REQUEST = requests.sessions.Session.request
_AUDIT_PATH = Path("/tmp/s6-http-replay-calls.jsonl")
_AUDIT_LOCK = threading.Lock()
_RESPONSES = {
    "https://www.w3.org/TR/2006/REC-xml-names-20060816/": (
        200, "OK", b'<html><body><a id="defaulting"></a></body></html>'
    ),
    "https://www.google.com/": (200, "OK", b"<html><body></body></html>"),
    "https://www.google.com": (200, "OK", b"<html><body></body></html>"),
    "http://www.sphinx-doc.org/en/1.7/intro.html": (
        200, "OK", b"<html><body></body></html>"
    ),
    "https://www.google.com/image.png": (404, "Not Found", b"not found"),
    "https://www.google.com/image2.png": (404, "Not Found", b"not found"),
}


def _response(method, url, kwargs, definition):
    status, reason, content = definition
    response = requests.Response()
    response.status_code = status
    response.reason = reason
    response.url = url
    response.headers = {"Content-Type": "text/html; charset=utf-8"}
    response.encoding = "utf-8"
    response._content = content
    response._content_consumed = True
    response.history = []
    response.request = requests.Request(
        method=method, url=url, headers=kwargs.get("headers")
    ).prepare()
    return response


def _request(session, method, url, **kwargs):
    method = method.upper()
    definition = _RESPONSES.get(url)
    if definition is None:
        target = urlsplit(url)
        if target.scheme in {"http", "https"} and target.hostname not in {
            "localhost", "127.0.0.1", "::1"
        }:
            raise RuntimeError(f"S6 replay rejected unlisted public URL: {url}")
        return _ORIGINAL_REQUEST(session, method, url, **kwargs)
    if method not in {"GET", "HEAD"}:
        raise RuntimeError(f"S6 replay rejected method {method} for {url}")
    with _AUDIT_LOCK:
        with _AUDIT_PATH.open("a", encoding="ascii") as stream:
            stream.write(json.dumps({"method": method, "url": url}, sort_keys=True))
            stream.write("\n")
    return _response(method, url, kwargs, definition)


def pytest_configure(config):
    requests.sessions.Session.request = _request


def pytest_unconfigure(config):
    requests.sessions.Session.request = _ORIGINAL_REQUEST
`;
  return Buffer.from(source);
}

export function taskEvaluationFixture(taskId) {
  if (taskId !== SPHINX_LINKCHECK_TASK) return null;
  const plugin = buildSphinxLinkcheckReplayPlugin();
  return {
    module_name: 's6_http_replay',
    pytest_addopts: '-rA -p s6_http_replay',
    audit_path: '/tmp/s6-http-replay-calls.jsonl',
    plugin,
    plugin_sha256: sha256(plugin),
  };
}

export function summarizeTaskEvaluationReplay(taskId, text) {
  if (taskId !== SPHINX_LINKCHECK_TASK) throw new Error(`task has no evaluation replay: ${taskId}`);
  const lines = String(text).split(/\r?\n/).filter(Boolean);
  const counts = new Map();
  for (const [index, line] of lines.entries()) {
    let call;
    try { call = JSON.parse(line); } catch { throw new Error(`evaluation replay line ${index + 1} is not JSON`); }
    assertExactKeys(call, ['method', 'url'], `evaluation replay line ${index + 1}`);
    if (!['GET', 'HEAD'].includes(call.method) || typeof call.url !== 'string') {
      throw new Error(`evaluation replay line ${index + 1} differs`);
    }
    const key = `${call.method}\n${call.url}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const order = (left, right) => left.method.localeCompare(right.method) || left.url.localeCompare(right.url);
  const observed = [...counts].map(([key, count]) => {
    const [method, url] = key.split('\n');
    return { method, url, count };
  }).sort(order);
  const expected = structuredClone(SPHINX_REPLAY_CALL_COUNTS).sort(order);
  if (canonical(observed) !== canonical(expected)) throw new Error('evaluation replay call profile differs');
  const fixture = taskEvaluationFixture(taskId);
  const summary = {
    schema_version: 1,
    kind: 'swe-task-evaluation-replay-v1',
    task_id: taskId,
    network: 'none',
    module_name: fixture.module_name,
    pytest_addopts: fixture.pytest_addopts,
    plugin_sha256: fixture.plugin_sha256,
    call_count: lines.length,
    call_counts: expected,
    calls_sha256: sha256(Buffer.from(String(text))),
    replay_hash: '',
  };
  summary.replay_hash = hashObject(summary, ['replay_hash', 'calls_sha256']);
  return summary;
}

export function buildWorkspaceSanitizerScript({ baseCommit, originalHead }) {
  assertCommit(baseCommit, 'sanitizer base commit');
  assertCommit(originalHead, 'sanitizer original head');
  const script = `#!/bin/bash
set -euo pipefail
trap 'status=$?; printf "sanitizer_failed_line=%s status=%s\\n" "$LINENO" "$status" >&2; exit "$status"' ERR
cd /testbed
base='${baseCommit}'
original='${originalHead}'
git cat-file -e "${baseCommit}^{commit}"
git checkout --detach "$base"
git reset --hard "$base"
git_dir="$(git rev-parse --absolute-git-dir)"
common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"
test -d "$git_dir"
test -d "$common_dir"
# A second force flag may delete the .git indirection file in linked worktrees.
git clean -fdx
git for-each-ref --format='%(refname) %(symref)' |
while read -r symbolic_ref symbolic_target; do
  if test -n "$symbolic_target"; then git symbolic-ref -d "$symbolic_ref"; fi
done
# Broken remote refs are omitted by for-each-ref and may have no remote config.
rm -rf "$git_dir/refs/remotes" "$common_dir/refs/remotes"
git remote | while read -r remote; do git remote remove "$remote"; done
git for-each-ref --format='delete %(refname)' | git update-ref --stdin
git reflog expire --expire=now --expire-unreachable=now --all
for pseudo_ref in ORIG_HEAD FETCH_HEAD MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD AUTO_MERGE BISECT_LOG; do
  rm -f "$git_dir/$pseudo_ref" "$common_dir/$pseudo_ref"
done
git gc --prune=now
git repack -Ad
git prune-packed
git prune --expire=now
rm -rf "$git_dir/logs" "$common_dir/logs"
rm -rf "$git_dir/refs/replace" "$common_dir/refs/replace"
rm -f "$git_dir/packed-refs" "$common_dir/packed-refs"
rm -f "$git_dir/objects/info/alternates" "$common_dir/objects/info/alternates"
rm -f "$git_dir/info/grafts" "$common_dir/info/grafts"
rm -f "$git_dir/shallow" "$common_dir/shallow"
test "$(git rev-parse HEAD)" = "$base"
if git show-ref > /tmp/s6-show-ref; then
  test ! -s /tmp/s6-show-ref
else
  test "$?" -eq 1
fi
rm -f /tmp/s6-show-ref
test -z "$(git remote)"
test ! -e "$git_dir/packed-refs"
test ! -e "$common_dir/packed-refs"
test ! -e "$git_dir/logs"
test ! -e "$common_dir/logs"
test ! -e "$git_dir/refs/replace"
test ! -e "$common_dir/refs/replace"
test ! -e "$git_dir/objects/info/alternates"
test ! -e "$common_dir/objects/info/alternates"
test ! -e "$git_dir/info/grafts"
test ! -e "$common_dir/info/grafts"
test ! -e "$git_dir/shallow"
test ! -e "$common_dir/shallow"
fsck_log=/tmp/s6-fsck.log
if ! git fsck --no-reflogs --unreachable --no-progress > "$fsck_log" 2>&1; then
  sed -n '1,20p' "$fsck_log" >&2
  exit 1
fi
fsck_unexpected=/tmp/s6-fsck-unexpected.log
fsck_filter_status=0
if grep -Ev '^warning in tree [a-f0-9]{40}: zeroPaddedFilemode: contains zero-padded file modes$' "$fsck_log" > "$fsck_unexpected"; then
  :
else
  fsck_filter_status=$?
fi
if test "$fsck_filter_status" -gt 1; then
  printf 'sanitizer_fsck_filter_failed status=%s\\n' "$fsck_filter_status" >&2
  exit 1
fi
if test -s "$fsck_unexpected"; then
  printf 'sanitizer_fsck_nonempty lines=%s\\n' "$(wc -l < "$fsck_unexpected")" >&2
  sed -n '1,20p' "$fsck_unexpected" >&2
  exit 1
fi
if test -s "$fsck_log"; then
  printf 'sanitizer_fsck_allowed_warning lines=%s\\n' "$(wc -l < "$fsck_log")" >&2
  sed -n '1,20p' "$fsck_log" >&2
fi
rm -f "$fsck_log" "$fsck_unexpected"
if test "$original" != "$base" && ! git merge-base --is-ancestor "$original" "$base" 2>/dev/null; then
  ! git cat-file -e "\${original}^{commit}" 2>/dev/null
fi
for protected in /root/gold.patch /gold.patch /test.patch /eval.sh /tmp/gold.patch /tmp/test.patch /tmp/patch.diff; do
  test ! -e "$protected"
done
`;
  return Buffer.from(script);
}

export function sealSanitizationReceipt(value) {
  value.receipt_hash = hashObject(value, ['receipt_hash']);
  return value;
}

export function validateSanitizationReceipt(receipt) {
  assertExactKeys(receipt, [
    'schema_version', 'kind', 'sanitizer_version', 'task_id', 'task_digest',
    'image', 'git', 'protected_material', 'verification', 'resources',
    'cleanup', 'model_requests', 'provider_requests', 'disposition',
    'admission_failures', 'failure', 'receipt_hash',
  ], 'sanitization receipt');
  const errors = [];
  if (receipt.schema_version !== 1
    || receipt.kind !== 'swe-workspace-zero-model-sanitization-receipt-v2'
    || receipt.sanitizer_version !== SWE_SANITIZER_VERSION) errors.push('receipt identity mismatch');
  if (typeof receipt.task_id !== 'string' || !receipt.task_id) errors.push('task identity absent');
  try { assertHash(receipt.task_digest, 'task digest'); } catch { errors.push('task digest invalid'); }
  try {
    assertExactKeys(receipt.image, ['tag', 'immutable_ref', 'digest', 'platform', 'preexisting'], 'image receipt');
    if (!/^sha256:[a-f0-9]{64}$/.test(receipt.image.digest)
      || receipt.image.platform !== 'linux/amd64'
      || !receipt.image.immutable_ref.endsWith(`@${receipt.image.digest}`)) errors.push('image identity mismatch');
  } catch (error) { errors.push(error.message); }
  try {
    assertExactKeys(receipt.git, [
      'base_commit', 'base_tree', 'original_head', 'sanitized_head',
      'sanitized_tree', 'reachable_commit_count', 'reachable_commits_sha256',
      'show_ref_empty', 'remotes_empty', 'reflogs_absent',
      'unreachable_objects_empty', 'post_base_head_inaccessible',
    ], 'git receipt');
    for (const key of ['base_commit', 'original_head', 'sanitized_head']) assertCommit(receipt.git[key], key);
    for (const key of ['base_tree', 'sanitized_tree']) {
      if (!/^[a-f0-9]{40}$/.test(receipt.git[key])) errors.push(`${key} invalid`);
    }
    assertHash(receipt.git.reachable_commits_sha256, 'reachable commits hash');
    if (!Number.isInteger(receipt.git.reachable_commit_count)
      || receipt.git.reachable_commit_count < 1) errors.push('reachable commit count invalid');
  } catch (error) { errors.push(error.message); }
  if (!receipt.verification?.base || !receipt.verification?.gold
    || typeof receipt.verification.base.resolved !== 'boolean'
    || typeof receipt.verification.gold.resolved !== 'boolean'
    || typeof receipt.verification.base.replay_agrees !== 'boolean'
    || typeof receipt.verification.gold.replay_agrees !== 'boolean') errors.push('verification structure mismatch');
  if (receipt.resources?.container_concurrency !== 1 || receipt.resources?.network !== 'none') errors.push('resource boundary mismatch');
  if (receipt.cleanup?.containers_removed !== true || receipt.cleanup?.global_prune !== false) errors.push('cleanup mismatch');
  if (receipt.model_requests !== 0 || receipt.provider_requests !== 0) errors.push('nonzero model/provider requests');
  const gateFailures = [];
  if (receipt.git.sanitized_head !== receipt.git.base_commit) gateFailures.push('sanitized_head_drift');
  if (receipt.git.sanitized_tree !== receipt.git.base_tree) gateFailures.push('sanitized_tree_drift');
  if (receipt.git.show_ref_empty !== true) gateFailures.push('refs_retained');
  if (receipt.git.remotes_empty !== true) gateFailures.push('remotes_retained');
  if (receipt.git.reflogs_absent !== true) gateFailures.push('reflogs_retained');
  if (receipt.git.unreachable_objects_empty !== true) gateFailures.push('unreachable_objects_retained');
  if (receipt.git.post_base_head_inaccessible !== true) gateFailures.push('post_base_head_accessible');
  if (receipt.protected_material?.absent_before_verification !== true) gateFailures.push('protected_material_exposed');
  if (receipt.protected_material?.gold_patch_copied_only_to_gold_arm !== true) gateFailures.push('gold_patch_lifecycle_drift');
  if (receipt.protected_material?.eval_script_copied_after_candidate_seal !== true) gateFailures.push('verifier_lifecycle_drift');
  if (receipt.verification?.base?.resolved !== false) gateFailures.push('base_resolved');
  if (receipt.verification?.gold?.resolved !== true) gateFailures.push('gold_unresolved');
  if (receipt.verification?.base?.replay_agrees !== true) gateFailures.push('base_replay_disagreement');
  if (receipt.verification?.gold?.replay_agrees !== true) gateFailures.push('gold_replay_disagreement');
  if (receipt.cleanup?.containers_removed !== true) gateFailures.push('container_cleanup_failed');
  if (receipt.cleanup?.image_removed_or_preexisting !== true) gateFailures.push('image_cleanup_failed');
  if (!Array.isArray(receipt.admission_failures)
    || canonical([...receipt.admission_failures].sort()) !== canonical([...gateFailures].sort())) {
    errors.push('admission failure projection mismatch');
  }
  if (receipt.disposition === 'admitted') {
    if (receipt.failure !== null || gateFailures.length) errors.push('admitted receipt contains failure');
  } else if (receipt.disposition === 'rejected') {
    if (gateFailures.length === 0 && receipt.failure === null) errors.push('rejected receipt lacks a failure');
  } else errors.push('receipt disposition invalid');
  if (receipt.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt hash mismatch');
  return [...new Set(errors)];
}

export function finalizeSweSlice({ candidateSlice, receipts, mainSize = 10 }) {
  if (!Array.isArray(receipts)) throw new TypeError('sanitization receipts must be an array');
  const receiptByTask = new Map(receipts.map(receipt => [receipt.task_id, receipt]));
  if (receiptByTask.size !== receipts.length) throw new Error('duplicate sanitization receipt');
  for (const receipt of receipts) {
    const errors = validateSanitizationReceipt(receipt);
    if (errors.length) throw new Error(`sanitization receipt rejected: ${receipt.task_id}: ${errors.join('; ')}`);
  }
  const passing = candidateSlice.selected.filter(row => receiptByTask.get(row.task_id)?.disposition === 'admitted');
  if (passing.length < mainSize) throw new Error(`only ${passing.length}/${mainSize} SWE tasks passed the uniform gate`);
  const main = passing.slice(0, mainSize).map((row, index) => ({
    ...structuredClone(row),
    ordinal: index + 1,
    disposition: 'main',
    zero_model_quality_status: 'admitted',
    sanitization_receipt_hash: receiptByTask.get(row.task_id).receipt_hash,
  }));
  const selectedMain = new Set(main.map(row => row.task_id));
  const reserves = candidateSlice.selected.filter(row => !selectedMain.has(row.task_id)).map((row, index) => ({
    ...structuredClone(row),
    ordinal: index + 1,
    disposition: 'ordered_reserve',
    zero_model_quality_status: receiptByTask.get(row.task_id)?.disposition === 'admitted'
      ? 'admitted' : receiptByTask.has(row.task_id) ? 'rejected' : 'pending_uniform_gate',
    sanitization_receipt_hash: receiptByTask.get(row.task_id)?.receipt_hash ?? null,
  }));
  const value = {
    schema_version: 1,
    kind: 'delegation-campaign-swe-admitted-slice-v2',
    benchmark_id: candidateSlice.benchmark_id,
    source_revision: candidateSlice.source_revision,
    candidate_sample_hash: candidateSlice.sample_hash,
    uniform_gate: SWE_SANITIZER_VERSION,
    main_size: main.length,
    main,
    ordered_reserves: reserves,
    rejected_task_count: receipts.filter(receipt => receipt.disposition === 'rejected').length,
    outcome_fields_read: false,
    model_requests: 0,
    slice_hash: '',
  };
  value.slice_hash = hashObject(value, ['slice_hash']);
  return value;
}

export function summarizeReachableCommits(text) {
  const commits = String(text).split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  if (commits.length < 1 || commits.some(commit => !COMMIT.test(commit))) {
    throw new Error('reachable commit list invalid');
  }
  return { count: commits.length, sha256: sha256(Buffer.from(`${commits.join('\n')}\n`)) };
}
