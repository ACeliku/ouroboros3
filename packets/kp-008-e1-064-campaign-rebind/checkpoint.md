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
