import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const CLOSURE_PATH = 'packets/kp-006-verify-chain-omp/source-closure.json';

const EXPECTED_COUNTS = Object.freeze({
  admitted_files: 34,
  byte_targets: 17,
  adapted_targets: 17,
  canonical_skill_files: 3,
  omp_surface_files: 12,
  source_verifier_files: 7,
  default_source_verifier_stages: 6,
  on_demand_projection_stages: 1,
  new_target_verifier_stages: 3,
  governed_runtime_scripts: 6,
  utility_scripts: 6,
  source_local_import_occurrences: 92,
  source_unique_local_imports: 33,
  inherited_local_imports: 32,
  deferred_v1_replay_stages: 2,
  deferred_s5_snapshot_files: 12,
  archive_only_protocols: 4,
  excluded_adaptive_files: 4,
  target_owned_test_files: 4,
  target_owned_tests: 25,
  source_control_stages: 9,
  source_control_pass: 9,
  source_control_fail: 0,
  transplant_commands: 8,
  transplant_pass: 2,
  transplant_fail: 6,
  source_code_sha256_identifiers: 2,
  source_code_sha256_occurrences: 4,
  target_new_code_sha256_identifiers: 0,
});

const EXPECTED_ROWS = [
  ['.agents/skills/phoenix-think/SKILL.md', '.agents/skills/phoenix-think/SKILL.md', '8c44ee58f7e0dd76e1c0757b13264a4fb8ac20bbf0f2587ff0a9f48792e0d59b', 3280, 'adapted'],
  ['.agents/skills/phoenix-think/agents/openai.yaml', '.agents/skills/phoenix-think/agents/openai.yaml', '94481d6a175e621e4827161ffb67e0b831c2f1cd02154ee03c79e0d2923832da', 225, 'byte'],
  ['.agents/skills/phoenix-think/references/pipeline.md', '.agents/skills/phoenix-think/references/pipeline.md', '37f6f2cff32e8450e5716806bc0a8940155d32fc295a9c6df6dd7038fb75cb13', 1284, 'byte'],
  ['.omp/agents/phoenix_falsifier.md', '.omp/agents/phoenix_falsifier.md', '1932789700731404a1acbb9b361977373ea27c024d7e41b80fb1d9ccd6f25c5c', 507, 'byte'],
  ['.omp/agents/phoenix_implementer.md', '.omp/agents/phoenix_implementer.md', 'ea53265ed90f5e5d0417a7ef58225dcbf40b93051f2ec94539318b6e3450c64d', 871, 'byte'],
  ['.omp/agents/phoenix_omp_specialist.md', '.omp/agents/phoenix_omp_specialist.md', 'aceb4552374ed3286a86bc7e6fb41dc724759584f7529fdf5b325c02b0ce9da5', 813, 'byte'],
  ['.omp/agents/phoenix_record_auditor.md', '.omp/agents/phoenix_record_auditor.md', 'f96dad912664a7d1e9e4e63bcda00036d080b537bbd0ad6f489e1b70ca60487a', 520, 'byte'],
  ['.omp/agents/phoenix_scout.md', '.omp/agents/phoenix_scout.md', '0f4a2b4affc5dfc1900da14f47dd920166a328ff87963a7e53c85f5c31b3b544', 827, 'byte'],
  ['.omp/agents/phoenix_test_adversary.md', '.omp/agents/phoenix_test_adversary.md', 'e3c09202dafb15f413b7dbc2b9776138f006a944f883d141320f8aed1ed30147', 495, 'byte'],
  ['.omp/config.yml', '.omp/config.yml', '23e17166fe82e73cd42547e230a3b041dcf2b89acb20af168098eb4e7917f86d', 554, 'byte'],
  ['.omp/extensions/delegation-gate.ts', '.omp/extensions/delegation-gate.ts', '2182a0fbbcdc3121eef17a730487380360ed644a73eeb713d011271d0395fe97', 506, 'byte'],
  ['.omp/extensions/runtime-tool-wall.ts', 'scripts/runtime-tool-wall.ts', '2119205757a371c1d263f7fcdb025e10393d105c9e0bbebcf44bd9edd3e5d408', 131, 'byte'],
  ['.omp/skills/phoenix-think/SKILL.md', '.omp/skills/phoenix-think/SKILL.md', '8c44ee58f7e0dd76e1c0757b13264a4fb8ac20bbf0f2587ff0a9f48792e0d59b', 3280, 'adapted'],
  ['.omp/skills/phoenix-think/agents/openai.yaml', '.omp/skills/phoenix-think/agents/openai.yaml', '94481d6a175e621e4827161ffb67e0b831c2f1cd02154ee03c79e0d2923832da', 225, 'byte'],
  ['.omp/skills/phoenix-think/references/pipeline.md', '.omp/skills/phoenix-think/references/pipeline.md', '37f6f2cff32e8450e5716806bc0a8940155d32fc295a9c6df6dd7038fb75cb13', 1284, 'byte'],
  ['scripts/audit-governed-run.mjs', 'scripts/audit-governed-run.mjs', '5671c0048df27074399063fa8611e0cfdf4533079510c93a9706cb1560e4d277', 11498, 'adapted'],
  ['scripts/audit-governed-scout-run.mjs', 'scripts/audit-governed-scout-run.mjs', '0fcef7ce1308909ed3135d79be4ff3e20ff9b09cbc39db95c3119a90502aaccf', 41767, 'adapted'],
  ['scripts/audit-governed-think.mjs', 'scripts/audit-governed-think.mjs', 'cd965c078b6b6a81adb75379e733d89eb561bb195084a0cf149b8fc28047021c', 17998, 'adapted'],
  ['scripts/author-atom.mjs', 'scripts/author-atom.mjs', '4a02fff00dfa54a02d51d00a22f8f225758a2f4725eef71602c1bc1b0fa5b606', 791, 'adapted'],
  ['scripts/check-secrets.mjs', 'scripts/check-secrets.mjs', 'b1de6b23fbd4ca7d79df84f7b472d55279f59964d90194384a75a4afc55c1ba3', 1170, 'byte'],
  ['scripts/kp.mjs', 'scripts/kp.mjs', '1b7d3fb6242d01881c767d7f0afcac1801fa0130cf2898b64575631d6a7bc4a6', 2066, 'adapted'],
  ['scripts/run-governed-scout.mjs', 'scripts/run-governed-scout.mjs', '8a6356441058441f90d1a8c881f60972976bff713992317916699d8ca2fed597', 43566, 'adapted'],
  ['scripts/run-governed-slice.mjs', 'scripts/run-governed-slice.mjs', 'a0f10cdbc88cb8f505b8006a00d04c49104d9c4c6a0a5e734f99eab2167d4f2b', 18352, 'adapted'],
  ['scripts/run-governed-think.mjs', 'scripts/run-governed-think.mjs', '8aaa066083eb788812fa4c936e332ff6051a52d0c357f30e75995fcc206f4ae5', 18824, 'adapted'],
  ['scripts/run-omp.cmd', 'scripts/run-omp.cmd', 'd04b4b4c2abb41e394be6d946ad1f3abb128eb952c5be53f9856bc6f8177ee8e', 85, 'byte'],
  ['scripts/run-omp.ps1', 'scripts/run-omp.ps1', '3d21c59a2ba55e2eb298344e97564adaa14a2cabac06bfac0db62c067edc9d4c', 961, 'byte'],
  ['scripts/verify-clean-clone.mjs', 'scripts/verify-clean-clone.mjs', '960cca82b4749fc0cd2d743142b44e9b4a9e0cf7a474479c385cec4b0b1074cf', 3416, 'adapted'],
  ['scripts/verify-data-pipeline.mjs', 'scripts/verify-data-pipeline.mjs', 'b30cb2595bb9420b1881c3aa8d5d1bdc5530215971733ef8f51680e8bfe0c542', 2935, 'adapted'],
  ['scripts/verify-delegation-contracts.mjs', 'scripts/verify-delegation-contracts.mjs', '5f1059ef31cfd4e20368a0a31ac0ea8c9ae3280d91e99f091e2616e5036c08cf', 8602, 'adapted'],
  ['scripts/verify-foundation.mjs', 'scripts/verify-foundation.mjs', 'a886dcd26ac0fc7f576529a531c861e181f0e4cdb16028d904ab970613dbba2f', 7411, 'adapted'],
  ['scripts/verify-living-corpus.mjs', 'scripts/verify-living-corpus.mjs', '6135587374d76fa0de1ffab13d10fb5e58611ac7c13e56a5738ba521462677c5', 3862, 'adapted'],
  ['scripts/verify-omp-orchestration.mjs', 'scripts/verify-omp-orchestration.mjs', '6963038df323ecf543a28f1dd48b86ba82f6b1f450f657fef48156e91f09c39a', 8246, 'adapted'],
  ['scripts/verify-repository.mjs', 'scripts/verify-repository.mjs', 'bc134e2d05045209fef27ec443b68bd7c4372591d748d3e218fd4ba932733bdc', 4106, 'adapted'],
  ['scripts/verify-slice-contract.mjs', 'scripts/verify-slice-contract.mjs', '4991b04c3749b4ed3763d0510194514102198c9358a533bae9da2fbfad4c76ca', 1782, 'byte'],
];

