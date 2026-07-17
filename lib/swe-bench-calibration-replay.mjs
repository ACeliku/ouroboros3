import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';

const ARMS = Object.freeze(['base', 'reference', 'oracle_replay']);
const EMPTY_SHA256 = sha256(Buffer.alloc(0));
const PATCH_SHA256 = '69262a38ecda46e4919c388a92bb29beb563dab2625381708d355a98466834ec';
const TEST_PATCH_SHA256 = 'e772038448f76dd6e393700751d8b84d4e607e6fd6ed1efcf6e030f3b401e20b';
const HASH = /^[a-f0-9]{64}$/;
const GIT_HASH = /^[a-f0-9]{40}$/;

function markedOutput(content) {
  const startMarker = '>>>>> Start Test Output';
  const endMarker = '>>>>> End Test Output';
  const start = content.indexOf(startMarker);
  const end = content.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end <= start) throw new Error('independent replay markers invalid');
  return content.slice(start + startMarker.length, end);
}

function independentDjangoStatuses(content) {
  const result = new Map();
  let pending = null;
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    const separated = /^(.*?) \.\.\.\s+(ok|OK|FAIL|ERROR|skipped.*)$/.exec(line);
    if (separated) {
      const status = separated[2];
      result.set(separated[1], status === 'ok' || status === 'OK' ? 'PASSED'
        : status.startsWith('skipped') ? 'SKIPPED' : status);
    }
    const summary = /^(FAIL|ERROR):\s+(\S+)/.exec(line);
    if (summary) result.set(summary[2], summary[1] === 'FAIL' ? 'FAILED' : 'ERROR');
    if (line.includes(' ... ')) pending = line.split(' ... ')[0];
    if (line.startsWith('ok') && pending) result.set(pending, 'PASSED');
    if (line.includes('--version is equivalent to version')) result.set('--version is equivalent to version', 'PASSED');
  }
  const multiline = [
    /^(.*?)\s\.\.\.\sTesting against Django installed in [\s\S]*? silenced\)\.\nok$/gm,
    /^(.*?)\s\.\.\.\sInternal Server Error: \/.*\/\nok$/gm,
    /^(.*?)\s\.\.\.\sSystem check identified no issues \(0 silenced\)\nok$/gm,
  ];
  for (const pattern of multiline) for (const match of content.matchAll(pattern)) result.set(match[1], 'PASSED');
  return result;
}

function independentGrade(content, grading) {
  if (!grading || !Array.isArray(grading.FAIL_TO_PASS) || !Array.isArray(grading.PASS_TO_PASS)) {
    throw new Error('independent grading identities invalid');
  }
  const statuses = independentDjangoStatuses(markedOutput(content));
  const summarize = names => {
    let success = 0;
    for (const name of names) if (['PASSED', 'XFAIL'].includes(statuses.get(name))) success += 1;
    return { success, failure: names.length - success, total: names.length };
  };
  const failToPass = summarize(grading.FAIL_TO_PASS);
  const passToPass = summarize(grading.PASS_TO_PASS);
  return {
    resolved: failToPass.failure === 0 && passToPass.failure === 0,
    fail_to_pass: failToPass,
    pass_to_pass: passToPass,
    parsed_status_count: statuses.size,
    protected_names_retained: false,
  };
}

export function independentlyGradeDjangoOutput(content, grading) {
  return independentGrade(content, grading);
}

async function verifyArchiveManifest(archiveRoot, manifest) {
  if (manifest?.archive_manifest_hash !== hashObject(manifest, ['archive_manifest_hash'])) {
    throw new Error('external archive manifest hash mismatch');
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) throw new Error('external archive file list absent');
  const seen = new Set();
  for (const file of manifest.files) {
    if (typeof file.ref !== 'string' || file.ref.includes('..') || path.isAbsolute(file.ref) || seen.has(file.ref)) {
      throw new Error('external archive path invalid');
    }
    seen.add(file.ref);
    const bytes = await readFile(path.join(archiveRoot, ...file.ref.split('/')));
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error(`external archive drift: ${file.ref}`);
  }
  return { file_count: manifest.files.length, file_set_hash: sha256(canonical(manifest.files)) };
}

