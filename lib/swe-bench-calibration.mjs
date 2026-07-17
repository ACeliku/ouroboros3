import { canonical, hashObject, sha256 } from './canonical.mjs';

export const SWE_PROBE_PROTOCOL_REF = 'config/e1-swe-bench-calibration-probe-057.json';
export const SWE_PROBE_PROTOCOL_BYTES = 14239;
export const SWE_PROBE_PROTOCOL_FILE_SHA256 = 'e0102f46257f2ac37dc565f8137174e788424f190880dc997f9d60269493ac0f';
export const SWE_PROBE_PROTOCOL_HASH = '055135f359c579824bb244617f7eba73644a7bce616d6ccf473b52282b15585a';
export const SWE_PROBE_BASELINE_COMMIT = 'cd9f9392b69cfd5c5a7ed055247e4921263b2a12';
export const SWE_PROBE_SUCCESSOR_REF = 'config/e1-swe-bench-calibration-probe-057a.json';
export const SWE_PROBE_SUCCESSOR_BYTES = 4043;
export const SWE_PROBE_SUCCESSOR_FILE_SHA256 = '58e635ae0162d49f64c3c716dbbda55b2b70bb875b70d517f399c46586e0ce3f';
export const SWE_PROBE_SUCCESSOR_HASH = '7f833e26e11664d59e9e2c046b5c2909b3cbfc1cfd8075f2a683eacd24ffd805';
export const SWE_PROBE_IMPLEMENTATION_VERSION = 'swe-bench-thin-adapter-v1';
export const SWE_PROBE_INSTANCE_ID = 'django__django-14631';
export const SWE_PROBE_IMAGE_TAG = 'swebench/sweb.eval.x86_64.django_1776_django-14631:latest';
export const SWE_PROBE_ARMS = Object.freeze(['base', 'reference', 'oracle_replay']);
export const EMPTY_SHA256 = sha256(Buffer.alloc(0));

