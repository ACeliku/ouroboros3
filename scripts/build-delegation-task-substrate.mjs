import { spawnSync } from 'node:child_process';
import {
  mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile,
} from 'node:fs/promises';
import os from 'node:os';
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
  buildSweEligibleFrame,
  buildTbEligibleFrame,
  parseTbTaskManifest,
} from '../lib/delegation-task-substrate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = path.join(root, 'knowledge-packets', 'kp-008-task-substrate', 'evidence', 'task-substrate-v1');
const tbRoot = path.join(root, 'runtime', 'terminal-bench-2');
const sweIndexRef = 'knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/dataset-task-index.json';
const roleRef = 'config/artifact-recipient-role-v1.md';
const policyRef = 'config/artifact-recipient-runtime-policy-v1.json';

if (process.argv.includes('--live')) throw new Error('task-substrate builder is zero-model; --live is forbidden');

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function artifact(ref, bytes) {
  return { ref, bytes: bytes.length, sha256: sha256(bytes) };
}

async function loadTbRows() {
  const head = git(tbRoot, ['rev-parse', 'HEAD']);
  if (head !== TB_SOURCE_COMMIT) throw new Error('TB checkout commit drift');
  if (git(tbRoot, ['status', '--short'])) throw new Error('TB checkout is dirty');
  const entries = (await readdir(tbRoot, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && entry.name !== '.git')
    .map(entry => entry.name)
    .sort();
  const rows = [];
  for (const taskId of entries) {
    const manifestBytes = await readFile(path.join(tbRoot, taskId, 'task.toml'));
    const parsed = parseTbTaskManifest(manifestBytes.toString('utf8'));
    const treeLine = git(tbRoot, ['ls-tree', 'HEAD', taskId]);
    const match = treeLine.match(/^040000 tree ([a-f0-9]{40})\t(.+)$/);
    if (!match || match[2] !== taskId) throw new Error(`TB tree identity missing: ${taskId}`);
    rows.push({
      task_id: taskId,
      source_tree_oid: match[1],
      task_manifest_sha256: sha256(manifestBytes),
      ...parsed,
    });
  }
  return rows;
}

async function build() {
  const packet = JSON.parse(await readFile(path.join(root, 'knowledge-packets', 'kp-008-task-substrate', 'packet.json')));
  const sweIndex = JSON.parse(await readFile(path.join(root, sweIndexRef)));
  const tbFrame = buildTbEligibleFrame({ sourceCommit: TB_SOURCE_COMMIT, taskRows: await loadTbRows() });
  const sweFrame = buildSweEligibleFrame(sweIndex);
  const tbSlice = buildRewardBlindSlice({
    frame: tbFrame,
    excludedTaskIds: OUTCOME_EXPOSED_TB_TASKS,
  });
  const sweSlice = buildRewardBlindSlice({
    frame: sweFrame,
    excludedTaskIds: OUTCOME_EXPOSED_SWE_TASKS,
  });
  const roleBytes = await readFile(path.join(root, roleRef));
  const policyBytes = await readFile(path.join(root, policyRef));
  const policy = JSON.parse(policyBytes);
  const routeCensus = buildRecipientRouteCensus({ policy, roleBytes });
  const values = new Map([
    ['tb-eligible-frame.json', tbFrame],
    ['tb-slice.json', tbSlice],
    ['swe-eligible-frame.json', sweFrame],
    ['swe-slice.json', sweSlice],
    ['recipient-route-census.json', routeCensus],
  ]);
  const files = [...values].map(([name, value]) => [name, jsonBytes(value)]);
  const manifest = {
    schema_version: 1,
    kind: 'delegation-campaign-task-substrate-manifest-v1',
    implementation_version: TASK_SUBSTRATE_VERSION,
    repository_baseline_commit: packet.source_commit,
    selection_seed: TASK_SUBSTRATE_SEED,
    tb_source_commit: TB_SOURCE_COMMIT,
    swe_dataset_revision: SWE_DATASET_REVISION,
    swe_harness_commit: SWE_HARNESS_COMMIT,
    model_requests: 0,
    provider_requests: 0,
    docker_runs: 0,
    artifacts: files.map(([name, bytes]) => artifact(`evidence/task-substrate-v1/${name}`, bytes)),
    summary: {
      tb_frame_tasks: tbFrame.task_count,
      swe_frame_tasks: sweFrame.task_count,
      main_tasks_per_domain: tbSlice.main_size,
      ordered_reserves_per_domain: tbSlice.reserve_size,
      outcome_exposed_tb_excluded: tbSlice.excluded_outcome_exposed_task_ids.length,
      outcome_exposed_swe_excluded: sweSlice.excluded_outcome_exposed_task_ids.length,
      statically_admitted_recipient_cells: routeCensus.admitted_common_recipient_cells,
      live_receipt_verified_recipient_cells: 0,
    },
    manifest_hash: '',
  };
  manifest.manifest_hash = hashObject(manifest, ['manifest_hash']);
  files.push(['manifest.json', jsonBytes(manifest)]);
  const parent = path.dirname(outputRoot);
  await mkdir(parent, { recursive: true });
  const temporary = await mkdtemp(path.join(parent, '.task-substrate-v1-'));
  try {
    for (const [name, bytes] of files) await writeFile(path.join(temporary, name), bytes, { flag: 'wx' });
    await rm(outputRoot, { recursive: true, force: true });
    await rename(temporary, outputRoot);
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
  process.stdout.write(`${canonical({
    status: 'generated',
    output: path.relative(root, outputRoot).replaceAll('\\', '/'),
    manifest_hash: manifest.manifest_hash,
    tb_main: tbSlice.selected.filter(row => row.disposition === 'main').map(row => row.task_id),
    swe_main: sweSlice.selected.filter(row => row.disposition === 'main').map(row => row.task_id),
    recipient_cells: routeCensus.rows.filter(row => row.common_recipient_contract_admitted).map(row => row.cell_id),
  })}\n`);
}

await build();