async function actualArchiveFiles(archiveRoot) {
  const rows = [];
  async function visit(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await visit(path.join(directory, entry.name), relative);
      else if (entry.isFile()) rows.push(relative);
      else throw new Error(`external archive entry type invalid: ${relative}`);
    }
  }
  await visit(archiveRoot);
  return rows.sort();
}

export async function independentlyVerifySweProbeArchive({ archiveRoot, observation }) {
  const preCleanupManifestBytes = await readFile(path.join(archiveRoot, 'pre-cleanup-manifest.json'));
  const preCleanupManifest = JSON.parse(preCleanupManifestBytes);
  const archive = await verifyArchiveManifest(archiveRoot, preCleanupManifest);
  const expectedFiles = [
    ...preCleanupManifest.files.map(file => file.ref),
    'cleanup.json',
    'pre-cleanup-manifest.json',
  ].sort();
  const actualFiles = await actualArchiveFiles(archiveRoot);
  if (canonical(actualFiles) !== canonical(expectedFiles)) throw new Error('external archive contains omitted or extra files');
  if (sha256(preCleanupManifestBytes) !== observation.archive.pre_cleanup_manifest_sha256
    || preCleanupManifestBytes.length !== observation.archive.pre_cleanup_manifest_bytes
    || preCleanupManifest.archive_manifest_hash !== observation.archive.pre_cleanup_manifest_hash) {
    throw new Error('observation archive binding mismatch');
  }
  const cleanup = JSON.parse(await readFile(path.join(archiveRoot, 'cleanup.json')));
  if (canonical(cleanup) !== canonical(observation.cleanup)) throw new Error('post-seal cleanup binding mismatch');
  return archive;
}

