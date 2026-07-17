import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { ADMITTED_AGENTS, validateDelegation } from '../lib/delegation-policy.mjs';

const root = process.cwd();
const state = JSON.parse(readFileSync('STATE.json', 'utf8'));
const profiles = [
  'phoenix_falsifier',
  'phoenix_implementer',
  'phoenix_omp_specialist',
  'phoenix_record_auditor',
  'phoenix_scout',
  'phoenix_test_adversary',
];

test('S4d OMP verifier reports the static six-profile surface', () => {
  const output = execFileSync(process.execPath, ['scripts/verify-omp-orchestration.mjs'], {
    cwd: root,
    encoding: 'utf8',
  });
  const result = JSON.parse(output.trim());
  assert.equal(result.status, 'pass');
  assert.deepEqual(result.registered_agent_profiles.sort(), profiles);
  assert.equal(result.skill_mirror, 'byte-identical');
  assert.equal(result.reference_snapshot,
    ['candidate-pass', 'pass'].includes(state.verification?.s5?.status) ? 'verified-s5' : 'deferred-s5');
  assert.equal(result.live_requests, 0);
});

test('S4d OMP config freezes topology, routing, and retry boundaries', () => {
  const source = readFileSync('.omp/config.yml', 'utf8');
  for (const required of [
    'maxConcurrency: 3',
    'maxRecursionDepth: 1',
    'modelFallback: false',
    'openai-codex/gpt-5.6-sol',
    'openai-codex/gpt-5.6-luna',
    'openai-codex/gpt-5.6-terra',
    'checkUpdate: false',
    'setupWizard: false',
  ]) assert.match(source, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('S4d OMP profiles exactly match executable delegation policy', () => {
  const files = readdirSync('.omp/agents').filter(file => file.endsWith('.md')).sort();
  assert.deepEqual(files, profiles.map(name => `${name}.md`).sort());
  assert.deepEqual([...ADMITTED_AGENTS].sort(), profiles);
  for (const name of profiles) {
    assert.equal(validateDelegation({ agent: name }), null);
    assert.match(readFileSync(`.omp/agents/${name}.md`, 'utf8'), new RegExp(`name: ${name}`));
  }
  assert.ok(validateDelegation({ agent: 'default' }));
});

test('S4d delegation gate exposes only task and ask and blocks invalid routes', () => {
  const source = readFileSync('.omp/extensions/delegation-gate.ts', 'utf8');
  assert.match(source, /setActiveTools\(\['task', 'ask'\]\)/);
  assert.match(source, /validateDelegation/);
  assert.match(source, /block: true/);
  assert.match(source, /MYTHIPI_DELEGATION_BLOCKED/);
  assert.ok(validateDelegation({ tasks: [{ agent: 'phoenix_scout' }, { agent: 'default' }] }));
});

test('S4d runtime wall clears ambient tools and all executable references use its relocated path', () => {
  assert.match(readFileSync('.omp/extensions/runtime-tool-wall.ts', 'utf8'), /setActiveTools\(\[\]\)/);
  const references = [
    'config/e1-swe-bench-model-calibration-061.json',
    'config/e1-swe-bench-model-calibration-062.json',
    'lib/benchmark-readiness-omp.mjs',
    'scripts/audit-governed-scout-run.mjs',
    'scripts/audit-governed-think.mjs',
    'scripts/run-executable-think-task.mjs',
    'scripts/run-governed-think.mjs',
  ];
  for (const relative of references) {
    const source = readFileSync(relative, 'utf8');
    assert.match(source, /\.omp\/extensions\/runtime-tool-wall\.ts/);
    assert.doesNotMatch(source, /scripts\/runtime-tool-wall\.ts/);
  }
});

test('S4d launchers and runtime registries bind exact OMP and canonical roles', () => {
  const launcher = readFileSync('scripts/run-omp.ps1', 'utf8');
  for (const required of ['16.4.6', "--model 'openai-codex/gpt-5.6-sol'", "--tools 'task,ask'", '--no-session']) {
    assert.ok(launcher.includes(required));
  }
  assert.match(readFileSync('scripts/run-omp.cmd', 'utf8'), /run-omp\.ps1/);
  const runtime = JSON.parse(readFileSync('registry/runtime-policy.json', 'utf8'));
  const driver = JSON.parse(readFileSync('registry/driver-runtime-policy.json', 'utf8'));
  assert.equal(runtime.role_contract, '.omp/agents/phoenix_scout.md');
  assert.equal(driver.role_contract, 'registry/paired-driver-role.md');
  for (const policy of [runtime, driver]) {
    assert.equal(policy.runtime_version, '16.4.6');
    assert.equal(policy.controller_extension, '.omp/extensions/runtime-tool-wall.ts');
    assert.equal(policy.model_fallback, false);
    assert.equal(policy.auto_retry, false);
  }
});

test('S4d phoenix-think canonical skill and OMP mirror remain byte-identical', () => {
  for (const relative of ['SKILL.md', 'agents/openai.yaml', 'references/pipeline.md']) {
    const canonical = readFileSync(`.agents/skills/phoenix-think/${relative}`);
    const mirror = readFileSync(`.omp/skills/phoenix-think/${relative}`);
    assert.deepEqual(mirror, canonical);
  }
  const skill = readFileSync('.agents/skills/phoenix-think/SKILL.md', 'utf8');
  assert.match(skill, /`constitution\.md`/);
  assert.doesNotMatch(skill, /docs\/constitution\.md/);
});