const EXPECTED_INHERITED = [
  'lib/audit-policy.mjs', 'lib/bounded-repair.mjs', 'lib/canonical.mjs',
  'lib/complete-cost-input.mjs', 'lib/complete-cost-run-audit.mjs', 'lib/complete-cost.mjs',
  'lib/context-authority.mjs', 'lib/contract-registry.mjs', 'lib/controlled-egress-receipt.mjs',
  'lib/delegation-policy.mjs', 'lib/direct-comparator.mjs', 'lib/driver-usage.mjs',
  'lib/durability-audit.mjs', 'lib/evaluator.mjs', 'lib/event-ledger.mjs',
  'lib/execution-receipt.mjs', 'lib/execution-runtime.mjs', 'lib/external-task-source.mjs',
  'lib/json-schema.mjs', 'lib/knowledge-authoring.mjs', 'lib/kp-seal.mjs',
  'lib/omp-capacity.mjs', 'lib/paired-driver.mjs', 'lib/relational-foundation.mjs',
  'lib/replay.mjs', 'lib/repo-scout-runner.mjs', 'lib/repo-scout-verifier.mjs',
  'lib/repository-policy.mjs', 'lib/run-projection.mjs', 'lib/semantic-rubric.mjs',
  'lib/slice-orchestrator.mjs', 'lib/think-pipeline.mjs',
];