const HASH = /^[a-f0-9]{64}$/;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const NON_TEST_EXTENSIONS = Object.freeze([
  '.json', '.png', 'csv', '.txt', '.md', '.jpg', '.jpeg', '.pkl', '.yml', '.yaml', '.toml',
]);
const START_TEST_OUTPUT = '>>>>> Start Test Output';
const END_TEST_OUTPUT = '>>>>> End Test Output';

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object`);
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

export function validateSweProbeProtocol(protocol, bytes = null) {
  const errors = [];
  if (bytes !== null && (Buffer.byteLength(bytes) !== SWE_PROBE_PROTOCOL_BYTES || sha256(bytes) !== SWE_PROBE_PROTOCOL_FILE_SHA256)) {
    errors.push('E1-057 protocol raw identity mismatch');
  }
  if (sha256(canonical(protocol)) !== SWE_PROBE_PROTOCOL_HASH
    || protocol?.experiment_id !== 'e1-057-swe-bench-zero-model-calibration'
    || protocol?.baseline_commit !== SWE_PROBE_BASELINE_COMMIT) errors.push('E1-057 protocol canonical identity mismatch');
  if (protocol?.owner_authority?.scope_limit !== 'One selected task, zero models, three serial plumbing arms, and no benchmark score claim.'
    || !String(protocol?.owner_authority?.license_risk_ratification || '').includes('neither redistribution nor publication')) {
    errors.push('owner or license-risk boundary mismatch');
  }
  if (protocol?.frozen_e1_056?.manifest_hash !== '8e9aa30bc7cefcd1f6ad1875eaab0161695dc9fd8855cdd2f0caa43e0dc2419b'
    || protocol?.frozen_e1_056?.selected_instance_id !== SWE_PROBE_INSTANCE_ID
    || protocol?.source_semantics?.image_tag !== SWE_PROBE_IMAGE_TAG) errors.push('frozen E1-056 binding mismatch');
  if (canonical(protocol?.adapter_contract?.arm_order) !== canonical(SWE_PROBE_ARMS)
    || protocol?.resource_contract?.max_workers !== 1
    || protocol?.resource_contract?.parallel_containers !== 1
    || protocol?.resource_contract?.model_requests !== 0
    || protocol?.resource_contract?.provider_requests !== 0) errors.push('arm or resource boundary mismatch');
  if (protocol?.adapter_contract?.candidate_phase?.base !== 'Create and seal the empty candidate hash, but copy and apply no patch.'
    || protocol?.network_contract?.container !== 'Every arm runs with --network none.') errors.push('base or network boundary mismatch');
  return [...new Set(errors)];
}

export function validateSweProbeSuccessor(successor, bytes = null) {
  const errors = [];
  if (bytes !== null && (Buffer.byteLength(bytes) !== SWE_PROBE_SUCCESSOR_BYTES
    || sha256(bytes) !== SWE_PROBE_SUCCESSOR_FILE_SHA256)) errors.push('E1-057a protocol raw identity mismatch');
  if (sha256(canonical(successor)) !== SWE_PROBE_SUCCESSOR_HASH
    || successor?.experiment_id !== 'e1-057a-swe-bench-image-baseline-correction'
    || successor?.baseline_commit !== '429660ea372fbc6dcc9df41d1989b64a6ed95b58') errors.push('E1-057a protocol canonical identity mismatch');
  if (successor?.successor_of?.protocol_canonical_sha256 !== SWE_PROBE_PROTOCOL_HASH
    || successor?.owner_authority?.scope_expansion !== false
    || successor?.prediction_deviation?.level !== 2
    || successor?.prediction_deviation?.docker_requests_before_detection !== 0) errors.push('E1-057a authority or deviation mismatch');
  const freshness = successor?.replacement_freshness_contract;
  if (freshness?.dataset_base_commit !== '84400d2e9db7c51fee4e9bb04c028f665b8e7624'
    || freshness?.base_commit_must_be_ancestor_of_image_head !== true
    || freshness?.image_head_must_be_identical_across_arms !== true
    || freshness?.initial_worktree_diff_against_image_head_must_be_empty !== true
    || freshness?.initial_untracked_files_must_be_empty !== true) errors.push('E1-057a freshness contract mismatch');
  return [...new Set(errors)];
}

export function deriveSweProbeImageTag(instanceId, namespace = 'swebench', architecture = 'x86_64') {
  if (instanceId !== SWE_PROBE_INSTANCE_ID) throw new Error('E1-057 instance drift');
  if (namespace !== 'swebench' || architecture !== 'x86_64') throw new Error('E1-057 image route drift');
  const key = `sweb.eval.${architecture}.${instanceId.toLowerCase()}:latest`;
  return `${namespace}/${key}`.replaceAll('__', '_1776_');
}

export function candidatePlan(arm) {
  if (!SWE_PROBE_ARMS.includes(arm)) throw new Error(`unsupported E1-057 arm: ${arm}`);
  const appliesPatch = arm !== 'base';
  return Object.freeze({
    arm,
    candidate_sha256: appliesPatch ? null : EMPTY_SHA256,
    candidate_file_expected: appliesPatch,
    copy_candidate_patch: appliesPatch,
    apply_candidate_patch: appliesPatch,
    marker_patch_allowed: false,
  });
}

export function validateCandidateSeal(seal, arm) {
  const plan = candidatePlan(arm);
  assertExactKeys(seal, [
    'arm', 'candidate_sha256', 'candidate_bytes', 'candidate_file_present',
    'copy_patch', 'apply_patch',
  ], 'candidate seal');
  assertHash(seal.candidate_sha256, 'candidate_sha256');
  if (seal.arm !== arm
    || seal.candidate_file_present !== plan.candidate_file_expected
    || seal.copy_patch !== plan.copy_candidate_patch
    || seal.apply_patch !== plan.apply_candidate_patch) {
    throw new Error(`candidate seal plan drift: ${arm}`);
  }
  if (arm === 'base') {
    if (seal.candidate_sha256 !== EMPTY_SHA256 || seal.candidate_bytes !== 0) {
      throw new Error('base candidate seal is not empty');
    }
  } else if (seal.candidate_sha256 !== '69262a38ecda46e4919c388a92bb29beb563dab2625381708d355a98466834ec'
    || seal.candidate_bytes !== 5201) {
    throw new Error(`${arm} candidate seal identity drift`);
  }
  return true;
}

export function verifyRetainedSweCensus({ protocol, manifest, artifactBytes }) {
  const errors = [];
  if (manifest?.manifest_hash !== protocol?.frozen_e1_056?.manifest_hash
    || manifest?.manifest_hash !== hashObject(manifest, ['manifest_hash'])) errors.push('E1-056 manifest hash mismatch');
  if (manifest?.summary?.selected_instance_id !== SWE_PROBE_INSTANCE_ID
    || manifest?.summary?.dataset_revision !== protocol?.frozen_e1_056?.dataset_revision
    || manifest?.summary?.harness_commit !== protocol?.frozen_e1_056?.harness_commit) errors.push('E1-056 manifest summary drift');
  const rows = Array.isArray(manifest?.artifacts) ? manifest.artifacts : [];
  if (rows.length !== 9) errors.push('E1-056 artifact count drift');
  for (const row of rows) {
    const bytes = artifactBytes.get(row.ref);
    if (!Buffer.isBuffer(bytes) || bytes.length !== row.bytes || sha256(bytes) !== row.sha256) errors.push(`E1-056 artifact drift: ${row.ref}`);
  }
  const selectionRef = protocol?.frozen_e1_056?.selection_ref;
  const selectionBytes = artifactBytes.get(selectionRef);
  if (!selectionBytes) errors.push('E1-056 selection bytes absent');
  else {
    const selection = JSON.parse(selectionBytes.toString('utf8'));
    if (selection.selection_hash !== protocol.frozen_e1_056.selection_hash
      || selection.selection_hash !== hashObject(selection, ['selection_hash'])
      || selection.selected_instance_id !== SWE_PROBE_INSTANCE_ID
      || selection.selected_rank !== protocol.frozen_e1_056.selected_rank) errors.push('E1-056 selection drift');
  }
  const resourceRef = 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/resource-census.json';
  const resourceBytes = artifactBytes.get(resourceRef);
  if (!resourceBytes) errors.push('E1-056 resource census bytes absent');
  else {
    const resource = JSON.parse(resourceBytes.toString('utf8'));
    if (resource.resource_census_hash !== hashObject(resource, ['resource_census_hash'])) errors.push('E1-056 retained resource census drift');
  }
  return [...new Set(errors)];
}

export function parseDockerManifestVerbose(value) {
  const rows = Array.isArray(value) ? value : [value];
  const candidates = rows.map((row, index) => {
    const descriptor = row?.Descriptor || row?.descriptor || row;
    const digest = descriptor?.digest || descriptor?.Digest;
    const platform = descriptor?.platform || descriptor?.Platform || {};
    return {
      index,
      digest,
      os: String(platform.os || platform.OS || '').toLowerCase(),
      architecture: String(platform.architecture || platform.Architecture || '').toLowerCase(),
      variant: platform.variant || platform.Variant || null,
      media_type: descriptor?.mediaType || descriptor?.MediaType || null,
      size: descriptor?.size ?? descriptor?.Size ?? null,
    };
  });
  const selected = candidates.filter(row => row.os === 'linux' && row.architecture === 'amd64');
  if (selected.length !== 1) throw new Error(`expected one linux/amd64 descriptor, found ${selected.length}`);
  if (!DIGEST.test(selected[0].digest || '')) throw new Error('registry descriptor digest invalid');
  if (!Number.isInteger(selected[0].size) || selected[0].size < 1) throw new Error('registry descriptor size invalid');
  return selected[0];
}

export function verifyPulledImageInspect(value, expectedDigest) {
  if (!DIGEST.test(expectedDigest || '')) throw new Error('expected image digest invalid');
  const row = Array.isArray(value) ? value[0] : value;
  assertObject(row, 'image inspect');
  const errors = [];
  if (String(row.Os || '').toLowerCase() !== 'linux' || String(row.Architecture || '').toLowerCase() !== 'amd64') errors.push('pulled image platform drift');
  if (!Array.isArray(row.RepoDigests) || !row.RepoDigests.some(ref => String(ref).endsWith(`@${expectedDigest}`))) errors.push('pulled image digest drift');
  if (!DIGEST.test(row.Id || '')) errors.push('pulled image ID invalid');
  return errors;
}

export function dockerCreateArgs({ arm, containerName, immutableImage, experimentId = 'e1-057' }) {
  candidatePlan(arm);
  if (!/^e1-[0-9]{3}$/.test(experimentId || '')) throw new Error('experiment container label invalid');
  if (!new RegExp(`^${experimentId}-[a-z0-9._-]+$`).test(containerName || '')) throw new Error('container name invalid');
  if (!String(immutableImage || '').endsWith('@' + String(immutableImage).split('@').at(-1))
    || !DIGEST.test(String(immutableImage).split('@').at(-1) || '')) throw new Error('immutable image reference required');
  return [
    'create', '--name', containerName,
    '--label', `org.mythipi.experiment=${experimentId}`,
    '--label', `org.mythipi.arm=${arm}`,
    '--platform', 'linux/amd64',
    '--network', 'none',
    '--security-opt', 'no-new-privileges',
    '--cpus', '4',
    '--memory', '8589934592',
    '--pids-limit', '4096',
    '--workdir', '/testbed',
    '--user', 'root',
    '--entrypoint', '/bin/sh',
    immutableImage,
    '-c', "trap 'exit 0' TERM INT; while :; do sleep 1; done",
  ];
}

export function deriveTestFiles(testPatch) {
  if (typeof testPatch !== 'string' || testPatch.length === 0) throw new Error('test patch must be nonempty');
  const files = [...testPatch.matchAll(/^--- a\/(.+)$/gm)].map(match => match[1].trim()).filter(Boolean);
  if (files.length === 0 || new Set(files).size !== files.length) throw new Error('test patch source files invalid');
  if (files.some(file => /[\s'"`$;&|<>]/.test(file) || file.includes('..'))) throw new Error('unsafe test file path');
  return files;
}

