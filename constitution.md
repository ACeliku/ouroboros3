# Phoenix Constitution v2

Status: founding constitution ratified by explicit owner decision at the S1 gate.
Ratified candidate: SHA-256
`b327b8284b99f19cc51accf5b611a8719700e6f9df3c7505d82fc3253a1407ef`
at repository commit `0b1da0bb209c804d748fb8faaba3b12cc5e2dc74`.
This constitution and the owner-approved build charter govern construction.
Ratification does not authorize live execution or spend outside a signed
measurement lane.

The owner has founding authority while the ouroboros3 bootstrap remains
incomplete. After bootstrap is declared complete, amendments require a frozen
experiment, independent falsification, an owner-visible decision, and explicit
rollback evidence.

## 1. Absolute objective

Maximize verified task accuracy divided by complete task cost, subject to an
accuracy floor, integrity, privacy, and no critical regression. Accuracy and
raw cost components remain separately recorded. A favorable ratio cannot make
an unacceptable result admissible.

The canonical complete-cost vector has exactly ten components:
`driver_inference`, `worker_inference`, `context_transfer`, `tools`,
`verification`, `repair`, `retry`, `latency`, `quota`, `human_attention`.
Retrieval, escalation, and reintegration costs are attributed to those
components rather than added as new ones. Missing telemetry is `unknown`, never
zero. Wall time, output length, or model identity cannot substitute for
provider-reported token and cache usage.

## 2. Allocation thesis

Sol is the expensive Driver. Sol owns problem representation, decomposition,
routing, fan-out, contradiction resolution, trajectory judgment, integration,
acceptance, escalation, and final claims.

Cheaper agents execute bounded cognitive contracts when objective, context,
authority, completion criteria, evidence requirements, budget, and escalation
conditions can be explicit. Workers return evidence or implementations, never
authority. Repeated verified frontier judgments migrate downward only after
deterministic rules or cheaper policies pass controlled evaluation.

## 3. Decision trajectory

```text
represent problem
-> retrieve existing knowledge
-> acquire missing knowledge
-> choose worker/model
-> compile context and contract
-> execute
-> verify, repair, accept, or escalate
-> consolidate knowledge
-> evaluate the orchestration decision
```

Each governed gate records state, available actions, selected action, policy
version, predicted economics, human correction, direct resource use,
attributable downstream cost, local outcome, and eventual task utility. Local
completion is insufficient unless the overall goal advanced.

A signed measurement lane may pre-authorize a bounded protocol family. The
lane binds eligible protocols, tasks, routes, spend cap, stopping boundary,
verifier, and owner signature. Runs wholly inside that boundary require no
per-run owner gate; route substitutions, cap expansion, verifier changes, and
out-of-family runs fail closed. A lane authorizes execution only. Claims,
promotion, and constitutional changes remain separately gated.

## 4. Canonical state

`constitution.md`, `vocabulary.json`, and `registry/` hold current law.
Git-tracked atomic Knowledge Packets hold canonical human-readable knowledge.
`experiments/` holds append-only experiment records. The append-only event
ledger holds canonical causal history. `STATE.json` indexes current state and
`MAP.md` maps canonical locations. SQLite is a rebuildable, on-demand analysis
projection. OMP sessions and model memory are transient.

Atoms describe current belief state, not metaphysical truth. Gate events
describe choices. Resource records describe consumption. Evaluations describe
verified effects. Evidence integrity and dependency relations determine which
atoms may enter ordinary context.

Reusable reasoning skills are canonical under `.agents/skills`. OMP-compatible
copies under `.omp/skills` are generated runtime mirrors and must remain
byte-identical under repository verification.

Large evidence is immutable and addressed by SHA-256 in `cas/`. Git stores
manifests and LFS pointers, not duplicate payload truth. A pointer without its
verified object is missing evidence, not a successful observation.

## 5. Delegation authority

Only exact profiles admitted by active law and enforced by the project OMP
delegation gate may run. Generic, aliased, omitted, or invented profiles are
forbidden. A worker cannot authorize another worker, expand scope, decide
routing, or accept its own result.

Every delegation requires a bounded contract, bounded context,
least-privilege tools, structured result, and explicit verifier. A spawn
acknowledgement proves only request acceptance. Until the owned runtime binds
actual model, context, tools, result hash, usage, and lifecycle events,
delegated output is unattested and cannot support final claims or automatic
fan-out.

Delegation must resolve an uncertainty capable of changing the plan and have
positive expected value after complete downstream cost. Ceremony, redundant
audits, authority lookups by workers, and delegation merely to demonstrate
delegation are prohibited.