const EXPECTED_DEFERRED_REPLAYS = [
  ['scripts/replay-complete-cost.mjs', '89b9636e506797fee41eb9437cb2aec22d30b0691305304fca3aac1af54a21a8', 6142],
  ['scripts/replay-semantic-rubric.mjs', '1054968cf5d8eb731270406745baeed2d696da9b0c0c8099d6f844e7e258999a', 14223],
];

const EXPECTED_S5_SNAPSHOT = [
  ['knowledge/omp-v16.4.6/README.md', 'e8ad30eabb828c84dc39c6bc6d2ce37d6e04eb0c7138658704cc66bc18ac7917', 479],
  ['knowledge/omp-v16.4.6/docs/auth-broker-gateway.md', '8ecccc108f62370b90ed872f41859ed2b69dc791cb7c2b8d8917a252ca20f52d', 20215],
  ['knowledge/omp-v16.4.6/docs/config-usage.md', '6e5220848395a4ad562f0350ff036c18d8404e53cbb306100c29a817ec6aa013', 13338],
  ['knowledge/omp-v16.4.6/docs/context-files.md', 'e739003c446fadcdb7914e43291fb35c92b2590bf75cf452961ef4e8187ec7da', 16886],
  ['knowledge/omp-v16.4.6/docs/extension-loading.md', '5b98c96c6bea7bb092c17fb5c3782c0aa57646512a076d552de90c8fc46f3096', 8321],
  ['knowledge/omp-v16.4.6/docs/extensions.md', '47035081a74ac9905e397c332ccacc9a9a7a163029a8fc2518b7e9d2b14c8f58', 15536],
  ['knowledge/omp-v16.4.6/docs/models.md', 'ed538f7b4517c79a03083d9f39788bd0343a720e052687ef2251977bfba95ef4', 32571],
  ['knowledge/omp-v16.4.6/docs/rpc.md', '53dea9a23aa49eaefb02f677ea33a3837931e7f09a821c9425bd635402295b75', 19359],
  ['knowledge/omp-v16.4.6/docs/settings.md', '6f79dff71d9c764d1b8540c61fe9b586bb1f0a7fa06f31c40932fd7b25e2ce44', 39770],
  ['knowledge/omp-v16.4.6/docs/system-prompt-customization.md', '34293a03da90ec4c92e6d9e3f12a767bddb4539f8f3343911541f12173dbd9ea', 12832],
  ['knowledge/omp-v16.4.6/docs/task-agent-discovery.md', 'dc830dd3b51d85d2a91b2baec55652daa9eff12d4655484ef96345e42e79f680', 8860],
  ['knowledge/omp-v16.4.6/manifest.json', '9801b0ff9ccb3c8b998e9210cdb75c38b0cce50ed0856f2b1893c133eaff8a82', 1653],
];

const EXPECTED_ARCHIVE_ONLY = [
  ['config/e1-admitted-source-bootstrap-successor-050.json', 'f82e4ba596cf42489f3644d5ce63768f888b93f47ba4636abf083e2085e1dbe1', 3650],
  ['config/e1-clean-clone-byte-fidelity-successor-049.json', '46ef1ec2b4cbbbb7f1220fea117d5295a19ab94eb54433c529fbdb092733c4e0', 3425],
  ['config/e1-executable-think-pair-020-v2.json', 'a15b43b77b23555f9f3096c5def1ad59bc441fe02f5e882e1afce4db7dffa3c6', 7686],
  ['config/e1-executable-think-pair-020.json', '5d8ce6e46dbc49415db664ae1ae9b9c7f74537ef90ba89af52c16c77912bc43c', 6881],
];