export function deriveDjangoDirectives(testPatch) {
  if (typeof testPatch !== 'string' || testPatch.length === 0) throw new Error('test patch must be nonempty');
  const paths = [...testPatch.matchAll(/^diff --git a\/.* b\/(.*)$/gm)].map(match => match[1].trim());
  const directives = paths
    .filter(file => !NON_TEST_EXTENSIONS.some(extension => file.endsWith(extension)))
    .map(file => (file.endsWith('.py') ? file.slice(0, -3) : file))
    .map(file => (file.startsWith('tests/') ? file.slice('tests/'.length) : file))
    .map(file => file.replaceAll('/', '.'));
  if (directives.length === 0 || new Set(directives).size !== directives.length) throw new Error('Django directives invalid');
  if (directives.some(value => !/^[A-Za-z0-9_.-]+$/.test(value))) throw new Error('unsafe Django directive');
  return directives;
}

export function buildDjangoEvalScript({ testPatch, baseCommit, testFiles, directives }) {
  if (sha256(Buffer.from(testPatch, 'utf8')) !== 'e772038448f76dd6e393700751d8b84d4e607e6fd6ed1efcf6e030f3b401e20b') throw new Error('test patch hash drift');
  if (baseCommit !== '84400d2e9db7c51fee4e9bb04c028f665b8e7624') throw new Error('base commit drift');
  if (canonical(testFiles) !== canonical(deriveTestFiles(testPatch))
    || canonical(directives) !== canonical(deriveDjangoDirectives(testPatch))) throw new Error('test script derivation drift');
  const delimiter = 'EOF_114329324912';
  if (testPatch.includes(delimiter)) throw new Error('test patch collides with heredoc delimiter');
  const reset = `git checkout ${baseCommit} ${testFiles.join(' ')}`;
  const command = `./tests/runtests.py --verbosity 2 --settings=test_sqlite --parallel 1 ${directives.join(' ')}`;
  return [
    '#!/bin/bash',
    'set -uxo pipefail',
    'source /opt/miniconda3/bin/activate',
    'conda activate testbed',
    'cd /testbed',
    'git config --global --add safe.directory /testbed',
    'git status',
    'git show',
    `git -c core.fileMode=false diff ${baseCommit}`,
    'source /opt/miniconda3/bin/activate',
    'conda activate testbed',
    'python -m pip install -e .',
    reset,
    `git apply -v - <<'${delimiter}'`,
    testPatch,
    delimiter,
    `: '${START_TEST_OUTPUT}'`,
    command,
    `: '${END_TEST_OUTPUT}'`,
    reset,
    '',
  ].join('\n');
}

