# Delegation Function Space

## Status and claim boundary

This Phase A packet is the canonical vocabulary and measurement crosswalk for
the delegation-function research program. It binds existing functions, profiles,
policy joints, event gates, receipts, controls, and research questions. It is a
design note, not an experiment protocol or empirical result.

Nothing here admits a route, profile, task, benchmark, artifact, estimator,
schema change, model request, or live run. The deferred E1-054 proposal remains
deferred. A future E1-064 amendment may adopt the candidate telemetry below
only through a separate frozen protocol and owner-visible decision.

Phoenix has not generated an artifact bank or executed matched, crossed, or
null artifact-transfer arms. The retained SWE-bench model request is a
plumbing-only observation with a history-contamination caveat, not capability
evidence.

## Typed production chain

Phoenix treats delegation as a typed cognitive production chain:

```text
task
-> Driver problem representation and decomposition
-> contract, context, route, tool, effort, and budget compilation
-> bounded worker execution
-> typed artifact or candidate return
-> Driver admission, integration, repair, rejection, or escalation
-> protected verification
-> trajectory review and knowledge consolidation
-> evaluate the orchestration decision
```

The Driver retains authority throughout. Workers transform bounded inputs into
evidence or implementations; they do not select routes, expand authority,
accept their own results, or make final claims.

The existing event gate vocabulary and registry decision-gate vocabulary are
related but not identical. This crosswalk binds them without renaming either:

| Production function | Event gate | Registry decision gate |
|---|---|---|
| Represent the problem | `problem_representation` | none |
| Decompose the task | `decomposition` | none |
| Retrieve knowledge | `knowledge_retrieval` | `context_compilation` |
| Decide whether to scout | `scouting_decision` | `execution_topology` |
| Compile contract/context | `context_compilation` | `contract_compilation`, `context_compilation` |
| Select executor | `worker_selection` | `worker_selection`, `reasoning_budget_selection` |
| Select tools/budget | `worker_selection` | `tool_authority`, `budget_allocation` |
| Execute graph | `execution` | `execution_topology`, `state_reuse` |
| Verify/dispose | `verification`, `acceptance_escalation` | `accept_verify_repair_escalate` |
| Review/evaluate | `trajectory_review` | none |
| Consolidate | `knowledge_consolidation` | none |

## Factors and frozen joints

Six causal factors bind to the existing D1-D9 vocabulary:

| Factor | Existing joint binding | Meaning |
|---|---|---|
| Context packet | `D1_context` | Selected content, ordering, exclusions, and artifact admission |
| Contract | `D2_instructions` | Objective, role instructions, deliverable, and acceptance specificity |
| Executor | `D3_model_routing`, `D4_effort_routing`, `D5_tools` | Route, effort, and authority |
| Resource envelope | `D6_budgets` | Context, output, request, tool, time, and cost bounds |
| Topology | `D7_topology_and_delegation` | Profile selection, launch authority, fan-out, order, and depth |
| Admission and repair | `D8_disposition_verification_repair` | Accept, verify, repair, reject, or escalate |

`D9_session_and_cache` controls compatible state reuse around the chain. The
return interface is not a new joint. Its semantics belong to D2 and its size
and execution ceilings belong to D6. Existing controls include the registered
`required_output`, `output_budget_chars`, and artifact-schema caps.

Luna, Terra, and Sol are categorical routes. Low, medium, high, and xhigh are
categorical task-solving effort values. Neither names, effort labels, nor
tariffs establish a capability order. `max` is in live use only for the narrow
`phoenix_omp_specialist` substrate role and is outside the proposed outcome
grid unless separately admitted.

## Function and evidence bindings

Every governed worker receipt already binds actual route, role-contract hash,
contract hash, context-manifest and context hashes, tools and authority hashes,
observed tools, per-call argument and result hashes, output budget and result,
raw lifecycle events, and provider usage. These common bindings make the
following function-specific questions reconstructable.

Exact profile frontmatter bundles are:

```text
phoenix_scout:
  model: gpt-5.6-luna
  effort: medium
  tools: read, grep, glob, lsp, web_search, yield
phoenix_implementer:
  model: gpt-5.6-luna
  effort: high
  tools: read, grep, glob, lsp, bash, edit, write, yield
phoenix_falsifier:
  model: gpt-5.6-terra
  effort: high
  tools: read, grep, glob, lsp, yield
phoenix_test_adversary:
  model: gpt-5.6-terra
  effort: high
  tools: read, grep, glob, lsp, bash, edit, write, yield
phoenix_record_auditor:
  model: gpt-5.6-terra
  effort: high
  tools: read, grep, glob, yield
phoenix_omp_specialist:
  model: gpt-5.6-luna
  effort: max
  tools: read, grep, glob, lsp, web_search, yield
```

