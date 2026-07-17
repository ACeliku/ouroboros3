# S6 Prospective Phase-C Sanitizer Repair Checkpoint

Date: 2026-07-17

## Classification

Tier: THINK. A cheaper LOCALIZE pass is insufficient because the chartered S6
precondition conflicts with the sealed archive outcome, the repair spans Git
linked-worktree plumbing and Docker isolation, and a false success would open
the first downstream measurement boundary. Execution remains the independent
vote; no worker delegation or live model request is warranted.

## Observed Problem

The v1 `kp-008-task-substrate` packet is sealed at archive commit
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`, but its scientific disposition
is blocked. Seven attempts on `django__django-16612` produced zero admitted
sanitizer receipts. Its static admission record says `admitted: true` while
also recording `docker_runs: 0`; it is preflight evidence, not execution.

The final observed defect is a dangling symbolic
`refs/remotes/origin/HEAD` after its ordinary target ref is removed. The
archive records a prospective repair that deletes symbolic refs first, but
that repair was deliberately unexecuted. Retroactively reclassifying kp-008
would erase a valid failure and violate the owner amendment.

## Owner Amendment

The owner-approved archive disposition and current `AGENTS.md` supersede the
charter's original requirement to finish Phase C in v1. Kp-008 remains an
immutable, complete-seal blocked input. The repair is prospective-only in
ouroboros3, and S6 requires fresh execution evidence. No archived receipt or
static flag can count toward the new 10/10 gate.

## Primary Sources

| Source | Authority | Disposition | Application |
| --- | --- | --- | --- |
| https://git-scm.com/docs/git-symbolic-ref | Git | adopt | Delete symbolic refs with Git plumbing before deleting their ordinary targets. |
| https://git-scm.com/docs/git-worktree.html | Git | adapt | Resolve linked-worktree private and common administration paths through Git rather than assuming `.git` layout. |
| https://git-scm.com/docs/git-fsck | Git | adopt | Require strict object validity and an empty no-reflog unreachable-object observation after sanitization. |
| https://docs.docker.com/engine/network/drivers/none/ | Docker | adopt | Run verifier containers serially with the none network driver and without global prune. |
| https://docs.docker.com/dhi/core-concepts/digests/ | Docker | adopt | Resolve mutable task-image tags to platform-specific immutable digest identities before execution. |

## Hypothesis

Deleting symbolic refs through `git symbolic-ref --delete` before ordinary
remote and remaining refs will remove the final discovery surface without
damaging the base commit. A v2 sanitizer can then prove the frozen task's
workspace is clean, base-only, fsck-valid, and reconstructable inside a
serial, network-none container. If the first task passes, the same frozen
protocol can continue to ten fresh admitted receipts.

## Frozen Boundary

- Source closure: 11 files from the exact archive commit, comprising 10 byte
  ports and one bounded donor-test path adaptation.
- Archive input: kp-008 seal root
  `e8f34820b6647a8ed34d10d4a681a9f9a739e57b77c7db188955185e44c590a5`,
  seven failed attempts, and zero admitted receipts.
- Substrate: both complete eligible frames, both unchanged 10-main plus
  10-reserve slices, their manifest, and the static 2-of-12 recipient census.
- Builder: verify-only reproduction of both slice hashes from the ported
  frames; seed or slice regeneration is forbidden.
- Sanitizer: one frozen task first, then ten required fresh receipts, one
  container at a time, `--network none`, linux/amd64 digest identity, no
  protected material before candidate seal, and no global Docker prune.
- Requests: model, provider, worker, experiment, benchmark, and live OMP
  requests remain zero. Raw browser HTTP usage is unavailable and remains
  `unknown`, never zero.
- Downstream gates: E1-064 measurement, remote CI, archive notice, and cutover
  remain pending.

The cheapest executable disconfirmation is the source-bound
`npm run verify:s6-source`, followed after clean reconstruction by a frozen
target verifier that must fail before target materialization. The behavioral
disconfirmation is exactly one fresh sanitizer task; no ten-task run begins if
that task fails.

## Expected Blast Radius

The source-freeze commit adds only this packet's metadata and reasoning files,
`scripts/verify-s6-freeze.mjs`, `test/s6-freeze.test.mjs`, package commands,
MAP rows, and an S6 source binding in `STATE.json`. It must not create any
ported target, sanitizer evidence, packet atom, manifest, artifact registry,
or seal.

Later S6 work may adapt only
`scripts/build-delegation-task-substrate.mjs`,
`scripts/run-swe-workspace-sanitization.mjs`, their bounded tests, exact
predecessor lifecycle seams, and the packet-local target surface frozen before
materialization.

## Localization Observations And Failures

- The first `docker version` probe failed because Docker Desktop's engine was
  not running. Docker Desktop was started as a hidden user process, and the
  engine became ready on the first bounded readiness retry. This was
  environment localization, not a project container run.
- Docker reports client/server 29.2.0, `desktop-linux`, linux/amd64. Python
  reports pyarrow 22.0.0, and the B volume has more than 30 GiB available.
- No stale container carries the v1 sanitizer phase label. The first task
  image is not local; no registry inspection, pull, or task container run has
  occurred at this freeze.
- The exact admitted-source cache and SWE parquet object are present outside
  Git. Their presence does not establish task execution.
- The v1 packet summary, seal, failure manifest, static admission, substrate
  manifest, census, frames, slices, role, policy, and six-test donor file were
  read from the sealed archive commit. v1 remained clean and read-only.
- The first `npm run verify:s6-source` run failed because the new verifier
  compared a required archive-summary phrase with literal spaces while the
  Markdown wrapped it across lines. Normalizing whitespace retained all four
  required blocked-disposition phrases without changing archive evidence.
- The first predecessor check found two exact successor seams. Vocabulary
  rejected a convenience archive seal field name, so the S6 state record uses
  canonical `closure_sha256`. S4d rejected the added default-chain stage; its
  successor predicate now permits `verify:s6-freeze` only in the exact
  complete-S5, pre-open-S6, still-blocked state.

## Freeze Candidate Observation

The source-freeze candidate was evaluated from repository predecessor
`bd41d890a6a035c1d04dac19a501a21fba2fa6d3` before any S6 port target,
fresh sanitizer evidence, atom, manifest, artifact registry, or seal existed.

- `npm run test:s6-freeze` passed 25/25 tests, including 22 hostile nested
  cases. `npm run verify:s6-source` then bound all 11 exact archive blobs, the
  kp-008 packet and seal, seven failed attempts, zero admitted receipts, both
  reward-blind slices, the six donor tests, and the static recipient census.
- The six focused S4d chain tests and `npm run verify:s4d-target` passed after
  the narrow pre-open successor repair. Vocabulary, MAP, S5 freeze, S5 target,
  and the non-source-bound S6 verifier also passed.
- The full repository suite passed 480/480 tests across 382 top-level cases.
  The 25-stage default verification chain passed with 411 MAP paths, 301
  existing port rows, 25 registry bindings, eight build packets, and one
  six-atom canonical packet.
- Thirteen source-bound S2-S6 commands passed, including the 301-row port
  manifest and both freeze and target checks wherever defined. No admitted
  source blob or v1 worktree byte changed.
- `git diff --check` passed. The case-sensitive new-code hash-pin scan found
  zero matches. Explicit absence checks found none of the 11 targets, no fresh
  v2 evidence root, and no S6 manifest, atoms, or seal.
- v1 remained clean at
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. No project model, provider,
  worker, Docker task, Docker registry, experiment, benchmark, or live OMP
  request occurred. Raw CPU, memory, energy, browser HTTP, Driver, and helper
  usage remain `unknown` where unavailable.

Prediction deviation: L1. The archive and repair causal model survived. The
only deviations were a Markdown whitespace comparison and two exact successor
contract seams; all failed runs remain recorded above.

## Source Freeze Reconstruction

Commit `3c8b94da0ee818391fbddad29489d9ca61d73479` records the pre-open S6
source boundary. A direct `node scripts/verify-clean-clone.mjs --help` setup
probe failed because the verifier intentionally requires npm's bound CLI path.
The required `npm run clean-clone:verify` entry point then completed on its
first invocation.

The repository-owned verifier cloned with `--no-local --no-hardlinks` and
bound source and clone to the exact commit. Clone-local npm setup, admitted
source verification, 480 tests, the default chain, Git LFS fsck, and strict
Git fsck passed. The clone had no alternates file, zero unreachable objects,
and clean status. Setup retries were zero; the failed direct entry-point probe
did not create a clone. Unreported package, audit, CPU, memory, energy,
network, Driver, and helper usage remain `unknown`.

This reconstruction authorizes packet activation only. It does not admit a
port target, sanitizer receipt, measurement lane, remote, archive notice, or
cutover.

## Target Verifier Freeze

After source reconstruction, S6 was activated as the exact
`kp-007-phase-c-sanitizer-repair` packet. Four control atoms were authored
through `npm run atom:author`; the packet manifest now binds those four atoms,
and its artifact registry remains empty. The acceptance verifier and hostile
test are bound in `STATE.json` at SHA-256
`b73ef2f0b3692792f4e54bd9c9102a83aaff252599646b70d02afb77ece32f06`
and `4dadb58386a41ab3a1d3bd644882e8a1a5c0ece2fa9b3d6199e8a1477866a609`.

The frozen target verifier failed before materialization as required. Its
final checked disconfirmation reported all 11 port targets missing, all four
existing sanitizer surfaces still at their predecessor adaptations, old
301/220/81 PORT totals, a write-capable generator, v1 sanitizer identity, and
zero fresh receipt evidence. The 11 frozen targets, fresh v2 evidence root,
two result atoms, four artifacts, packet seal, S6 admission, and downstream
gates therefore remained absent or closed.

### Retained Failures And Repairs

- The first activated full suite reproduced 465/482 passing tests and 17
  failures. The failures were exact predecessor lifecycle assumptions: S3-S5
  verifiers recognized S4 or S5 as the newest successor, while S4c/S4d tests
  expected the sanitizer blocker to remain `blocked-until-s6` after S6 had
  opened. The focused predecessor and freeze subsets initially passed 39/49
  and 47/49 respectively.
- The predecessor checks were repaired only for the exact active S6 packet,
  admitted S4 and S5, approved blocked-port gate, matching S6 admission state,
  and phase-specific blocker status. No generic later-slice comparison was
  added. Ten direct predecessor verifiers and the first two focused test files
  then passed; the complete suite exposed five further stale assertions.
- One full-suite invocation was terminated after about five seconds by an
  accidentally undersized command timeout and yielded no test claim. Three
  completed diagnostic reruns passed 477/482 while the five assertions were
  localized. The two exact boundary test files then passed 12/12, and the
  final suite passed 482/482 tests across 384 top-level cases.
- The first restarted default chain failed at `verify:s4c-freeze`, which was
  not exercised as a current-state CLI by the full suite. Its exact lifecycle
  and blocker seam was repaired under the same S6 predicate. The restarted
  26-stage default chain then passed, followed by all 13 source-bound S2-S6
  checks.
- Two output-condensation wrappers failed after the target verifier itself
  returned its required exit 1: the first expected older error wording, and
  the second used a PowerShell match that did not recognize the emitted text.
  A Node child-process wrapper then verified exit 1 and all six intended
  disconfirmation classes. Neither wrapper changed repository files.

`git diff --check` passed, and both frozen target hashes remained byte-exact
after the predecessor repairs. No port target or fresh receipt was created.
No model, provider, worker, Docker task, Docker registry, experiment,
benchmark, or live OMP request occurred; raw browser HTTP, CPU, memory,
energy, Driver, and helper usage remain `unknown` where unavailable.

Prediction deviation: L1. The frozen implementation hypothesis and target
boundary survived. The deviations were additional exact successor seams and
two non-admissible output-wrapper assumptions, not sanitizer behavior.

## CLAIMS

- `CLAIM-S6-FREEZE-001`: the exact sealed blocked archive input and 11-file S6
  admission boundary are frozen before any target materialization.
- `CLAIM-S6-FREEZE-002`: kp-008 remains a valid immutable blocked result;
  static admission and archived failures cannot count as fresh v2 receipts.
- `CLAIM-S6-FREEZE-003`: at source-freeze commit
  `3c8b94da0ee818391fbddad29489d9ca61d73479`, S6 was not active or admitted
  and no downstream gate was opened.
- `CLAIM-S6-TARGET-FREEZE-001`: S6 is now active but unmaterialized and
  unadmitted, with its target verifier frozen before implementation.
- `CLAIM-S6-TARGET-FREEZE-002`: inherited S2-S5 behavior and all source-bound
  archive evidence remain verified under the exact S6 successor lifecycle.
- `CLAIM-S6-TARGET-FREEZE-003`: no model, measurement, Docker task, remote,
  archive-notice, or cutover gate has been opened by target freeze.

## EVIDENCE

- `EVIDENCE-S6-FREEZE-001`: `source-closure.json`, archive Git blobs, kp-008
  `SEAL.json`, `SUMMARY.md`, failure manifest, and source-bound verifier.
- `EVIDENCE-S6-FREEZE-002`: exact target-absence checks, hostile closure tests,
  unchanged slice/seed contract, 2-of-12 census contract, and zero fresh
  receipt requirement.
- `EVIDENCE-S6-FREEZE-003`: five primary-source dispositions, retained Docker
  localization failure, clean v1 status, explicit unknown raw HTTP usage, and
  pending downstream gates.
- `EVIDENCE-S6-TARGET-FREEZE-001`: bound target verifier/test hashes, four
  canonical control atoms, empty artifact registry, and the required
  pre-materialization target failure.
- `EVIDENCE-S6-TARGET-FREEZE-002`: final 482/482 suite, 26-stage default chain,
  13 source-bound commands, focused boundary tests, and `git diff --check`.
- `EVIDENCE-S6-TARGET-FREEZE-003`: retained timeout, 465/482 and 477/482
  failures, default-chain seam, wrapper failures, and zero fresh receipts.
