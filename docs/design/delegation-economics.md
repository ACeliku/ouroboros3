# Phase 2 Delegation Economics

## Standing

KP-002 starts at E1 in the roadmap: scout-class, read-only repository tasks over
content-addressed snapshots, with deterministic controller verification of
evidence handles and no write authority.

## First slice

The first slice is intentionally narrower than the full gate:

1. Define a reusable contract registry entry for one scout-class repository
   evidence contract.
2. Validate the contract definition against a packet-owned schema and bind it by
   SHA-256 content hash.
3. Freeze a repository-excerpt output schema and a deterministic verifier that
   re-reads bounded files and checks line-range hashes.
4. Extend preserved-run ingestion so one scout-style delegated branch can record
   its contract template as a `policy_version` row and reuse the existing
   context, decision, delegation, request, usage, and evaluation tables.

## Why this is the next step

Phase 1 already proved deterministic corpus state and honest receipt backfill.
The next unresolved uncertainty is not broader context selection or driver-seat
instrumentation; it is whether delegation can carry reusable, auditable
contracts whose outcomes remain queryable per task contract without widening
authority.

## Claim boundary

This slice does not qualify the Phase 2 gate. It does not provide 10-20 real
delegated tasks, preserved losses to driver-local work, or complete total-task
cost. It establishes only the minimum contract and verifier surface needed to
start collecting that evidence honestly.

## First Live E1 Record

The first live task is frozen in `config/e1-scout-task.json`. It asks one
`phoenix_scout` to classify residual paired-run assumptions across a bounded
repository snapshot. The controller performs one request only, computes each
excerpt handle through a read-only host tool, and retains failures without an
automatic retry or repair turn.

Qualification for this record requires an admitted controller receipt, valid
raw usage bindings, deterministic verification of every excerpt, and a valid
independent scout audit. Qualification records one real task; it does not add a
control, establish positive delegation economics, or pass the Phase 2 gate.

E1-002 narrows the next task through a packet-owned task schema. Task-specific
finding, claim, and evidence limits may only reduce the registered contract's
authority. They are enforced by the controller and independently replayed by
the auditor; the global output schema and 4,000-character runtime budget remain
unchanged.

After E1-002 exposed a copied-handle range/hash mismatch, V2 replaces worker-
copied cryptographic handle objects with short content-derived evidence IDs.
The controller accepts only IDs returned by attested `repo_excerpt` calls,
expands them to the original handles, and then runs the unchanged snapshot
excerpt verifier. V1 remains frozen for replay of earlier runs.

## Direct Comparator Fixture

E1-005 adds a controller-owned `direct-comparator.json` beside a preserved run.
It binds the Driver-local control to the delegated branch's task, repository
commit, snapshot, contract, and evaluator. Projection creates a non-delegated
evaluation and separate `driver` and `human` resource rows. Unobserved Driver
inference, monetary cost, and human attention remain SQL `NULL`; the fixture
does not estimate them from latency or prose.

`queryPairedComparisons` returns delegated and direct acceptance, accuracy, and
known cost components side by side. The synthetic fixture proves storage and
binding only. It is not counted as a real Phase 2 task and cannot establish
that delegation wins or loses economically.

E1-007 moves direct-plan construction into a shared deterministic library. New
paired runs persist the exact plan, controller-issued evidence IDs, evaluation
hash, committed plan source, and ledger event bindings. The independent auditor
reconstructs the direct evaluation from the snapshot, compares every shared
binding, rebuilds a disposable SQLite projection, and verifies the exact paired
row. The launcher schema-preflights its complete declared event sequence before
creating the run directory and rejects any append that diverges from that plan.

## Paired Driver Telemetry

E1-008 extends the comparator with branch-tagged Driver execution records. Each
record binds a controller receipt and raw OMP RPC events to the shared task,
snapshot, paired contract, and evaluator. Projection creates an attributable
Driver `model_request` and `resource_usage` row for either `direct` task
execution or `delegated` verification/integration. SQL reports Driver cost as
`complete` only when both branches have provider monetary events; one-sided
telemetry is `partial`, and no Driver records remain `unknown`.