const EXPECTED_EXCLUDED = [
  ['lib/adaptive-omp-calibration.mjs', '26db8b771f24a5744db2fe1a08f9ea531c8a91b099418c345e65d8ca9dcfc0e3', 62062],
  ['scripts/audit-adaptive-omp-calibration.mjs', '123e69ea14be609df7bf2c79153e3ca7b4eb234204551ec1ff68c3fd7a9a9f96', 542],
  ['scripts/run-adaptive-omp-calibration.mjs', '3b5854f91ef8c6d9958edf3c80bf3f062103b0e1d85550a91dec96422faddb40', 40421],
  ['test/adaptive-omp-calibration.test.mjs', '902e32e9b7f52b5eaf2c49b2806e22871d9dd01f7d84871248684c2b773ffb97', 17261],
];

const EXPECTED_TARGET_TESTS = [
  ['test/s4d-boundaries.test.mjs', 6],
  ['test/s4d-governed-runtime.test.mjs', 6],
  ['test/s4d-omp-surface.test.mjs', 7],
  ['test/s4d-verify-chain.test.mjs', 6],
];

const EXPECTED_EXCLUDED_FAMILIES = [
  'config/e1-native-codex-*-021-through-030',
  'config/e1-product-*-031-through-040',
  'knowledge-packets/',
  'lib/native-codex-*',
  'lib/product-*',
  'scripts/*native-codex*',
  'scripts/*product*',
  'test/native-codex-*',
  'test/product-*',
];

const EXPECTED_PRIMARY_SOURCES = [
  ['https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax', 'adapt'],
  ['https://docs.npmjs.com/cli/v8/commands/npm-ci/', 'adopt'],
  ['https://git-scm.com/docs/git-clone.html', 'adopt'],
  ['https://github.com/can1357/oh-my-pi/blob/20c0a2e4101d8507e7cbbaf547baa4f9f2340b73/docs/extensions.md', 'adopt'],
  ['https://github.com/can1357/oh-my-pi/blob/20c0a2e4101d8507e7cbbaf547baa4f9f2340b73/docs/task-agent-discovery.md', 'adapt'],
];

const EXPECTED_PIN_IDENTIFIERS = [
  'LARGE_ARTIFACT_POLICY_CANONICAL_SHA256',
  'LARGE_ARTIFACT_POLICY_RAW_SHA256',
];

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function hashFile(file) {
  return digest(readFileSync(file));
}

function hasS8Successor(state) {
  const s8 = state.verification?.s8;
  const admitted = s8?.status === 'pass';
  return ['candidate-pass', 'pass'].includes(s8?.status)
    && state.current_slice === 'S8' && state.slice_status === s8.status
    && state.active_packet === 'packets/kp-009-cutover'
    && s8.canonical_packet === 'packets/kp-009-cutover'
    && s8.source_closure_ref === 'packets/kp-009-cutover/source-closure.json'
    && s8.s8_admitted === admitted && state.admitted_slices?.includes('S8') === admitted
    && state.verification?.s7?.status === 'pass' && state.verification?.s7?.s7_admitted === true
    && state.admitted_slices?.includes('S7');
}