export function extractMarkedTestOutput(content) {
  if (typeof content !== 'string') throw new TypeError('test output must be text');
  const start = content.indexOf(START_TEST_OUTPUT);
  const end = content.indexOf(END_TEST_OUTPUT, start + START_TEST_OUTPUT.length);
  if (start < 0 || end < 0 || end <= start) throw new Error('test output markers absent or reversed');
  return content.slice(start + START_TEST_OUTPUT.length, end);
}

export function parseDjangoLog(content) {
  if (typeof content !== 'string') throw new TypeError('Django log must be text');
  const statuses = new Map();
  let previous = null;
  for (let line of content.split('\n')) {
    line = line.trim();
    if (line.includes('--version is equivalent to version')) statuses.set('--version is equivalent to version', 'PASSED');
    if (line.includes(' ... ')) previous = line.split(' ... ')[0];
    const passSuffix = [' ... ok', ' ... OK', ' ...  OK'].find(suffix => line.endsWith(suffix));
    if (passSuffix) statuses.set(line.slice(0, -passSuffix.length), 'PASSED');
    if (line.includes(' ... skipped')) statuses.set(line.split(' ... skipped')[0], 'SKIPPED');
    if (line.endsWith(' ... FAIL')) statuses.set(line.slice(0, -' ... FAIL'.length), 'FAILED');
    if (line.startsWith('FAIL:') && line.split(/\s+/)[1]) statuses.set(line.split(/\s+/)[1], 'FAILED');
    if (line.endsWith(' ... ERROR')) statuses.set(line.slice(0, -' ... ERROR'.length), 'ERROR');
    if (line.startsWith('ERROR:') && line.split(/\s+/)[1]) statuses.set(line.split(/\s+/)[1], 'ERROR');
    if (line.startsWith('ok') && previous !== null) statuses.set(previous, 'PASSED');
  }
  const patterns = [
    /^(.*?)\s\.\.\.\sTesting against Django installed in [\s\S]*? silenced\)\.\nok$/gm,
    /^(.*?)\s\.\.\.\sInternal Server Error: \/(.*)\/\nok$/gm,
    /^(.*?)\s\.\.\.\sSystem check identified no issues \(0 silenced\)\nok$/gm,
  ];
  for (const pattern of patterns) for (const match of content.matchAll(pattern)) statuses.set(match[1], 'PASSED');
  return statuses;
}