The opt-in measured topology uses three independent no-session OMP 16.4.6 RPC
requests: Sol performs the direct task, Luna executes the admitted
`phoenix_scout` contract, and Sol reviews the scout result plus controller
evaluation. The controller launches the scout directly through the governed
boundary; it does not expose or rely on native unattested `task` delegation.
This measures provider inference inside the frozen protocol, not the external
interactive session that designed the experiment.

E1-009 is deliberately narrow so fixed delegation and review overhead can
produce an informative loss. Human cost is equal only by explicit owner
assumption. Local compute, external experiment design, and numeric human cost
remain unmeasured, so one pair can support a provider-cost delta but not the
constitution's complete objective ratio or a general delegation winner.

The observed E1-009 pair falsified the predicted loss. Both paths reached
accepted accuracy 1, while direct Sol cost USD 0.106093 and Luna plus Sol review
cost USD 0.036411. The result shows that request count and total reported tokens
cannot substitute for provider monetary events across mixed routes. It supports
one task-local delegated provider-cost advantage only; broader economics still
require the 10-20 task gate and an accuracy-sensitive counterexample.

## Executable Gate And Bounded Repair

E1-010 separates operational execution volume from constitutional gate units.
`phase2:status` classifies immutable packet evidence into real governed
executions, verified outcomes, qualified pairs, provider-complete pairs, and
full-total-cost gate units. Only the last category enters the roadmap's 10-20
task denominator. A direct-work win counts only when its paired outcome is
verified and total-task cost is complete.

The same slice implements the registry's one-round repair allowance behind an
explicit launcher flag. Repair is legal only after a candidate evidence
verifier failure; every other failure escalates without another request. Both
possible event suffixes are schema-preflighted before run creation, the first
attempt remains immutable, and the repair uses the same profile, route,
contract, snapshot, and tools. Independent audit and projection verify the
terminal summary and include both request costs. Deterministic readiness is not
live exercise evidence, so a later preregistration must deliberately exercise
the path before the roadmap repair requirement is considered closed.

## Semantic Paired Audit

E1-011 adds a task-specific protected rubric after the earlier paired evaluator
proved only schema and evidence-handle validity. The worker sees an open audit
question and a four-file snapshot, never the rubric, checkpoint, gold claims,
expected dispositions, claim terms, or anchor lines. Controller and independent
audit both verify the exact snapshot allowlist and absence of rubric markers.

The rubric assigns each returned finding to at most one hidden criterion and
scores matched criteria divided by four. Valid unlisted findings are preserved
without reward or penalty. Both live branches scored zero and failed the 0.75
accuracy floor, so their complete provider telemetry cannot support an economic
comparison. Human attention remains numerically unknown; equal attention is an
owner-declared comparative invariant, and USD 10 per hour is only a named
sensitivity scenario rather than a resource event.

## Governed THINK And Evaluator Separation

E1-012 reuses the exact E1-011 task, snapshot, and protected rubric in a fixed
scout, falsifier, test-adversary, and Driver-synthesis graph. Each stage has an
independent receipt and context manifest. Only controller-admitted normalized
predecessor artifacts cross stages, predecessor evidence IDs are stripped, and
final synthesis must obtain fresh repository excerpts. This makes disclosure
policy explicit experiment state rather than implicit session memory.

The live run proved those bindings and independent reconstruction, but it did
not validate the selected policy. The falsifier added an unauthorized result
field and was excluded; final synthesis received the two admitted artifacts and
scored zero under the frozen matcher. Preserved findings show that at least part
of C003 was expressed without satisfying its literal term conjunction. The
deterministic score is therefore reproducible while its interpretation as true
semantic accuracy is suspect.

Future evaluation must keep deterministic matching, adjudicated semantic
coverage, and protocol acceptance as separate fields. Before another model
request, preserved E1-011 findings should become frozen adjudication fixtures,
the open task should be aligned with the rubric's code-defect altitude, and the
repair prompt should have a regression proving protected criterion diagnostics
cannot enter worker feedback. Context allocation remains a key RSI policy
variable, but E1-012 cannot estimate its effect while task and evaluator design
are confounded.

## Atomic Semantic Witness Replay