function hasS6Successor(state) {
  const s6 = state.verification?.s6;
  const blocker = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const expectedBlocker = s6?.status === 'target-frozen' ? 'repair-in-progress'
    : s6?.status === 'candidate-pass' ? 'candidate-pass'
      : s6?.status === 'pass' ? 'pass' : null;
  const admitted = s6?.status === 'pass';
  const currentS6 = state.current_slice === 'S6' && state.slice_status === s6?.status
    && state.active_packet === 'packets/kp-007-phase-c-sanitizer-repair';
  return (currentS6 || hasS8Successor(state))
    && s6?.canonical_packet === 'packets/kp-007-phase-c-sanitizer-repair'
    && s6?.source_closure_ref === 'packets/kp-007-phase-c-sanitizer-repair/source-closure.json'
    && expectedBlocker !== null && s6?.s6_admitted === admitted
    && state.admitted_slices?.includes('S6') === admitted
    && state.verification?.s5?.status === 'pass' && state.verification?.s5?.s5_admitted === true
    && state.admitted_slices?.includes('S4') && state.admitted_slices?.includes('S5')
    && state.owner_gates?.phase_c_blocked_port === 'approved'
    && blocker?.earliest_slice === 'S6' && blocker?.status === expectedBlocker;
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameStrings(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function gitBlob(sourceRoot, commit, relative) {
  return execFileSync('git', ['-C', sourceRoot, 'show', `${commit}:${relative}`], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function importTargets(relative, source) {
  const targets = [];
  const pattern = /(?:\bfrom\s+|\bimport\s*\()\s*['"](\.[^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    if (!/\.(?:mjs|js|ts)$/.test(match[1])) continue;
    targets.push(path.posix.normalize(path.posix.join(path.posix.dirname(relative), match[1])));
  }
  return targets;
}

function validateProvenanceRows(errors, label, actual, expected) {
  const expectedMap = new Map(expected.map(row => [row[0], row]));
  if (!sameStrings(actual.map(row => row.v1_path), expected.map(row => row[0]))) {
    errors.push(`S4d ${label} source set differs`);
  }
  for (const row of actual) {
    const wanted = expectedMap.get(row.v1_path);
    if (!wanted || row.v1_sha256 !== wanted[1] || row.v1_bytes !== wanted[2]
        || !validHash(row.v1_sha256) || !row.reason && label !== 'S5 snapshot') {
      errors.push(`S4d ${label} provenance differs: ${row.v1_path}`);
    }
  }
}

export function validateS4dClosureDocument(archive, closure) {
  const errors = [];
  if (closure.schema_version !== 1 || closure.kind !== 's4d-source-closure') errors.push('S4d closure identity differs');
  if (closure.archive_commit !== archive.archive_commit) errors.push('S4d archive commit differs');
  if (closure.captured_on !== '2026-07-17') errors.push('S4d capture date differs');
  if (!sameJson(closure.counts, EXPECTED_COUNTS)) errors.push('S4d closure counts differ');

  const admitted = closure.admitted_files || [];
  const expectedMap = new Map(EXPECTED_ROWS.map(row => [row[0], row]));
  if (!sameStrings(admitted.map(row => row.target_path), EXPECTED_ROWS.map(row => row[0]))) {
    errors.push('S4d admitted file set differs');
  }
  if (new Set(admitted.map(row => row.target_path)).size !== admitted.length) errors.push('S4d admitted file set has duplicates');
  for (const row of admitted) {
    const wanted = expectedMap.get(row.target_path);
    if (!wanted || row.v1_path !== wanted[1] || row.v1_sha256 !== wanted[2]
        || row.v1_bytes !== wanted[3] || row.class !== wanted[4]) {
      errors.push(`S4d admitted provenance differs: ${row.target_path}`);
    }
    if (!validHash(row.v1_sha256) || typeof row.reason !== 'string' || row.reason.length < 8) {
      errors.push(`S4d admitted reason or hash differs: ${row.target_path}`);
    }
  }
  if (admitted.filter(row => row.class === 'byte').length !== 17
      || admitted.filter(row => row.class === 'adapted').length !== 17) {
    errors.push('S4d byte/adapted partition differs');
  }
  if (admitted.some(row => /(?:native-codex|product-cohort|adaptive-omp-calibration)/.test(row.target_path))) {
    errors.push('S4d admits an excluded native, product, or adaptive family path');
  }

  if (!sameStrings(closure.inherited_local_imports || [], EXPECTED_INHERITED)) {
    errors.push('S4d inherited import set differs');
  }
  validateProvenanceRows(errors, 'deferred replay', closure.deferred_v1_replays || [], EXPECTED_DEFERRED_REPLAYS);
  validateProvenanceRows(errors, 'S5 snapshot', closure.deferred_s5_snapshot || [], EXPECTED_S5_SNAPSHOT);
  validateProvenanceRows(errors, 'archive-only protocol', closure.archive_only_protocols || [], EXPECTED_ARCHIVE_ONLY);
  validateProvenanceRows(errors, 'excluded', closure.excluded_sources || [], EXPECTED_EXCLUDED);
  if (!sameStrings(closure.excluded_families || [], EXPECTED_EXCLUDED_FAMILIES)) {
    errors.push('S4d excluded family set differs');
  }

  const targetTests = closure.target_owned_verifiers || [];
  if (!sameStrings(targetTests.map(row => row.path), EXPECTED_TARGET_TESTS.map(row => row[0]))) {
    errors.push('S4d target-owned verifier set differs');
  }
  for (const row of targetTests) {
    const wanted = EXPECTED_TARGET_TESTS.find(item => item[0] === row.path);
    if (!wanted || row.cases !== wanted[1] || !row.scope) errors.push(`S4d target-owned verifier differs: ${row.path}`);
  }
  if (targetTests.reduce((sum, row) => sum + row.cases, 0) !== 25) errors.push('S4d target-owned case count differs');

  const adaptations = closure.adaptation_contract || {};
  const expectedStages = [
    ['scripts/verify-foundation.mjs', 'default-adapted'],
    ['scripts/verify-living-corpus.mjs', 'default-adapted'],
    ['scripts/verify-slice-contract.mjs', 'default-byte'],
    ['scripts/verify-delegation-contracts.mjs', 'default-adapted'],
    ['scripts/replay-semantic-rubric.mjs', 'deferred-v2-evidence'],
    ['scripts/replay-complete-cost.mjs', 'deferred-v2-evidence'],
    ['scripts/verify-data-pipeline.mjs', 'on-demand-projection-verify'],
    ['scripts/verify-omp-orchestration.mjs', 'default-adapted'],
    ['scripts/verify-repository.mjs', 'default-adapted'],
  ];
  if ((adaptations.source_stage_dispositions || []).length !== 9
      || adaptations.source_stage_dispositions.some((row, index) => row.stage !== index + 1
        || row.path !== expectedStages[index][0] || row.target_mode !== expectedStages[index][1])) {
    errors.push('S4d source-stage dispositions differ');
  }
  if (!sameJson(adaptations.new_default_preflight, [
    'scripts/verify-vocabulary.mjs', 'scripts/verify-schema-subset.mjs', 'scripts/verify-map.mjs',
  ])) errors.push('S4d target preflight differs');
  if (!sameJson(adaptations.canonical_paths, {
    constitution: 'constitution.md',
    contracts_root: 'contracts/',
    packet_root: 'packets/',
    packet_index: 'STATE.json#active_packet',
    registry_root: 'registry/',
    forbidden_packet_root: 'knowledge-packets/',
  })) errors.push('S4d canonical path contract differs');
  if (!sameJson(adaptations.projection, {
    script: 'scripts/verify-data-pipeline.mjs',
    ddl: 'contracts/sqlite-v1.sql',
    package_command: 'projection:verify',
    in_default_verify: false,
    canonical_projection: false,
  })) errors.push('S4d projection boundary differs');

  const omp = adaptations.omp_surface || {};
  if (omp.config !== '.omp/config.yml' || omp.delegation_gate !== '.omp/extensions/delegation-gate.ts'
      || omp.tool_wall !== '.omp/extensions/runtime-tool-wall.ts'
      || omp.canonical_skill !== '.agents/skills/phoenix-think'
      || omp.mirror_skill !== '.omp/skills/phoenix-think' || omp.mirror_rule !== 'byte-identical'
      || omp.s5_snapshot_available !== false || omp.live_omp_verified !== false
      || !sameStrings(omp.profiles || [], [
        'phoenix_falsifier', 'phoenix_implementer', 'phoenix_omp_specialist',
        'phoenix_record_auditor', 'phoenix_scout', 'phoenix_test_adversary',
      ])) errors.push('S4d OMP surface contract differs');
  if (!sameStrings(adaptations.tool_wall_reference_updates || [], [
    'config/e1-swe-bench-model-calibration-061.json',
    'config/e1-swe-bench-model-calibration-062.json',
    'lib/benchmark-readiness-omp.mjs',
    'scripts/audit-governed-scout-run.mjs',
    'scripts/audit-governed-think.mjs',
    'scripts/run-executable-think-task.mjs',
    'scripts/run-governed-think.mjs',
  ])) errors.push('S4d tool-wall reference closure differs');

  const runtime = adaptations.governed_runtime || {};
  if (runtime.static_and_fake_runtime_only !== true || runtime.explicit_scout_task_required !== true
      || runtime.explicit_think_protocol_required !== true || runtime.signed_measurement_lane_required !== true
      || runtime.measurement_lane_status !== 'pending' || runtime.owner_gate !== 'e1_064_measurement_lane'
      || runtime.live_requests !== 0) errors.push('S4d governed runtime boundary differs');
  const authoring = adaptations.packet_authoring || {};
  if (authoring.canonical_index !== 'STATE.json#active_packet' || authoring.duplicate_current_file_allowed !== false
      || authoring.s5_atom_corpus_available !== false || authoring.authoring_admitted !== false
      || authoring.required_behavior !== 'fail-closed-before-s5') errors.push('S4d packet authoring boundary differs');
  const clone = adaptations.clean_clone || {};
  if (!sameJson(clone.clone_flags, ['--no-local', '--no-hardlinks']) || clone.origin_required !== false
      || clone.remote_ci_claim_allowed !== false || clone.remote_owner_gate !== 'github_remote_and_first_push'
      || !sameJson(clone.steps, [
        'npm ci', 'npm run source:bootstrap', 'npm run source:verify', 'npm test', 'npm run verify',
        'git lfs fsck', 'git fsck --full --strict', 'clean status',
      ])) errors.push('S4d clean-clone contract differs');
  const pins = adaptations.code_pin_policy || {};
  if (!sameStrings(pins.source_identifiers || [], EXPECTED_PIN_IDENTIFIERS)
      || pins.source_occurrences !== 4 || pins.remove_in_target !== true
      || pins.new_identifier_allowed !== false || pins.frozen_ledger_ref !== 'registry/frozen.json') {
    errors.push('S4d code-pin boundary differs');
  }
  if (adaptations.whole_s4_admitted !== false) errors.push('S4d freeze admits whole S4');

  const sources = (closure.external_primary_sources || []).map(row => [row.url, row.disposition])
    .sort((left, right) => left[0].localeCompare(right[0]));
  if (!sameJson(sources, EXPECTED_PRIMARY_SOURCES)
      || (closure.external_primary_sources || []).some(row => !row.use)) {
    errors.push('S4d primary-source dispositions differ');
  }

  const control = closure.source_control || {};
  if (control.head !== archive.archive_commit || control.worktree_before !== 'clean'
      || control.worktree_after !== 'clean' || control.command !== 'npm run verify'
      || control.exit_code !== 0 || control.elapsed_seconds !== 14.1
      || control.stages?.length !== 9 || control.stages?.some((row, index) => row.stage !== index + 1
        || !row.status.startsWith('pass'))
      || control.disposable_transplant?.commands !== 8 || control.disposable_transplant?.pass !== 2
      || control.disposable_transplant?.fail !== 6 || control.disposable_transplant?.failures?.length !== 6
      || !sameStrings(control.disposable_transplant?.passing || [], [
        'scripts/check-secrets.mjs', 'scripts/verify-slice-contract.mjs',
      ])
      || control.inventory_probe?.initial_status !== 'failed-powershell-regex-quoting'
      || control.inventory_probe?.retry_status !== 'pass'
      || control.inventory_probe?.local_import_occurrences !== 92
      || control.inventory_probe?.unique_local_imports !== 33 || control.source_unchanged !== true) {
    errors.push('S4d source-control evidence differs');
  }

  const requests = closure.request_boundary || {};
  for (const key of ['model_requests', 'provider_requests', 'worker_requests', 'docker_requests',
    'experiment_requests', 'benchmark_requests', 'live_omp_requests']) {
    if (requests[key] !== 0) errors.push(`S4d request boundary differs: ${key}`);
  }
  if (requests.web_tool_calls !== 3 || requests.git_remote_probes !== 0
      || requests.underlying_http_requests !== 'unknown'
      || requests.driver_resource_telemetry !== 'unknown'
      || requests.helper_command_resource_telemetry !== 'unknown') {
    errors.push('S4d raw external/helper telemetry boundary differs');
  }
  return { errors: [...new Set(errors)], counts: closure.counts };
}

export function validateS4dClosure(root = DEFAULT_ROOT, { sourceBound = false } = {}) {
  const errors = [];
  const archive = readJson(path.join(root, 'archive.json'));
  const closure = readJson(path.join(root, CLOSURE_PATH));
  errors.push(...validateS4dClosureDocument(archive, closure).errors);

  const state = readJson(path.join(root, 'STATE.json'));
  const binding = state.registry_hashes?.s4d_source_closure;
  if (binding?.path !== CLOSURE_PATH) errors.push('STATE S4d closure path differs');
  else if (binding.sha256 !== hashFile(path.join(root, CLOSURE_PATH))) errors.push('STATE S4d closure hash differs');
  const s4d = state.verification?.s4?.s4d;
  const s4dActive = state.active_packet === 'packets/kp-006-verify-chain-omp'
    && state.verification?.s4?.active_sub_slice === 'S4d' && s4d?.status === 'source-frozen';
  const s4dCandidate = state.active_packet === 'packets/kp-006-verify-chain-omp'
    && state.verification?.s4?.active_sub_slice === 'S4d' && s4d?.status === 'candidate-pass';
  const s4dSucceeded = s4d?.status === 'pass' && state.verification?.s4?.completed_sub_slices?.includes('S4d');
  const s5Successor = state.current_slice === 'S5'
    && state.active_packet === 'packets/kp-000-ouroboros-foundation'
    && ['source-frozen', 'candidate-pass', 'pass'].includes(state.verification?.s5?.status)
    && state.verification?.s4?.status === 'pass' && state.admitted_slices?.includes('S4');
  if ((state.current_slice !== 'S4' && !s5Successor && !hasS6Successor(state))
      || (!s4dActive && !s4dCandidate && !s4dSucceeded)) {
    errors.push('STATE identifies neither active, candidate, nor completed S4d');
  }
  const wholeS4Pending = !state.admitted_slices?.includes('S4') && s4d?.whole_s4_admitted === false;
  const wholeS4Closed = s4dSucceeded && state.verification?.s4?.status === 'pass'
    && state.admitted_slices?.includes('S4') && s4d?.whole_s4_admitted === true;
  if (!['S4a', 'S4b', 'S4c'].every(slice => state.verification?.s4?.completed_sub_slices?.includes(slice))
      || (!wholeS4Pending && !wholeS4Closed)) {
    errors.push('STATE S4d boundary loses completed predecessors or has an invalid whole-S4 transition');
  }
  const blocked = state.blocked_repairs?.find(row => row.id === 'phase-c-swe-workspace-sanitizer');
  const blockedStatus = hasS6Successor(state)
    ? (state.verification.s6.status === 'target-frozen' ? 'repair-in-progress'
      : state.verification.s6.status === 'candidate-pass' ? 'candidate-pass' : 'pass')
    : 'blocked-until-s6';
  if (blocked?.earliest_slice !== 'S6' || blocked?.status !== blockedStatus) {
    errors.push('STATE loses the S6 sanitizer repair boundary');
  }

  const packet = readJson(path.join(root, 'packets/kp-006-verify-chain-omp/packet.json'));
  const packetLifecycleValid = packet.status === 'open'
    || (packet.status === 'closed' && packet.completed_sub_slices?.includes('S4d'));
  const packetSuccessorValid = packet.status === 'open'
    ? packet.next_slice === 'S4' && packet.next_sub_slice === 'S4d'
    : packet.next_slice === 'S5' && packet.next_sub_slice === null;
  if (!packetLifecycleValid || !packetSuccessorValid || packet.active_slice !== 'S4'
      || packet.source_closure_ref !== 'source-closure.json') errors.push('S4d packet state differs');

  const manifest = readJson(path.join(root, 'PORT-MANIFEST.json'));
  const portPaths = new Set((manifest.files || []).map(row => row.target_path));
  for (const relative of closure.inherited_local_imports || []) {
    if (!existsSync(path.join(root, relative))) errors.push(`S4d inherited import is missing: ${relative}`);
    if (!portPaths.has(relative)) errors.push(`S4d inherited import lacks PORT provenance: ${relative}`);
  }

  let localImports = 0;
  const uniqueImports = new Set();
  let pinOccurrences = 0;
  const pinIdentifiers = new Set();
  if (sourceBound) {
    const sourceRoot = archive.local_path;
    try {
      const head = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      const status = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain=v1'], { encoding: 'utf8' }).trim();
      if (head !== archive.archive_commit) errors.push('S4d source HEAD differs');
      if (status !== '') errors.push('S4d source worktree is not clean');
    } catch (error) {
      errors.push(`S4d source Git check failed: ${error.message}`);
    }

    const provenance = [
      ...closure.admitted_files,
      ...closure.deferred_v1_replays,
      ...closure.deferred_s5_snapshot,
      ...closure.archive_only_protocols,
      ...closure.excluded_sources,
    ];
    const observed = new Map();
    for (const row of provenance) {
      const prior = observed.get(row.v1_path);
      if (prior && (prior.v1_sha256 !== row.v1_sha256 || prior.v1_bytes !== row.v1_bytes)) {
        errors.push(`S4d duplicate source provenance conflicts: ${row.v1_path}`);
        continue;
      }
      observed.set(row.v1_path, row);
    }
    for (const row of observed.values()) {
      try {
        const bytes = gitBlob(sourceRoot, closure.archive_commit, row.v1_path);
        if (digest(bytes) !== row.v1_sha256) errors.push(`S4d source hash differs: ${row.v1_path}`);
        if (bytes.length !== row.v1_bytes) errors.push(`S4d source byte count differs: ${row.v1_path}`);
      } catch (error) {
        errors.push(`S4d source blob unavailable: ${row.v1_path} (${error.message})`);
      }
    }

    const allowed = new Set([
      ...closure.admitted_files.map(row => row.target_path),
      ...closure.inherited_local_imports,
    ]);
    for (const row of closure.admitted_files) {
      if (!/\.(?:mjs|ts)$/.test(row.v1_path)) continue;
      const source = gitBlob(sourceRoot, closure.archive_commit, row.v1_path).toString('utf8');
      for (const target of importTargets(row.target_path, source)) {
        localImports += 1;
        uniqueImports.add(target);
        if (!allowed.has(target)) errors.push(`S4d local import escapes closure: ${row.target_path} -> ${target}`);
      }
      for (const match of source.matchAll(/\b[A-Z][A-Z0-9_]*_SHA256\b/g)) {
        pinOccurrences += 1;
        pinIdentifiers.add(match[0]);
      }
    }
    if (localImports !== 92 || uniqueImports.size !== 33
        || !sameStrings(uniqueImports, [...EXPECTED_INHERITED, 'scripts/verify-slice-contract.mjs'])) {
      errors.push('S4d source import inventory differs');
    }
    if (pinOccurrences !== 4 || !sameStrings(pinIdentifiers, EXPECTED_PIN_IDENTIFIERS)) {
      errors.push('S4d source code-pin inventory differs');
    }
  }

  return {
    errors: [...new Set(errors)],
    counts: {
      ...closure.counts,
      local_imports: localImports,
      unique_local_imports: uniqueImports.size,
      source_pin_identifiers: pinIdentifiers.size,
      source_pin_occurrences: pinOccurrences,
      source_bound: sourceBound,
    },
  };
}

function main() {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : DEFAULT_ROOT;
  const result = validateS4dClosure(root, { sourceBound: process.argv.includes('--source') });
  if (result.errors.length > 0) {
    console.error(JSON.stringify({ status: 'fail', ...result }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'pass', ...result.counts }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) main();
