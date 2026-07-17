# S7 E1-064 Campaign Rebind Checkpoint

Date: 2026-07-17

## Classification

Tier: THINK. A cheaper LOCALIZE pass was insufficient because the charter asks
for a Markdown experiment record governed by a JSON schema, a lane registry
whose entries must remain absent until signature, and an owner-gates ledger,
while the S6 verifier and test are byte-bound to their admitted closure state.
The selected representation must preserve all four constraints without
inventing execution authority or weakening historical verification.

No delegation is warranted. S7 is documentation and deterministic validation;
execution remains the independent vote.

## Observed Problem

S6 is admitted and reconstructable, but the approved D+E campaign exists only
across the build charter, the canonical artifact-transfer design, the frozen
two-domain substrate, the static two-cell recipient census, and the archived
deferred E1-054 proposal. No `E1-064` record, measurement-lane registry, or v2
owner-gates ledger exists.

The E1-064 measurement lane is pending. The owner approved this S7 plan and
authorized autonomous zero-request preparation, but that approval is not a
measurement-lane signature, spend authorization, protocol freeze, external
action receipt, or cutover declaration.

## Primary Sources

| Source | Authority | Disposition | Application |
| --- | --- | --- | --- |
| https://json-schema.org/draft/2020-12 | JSON Schema | adopt | Validate one strict embedded experiment object with the repository's supported schema subset. |
| https://help.osf.io/article/330-welcome-to-registrations | Center for Open Science | adapt | Keep the S7 draft editable and distinguish it from a later immutable preregistration before data collection. |
| https://www.itl.nist.gov/div898/handbook/pri/section3/pri332.htm | NIST | adapt | Treat task as a block and compare null, crossed, and matched within fixed task/recipient blocks. |
| https://www.fda.gov/media/78495/download | U.S. Food and Drug Administration | adapt | Pre-specify stopping and branch rules; import no clinical or regulatory claim. |

## Hypothesis

One named JSON fence can satisfy the root experiment-record schema while the
surrounding Markdown carries the campaign detail the compact schema cannot
express. Keeping the lane registry structurally valid but empty, leaving all
experiment freeze/signature/cap fields null, and requiring a target verifier
to reject any nonempty lane will produce an owner-reviewable S7 skeleton
without authorizing a request.

## Strategies

### Selected: Embedded Record And Empty Lane Registry

- Thesis: place one exact experiment-record object between named Markdown
  markers, retain protocol detail as prose, and create an empty registry bound
  to the existing lane schema.
- Expected files: `experiments/E1-064.md`,
  `registry/measurement-lanes.json`, and `docs/owner-gates.md`.
- Predicted failure modes: Markdown/schema drift, a placeholder digest treated
  as real, accidental lane admission, a non-null cap or signature, or reward-
  driven continuation.
- Cheapest disconfirmation: the frozen S7 target verifier must fail while all
  three files are absent, then reject hostile in-memory record, lane, and gate
  mutations.
- Reversibility: complete before owner signature; no external effect.

### Rejected: JSON Record At A Different Path

This would simplify parsing but violate the charter's exact
`experiments/E1-064.md` location and create a second hand-maintained
representation if Markdown were also retained.

### Rejected: Populate A Draft Lane

A schema-valid lane requires real protocol and verifier digests plus a numeric
spend cap. Inventing any of them in S7 would convert missing owner decisions
into false evidence. The registry therefore remains empty until signature.

### Rejected: Self-Hash The Markdown Record

Binding the record's own byte digest inside itself has no stable fixed point.
The compact experiment object leaves its optional digest null; a later signed
lane binds the final protocol bytes from outside the record.

## Frozen Verifier

Hard gates:

- `E1-064` validates against `contracts/experiment-record.schema.json` and
  names Q0 as its sole question.
- Protocol digest, verifier digest, lane ID, spend cap, registration time,
  observation, and owner signature remain absent or null.
- The lane registry contains zero lanes and `registry/frozen.json` contains
  zero freeze entries.