async function verifyFullArmEvidence(archiveRoot, observation) {
  if (canonical(observation.arms.map(row => row.arm)) !== canonical(ARMS)) {
    throw new Error('independent arm order or count drift');
  }
  const testPatch = await readFile(path.join(archiveRoot, 'protected', 'test.patch'));
  if (sha256(testPatch) !== TEST_PATCH_SHA256) throw new Error('independent test patch identity drift');
  const completionSealBytes = await readFile(path.join(archiveRoot, 'candidate-completion-seal.json'));
  const completionSeal = JSON.parse(completionSealBytes);
  const verifierSeal = JSON.parse(await readFile(path.join(archiveRoot, 'protected', 'verifier-seal.json')));
  if (verifierSeal.test_patch_sha256 !== TEST_PATCH_SHA256
    || verifierSeal.candidate_completion_seal_sha256 !== sha256(completionSealBytes)
    || completionSeal.all_candidates_completed !== true
    || canonical(completionSeal.arms.map(row => row.arm)) !== canonical(ARMS)) {
    throw new Error('independent verifier or completion seal drift');
  }
  let sharedHead = null;
  let sharedTree = null;
  for (const arm of ARMS) {
    const candidateRoot = path.join(archiveRoot, 'candidates', arm);
    const armRoot = path.join(archiveRoot, 'arms', arm);
    const candidateSeal = JSON.parse(await readFile(path.join(candidateRoot, 'candidate-seal.json')));
    const completion = JSON.parse(await readFile(path.join(armRoot, 'candidate-completion.json')));
    const observationArm = observation.arms.find(row => row.arm === arm);
    const completionArm = completionSeal.arms.find(row => row.arm === arm);
    const expectedCandidate = arm === 'base' ? EMPTY_SHA256 : PATCH_SHA256;
    if (candidateSeal.arm !== arm || candidateSeal.candidate_sha256 !== expectedCandidate
      || candidateSeal.candidate_file_present !== (arm !== 'base')
      || candidateSeal.copy_patch !== (arm !== 'base') || candidateSeal.apply_patch !== (arm !== 'base')) {
      throw new Error(`independent candidate seal drift: ${arm}`);
    }
    let candidate = null;
    try {
      candidate = await readFile(path.join(candidateRoot, 'candidate.patch'));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if ((arm === 'base' && candidate !== null)
      || (arm !== 'base' && (candidate === null || sha256(candidate) !== PATCH_SHA256))) {
      throw new Error(`candidate patch drift: ${arm}`);
    }
    const initialDiff = await readFile(path.join(armRoot, 'initial-diff.bin'));
    const initialStatus = await readFile(path.join(armRoot, 'initial-status.bin'));
    if (initialDiff.length || initialStatus.length) throw new Error(`independent initial state drift: ${arm}`);
    const candidateDiff = await readFile(path.join(armRoot, 'candidate-diff.bin'));
    const candidateStatus = await readFile(path.join(armRoot, 'candidate-status.bin'));
    const postDiff = await readFile(path.join(armRoot, 'post-verifier-diff.bin'));
    const postStatus = await readFile(path.join(armRoot, 'post-verifier-status.bin'));
    if (!HASH.test(completion.candidate_diff_sha256 || '')
      || !HASH.test(completion.candidate_status_sha256 || '')
      || !GIT_HASH.test(completion.image_head || '')
      || !GIT_HASH.test(completion.image_tree || '')
      || completion.arm !== arm || completion.candidate_sha256 !== expectedCandidate
      || completion.candidate_diff_sha256 !== sha256(candidateDiff)
      || completion.candidate_status_sha256 !== sha256(candidateStatus)
      || sha256(postDiff) !== completion.candidate_diff_sha256
      || sha256(postStatus) !== completion.candidate_status_sha256
      || canonical(completionArm) !== canonical({
        arm,
        candidate_sha256: completion.candidate_sha256,
        candidate_diff_sha256: completion.candidate_diff_sha256,
        candidate_status_sha256: completion.candidate_status_sha256,
      })
      || observationArm.candidate_sha256 !== completion.candidate_sha256
      || observationArm.candidate_diff_sha256 !== completion.candidate_diff_sha256
      || observationArm.candidate_status_sha256 !== completion.candidate_status_sha256
      || observationArm.image_head !== completion.image_head
      || observationArm.image_tree !== completion.image_tree) {
      throw new Error(`independent candidate state disagreement: ${arm}`);
    }
    sharedHead ??= completion.image_head;
    sharedTree ??= completion.image_tree;
    if (completion.image_head !== sharedHead || completion.image_tree !== sharedTree) {
      throw new Error('independent cross-arm image baseline drift');
    }
  }
}

export async function independentlyReplaySweProbe({ archiveRoot, observation }) {
  const archive = await independentlyVerifySweProbeArchive({ archiveRoot, observation });
  await verifyFullArmEvidence(archiveRoot, observation);
  const grading = JSON.parse(await readFile(path.join(archiveRoot, 'protected', 'grading.json'), 'utf8'));
  const arms = [];
  for (const arm of observation.arms) {
    const output = await readFile(path.join(archiveRoot, ...arm.combined_output_ref.split('/')), 'utf8');
    const report = independentGrade(output, grading);
    const expected = {
      resolved: arm.report.resolved,
      fail_to_pass: arm.report.fail_to_pass,
      pass_to_pass: arm.report.pass_to_pass,
      parsed_status_count: arm.report.parsed_status_count,
      protected_names_retained: false,
    };
    if (canonical(report) !== canonical(expected)) throw new Error(`independent report disagreement: ${arm.arm}`);
    arms.push({ arm: arm.arm, report, output_sha256: sha256(Buffer.from(output)) });
  }
  const reference = arms.find(row => row.arm === 'reference');
  const oracle = arms.find(row => row.arm === 'oracle_replay');
  const agreement = Boolean(reference?.report.resolved && oracle?.report.resolved
    && canonical(reference.report) === canonical(oracle.report));
  const replay = {
    schema_version: 1,
    kind: 'swe-bench-zero-model-calibration-independent-replay-v1',
    experiment_id: observation.experiment_id,
    archive,
    arms,
    reference_oracle_full_agreement: agreement,
    model_requests: 0,
    provider_requests: 0,
    replay_hash: '',
  };
  replay.replay_hash = hashObject(replay, ['replay_hash']);
  return replay;
}

export function independentlyGradeDjangoFixture(content, grading) {
  return independentGrade(content, grading);
}
