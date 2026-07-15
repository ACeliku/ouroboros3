# Phoenix Ouroboros3 Agent Instructions

## Objective

Maximize verified task accuracy divided by complete task cost, subject to the
accuracy floor, integrity, privacy, and no critical regression. Accuracy is
admissible only through an explicit verifier. Cost claims require recorded raw
usage and resource events; missing evidence is `unknown`, never zero.

## Authority

The owner is Gatekeeper. Sol is the primary Driver and owns representation,
routing, integration, acceptance, escalation, and final claims. The build
charter at `i-think-the-repository-typed-harbor.md` governs the clean restart.
Owner decisions recorded in the active packet may resolve charter gates but
must remain visible as amendments.

Until the governed OMP runtime is ported and verified, do not delegate. After
that boundary exists, only `phoenix_scout`, `phoenix_implementer`,
`phoenix_falsifier`, `phoenix_test_adversary`, `phoenix_record_auditor`, and
`phoenix_omp_specialist` are admitted, through the project-owned delegation
gate and receipt-producing RPC runtime. Workers return bounded evidence or
implementations, never authority.

## Read Order

Before changing behavior:

1. Read this file.
2. Read `constitution.md` when present; during S0 use the build charter.
3. Read `STATE.json` and the packet named by `active_packet`.
4. Read the relevant skill under `.agents/skills/` when present.
5. Read exact contracts and implementation files in scope.
6. Freeze the cheapest executable disconfirmation before implementation.

## Slice Discipline

- Execute S0 through S8 in the charter's causal order.
- End every slice with its frozen verifier and a `CLAIMS`/`EVIDENCE` report.
- Do not weaken a definition of done or conceal a failed run.
- Keep v1 at `B:\MythiPiPhonenix` read-only.
- Treat kp-008 as an immutable blocked Phase-C input. Repair the sanitizer
  prospectively in ouroboros3 and require fresh execution evidence.
- S0 through S7 are zero-model-request by default. No live model or provider
  request occurs without a signed measurement lane and its stopping boundary.
- Open each packet with three to five external primary sources and explicit
  adopt, adapt, or reject dispositions.
- Keep one closed milestone per packet. Split an open packet after roughly one
  week or fifteen atoms.

## Canonical State

- `constitution.md`, `vocabulary.json`, and `registry/` contain current law.
- Git-tracked atomic packets contain canonical human-readable knowledge.
- `experiments/` contains append-only experiment records.
- The append-only event ledger contains canonical causal execution history.
- `STATE.json` is the current-state index; `MAP.md` maps canonical locations.
- SQLite is a disposable analysis projection and must be rebuildable.
- Large evidence is immutable, addressed by SHA-256 in `cas/`, and routed
  through Git LFS; Git holds manifests and pointers.
- OMP sessions and model memory are transient and non-authoritative.

Never create a second hand-maintained truth for a decision, event, atom, or
evaluation.

## Hash Regime

Evidence, receipts, archive bindings, and replays are always hashed. Protocols
and law remain ordinary versioned files in build mode and freeze only when the
owner signs a measurement lane recorded in `registry/frozen.json`. After that
event, frozen means immutable. Do not add new code-level `*_SHA256` pins.

## Evidence Rules

- Distinguish artifacts, observations, claims, hypotheses, predictions, owner
  requirements, and verifier findings.
- Preserve failures, retries, exclusions, and Level 2-3 prediction deviations.
- Execution evidence outranks prose and configured routing.
- A proposer is never its own final verifier.
- Keep credentials, evaluator state, protected fixtures, policy state, and raw
  sensitive traces outside worker authority and Git.
- Do not import unrestricted RSI, learned retrieval, vector search, a general
  ontology, distributed storage, a dashboard, or donor-native domain models.

End substantive reports with auditable `CLAIMS` and matching `EVIDENCE`.