- The campaign records 20 Luna-medium scout artifacts, two bounded Luna
  plumbing blocks of 12 and 16 model calls whose exact composition remains a
  signature-time gate, and 60 Sol-medium main recipient runs over 20 tasks and
  all three conditions.
- Task is the independent unit; crossed assignment is reward-blind and
  within-domain; contrast order and F1/F2/F3 branches are pre-specified.
- Continuation is integrity-only. Route drift, verifier/replay disagreement,
  missing cost, critical regression, or negative transfer stops and preserves.
- Model, provider, worker, Docker, experiment, benchmark, and live OMP request
  counts remain zero. Raw HTTP usage remains `unknown`.
- S8 account, archive, and cutover gates remain pending.

Acceptance tests:

- `npm run test:s7-target`
- `npm run verify:s7-source`
- `npm run verify:s7-target` must fail before target materialization.
- After implementation, focused tests, the target verifier, full tests, the
  default verifier, packet seal, Git/LFS integrity, and no-local clean-clone
  reconstruction must pass.

Forbidden moves:

- No model, provider, worker, Docker, benchmark, experiment, or live OMP call.
- No measurement-lane signature, spend cap selection, protocol freeze, or
  entry in `registry/frozen.json`.
- No change to task slices, S6 verifier/test bytes, recipient policy, route
  census, experiment/lane schemas, or archived E1-054 evidence.
- No claim that configured or static routes are live receipt evidence.

## Expected Blast Radius

The freeze commit adds this packet's source closure, checkpoint, four control
atoms, empty artifact registry, manifest, target verifier/test, package entry
points, MAP rows, and `verification.s7` target-frozen metadata. It does not add
the three target documents, a result atom, a packet seal, an admitted S7
slice, a lane, a freeze entry, or a request.

The active execution pointer remains the admitted S6 packet while S7 is an
unsigned documentation overlay. This preserves the byte-immutable S6 verifier
until S8 owns the historical-verifier and cutover transition. S7 status remains
canonical under `STATE.verification.s7`; this is not a second packet pointer.

## Freeze Development Observations

- The first `npm run test:s7-target` run passed 14/15 tests and failed its
  synthetic campaign-Markdown acceptance case. The fixture appended separate
  `F1:`, `F2:`, and `F3:` lines even though each label already occurred once
  in the embedded predictions; the frozen branch-count guard correctly saw
  duplicates. Removing only those three fixture lines retained the guard and
  aligned the synthetic candidate with the intended Markdown headings.
- `npm run verify:s7-source` passed the exact archived E1-054 binding. The
  target verifier exited 1 and reported all three missing deliverables as
  required. MAP, vocabulary, schema-subset, packet lifecycle, and diff-hygiene
  checks passed on the same first boundary.
- The first full suite passed 534/536 tests. Its two failures were the same
  exact lifecycle seam: the S4d living-corpus assertion expected two atomized
  packets and 12 atoms, while the S7 freeze correctly added a third packet and
  four control atoms. The first default chain stopped at the corresponding S5
  living-corpus count. Both predecessor checks now recognize only the exact
  unsigned S7 overlay and assert 3/16/4 before target materialization or
  3/18/7 after it. No S5 acceptance condition or frozen S6 byte changed.
- The repaired freeze candidate passed all 30 focused S7 tests. Its source
  verifier passed the exact archived input, and its target verifier exited 1
  with exactly the three required missing-deliverable findings while
  `experiments/E1-064.md`, `registry/measurement-lanes.json`, and
  `docs/owner-gates.md` remained absent.
- The repaired full suite passed 536/536 tests in 20.4 seconds. The unchanged
  26-stage default verifier passed in 47.2 seconds, including a 3-packet,
  16-atom, 4-artifact living corpus, 491 candidate repository paths, and 28
  registry bindings. MAP, vocabulary, schema-subset, packet lifecycle,
  diff-hygiene, and Git LFS checks passed; the v1 worktree remained clean.
