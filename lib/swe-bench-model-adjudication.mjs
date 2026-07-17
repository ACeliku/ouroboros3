import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonical, hashObject, sha256 } from './canonical.mjs';
import {
  buildDjangoEvalScript, deriveDjangoDirectives, deriveTestFiles, gradeDjangoOutput,
} from './swe-bench-calibration.mjs';
import { independentlyGradeDjangoOutput } from './swe-bench-calibration-replay.mjs';
import {
  independentlyReplaySweModelCalibration, independentlyVerifySweModelArchive,
  sealSweModelRecord, validateSweModelProtocol,
} from './swe-bench-model-calibration.mjs';
import { verifyVerifierOwnedStateTransition } from './verifier-owned-state.mjs';

export const SWE_MODEL_ADJUDICATION_PROTOCOL_REF = 'config/e1-swe-bench-model-adjudication-063.json';
export const SWE_MODEL_ADJUDICATION_PROTOCOL_BYTES = 3726;
export const SWE_MODEL_ADJUDICATION_PROTOCOL_FILE_SHA256 = 'fe43eaa6e38c91cb4c0aa734462887132585ca21b92f87cd75ee9235781c77a0';
export const SWE_MODEL_ADJUDICATION_PROTOCOL_HASH = '2dcf323e13b518231d894473c22877888e7da76f7740d02ead5a27072cd49a97';

function unique(values) { return [...new Set(values)]; }

export function validateSweModelAdjudicationProtocol(protocol) {
  const errors = [];
  if (protocol?.schema_version !== 1 || protocol?.kind !== 'swe-bench-single-model-adjudication-v1'
    || protocol?.experiment_id !== 'e1-063-swe-bench-single-model-adjudication'
    || protocol?.baseline_commit !== '448dfed7a79bd1f2c32f996cfb6c3c3dc90ba4a0'
    || protocol?.classification !== 'post_hoc_mechanical_correction') errors.push('protocol identity mismatch');
  const predecessor = protocol?.predecessor || {};
  if (predecessor.protocol_ref !== 'config/e1-swe-bench-model-calibration-062.json'
    || predecessor.manifest_hash !== '42e1bc9e6be05183be08198064328a407ccac707ac7bc5381316f2eb7632161a'
    || predecessor.observation_hash !== '8a521ddd824bc3ffe4e7eaaf614eb975cdbbbe76c2f9ce38fae3fde82b9034c3'
    || predecessor.archive_manifest_hash !== 'fac85c61d8d5e055ab2f4d46956ed26e21c55d62515f905d0c2cd2583dac52ee'
    || predecessor.failure_message !== 'verifier changed candidate state'
    || predecessor.model_requests !== 1 || predecessor.outcome_retries !== 0) errors.push('predecessor binding mismatch');
  const rule = protocol?.adjudication_rule || {};
  if (rule.verifier_owned_paths_source !== 'derive_test_files_from_sealed_test_patch'
    || rule.verifier_owned_paths_count !== 1
    || rule.verifier_owned_paths_canonical_sha256 !== '15e4d68d75a67eec5b97cafc3eeedca6226cc4551899b7043f04444d6b93ba31'
    || rule.expected_fail_to_pass?.success !== 2 || rule.expected_fail_to_pass?.failure !== 0
    || rule.expected_pass_to_pass?.success !== 117 || rule.expected_pass_to_pass?.failure !== 0
    || rule.expected_reward !== 1 || rule.multiple_model_requests_forbidden !== true
    || rule.verifier_rerun_forbidden !== true) errors.push('adjudication rule mismatch');
  const boundary = protocol?.hard_boundary || {};
  if (boundary.model_requests !== 0 || boundary.docker_commands !== 0
    || boundary.verifier_executions !== 0 || boundary.network_requests !== 0
    || boundary.source_archive_mutation !== false || boundary.source_evidence_mutation !== false
    || boundary.reward_rule_change !== false) errors.push('hard boundary mismatch');
  if (protocol?.interpretation_limits?.calibration_only !== true
    || protocol?.interpretation_limits?.benchmark_score_claimed !== false
    || protocol?.interpretation_limits?.capability_claim_forbidden !== true
    || protocol?.interpretation_limits?.git_history_exposure_audit_required !== true
    || protocol?.interpretation_limits?.expected_exposed_commit !== '4be58fcc369a024bd7ac72bb09af7d230499cccb') {
    errors.push('interpretation boundary mismatch');
  }
  return unique(errors);
}

