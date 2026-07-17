import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { ADMITTED_AGENTS, validateDelegation } from '../lib/delegation-policy.mjs';

const root = process.cwd();
const agentsRoot = path.join(root, '.omp', 'agents');
const expected = {
  phoenix_scout: ['openai-codex/gpt-5.6-luna', 'medium'],
  phoenix_implementer: ['openai-codex/gpt-5.6-luna', 'high'],
  phoenix_falsifier: ['openai-codex/gpt-5.6-terra', 'high'],
  phoenix_test_adversary: ['openai-codex/gpt-5.6-terra', 'high'],
  phoenix_record_auditor: ['openai-codex/gpt-5.6-terra', 'high'],
  phoenix_omp_specialist: ['openai-codex/gpt-5.6-luna', 'max'],
};
const errors = [];
const files = (await readdir(agentsRoot)).filter(file => file.endsWith('.md')).sort();
if (files.length !== Object.keys(expected).length) errors.push(`expected ${Object.keys(expected).length} agent files, found ${files.length}`);
for (const file of files) if (!(file.replace(/\.md$/, '') in expected)) errors.push(`unadmitted agent profile: ${file}`);
for (const [name, [model, thinking]] of Object.entries(expected)) {
  const text = await readFile(path.join(agentsRoot, `${name}.md`), 'utf8');
  if (!text.includes(`name: ${name}`) || !text.includes(model) || !text.includes(`thinkingLevel: ${thinking}`)) {
    errors.push(`${name}: identity, model, or thinking differs`);
  }
}

const config = await readFile(path.join(root, '.omp', 'config.yml'), 'utf8');
for (const required of [
  'maxConcurrency: 3', 'maxRecursionDepth: 1', 'modelFallback: false',
  'openai-codex/gpt-5.6-sol', 'openai-codex/gpt-5.6-luna', 'openai-codex/gpt-5.6-terra',
  'checkUpdate: false', 'setupWizard: false',
]) if (!config.includes(required)) errors.push(`OMP config missing ${required}`);

const launcher = await readFile(path.join(root, 'scripts', 'run-omp.ps1'), 'utf8');
for (const required of [
  "--model 'openai-codex/gpt-5.6-sol'", '--thinking medium', "--tools 'task,ask'",
  '--no-session', 'delegation-gate.ts',
]) if (!launcher.includes(required)) errors.push(`launcher missing ${required}`);
const cmdLauncher = await readFile(path.join(root, 'scripts', 'run-omp.cmd'), 'utf8');
if (!cmdLauncher.includes('run-omp.ps1')) errors.push('Windows launcher does not bind run-omp.ps1');

const gate = await readFile(path.join(root, '.omp', 'extensions', 'delegation-gate.ts'), 'utf8');
for (const required of ["setActiveTools(['task', 'ask'])", 'validateDelegation', 'block: true', 'MYTHIPI_DELEGATION_BLOCKED']) {
  if (!gate.includes(required)) errors.push(`delegation gate missing enforcement: ${required}`);
}
const wall = await readFile(path.join(root, '.omp', 'extensions', 'runtime-tool-wall.ts'), 'utf8');
if (!wall.includes('setActiveTools([])')) errors.push('runtime tool wall does not clear ambient tools');
if ([...ADMITTED_AGENTS].sort().join(',') !== Object.keys(expected).sort().join(',')) {
  errors.push('executable delegation policy differs from admitted profiles');
}
for (const name of Object.keys(expected)) if (validateDelegation({ agent: name }) !== null) errors.push(`delegation policy rejects admitted agent: ${name}`);
for (const input of [{}, { agent: 'default' }, { agent: 'scout' }, { tasks: [{ agent: 'phoenix_scout' }, { agent: 'default' }] }]) {
  if (!validateDelegation(input)) errors.push(`delegation policy admitted invalid route: ${JSON.stringify(input)}`);
}

const runtimePolicy = JSON.parse(await readFile(path.join(root, 'registry', 'runtime-policy.json'), 'utf8'));
const driverPolicy = JSON.parse(await readFile(path.join(root, 'registry', 'driver-runtime-policy.json'), 'utf8'));
for (const [label, policy] of [['worker', runtimePolicy], ['driver', driverPolicy]]) {
  if (policy.runtime_version !== '16.4.6' || policy.provider !== 'openai-codex'
      || policy.session_persistence !== false || policy.auto_retry !== false
      || policy.model_fallback !== false || policy.controller_extension !== '.omp/extensions/runtime-tool-wall.ts') {
    errors.push(`${label} runtime policy differs`);
  }
  const relative = policy.role_contract;
  if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.startsWith('../')
      || !existsSync(path.join(root, relative))) errors.push(`${label} role contract is unavailable`);
}
if (runtimePolicy.profile !== 'phoenix_scout' || runtimePolicy.model !== 'gpt-5.6-luna'
    || driverPolicy.profile !== 'driver' || driverPolicy.model !== 'gpt-5.6-sol') {
  errors.push('worker or Driver route differs');
}