| Function alias | Exact profile | Joints | Output control |
|---|---|---|---|
| Epistemic acquisition | `phoenix_scout` | D1-D7 | Evidence handles and downstream utility |
| Constructive transformation | `phoenix_implementer` | D2-D7 | Candidate plus protected verifier |
| Adversarial challenge | `phoenix_falsifier` | D2-D8 | Known-outcome candidate or downstream disposition |
| Specification testing | `phoenix_test_adversary` | D2-D8 | Test-validity trace plus protected verifier |
| Evidentiary governance | `phoenix_record_auditor` | D8 | Deterministic replay baseline |
| Substrate diagnosis | `phoenix_omp_specialist` | D3-D6, D9 | Pinned documentation and runtime telemetry |
| Executive compilation/integration | Driver | Driver gates | Protected verifier and eventual task utility |

The profile names above denote current implementation bundles, not pure role
effects. Changing from scout to implementer also changes instructions, model
effort, tools, authority, and output type. Deployment may compare exact profile
bundles. A causal role or model claim must freeze the other components.

The outcome tensor covers only the four task-solving profiles: scout,
implementer, falsifier, and test adversary. Record auditing and OMP substrate
diagnosis are evaluated as governance and infrastructure functions outside the
task-outcome tensor.

## Authority-stage gating

The roadmap's E1-E4 stages limit which questions can be answered without an
authority change.

`E1 read-only scout class`
: Q0 plus scout acquisition-contract, context, effort, artifact-cap, and
  deterministic-substitution questions.

`E2 bounded write flow`
: Implementer contracts, implementation workers, candidate mutations, and
  their protected outcomes.

`E3 bounded topology`
: Multi-profile graphs, repair loops, and topology interactions.

`E4 recorded Driver seat`
: Driver-model or Driver-effort effects on representation, decomposition,
  compilation, and integration.

Q1 over scout-class acquisition contracts is E1-compatible and measures only
evidence-acquisition specification. Q1 over implementer contracts requires E2.
Q7 requires E3. Before E4, Sol remains the fixed constitutional Driver;
candidate contracts authored by other routes are artifacts, not replacement
Driver authority.

## Function-specific controls

One placebo is not valid for every function.

`Evidence artifact`
: Use matched, reward-blind crossed genuine, and null context. Do not use a
  synthetic weak sham or complete answer injection.

`Contract compilation`
: Use a prospectively frozen ablation ladder over task-specific diagnosis,
  decomposition detail, and acceptance specificity. A crossed wrong-task
  contract is an obedience test, not a placebo.

`Context selection`
: Use minimal task state, fixed selected context, and bounded full eligible
  context. Protected tests and outcome-informed selection are forbidden.

`Worker execution`
: Hold contract, context, tools, authority, and budget fixed across categorical
  route or effort cells. Do not call profile bundles pure model effects.

`Falsification and test generation`
: Use candidates with controller-known pass/fail outcomes and hidden protected
  verification. Model-judged correctness is not ground truth.

`Admission and integration`
: Use the same artifact with frozen admission alternatives and protected
  outcome verification. Workers cannot accept their own results.

`Record and policy audit`
: Use deterministic schema, hash, replay, or rule baselines. Do not spend model
  inference on ceremony where code is sufficient.

`Topology`
: Compare no launch, one bounded role, and a prospectively frozen sparse graph.
  Unbounded swarms and outcome-selected fan-out are invalid controls.

A contract ablation must preserve the constitutional minimum: explicit
objective, bounded authority, completion criteria, evidence requirement,
budget, verifier, stopping rule, and escalation condition. It may replace
task-specific diagnosis, steps, or acceptance detail with a prospectively
defined generic minimum, but it may not create an invalid delegation merely to
form a control.

## Research questions and identification

### Q0. Task-specific information value

Holding recipient, effort, contract, tools, budget, verifier, and stopping rule
fixed, does a matched receipt-bound scout artifact outperform crossed genuine
and null context? This is the approved first scientific object and changes only
D1. It is the cheapest disconfirmation of the premise that specialist
information survives the delegation interface.

### Q1. Contract compilation

Holding task, matched information base, worker route, effort, tools, authority,
budget, and verifier fixed, does contract specificity or author condition
change verified downstream utility? Every author cell must receive the same
task plus the same matched scout artifact. Otherwise understanding quality and
specification quality are a product-bundle effect.