E1-013 replaces compound term conjunctions for the preserved corpus with seven
atomic properties. Protected exact claim hashes bind bounded adjudications;
repository anchors establish provenance only, and each property is backed by a
deterministic Phase 2 classifier witness. This intentionally fails closed for
unseen prose rather than granting semantic credit from anchors or loose words.

The replay separates diagnostic atomic coverage from historical evaluation.
Direct E1-011 F004 and E1-012 synthesis F002 each cover only the
`full_cost_vectors_met` coupling property in C003. Their V1 scores remain zero,
while V2 reports one of seven diagnostic properties solely in the new replay.
The scout remains zero because its similar claim has an insufficient-evidence
disposition and lacks the C003 provenance anchor.

An independent implementation re-executes all seven witnesses and recomputes
closest-finding coverage. Missing verifier execution produces
`infra_excluded`, not reward zero. This closes the zero-request evaluator
repair, but it does not authorize V2 for unseen live prose. A future live task
must freeze a structured-counterexample output contract rather than expand the
exact-claim adjudication after observing a result.

## Complete-Cost Admission

E1-014 replaces the Phase 2 gate's asserted completion flag with a V1 component
vector. A single delegated task must bind worker inference, controller tools,
verification, and human attention. A pair additionally binds direct Driver
inference, direct controller work, and delegated Driver integration. Missing
components remain incomplete rather than inheriting zero.

Provider money and reported tokens derive only from admitted receipt evidence.
Controller work retains measured event hashes and latency while its monetary
amount follows the frozen zero-marginal local policy. Human attention retains
raw owner-supplied seconds and separately applies the owner-authorized
Macedonian average-wage proxy. Policy bytes bind the exact official-source
record; the proxy is not represented as a median wage or provider event.

Gate admission executes a primary schema-aware verifier and an independently
implemented replay. Both must accept and reproduce branch totals. Historical
status prose has no authority, so all eight preserved executions remain valid
outcome evidence but contribute zero full-cost gate units. The bounded
task-window instrumentation needed to create future vectors is a Phase 2
dependency; it does not constitute the open-ended Driver observability required
by Phase 4.

## Complete-Cost Telemetry

E1-015 makes complete-cost input optional for legacy tasks and mandatory only
for a task that elects into the new path. The task binds canonical policy bytes
and a committed human-attention allocation record. Both are copied into the run
and independently compared with the execution commit, while worker task bytes
remove the controller-only binding.

Provider components come from admitted receipt files and raw cost events.
Controller-tool duration is the sum of each receipt tool call's start/finish
interval. Verification duration is measured locally, included in the stored
evaluation hash, and repeated in the ledger evaluation event. These are raw
resource dimensions; the zero local monetary amount remains a separate frozen
policy decision.

The launcher never authors a cost vector. After reconstructing receipts,
evaluation, ledger, comparator, and SQL projection, the independent auditor
seals its audit hash and maps the admitted sources into a vector. Construction
failure changes the audit to invalid and emits no vector. V1 intentionally
rejects repair aggregation and controller-only direct plans so a category
cannot silently contain multiple or unattested provider requests.

## Executable Task Admission

E1-016 through E1-019 establish a project-owned external task boundary without
activating KP-005. Source trees, image IDs and digests, candidate authority,
protected-test timing, lifecycle, raw output, reward, resource snapshots, and
cleanup are receipt-bound and independently replayed. Baseline/oracle execution
is only a verifier self-test; it cannot count as a model task or cost vector.

The admitted ten-task cohort requires ordinary Docker bridge egress under the
owner's personal-risk ratification. Destination identity remains unknown, so
Docker NetIO is retained as aggregate evidence only. The verified E1-019 run
shows that verifier-side dependency bootstrap dominates network traffic and
that the chess oracle itself downloads packages. A future reproducibility
experiment may evaluate project-owned digest-pinned images with dependencies
pre-baked, but no mutable shared cache may be relabeled as complete evidence.

E1-019 also localizes two controller improvements before model execution. Long
candidate and verifier output must be streamed to append-only timestamped files
rather than appearing only when an attempt closes. Cheap instruction-visible
artifact preflights may short-circuit deterministic failures such as an absent
`query-optimize` solution, but every such preflight requires a frozen
equivalence witness and cannot replace the full protected verifier for a
candidate that passes it.
