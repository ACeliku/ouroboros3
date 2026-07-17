import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  OUTCOME_EXPOSED_SWE_TASKS,
  OUTCOME_EXPOSED_TB_TASKS,
  SWE_DATASET_REVISION,
  SWE_HARNESS_COMMIT,
  TASK_SUBSTRATE_SEED,
  TASK_SUBSTRATE_VERSION,
  TB_SOURCE_COMMIT,
  buildRecipientRouteCensus,
  buildRewardBlindSlice,
} from '../lib/delegation-task-substrate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packetRoot = 'packets/kp-007-phase-c-sanitizer-repair';
const substrateRef = `${packetRoot}/evidence/task-substrate-v1`;
const roleRef = 'registry/artifact-recipient-role-v1.md';
const policyRef = 'registry/artifact-recipient-runtime-policy-v1.json';
const artifactNames = Object.freeze([
  'tb-eligible-frame.json',
  'tb-slice.json',
  'swe-eligible-frame.json',
  'swe-slice.json',
  'recipient-route-census.json',
]);

async function readJson(relative) {
  return JSON.parse(await readFile(path.join(root, relative), 'utf8'));
}

function same(left, right) {
  return canonical(left) === canonical(right);
}

export async function verifyDelegationTaskSubstrate() {
  const [manifest, tbFrame, tbSlice, sweFrame, sweSlice, census, roleBytes, policy] = await Promise.all([
    readJson(`${substrateRef}/manifest.json`),
    readJson(`${substrateRef}/tb-eligible-frame.json`),
    readJson(`${substrateRef}/tb-slice.json`),
    readJson(`${substrateRef}/swe-eligible-frame.json`),
    readJson(`${substrateRef}/swe-slice.json`),
    readJson(`${substrateRef}/recipient-route-census.json`),
    readFile(path.join(root, roleRef)),
    readJson(policyRef),
  ]);

  const replayedTb = buildRewardBlindSlice({
    frame: tbFrame,
    excludedTaskIds: OUTCOME_EXPOSED_TB_TASKS,
  });
  const replayedSwe = buildRewardBlindSlice({
    frame: sweFrame,
    excludedTaskIds: OUTCOME_EXPOSED_SWE_TASKS,
  });
  if (!same(replayedTb, tbSlice) || !same(replayedSwe, sweSlice)) {
    throw new Error('ported reward-blind slice replay differs');
  }

  const replayedCensus = buildRecipientRouteCensus({ policy, roleBytes });
  if (!same(replayedCensus, census) || census.row_count !== 12
      || census.admitted_common_recipient_cells !== 2 || census.live_route_probes !== 0) {
    throw new Error('ported recipient route census replay differs');
  }

  const artifactBytes = await Promise.all(artifactNames.map(name => readFile(path.join(root, substrateRef, name))));
  const expectedArtifacts = artifactNames.map((name, index) => ({
    ref: `evidence/task-substrate-v1/${name}`,
    bytes: artifactBytes[index].length,
    sha256: sha256(artifactBytes[index]),
  }));
  if (manifest.schema_version !== 1
      || manifest.kind !== 'delegation-campaign-task-substrate-manifest-v1'
      || manifest.implementation_version !== TASK_SUBSTRATE_VERSION
      || manifest.selection_seed !== TASK_SUBSTRATE_SEED
      || manifest.tb_source_commit !== TB_SOURCE_COMMIT
      || manifest.swe_dataset_revision !== SWE_DATASET_REVISION
      || manifest.swe_harness_commit !== SWE_HARNESS_COMMIT
      || manifest.model_requests !== 0 || manifest.provider_requests !== 0
      || manifest.docker_runs !== 0 || !same(manifest.artifacts, expectedArtifacts)
      || manifest.manifest_hash !== hashObject(manifest, ['manifest_hash'])) {
    throw new Error('ported task-substrate manifest differs');
  }
  if (!same(manifest.summary, {
    tb_frame_tasks: 89,
    swe_frame_tasks: 500,
    main_tasks_per_domain: 10,
    ordered_reserves_per_domain: 10,
    outcome_exposed_tb_excluded: 10,
    outcome_exposed_swe_excluded: 1,
    statically_admitted_recipient_cells: 2,
    live_receipt_verified_recipient_cells: 0,
  })) throw new Error('ported task-substrate summary differs');

  return {
    status: 'verified',
    packet: packetRoot,
    manifest_hash: manifest.manifest_hash,
    swe_sample_hash: sweSlice.sample_hash,
    tb_sample_hash: tbSlice.sample_hash,
    recipient_census_hash: census.census_hash,
    model_requests: 0,
    provider_requests: 0,
    docker_runs: 0,
  };
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) {
  const args = process.argv.slice(2);
  if (!same(args, ['--verify'])) throw new Error('usage: node scripts/build-delegation-task-substrate.mjs --verify');
  process.stdout.write(`${canonical(await verifyDelegationTaskSubstrate())}\n`);
}