Control: the constitutional-minimum ablation ladder. Existing outcome-exposed
tasks may calibrate the ladder; a claim requires fresh confirmation tasks.

### Q2. Context sufficiency

Holding contract and executor fixed, what is the smallest eligible context that
preserves outcome? Compare prospectively selected context with task-minimum and
bounded-full controls. For evidence artifacts, matched versus crossed remains
the specificity contrast. Protected or outcome-informed content is forbidden.

### Q3. Role-specific route and effort response

Holding function, contract, context, tools, authority, budget, and verifier
fixed, how do categorical model and effort cells change accuracy and complete
cost? No route or effort ordering is assumed. Current exact profiles are bundle
observations until common function contracts are separately admitted.

### Q4. Return-interface compression

Holding semantic source material and recipient fixed, how much downstream value
survives a prospectively changed structured-output cap or representation? This
is a D2/D6 sub-surface, not a new joint. Compare admitted visible artifacts,
never hidden chain of thought.

### Q5. Capability placement

At matched complete cost, is marginal resource more valuable in Driver
compilation, worker execution, or Driver integration? Contrasts use the frozen
ten-component cost vector, not nominal effort labels. Any missing component is
`unknown`, not zero.

### Q6. Routing

Can a frozen rule choose direct work or an exact profile/model/effort action
from pre-outcome features with lower regret than fixed routing? Calibration
requires full-information task blocks or known action propensities. Each choice
must record the feature vector, admitted action set, chosen action, policy
version, and predicted cost before outcome. Without those records, routing
regret is not identifiable later.

### Q7. Topology

When do sparse graphs such as scout-to-implementer or implementer-to-falsifier
beat direct execution or one-role controls? Component roles should first have
individual evidence. Task decomposability, sequential dependence, tool demand,
and integration cost are prespecified moderators, not post-hoc explanations.

### Q8. Deterministic substitution

Which functions should use no model? A model must beat an admitted code-first
schema, hash, replay, verifier, routing-rule, or static-analysis baseline after
complete cost to retain that function. Deterministic checks remain outside the
mutation surface.

## Linked response surfaces

Phoenix does not require one infeasible Cartesian tensor. It maintains linked
task-blocked projections:

```text
contract_surface[author_condition, contract_ablation, role, task]
worker_surface[role, route, effort, contract_class, context_policy, task]
integration_surface[recipient, effort, artifact_type, admission_policy, task]
policy_surface[topology, routing_policy, benchmark, task]
```

Task is the independent unit. Repeated arms, recipient cells, and stages within
a task are correlated observations. The paper tensor is an end-to-end effect,
cost, and uncertainty projection over canonical records, not a store of task
solutions. Marginal arm lift and paired McNemar discordance remain distinct
estimands.

Calibration may screen cells only under a frozen rule. Outcome-exposed tasks
cannot silently become confirmation evidence. Fresh, prospectively sampled
tasks are required for confirmatory claims. Capability-placement comparisons
are cost-matched; profile, route, effort, or topology comparisons otherwise
retain their explicit bundle scope.

## Candidate Driver-boundary telemetry

Constitution section 3 already requires every governed gate to record state,
available actions, selected action, policy version, predicted economics, human
correction, direct use, attributable downstream cost, local outcome, and
eventual task utility. The records below are candidate schema fulfillment of
that existing requirement, not optional instrumentation or new scientific
treatments.

The existing D7 registry also requires delegation decision, worker receipt,
worker result disposition, integration, and reward. A future live amendment
should map both requirements into these pre-outcome and post-return records
without changing Q0:

`task_feature_record`
: Before route selection: gate state, task risk, specialist-information need,
  estimated worker cost, verifier availability, decomposability, sequential
  dependence, and tool need.

`action_set_record`
: Before selection: exact admitted direct, profile, model, effort, and topology
  actions with stable treatment IDs.

`decomposition_record`
: Before launch: bounded work graph, dependencies, and unresolved uncertainty.

`contract_selection_record`
: Before launch: candidate contract IDs, selected contract, contract hash, and
  fixed information-base hash.

`context_selection_record`
: Before launch: eligible context set, selected manifest, exclusions, and token
  count.

`routing_record`
: Before outcome: selected action, policy version, predicted cost and value,
  uncertainty, and selection propensity when randomized.