- All 14 source-bound commands from the port manifest through S7 passed. The
  port boundary remained 312 rows: 226 byte-identical and 86 adapted. No
  model, provider, worker, Docker, experiment, benchmark, or live OMP request
  occurred. Raw HTTP usage remains `unknown`.

Frozen candidate identities:

- `source-closure.json`: `a763aad1f1eeedb132b15c87a964c1d349e1fc2defbfc65ee80be468be289105`
- `scripts/verify-s7-target.mjs`: `e1efd5603f6d09d105934fb5f1025246d8a3ffee0bdeface8481675da7a4544c`
- `test/s7-target.test.mjs`: `e3b491b954a3fa8551503449b6e32462f33d149d4af76add7495e2ea8de48f92`

Prediction deviation: L1. The representation and authority model survived;
only the pre-freeze synthetic fixture duplicated branch labels.

## Target Freeze Reconstruction

Commit `a382396eb5c5ce06728a5c910525ed731fa70e9d` freezes the S7 source
closure, target verifier/test, control atoms, and unsigned-overlay lifecycle.
The repository-owned clean-clone verifier reconstructed that exact commit in
one 91.9-second invocation with zero setup retries. Source and clone commits
matched; the clone used `--no-local --no-hardlinks`, had no alternates file,
and reused no local objects.

Clone-local `npm ci`, admitted-source bootstrap and verification, all 536
tests, the unchanged 26-stage default verifier, Git LFS fsck, strict Git fsck,
zero-unreachable inspection, and final clean status passed. The disposable
clone was removed after completion.

This receipt authorizes implementation only against the frozen S7 target. It
does not sign a measurement lane, choose a spend cap, freeze the future live
protocol or verifier, authorize any request, advance an S8 owner gate, or
admit S7.

## CLAIMS

- `CLAIM-S7-FREEZE-001`: the S7 source boundary binds existing law, Q0, the
  two-domain task substrate, recipient policy, owner policy, and archived
  calibration input without changing any source byte.
- `CLAIM-S7-FREEZE-002`: the selected representation cannot authorize spend;
  every authority-bearing field is null and the lane registry target is
  required to remain empty.
- `CLAIM-S7-FREEZE-003`: implementation is not yet admitted and must be
  disconfirmed by the frozen target verifier before any target file exists.
- `CLAIM-S7-FREEZE-004`: exact freeze commit
  `a382396eb5c5ce06728a5c910525ed731fa70e9d` is independently
  reconstructable from reachable Git and LFS history with zero unreachable
  clone objects.

## EVIDENCE

- `source-closure.json` exact path, byte, and SHA-256 bindings.
- Owner-approved build charter S7 and owner-gates sections.
- Owner plan approval in the active 2026-07-17 session, scoped explicitly as
  review rather than lane signature.
- `scripts/verify-s7-target.mjs` and `test/s7-target.test.mjs` after freeze.
- Focused 30/30, full 536/536, unchanged 26-stage default verifier, and 14/14
  source-bound verifier results recorded above.
- Structured clean-clone receipt binding source and clone commit
  `a382396eb5c5ce06728a5c910525ed731fa70e9d`, no local object reuse, absent
  alternates, passing clone-local npm/source/test/verify/LFS/fsck stages, zero
  unreachable objects, and clean final status.
- Zero-request counters in the source closure and canonical state.

## Materialization Candidate

The candidate materializes one canonical `experiments/E1-064.md` record, an
exact empty `registry/measurement-lanes.json`, and the owner-visible
`docs/owner-gates.md` ledger. Three packet-local evidence manifests bind the
canonical document path, byte count, and SHA-256 without copying document
content into a second truth. Two result atoms and the packet indexes bind the
zero-request observation and frozen-verifier finding.

The experiment object is schema-valid and exact. It keeps protocol and
verifier digests, lane ID, spend cap, registration time, and observation null;
the lane registry and `registry/frozen.json` each contain zero entries. The
owner ledger records the S7 plan review as approved while measurement, live
freeze/spend, remote, archive-notice, and cutover gates remain pending. The
admitted S6 execution pointer is unchanged.