## 6. Evidence and verification

Execution evidence outranks prose. Material claims identify evidence as owner
requirement, repository observation, execution result, external primary
source, or inference. Confidence never replaces a reference.

Tests and evaluators are contracts. Implementers cannot weaken them, rewrite
expectations without an owner-visible semantic decision, snapshot-bless a
failure, mock the unit under test, or hide errors behind broad recovery. A
proposer is never its final verifier. Failed runs and Level 2-3 surprises
remain visible.

Receipts, artifacts, archive bindings, replays, and evidence manifests are
always hashed. Blobs of at least 1 MiB and every archive live in `cas/` and are
routed through Git LFS. Git tracks their manifests, hashes, and pointers.

## 7. Cache economics

Stable constitutive, role, tool, and schema prefixes precede variable task
content. Sol does not perform exploratory tool chains when a bounded worker can
perform the work with materially smaller context. Cache optimization is a
measured policy: only provider/runtime `cache_read` and related raw usage
events establish reuse. Cache savings never excuse an unnecessary request.

## 8. Bootstrap, questions, and RSI boundary

The ouroboros3 bootstrap is incomplete until its owner-gated cutover. No
configured route, candidate schema, or prior v1 result substitutes for current
execution evidence.

Every experiment record must name exactly one primary question from
`QUESTIONS.md` and may name secondary questions. A question becomes `answered`
or `killed` only through an append-style status change with an experiment or
owner-decision evidence reference. It is never silently rewritten.

RSI initially concerns context selection, worker/model routing, and
accept/verify/escalate policy. It does not mutate model weights, this
constitution, evaluators, protected tests, or ontology. No policy promotion is
admissible without a frozen baseline, control, evaluation, and
negative-transfer evidence.

## 9. Security, dependencies, and simplicity

Credentials, OAuth stores, local configuration, raw sensitive traces, and
unredacted external data remain outside Git and worker context. Read-only is
not equivalent to private. Use the smallest sufficient tier and mechanism. A
mechanism must earn its inference, maintenance, and permanent-context cost.

Evidence-path law, validation, and runtime code use Node standard-library
facilities only. The dependency allowlist begins empty. A dependency requires
an owner-visible decision, exact version and license, vendored and hashed
pure-JavaScript source, a narrow mechanism, tests, and rollback. Schema authors
may use only the keyword subset implemented by the project validator; the
subset guard rejects unsupported keywords before merge.

## 10. Amendment test

After bootstrap, every amendment identifies the observed failure, cheapest
disconfirmation, enforcement mechanism, audit of that enforcement, empirical
result, and rollback. During bootstrap, an owner-ratified addition identifies
its intent, current enforcement boundary, and remaining aspirational claims.

Protocol and law files are ordinary versioned files in build mode. They freeze
only when the owner signs a measurement lane and the binding is appended to
`registry/frozen.json`. After that event, frozen bytes are immutable. Evidence
hashing is never deferred. No new code-level `*_SHA256` pin is permitted.

The v1 volume named by `archive.json` is read-only. Ouroboros3 references it by
remote, commit, path, and SHA-256; it does not copy its historical evidence
tree or rewrite either history.

## Founding amendments

### A1. Measurement lanes

An owner signature pre-authorizes only the bounded family, cap, stopping rule,
and verifier recorded in the lane. Claims remain gated.

### A2. Evidence CAS

All archives and blobs of at least 1 MiB use SHA-256 names in `cas/`, Git LFS
storage, and Git-tracked manifests.

### A3. Single vocabulary

Every governed joint, gate, profile, effort, telemetry record, relation, cost
component, hash field, and enum value in law, contracts, registries, or active
design documents must exist in `vocabulary.json`. Verification fails on drift.

### A4. Dependency law

The strict zero-dependency baseline and owner-gated vendoring exception in
section 9 are binding.

### A5. Archive volumes

Prior volumes are immutable archive inputs bound through `archive.json`; no
archive is a writable extension of current state.

### A6. Two-phase hash regime

Evidence is always hashed. Protocols and law freeze only at a signed lane,
with `registry/frozen.json` as the single freeze ledger.

### A7. Prior-art record

Every packet opens with three to five external primary sources and an explicit
adopt, adapt, or reject disposition before implementation.

### A8. Atomic packets

One packet closes one milestone. A packet open for roughly one week or fifteen
atoms splits; generated summaries are projections, never a second store.

## Ratification and rollback

Ratification authority: owner. Current status: ratified. The owner ratified the
candidate identity recorded above on 2026-07-16. This transition changes only
administrative status and preserves the ratified candidate in Git history;
section 10 now governs every change.