`disposition_record`
: After artifact generation but before any recipient outcome: artifact ID and
  hash, yes/no content-admission disposition, reason, review duration, reviewer
  route or human reference, and explicit confirmation that the artifact was not
  edited and no protected verifier result was observed.

`admission_trace`
: After worker return but before integration: artifact ID and hash, schema and
  provenance checks, admitted or rejected status, and reason.

`integration_record`
: Before final verification: use, partial use, rejection, repair, or escalation;
  direct and attributable downstream cost; human-correction reference; local
  outcome when known; and eventual task utility when later disposed.

`discordance` remains reserved for the paired McNemar statistic. Driver-side
records use `admission_trace`, `disposition_record`, or the exact existing D7
telemetry names.

These names are candidate schema fields only. Existing receipts already bind
execution identity and artifacts. Adopting new ledger or projection fields
requires a separately frozen schema amendment, hostile tests, and owner-visible
approval.

## Current empirical boundary

The ten-pair product pilot observed three scout, four falsifier, and one
implementer launches, with four zero-worker tasks. Worker provider cost was
USD 0.9255972. Adaptive OMP succeeded on 9/10 tasks and native Codex on 8/10;
the exact two-sided McNemar p-value is 1.0. The adaptive/native mean complete-
cost ratio under the frozen projection is 0.8852680307075538.

Those are product-bundle observations. Worker counterfactual necessity remains
unknown, and neither tariffs nor those pilot outcomes validate a capability
ordering. Frozen normalized input/output rates per million tokens are Luna
1/6, Terra 2.5/15, and Sol 5/30 USD. They establish Luna at one fifth and Terra
at one half of Sol's normalized rates, not their task capability.

The artifact-transfer design remains unexecuted. The E1-044 route census
admitted zero of twelve candidate common-recipient cells, and E1-054 remains
deferred. The retained SWE-bench calibration proves one candidate and verifier
path only; its post-base repository history contamination excludes it from
capability or benchmark evidence.

## CLAIMS

- Delegation is a typed production chain whose contract, context, executor,
  resource, topology, return, and admission surfaces must not be conflated.
- The six causal factors bind to existing D1-D9 joints; no new joint vocabulary
  is introduced here.
- Function classes require different controls: derangement for evidence,
  ablation for contracts, known outcomes for evaluators, and code baselines for
  deterministic functions.
- Model and effort values remain categorical unless an explicit routing policy
  is the treatment.
- Driver-boundary features, action sets, choices, and propensities must be
  recorded pre-outcome for later routing-regret analysis.
- The linked response surfaces preserve the paper tensor as an end-to-end
  projection without requiring a full Cartesian execution grid.
- This note changes no protocol, route, profile, schema, or live authorization.

## EVIDENCE

- Driver authority, decision trajectory, contract minimum, and complete cost:
  `docs/constitution.md`.
- Frozen joint IDs, treatment semantics, telemetry, features, priority, and
  categorical model/effort rule:
  `knowledge-packets/kp-002-delegation-economics/evidence/benchmark-readiness-v1/policy-joint-registry.json`
  (registry hash `a6c5a3397ce0985881b782a3698e83e04865004710d3372ee03e104fbf5466eb`).
- Event gate vocabulary:
  `knowledge-packets/kp-002-delegation-economics/contracts/event.schema.json`.
- Receipt bindings:
  `knowledge-packets/kp-002-delegation-economics/contracts/execution-receipt.schema.json`.
- Exact profile prompts, tools, models, and efforts: `.omp/agents/`.
- Registered scout output contract: `config/contract-registry.json`.
- Artifact semantics, caps, controls, estimands, and current boundary:
  `knowledge-packets/kp-002-delegation-economics/design/artifact-transfer.md`
  and `knowledge-packets/kp-002-delegation-economics/contracts/artifact-transfer-artifact.schema.json`.
- Common-recipient route census:
  `knowledge-packets/kp-002-delegation-economics/evidence/artifact-transfer-launch-package-v1/route-census.json`.
- Deferred calibration and pre-outcome disposition precedent:
  `knowledge-packets/kp-002-delegation-economics/design/e1-054-artifact-transfer-calibration-amendment-proposal.md`.
- Product-pilot profile counts and unresolved worker necessity:
  `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/delegation-summary.json`.
- Product-pilot accuracy and cost:
  `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/statistics.json`
  and `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/cost-summary.json`.
- Frozen tariff and its limitations:
  `config/normalized-provider-cost-v1.json`.
- SWE-bench retained-run claim boundary:
  `knowledge-packets/kp-002-delegation-economics/checkpoint.md` under E1-063.