### Materialization Observations

- The first direct document-only validation rejected four required phrases
  split across Markdown line wraps. Removing only those four wraps made the
  exact campaign markers pass; the embedded JSON object, empty lane registry,
  and owner-gates ledger were already exact.
- The first materialized frozen-target invocation passed. The first parallel
  predecessor replay then failed because `s7Overlay` and `s7Materialized` were
  scoped in S5 document validation but referenced from its async corpus
  wrapper. Defining the same exact predicate in that scope restored S5 without
  widening its pre-S7 acceptance.
- The first full suite passed 535/536. The remaining deterministic failure was
  the S4d target verifier's separate exact default-chain assertion, which had
  not been included in the frozen source closure's two predicted predecessor
  adaptations. A narrow copy of the same S7-overlay predicate now inserts the
  S7 target only for materialized candidate/pass state. Frozen S4d source and
  S7 target bytes were not changed.
- A failure-only diagnostic rerun retained the S4d failure and also hit the
  execution-runtime soft-steer timing assertion. That runtime test passed
  immediately in isolation and in the final full suite; no runtime code was
  changed. The final suite then passed 536/536 twice, in 18.9 and 19.6
  seconds.

### Candidate Verification

- The frozen target passed with 14 source inputs, one archive input, four
  primary sources, four control atoms, two result atoms, one experiment
  record, zero admitted lanes, 20 planned donors, 60 planned main recipients,
  and zero model requests. Its 30 focused tests passed.
- The 27-stage default chain passed twice, in 41.6 and 43.1 seconds. The living
  corpus rebuilt byte-identically at 3 atomized packets, 18 atoms, and 7 valid
  artifacts; MAP covered 499 paths and canonical state bound 29 registries.
- All 14 source-bound commands passed. The port manifest remains exactly 312
  rows: 226 byte-identical and 86 adapted. Vocabulary, all 41 schemas,
  repository policy, secrets, diff hygiene, Git LFS fsck, and strict Git fsck
  passed; v1 remained clean.
- Local strict unreachable inspection disclosed ten objects: six blobs, two
  commits, and two trees. They are not candidate evidence. The required
  no-local clean-clone reconstruction must contain zero unreachable objects.
- No model, provider, worker, Docker, experiment, benchmark, or live OMP
  request occurred. Raw HTTP usage remains `unknown`.

Candidate document identities:

- `experiments/E1-064.md`: `363a2f8f9389a26d1fe1925029f6ee1657db3fde33374db01823743a8ff4c542`
- `registry/measurement-lanes.json`: `66207c996e31a991f434815bd9da4d7662ff5415ab7bb2015819ab30cb690641`
- `docs/owner-gates.md`: `30e786f9289132f5291df30a78b669da0011267b6bf767a9f9e00156b21fbc11`

Prediction deviation: L2. The representation and authority model survived,
but the frozen blast-radius estimate omitted the S4d target's independent
default-chain assertion. The transient runtime timing failure is preserved and
did not reproduce in isolation or the final suite.

## CLAIMS

- `CLAIM-S7-CANDIDATE-001`: E1-064 is a schema-valid, owner-reviewable,
  zero-request skeleton for Q0 with its donor, plumbing, main-screen,
  contrast, integrity, and F1/F2/F3 boundaries explicit.
- `CLAIM-S7-CANDIDATE-002`: the candidate opens no execution authority; the
  lane and freeze registries are empty, authority-bearing experiment fields
  are null, and all external-action and spend gates remain pending.
- `CLAIM-S7-CANDIDATE-003`: the candidate passes the frozen S7 target and all
  local regression/source/integrity checks but remains unadmitted until its
  exact commit reconstructs and a separate sealed closure transition passes.

## EVIDENCE

- Canonical experiment, lane-registry, and owner-gates documents plus three
  packet-local byte-binding manifests and their artifact registry entries.
- `OBSERVATION-008-001`, `VERIFIER_FINDING-008-001`, and the six-row atom
  manifest with schema-valid content hashes and locally resolving relations.