export function gradeDjangoOutput(rawOutput, grading) {
  assertExactKeys(grading, ['FAIL_TO_PASS', 'PASS_TO_PASS'], 'grading');
  for (const key of ['FAIL_TO_PASS', 'PASS_TO_PASS']) {
    if (!Array.isArray(grading[key]) || grading[key].some(value => typeof value !== 'string' || value.length === 0)) throw new Error(`${key} invalid`);
    if (new Set(grading[key]).size !== grading[key].length) throw new Error(`${key} duplicates`);
  }
  const marked = extractMarkedTestOutput(rawOutput);
  const statusMap = parseDjangoLog(marked);
  const classify = names => names.reduce((result, name) => {
    const status = statusMap.get(name);
    if (status === 'PASSED' || status === 'XFAIL') result.success += 1;
    else result.failure += 1;
    return result;
  }, { success: 0, failure: 0 });
  const failToPass = classify(grading.FAIL_TO_PASS);
  const passToPass = classify(grading.PASS_TO_PASS);
  return {
    resolved: failToPass.failure === 0 && passToPass.failure === 0,
    fail_to_pass: { ...failToPass, total: grading.FAIL_TO_PASS.length },
    pass_to_pass: { ...passToPass, total: grading.PASS_TO_PASS.length },
    parsed_status_count: statusMap.size,
    protected_names_retained: false,
  };
}

export function sealSweProbeRecord(value, hashField) {
  const result = structuredClone(value);
  result[hashField] = '';
  result[hashField] = hashObject(result, [hashField]);
  return result;
}

export function validateSealedRecord(value, hashField) {
  assertObject(value, 'sealed record');
  assertHash(value[hashField], hashField);
  return value[hashField] === hashObject(value, [hashField]);
}
