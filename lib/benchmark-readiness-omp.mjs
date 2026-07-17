import { canonical } from './canonical.mjs';
import {
  BENCHMARK_READINESS_PROTOCOL_HASH,
  BENCHMARK_READINESS_PROTOCOL_REF,
  assertExactKeys,
  assertString,
  sealRecord,
  validateBenchmarkReadinessProtocol,
} from './benchmark-readiness.mjs';

export const OMP_CAPABILITY_DIMENSIONS = Object.freeze([
  'configuration_resolution',
  'rpc_lifecycle',
  'model_and_effort_resolution',
  'profile_discovery',
  'extensions_and_tools',
  'delegation',
  'sessions_and_cache',
  'retry_fallback_and_compaction',
  'telemetry_and_quota',
  'limits_and_failure_behavior',
]);

export const OMP_EVIDENCE_STATES = Object.freeze([
  'documented',
  'configured',
  'statically_verified',
  'historically_receipt_attested',
  'unverified',
  'unsupported',
  'conflicted',
]);

const EVIDENCE_CLASSES = new Set([
  'pinned_documentation',
  'exact_upstream_source',
  'installed_cli',
  'project_configuration',
  'project_source',
  'static_probe',
  'historical_receipt',
  'historical_failure',
]);

const SOURCE_COMMIT = '20c0a2e4101d8507e7cbbaf547baa4f9f2340b73';
const SOURCE_ROOT = `https://github.com/can1357/oh-my-pi/blob/${SOURCE_COMMIT}`;

function evidence(kind, ref, detail) {
  return { class: kind, ref, detail };
}