- Frozen S7 target and 30/30 hostile tests; 536/536 full suite; 27-stage
  default chain; 14/14 source-bound commands; byte-identical corpus rebuild.
- 499-path MAP, 29 registry bindings, unchanged 312/226/86 port totals, clean
  v1 status, passing secrets/LFS/strict-fsck checks, and disclosed local
  unreachable-object census.

## Candidate Reconstruction

Candidate commit `c120908e5d20bbf74475f98938cfa14cb7ac24c7` was reconstructed by
the repository-owned clean-clone verifier in one 92.8-second invocation with
zero setup retries. The disposable clone used `--no-local --no-hardlinks`,
matched the exact source commit, reused no local objects, and had no alternates
file.

Clone-local `npm ci`, admitted-source bootstrap and verification, all 536
tests, the 27-stage default chain, Git LFS fsck, strict Git fsck,
zero-unreachable inspection, and final clean status passed. The verifier
removed the clone after completion.

This receipt admits candidate reconstruction only. S7 remains active and
unsealed until a separate closure transition binds the packet summary, six
atoms, three artifacts, state admission, and packet seal. It does not sign a
lane, authorize a request or spend, or advance any S8 external-action gate.

## CLAIMS

- `CLAIM-S7-RECONSTRUCTION-001`: exact candidate
  `c120908e5d20bbf74475f98938cfa14cb7ac24c7` is reconstructable from
  reachable Git and LFS history without local object reuse.
- `CLAIM-S7-RECONSTRUCTION-002`: reconstruction preserves the unsigned,
  zero-request boundary and does not itself admit S7 or advance S8.

## EVIDENCE

- Structured clean-clone receipt with matching source and clone commit, absent
  alternates, passing npm/source/test/verify/LFS/strict-fsck stages, zero
  unreachable objects, and clean final status.

## Closure Disposition

Independently reconstructed candidate
`c120908e5d20bbf74475f98938cfa14cb7ac24c7`, recorded by commit
`c4c05ed0dddd8f4396d6cf293472d46b67c153e5`, is admitted as the S7
documentation milestone. The packet closes with six atoms, three artifact
bindings, its source closure, this reasoning record, and `SUMMARY.md` under a
repository-owned seal.

Canonical state admits S7 without moving the active execution pointer away
from S6. That historical-pointer exception is explicit and remains until S8
owns the cutover transition. The lane registry and freeze ledger remain empty;
measurement signature, live freeze/spend, remote, archive-notice, and cutover
gates remain pending.

The closure transition must preserve the 536-test suite, 27-stage default
chain, fourteen source-bound commands, frozen S7 hashes, packet seal, exact
document bindings, byte-identical corpus rebuild, Git/LFS integrity, clean v1
status, and zero governed request counts. A separately committed no-local
reconstruction of the closure transition remains required before S8 opens.

Prediction deviation remains L2. Closure adds no new causal deviation beyond
the retained materialization seams and transient timing failure.

## CLAIMS

- `CLAIM-S7-CLOSURE-001`: independently reconstructed candidate
  `c120908e5d20bbf74475f98938cfa14cb7ac24c7` is admitted as the unsigned
  E1-064 S7 documentation milestone.
- `CLAIM-S7-CLOSURE-002`: the canonical S7 packet is complete and seal-bound
  with six atoms and three valid document-binding artifacts.
- `CLAIM-S7-CLOSURE-003`: admission opens no lane, request, spend, remote,
  archive, or cutover authority and preserves S6 as the active execution
  pointer.

## EVIDENCE

- Candidate commit and clean-clone reconstruction receipt; 536/536 tests;
  default, source-bound, target, corpus, binding, and integrity verifiers.
- `packet.json`, `manifest.json`, `artifacts.json`, six atom files,
  `source-closure.json`, `SUMMARY.md`, and the repository-owned packet seal.
- Canonical state with admitted S7 overlay, empty lane/freeze registries,
  pending downstream owner gates, and zero governed request counters.