async function readJson(ref) { return JSON.parse(await readFile(ref, 'utf8')); }

function assertHash(bytes, expected, label) {
  if (sha256(bytes) !== expected) throw new Error(`${label} hash mismatch`);
}

function expectedReport(protocol) {
  return {
    resolved: protocol.adjudication_rule.expected_reward === 1,
    fail_to_pass: protocol.adjudication_rule.expected_fail_to_pass,
    pass_to_pass: protocol.adjudication_rule.expected_pass_to_pass,
    parsed_status_count: 119,
    protected_names_retained: false,
  };
}

export async function buildSweModelAdjudication({ root, implementationCommit }) {
  const protocolRef = path.join(root, SWE_MODEL_ADJUDICATION_PROTOCOL_REF);
  const protocolBytes = await readFile(protocolRef);
  assertHash(protocolBytes, SWE_MODEL_ADJUDICATION_PROTOCOL_FILE_SHA256, 'E1-063 protocol file');
  const protocol = JSON.parse(protocolBytes);
  if (sha256(canonical(protocol)) !== SWE_MODEL_ADJUDICATION_PROTOCOL_HASH
    || validateSweModelAdjudicationProtocol(protocol).length) throw new Error('E1-063 protocol validation failed');

  const sourceProtocol = await readJson(path.join(root, protocol.predecessor.protocol_ref));
  const sourceProtocolErrors = validateSweModelProtocol(sourceProtocol);
  if (sourceProtocolErrors.length) throw new Error(`source protocol invalid: ${sourceProtocolErrors.join('; ')}`);
  const evidenceRoot = path.join(root, protocol.predecessor.evidence_root);
  const sourceManifestBytes = await readFile(path.join(evidenceRoot, 'manifest.json'));
  const sourceManifest = JSON.parse(sourceManifestBytes);
  if (sourceManifest.manifest_hash !== protocol.predecessor.manifest_hash
    || sourceManifest.manifest_hash !== hashObject(sourceManifest, ['manifest_hash'])) throw new Error('source manifest mismatch');
  for (const artifact of sourceManifest.artifacts) {
    const bytes = await readFile(path.join(root, artifact.ref));
    if (bytes.length !== artifact.bytes || sha256(bytes) !== artifact.sha256) throw new Error(`source evidence drift: ${artifact.ref}`);
  }
  const sourceObservation = await readJson(path.join(evidenceRoot, 'observation.json'));
  if (sourceObservation.observation_hash !== protocol.predecessor.observation_hash
    || sourceObservation.observation_hash !== hashObject(sourceObservation, ['observation_hash'])
    || sourceObservation.disposition !== 'PRESERVED_MODEL_CALIBRATION_FAILURE'
    || sourceObservation.failure?.message !== protocol.predecessor.failure_message
    || sourceObservation.model_requests !== 1 || sourceObservation.outcome_retries !== 0) {
    throw new Error('source observation mismatch');
  }

  const archiveRoot = path.resolve(root, protocol.predecessor.archive_root);
  const archive = await independentlyVerifySweModelArchive({ archiveRoot, observation: sourceObservation });
  if ((await readJson(path.join(archiveRoot, 'pre-cleanup-manifest.json'))).archive_manifest_hash
    !== protocol.predecessor.archive_manifest_hash) throw new Error('source archive manifest mismatch');

  const refs = {
    candidateDiff: path.join(archiveRoot, 'arm', 'candidate-diff.bin'),
    candidateStatus: path.join(archiveRoot, 'arm', 'candidate-status.bin'),
    postDiff: path.join(archiveRoot, 'arm', 'post-verifier-diff.bin'),
    postStatus: path.join(archiveRoot, 'arm', 'post-verifier-status.bin'),
    testPatch: path.join(archiveRoot, 'protected', 'test.patch'),
    evalScript: path.join(archiveRoot, 'protected', 'eval.sh'),
    output: path.join(archiveRoot, 'arm', 'combined-output.log'),
  };
  const [candidateDiff, candidateStatus, postDiff, postStatus, testPatchBytes, evalScript, outputBytes] = await Promise.all([
    readFile(refs.candidateDiff), readFile(refs.candidateStatus), readFile(refs.postDiff), readFile(refs.postStatus),
    readFile(refs.testPatch), readFile(refs.evalScript), readFile(refs.output),
  ]);
  const frozen = protocol.frozen_bindings;
  for (const [bytes, expected, label] of [
    [candidateDiff, frozen.candidate_diff_sha256, 'candidate diff'],
    [candidateStatus, frozen.candidate_status_sha256, 'candidate status'],
    [postDiff, frozen.evaluated_diff_sha256, 'evaluated diff'],
    [postStatus, frozen.evaluated_status_sha256, 'evaluated status'],
    [testPatchBytes, frozen.test_patch_sha256, 'test patch'],
    [evalScript, frozen.eval_script_sha256, 'eval script'],
    [outputBytes, frozen.combined_output_sha256, 'combined output'],
  ]) assertHash(bytes, expected, label);

  const testPatch = testPatchBytes.toString('utf8');
  const verifierOwnedPaths = deriveTestFiles(testPatch);
  if (verifierOwnedPaths.length !== protocol.adjudication_rule.verifier_owned_paths_count
    || sha256(canonical([...verifierOwnedPaths].sort())) !== protocol.adjudication_rule.verifier_owned_paths_canonical_sha256) {
    throw new Error('derived verifier-owned path mismatch');
  }
  const stateTransition = verifyVerifierOwnedStateTransition({
    candidateDiff, candidateStatus, postDiff, postStatus, verifierOwnedPaths,
  });
  const expectedEval = Buffer.from(buildDjangoEvalScript({
    testPatch,
    baseCommit: sourceProtocol.task.base_commit,
    testFiles: verifierOwnedPaths,
    directives: deriveDjangoDirectives(testPatch),
  }));
  if (!evalScript.equals(expectedEval)) throw new Error('generated evaluator script disagreement');

  const grading = await readJson(path.join(archiveRoot, 'protected', 'grading.json'));
  const output = outputBytes.toString('utf8');
  const primaryReport = gradeDjangoOutput(output, grading);
  const independentReport = independentlyGradeDjangoOutput(output, grading);
  if (canonical(primaryReport) !== canonical(independentReport)
    || canonical(primaryReport) !== canonical(expectedReport(protocol))) throw new Error('grading disagreement');
  const lifecycle = await readJson(path.join(archiveRoot, 'arm', 'verifier-lifecycle.json'));
  if (lifecycle.exit_code !== 0 || lifecycle.timed_out !== false) throw new Error('verifier lifecycle invalid');

  const receipt = await readJson(path.join(archiveRoot, sourceObservation.model.receipt_ref));
  if (receipt.receipt_hash !== frozen.receipt_hash) throw new Error('receipt hash mismatch');
  const commands = receipt.tool_calls.map((call, index) => ({ ordinal: index + 1, command: call.arguments?.command || '' }));
  const historySearch = commands.filter(row => /git log\s+--all|git log[^\n]*\s--all(?:\s|$)/.test(row.command));
  const commitInspection = commands.filter(row => row.command.includes('git show') && row.command.includes('4be58fcc36'));
  const toolIndex = (await readFile(path.join(archiveRoot, 'arm', 'tool-output', 'index.jsonl'), 'utf8'))
    .trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  const inspectedRow = toolIndex.find(row => row.ordinal === commitInspection[0]?.ordinal);
  const inspectedOutput = inspectedRow ? await readFile(path.join(archiveRoot, inspectedRow.stdout_ref), 'utf8') : '';
  if (historySearch.length === 0 || commitInspection.length === 0
    || !inspectedOutput.includes(protocol.interpretation_limits.expected_exposed_commit)) {
    throw new Error('Git-history exposure audit disagreement');
  }

  const derivedObservation = sealSweModelRecord({
    ...structuredClone(sourceObservation),
    disposition: 'VALID_MODEL_CALIBRATION_ADJUDICATED',
    verifier: {
      report: independentReport,
      reward: independentReport.resolved ? 1 : 0,
      lifecycle,
      combined_output_ref: 'arm/combined-output.log',
    },
    failure: null,
    observation_hash: '',
  }, 'observation_hash');
  const replay = await independentlyReplaySweModelCalibration({
    archiveRoot, observation: derivedObservation, protocol: sourceProtocol,
  });
  if (!replay.valid || replay.reward !== protocol.adjudication_rule.expected_reward
    || canonical(replay.candidate_state_transition) !== canonical(stateTransition)) {
    throw new Error(`independent adjudication replay rejected: ${replay.errors.join('; ')}`);
  }

  const adjudication = sealSweModelRecord({
    schema_version: 1,
    kind: 'swe-bench-single-model-adjudication-observation-v1',
    experiment_id: protocol.experiment_id,
    implementation_commit: implementationCommit,
    protocol_hash: SWE_MODEL_ADJUDICATION_PROTOCOL_HASH,
    classification: protocol.classification,
    disposition: 'VALID_MODEL_CALIBRATION_FROM_PRESERVED_ATTEMPT',
    calibration_only: true,
    benchmark_score_claimed: false,
    capability_claim_forbidden: true,
    source: {
      experiment_id: sourceObservation.experiment_id,
      disposition: sourceObservation.disposition,
      observation_hash: sourceObservation.observation_hash,
      manifest_hash: sourceManifest.manifest_hash,
      archive_manifest_hash: protocol.predecessor.archive_manifest_hash,
      derived_observation_hash: derivedObservation.observation_hash,
    },
    execution: {
      retained_model_requests: sourceObservation.model_requests,
      retained_outcome_retries: sourceObservation.outcome_retries,
      adjudication_model_requests: 0,
      adjudication_verifier_executions: 0,
      adjudication_docker_commands: 0,
      adjudication_network_requests: 0,
      actual_route: `${sourceObservation.model.provider}/${sourceObservation.model.model}:${sourceObservation.model.effort}`,
      receipt_hash: sourceObservation.model.receipt_hash,
    },
    candidate_state: stateTransition,
    verifier: {
      reward: independentReport.resolved ? 1 : 0,
      report: independentReport,
      lifecycle,
      primary_independent_agreement: true,
      evaluator_script_sha256: sha256(evalScript),
    },
    cost: sourceObservation.cost,
    archive,
    interpretation_limits: {
      git_history_exposed: true,
      history_search_ordinals: historySearch.map(row => row.ordinal),
      inspected_commit_ordinals: commitInspection.map(row => row.ordinal),
      exposed_commit: protocol.interpretation_limits.expected_exposed_commit,
      run_id_successor_prefix_deviation: sourceObservation.run_id.startsWith('e1-061-'),
      allowed_claim: 'Receipt-bound SWE-bench plumbing completed end to end for one calibration task.',
      forbidden_claim: 'Uncontaminated coding capability, benchmark score, benchmark transfer, or product superiority.',
    },
    independent_replay_hash: replay.replay_hash,
    adjudication_hash: '',
  }, 'adjudication_hash');
  return { protocol, adjudication, replay };
}