export function defaultOmpCapabilityRows() {
  return [
    {
      dimension: 'configuration_resolution',
      capability: 'Project YAML plus explicit CLI overlay and wrapper bindings',
      evidence_states: ['documented', 'configured', 'statically_verified'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/config-usage.md', 'Documents roots, precedence, overlays, and discovery consumers.'),
        evidence('exact_upstream_source', `${SOURCE_ROOT}/packages/coding-agent/src/config/settings.ts`, 'Exact-tag settings implementation.'),
        evidence('project_configuration', '.omp/config.yml', 'Project task, retry, model, and startup settings.'),
        evidence('static_probe', 'scripts/verify-omp-orchestration.mjs', 'Checks pinned version, profiles, launcher, and policy bindings.'),
      ],
      current_execution_attested: false,
      finding: 'Static resolution is enforceable; current process resolution is not receipt-attested by E1-055.',
      gap: 'Global/user configuration influence remains outside this zero-request observation unless disabled by the governed launcher.',
    },
    {
      dimension: 'rpc_lifecycle',
      capability: 'JSONL ready, command, event, host-tool, and shutdown lifecycle',
      evidence_states: ['documented', 'historically_receipt_attested'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/rpc.md', 'Defines ready frame, command correlation, events, and stdin-close behavior.'),
        evidence('exact_upstream_source', `${SOURCE_ROOT}/packages/coding-agent/src/modes/rpc/rpc-mode.ts`, 'Exact-tag RPC dispatch and lifecycle implementation.'),
        evidence('historical_receipt', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/delegation-summary.json', 'Retained governed executions carry independently replayed RPC receipts.'),
      ],
      current_execution_attested: false,
      finding: 'Historical RPC execution is attested; E1-055 performs no current RPC launch.',
      gap: 'Current provider transport and end-of-stream behavior remain a pre-spend gate.',
    },
    {
      dimension: 'model_and_effort_resolution',
      capability: 'Explicit provider/model and thinking-level routing',
      evidence_states: ['documented', 'configured', 'historically_receipt_attested'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/models.md', 'Documents model parsing, availability, roles, equivalence, and fallback.'),
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/settings.md', 'Documents thinking levels and runtime overrides.'),
        evidence('project_configuration', 'registry/driver-runtime-policy.json', 'Pins Sol medium for governed Driver execution.'),
        evidence('historical_receipt', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/delegation-summary.json', 'Attests only the historically executed route/profile bundles.'),
      ],
      current_execution_attested: false,
      finding: 'Only historically observed bundles are execution evidence; syntax does not admit the proposed recipient grid.',
      gap: 'Low/xhigh and common Luna/Terra/Sol recipient routes remain unadmitted and unprobed.',
    },
    {
      dimension: 'profile_discovery',
      capability: 'Exact project task-agent discovery with collision and recursion rules',
      evidence_states: ['documented', 'configured', 'statically_verified'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/task-agent-discovery.md', 'Documents source order, collisions, schemas, spawn policy, and recursion.'),
        evidence('exact_upstream_source', `${SOURCE_ROOT}/packages/coding-agent/src/task/discovery.ts`, 'Exact-tag agent discovery implementation.'),
        evidence('project_source', '.omp/agents', 'Contains only the six admitted phoenix_* profiles.'),
        evidence('static_probe', 'scripts/verify-omp-orchestration.mjs', 'Rejects unexpected profiles and route/effort drift.'),
      ],
      current_execution_attested: false,
      finding: 'The project profile set and static bindings are closed.',
      gap: 'A new experimental recipient profile remains owner-gated.',
    },
    {
      dimension: 'extensions_and_tools',
      capability: 'Explicit extension loading and active-tool restriction',
      evidence_states: ['documented', 'configured', 'statically_verified', 'historically_receipt_attested'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/extension-loading.md', 'Documents discovery, explicit paths, and load behavior.'),
        evidence('exact_upstream_source', `${SOURCE_ROOT}/packages/coding-agent/src/extensibility/extensions/loader.ts`, 'Exact-tag extension loader.'),
        evidence('project_source', '.omp/extensions/delegation-gate.ts', 'Sets task/ask only and blocks unadmitted agent names.'),
        evidence('project_source', '.omp/extensions/runtime-tool-wall.ts', 'Defines the governed RPC host-tool wall.'),
        evidence('historical_receipt', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/delegation-summary.json', 'Historical receipts bind tool and worker execution.'),
      ],
      current_execution_attested: false,
      finding: 'Interactive and governed RPC tool walls are separate and explicit.',
      gap: 'No common artifact-recipient writable tool contract is admitted.',
    },
    {
      dimension: 'delegation',
      capability: 'Exact-profile, depth-bounded, controller-gated task delegation',
      evidence_states: ['documented', 'configured', 'statically_verified', 'historically_receipt_attested'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/task-agent-discovery.md', 'Documents parent spawn and recursion constraints.'),
        evidence('project_source', 'lib/delegation-policy.mjs', 'Admits only six exact profile names.'),
        evidence('static_probe', 'scripts/verify-delegation-contracts.mjs', 'Validates role contracts and forbidden authority.'),
        evidence('historical_receipt', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/delegation-summary.json', 'Records zero- and one-worker governed outcomes.'),
      ],
      current_execution_attested: false,
      finding: 'Delegation is enforceable and historically observed, but native task output alone remains unattested.',
      gap: 'Task decomposition remains Driver-owned and is not a policy joint in E1-055.',
    },
    {
      dimension: 'sessions_and_cache',
      capability: 'Ephemeral governed sessions with separately measured cache reuse',
      evidence_states: ['documented', 'configured', 'historically_receipt_attested'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/settings.md', 'Documents session, context, compaction, and memory settings.'),
        evidence('project_configuration', 'registry/driver-runtime-policy.json', 'Disables session persistence for governed Driver runs.'),
        evidence('historical_receipt', 'knowledge-packets/kp-000-relational-foundation/evidence/omp-cache-probe.json', 'Attests cacheRead on a separate two-turn Luna probe.'),
      ],
      current_execution_attested: false,
      finding: 'Governed benchmark arms are intended to be ephemeral; cache benefit is a separate measured policy.',
      gap: 'Cache behavior for future benchmark adapters is unknown until receipt-attested execution.',
    },
    {
      dimension: 'retry_fallback_and_compaction',
      capability: 'Disabled outer retry, model fallback, session persistence, and automatic compaction',
      evidence_states: ['documented', 'configured', 'statically_verified'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/settings.md', 'Documents retry, fallback, and compaction controls.'),
        evidence('project_configuration', 'registry/driver-runtime-policy.json', 'Disables fallback and retry.'),
        evidence('project_source', 'scripts/run-governed-scout.mjs', 'Binds no-session and governed policy for receipt execution.'),
        evidence('static_probe', 'scripts/verify-omp-orchestration.mjs', 'Checks the frozen policy values.'),
      ],
      current_execution_attested: false,
      finding: 'The intended no-hidden-retry policy is static and replay-checked.',
      gap: 'A future live receipt must still attest actual request count and lifecycle.',
    },
    {
      dimension: 'telemetry_and_quota',
      capability: 'Raw usage normalization, receipt cost binding, and capacity gating',
      evidence_states: ['documented', 'historically_receipt_attested', 'unverified'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/rpc.md', 'Documents event transport used by the controller.'),
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/auth-broker-gateway.md', 'Documents usage cache behavior and authority surfaces.'),
        evidence('historical_receipt', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/cost-summary.json', 'Historical complete-cost projection from raw usage.'),
        evidence('historical_failure', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/excluded-attempts.jsonl', 'Preserves quota and provider-transport exclusions.'),
      ],
      current_execution_attested: false,
      finding: 'Historical usage is auditable; current quota and subscription spend are not known.',
      gap: 'Capacity and provider readiness must be refreshed immediately before each exact live ordinal.',
    },
    {
      dimension: 'limits_and_failure_behavior',
      capability: 'Bounded runtime, request, output, tool, authority, and fail-closed lifecycle handling',
      evidence_states: ['documented', 'configured', 'statically_verified', 'historically_receipt_attested'],
      evidence: [
        evidence('pinned_documentation', 'knowledge/omp-v16.4.6/docs/rpc.md', 'Documents malformed frames, command errors, cancellation, and shutdown.'),
        evidence('project_configuration', '.omp/config.yml', 'Sets task depth, concurrency, runtime, and request budgets.'),
        evidence('project_source', 'lib/execution-runtime.mjs', 'Owns bounded RPC lifecycle and timeout classification.'),
        evidence('static_probe', 'test/execution-runtime.test.mjs', 'Exercises provider error, missing agent_end, timeout, and steering boundaries.'),
        evidence('historical_receipt', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/delegation-summary.json', 'Historical receipts bind completed governed lifecycles and request counts.'),
        evidence('historical_failure', 'knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/excluded-attempts.jsonl', 'Nine infrastructure failure classes remain preserved.'),
      ],
      current_execution_attested: false,
      finding: 'The failure taxonomy is compiled into tests and pre-spend gates.',
      gap: 'Future benchmark-specific image, reset, and verifier failures require adapter-level classification.',
    },
  ];
}

export function safeOmpConformanceCommands() {
  return [
    { command: 'omp --version', purpose: 'Verify installed runtime identity.', side_effect_class: 'read_only_local' },
    { command: 'omp --help', purpose: 'Capture the installed top-level command and flag surface.', side_effect_class: 'read_only_local' },
    { command: 'node --no-warnings scripts/verify-omp-orchestration.mjs', purpose: 'Verify pinned docs, profiles, launcher, policy, gate, and skill mirrors.', side_effect_class: 'read_only_repository' },
    { command: 'node --no-warnings scripts/verify-delegation-contracts.mjs', purpose: 'Verify exact role contracts and delegation authority.', side_effect_class: 'read_only_repository' },
    { command: 'node --test test/execution-runtime.test.mjs test/execution-receipt.test.mjs', purpose: 'Exercise RPC lifecycle and receipt failure fixtures without OMP or provider execution.', side_effect_class: 'synthetic_local' },
  ];
}

function validateCommand(row) {
  assertExactKeys(row, ['command', 'purpose', 'side_effect_class'], 'OMP conformance command');
  assertString(row.command, 'OMP conformance command');
  assertString(row.purpose, 'OMP conformance purpose');
  if (!['read_only_local', 'read_only_repository', 'synthetic_local'].includes(row.side_effect_class)) {
    throw new Error('OMP conformance command side-effect class is invalid');
  }
  if (/(--live|\s-p\s|--print\b|\bmodels\b|\busage\b|\bauth\b|\bupdate\b|\binstall\b|\bplugin\b|\bsetup\b|\bbench\b|https?:)/i.test(row.command)) {
    throw new Error(`unsafe OMP conformance command: ${row.command}`);
  }
}

export function buildOmpCapabilityMatrix({ protocol, installedVersion, installedHelp, rows, commands, upstreamTag }) {
  const protocolErrors = validateBenchmarkReadinessProtocol(protocol);
  if (protocolErrors.length) throw new Error(`OMP matrix protocol rejected: ${protocolErrors.join('; ')}`);
  if (installedVersion.trim() !== 'omp/16.4.6' || !installedHelp.includes('omp v16.4.6')) {
    throw new Error('installed OMP identity mismatch');
  }
  if (upstreamTag.commit !== SOURCE_COMMIT || upstreamTag.tag !== 'v16.4.6') {
    throw new Error('upstream OMP tag mismatch');
  }
  if (!Array.isArray(rows) || canonical(rows.map(row => row.dimension)) !== canonical(OMP_CAPABILITY_DIMENSIONS)) {
    throw new Error('OMP capability dimensions differ from the frozen protocol');
  }
  for (const row of rows) {
    assertExactKeys(row, ['dimension', 'capability', 'evidence_states', 'evidence', 'current_execution_attested', 'finding', 'gap'], 'OMP capability row');
    if (!Array.isArray(row.evidence_states) || row.evidence_states.length === 0
      || row.evidence_states.some(state => !OMP_EVIDENCE_STATES.includes(state))) throw new Error(`invalid OMP evidence state: ${row.dimension}`);
    if (!Array.isArray(row.evidence) || row.evidence.length === 0) throw new Error(`missing OMP evidence: ${row.dimension}`);
    for (const item of row.evidence) {
      assertExactKeys(item, ['class', 'ref', 'detail'], 'OMP evidence');
      if (!EVIDENCE_CLASSES.has(item.class)) throw new Error(`invalid OMP evidence class: ${item.class}`);
      assertString(item.ref, 'OMP evidence ref');
      assertString(item.detail, 'OMP evidence detail');
    }
    if (row.current_execution_attested !== false) throw new Error('E1-055 cannot claim current OMP execution attestation');
    if (row.evidence_states.includes('historically_receipt_attested')
      && !row.evidence.some(item => item.class === 'historical_receipt')) throw new Error(`historical receipt evidence absent: ${row.dimension}`);
    if (row.evidence_states.includes('statically_verified')
      && !row.evidence.some(item => ['static_probe', 'project_source'].includes(item.class))) throw new Error(`static evidence absent: ${row.dimension}`);
  }
  if (!Array.isArray(commands) || commands.length === 0) throw new Error('OMP conformance commands are absent');
  commands.forEach(validateCommand);
  return sealRecord({
    schema_version: 1,
    kind: 'omp-capability-matrix-v1',
    protocol_ref: BENCHMARK_READINESS_PROTOCOL_REF,
    protocol_canonical_sha256: BENCHMARK_READINESS_PROTOCOL_HASH,
    installed_runtime: installedVersion.trim(),
    upstream_tag: upstreamTag,
    dimensions: rows,
    safe_commands: commands,
    current_execution_attested_count: 0,
    historically_receipt_attested_dimension_count: rows.filter(row => row.evidence_states.includes('historically_receipt_attested')).length,
    admitted_common_recipient_cells: 0,
    model_requests: 0,
    provider_requests: 0,
    route_probes: 0,
    live_execution_authorized: false,
    matrix_hash: '',
  }, 'matrix_hash');
}