const instructions = await readFile(path.join(root, 'AGENTS.md'), 'utf8');
for (const boundary of ['only `phoenix_scout`', 'project-owned delegation', 'receipt-producing RPC runtime', 'never authority']) {
  if (!instructions.includes(boundary)) errors.push(`AGENTS.md missing authority boundary: ${boundary}`);
}
const canonicalSkillRoot = path.join(root, '.agents', 'skills', 'phoenix-think');
const mirrorSkillRoot = path.join(root, '.omp', 'skills', 'phoenix-think');
for (const relative of ['SKILL.md', 'references/pipeline.md', 'agents/openai.yaml']) {
  const canonicalBytes = await readFile(path.join(canonicalSkillRoot, relative));
  const mirrorBytes = await readFile(path.join(mirrorSkillRoot, relative));
  if (!canonicalBytes.equals(mirrorBytes)) errors.push(`OMP phoenix-think mirror differs: ${relative}`);
}
const thinkSkill = await readFile(path.join(canonicalSkillRoot, 'SKILL.md'), 'utf8');
for (const required of ['`constitution.md`', 'phoenix_omp_specialist', 'label every worker result unattested']) {
  if (!thinkSkill.includes(required)) errors.push(`phoenix-think missing adapted boundary: ${required}`);
}
if (thinkSkill.includes('docs/constitution.md')) errors.push('phoenix-think retains the v1 constitution path');

for (const relative of ['scripts/run-governed-scout.mjs', 'scripts/run-governed-slice.mjs', 'scripts/run-governed-think.mjs']) {
  const text = await readFile(path.join(root, relative), 'utf8');
  if (!text.includes('SIGNED_MEASUREMENT_LANE_REQUIRED')) errors.push(`${relative}: live lane guard is absent`);
}
const scoutRunner = await readFile(path.join(root, 'scripts', 'run-governed-scout.mjs'), 'utf8');
const thinkRunner = await readFile(path.join(root, 'scripts', 'run-governed-think.mjs'), 'utf8');
if (!scoutRunner.includes('--task requires an explicit') || scoutRunner.includes("taskInput || 'config/")) {
  errors.push('governed scout does not require an explicit task');
}
if (!thinkRunner.includes('--protocol requires an explicit') || thinkRunner.includes(" : 'config/e1-think")) {
  errors.push('governed THINK does not require an explicit protocol');
}

let referenceSnapshot = 'deferred-s5';
const referenceRoot = path.join(root, 'knowledge', 'omp-v16.4.6');
if (existsSync(path.join(referenceRoot, 'manifest.json'))) {
  const manifest = JSON.parse(await readFile(path.join(referenceRoot, 'manifest.json'), 'utf8'));
  if (manifest.version !== '16.4.6' || manifest.source_commit !== '20c0a2e4101d8507e7cbbaf547baa4f9f2340b73') {
    errors.push('OMP reference snapshot provenance differs');
  }
  for (const entry of manifest.files || []) {
    const bytes = await readFile(path.join(referenceRoot, entry.path));
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (bytes.length !== entry.bytes || digest !== entry.sha256) errors.push(`OMP reference snapshot changed: ${entry.path}`);
  }
  referenceSnapshot = 'verified-s5';
} else {
  const state = JSON.parse(await readFile(path.join(root, 'STATE.json'), 'utf8'));
  if (state.verification?.s4?.s4d?.s5_snapshot_available !== false) errors.push('STATE claims an unavailable OMP snapshot');
}

if (errors.length > 0) throw new Error(errors.join('\n'));
process.stdout.write(`${JSON.stringify({
  status: 'pass',
  driver: 'openai-codex/gpt-5.6-sol',
  thinking: 'medium',
  driver_tools: ['task', 'ask'],
  registered_agent_profiles: Object.keys(expected),
  skill_mirror: 'byte-identical',
  reference_snapshot: referenceSnapshot,
  live_requests: 0,
})}\n`);
