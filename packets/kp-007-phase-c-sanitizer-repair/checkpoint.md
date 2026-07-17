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

## Target Freeze Reconstruction

Commit `58df484c8bdb37181a41e7a375bcbc84df0c143c` records the active S6
target-freeze boundary. The first `npm run clean-clone:verify` launch was
terminated after about five seconds by an undersized orchestration timeout and
yielded no reconstruction result. The second invocation completed with one
setup retry recorded.

The repository-owned verifier bound source and clone to the exact commit,
used `--no-local --no-hardlinks`, and found no alternates. Clone-local
`npm ci`, admitted-source verification, all 482 tests, the 26-stage default
chain, Git LFS fsck, and strict Git fsck passed. The clone had zero unreachable
objects and clean status. The terminated launch left one prefix-bound OS-temp
clone. A PowerShell removal attempt was rejected by execution policy before
running; a single Node process revalidated the absolute temp-root prefix,
removed only that directory, and confirmed its absence.

This reconstruction admits implementation against the frozen target bytes;
it does not admit a port row, sanitizer receipt, Docker task, S6 result, or
downstream gate.

## Implementation Preflight

The 10 byte targets were copied only after their archive bytes, lengths, and
SHA-256 values matched the frozen source closure. The one donor test was
adapted only from archive evidence/config paths to the ported packet and root
registry. The existing sanitizer library, generator, runner, and sanitizer
test were advanced under the four frozen S6 successor reasons. The generator
is now verify-only; its replay reproduced both reward-blind slices and the
12-cell recipient census with zero Docker, model, or provider requests.

The first PORT verification rejected the otherwise exact 312/226/86 manifest
because the 11 new rows had been appended instead of lexically sorted. A
deterministic array sort changed only row order. PORT and MAP verification then
passed with 312 rows and 430 mapped paths; the substrate replay and 19 focused
donor/sanitizer tests also passed. The frozen target verifier then reported
only the intended target-frozen lifecycle and missing fresh-evidence errors.
Its lifecycle test failed its old pre-materialization regex for the same
reason: targets now exist while state intentionally remains `target-frozen`.

The first S4c successor verification exposed exactly 11 stale assumptions:
the old 301-row total, four byte-only sanitizer surfaces, the now-materialized
deferred donor test, and their source-bound counterparts. The verifier was
narrowed to the exact active S6 packet, four frozen successor reasons, exact
312-row boundary, and the single deferred donor target. It continued to check
every historical source blob. Normal and source-bound S4c verification then
passed, as did all eight focused S4c tests. S4d and S5 each still rejected only
the 312-row and 226/86 class totals because their frozen successor predicates
intentionally wait for `candidate-pass` or `pass`; those failures are retained
until fresh execution evidence permits the transition.

The frozen S6 verifier and test hashes remain byte-exact. v1 remains clean at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. At this preflight boundary the
fresh v2 evidence and S6 runtime roots were absent. No model, provider, worker,
Docker task, Docker registry, experiment, benchmark, or live OMP request had
occurred; raw browser HTTP, CPU, memory, energy, Driver, and helper usage
remain `unknown` where unavailable.

Prediction deviation: L1. The single manifest-order failure and exact
predecessor lifecycle seams did not alter the frozen sanitizer hypothesis or
execution gate.

## Static Admission

`npm run campaign:sanitizer:static` passed once and wrote only the immutable
v2 static admission record plus the pinned local harness worktree. The record
binds candidate sample
`1d80ebf5ebd45e86767d8e5da0a06d42c42238547538030262c828af1a920a7a`,
harness commit `726c5461e2ef52d83cf1ea2107870a8bb3328d57`, harness tree
`f178530b37202c549b1b2b3300db2da90da648db`, Parquet SHA-256
`a45b1fe4e2f0c8390b2b2938ac83e92ed5979000856808f3679c07812e9e6dcd`,
PyArrow 22.0.0, and Linux/amd64 Docker 29.2.0 on `desktop-linux`.

Admission hash
`b673c61dfd63e979910fc18b4317d82fb78f9b9c5f4cda22810521549ff6c4a7`
records no errors, zero labeled containers, zero Docker task runs, zero Docker
registry tool calls, and zero model or provider requests. A post-run census
found no labeled container and no other fresh evidence file. Static admission
does not count as a sanitizer receipt and does not admit S6.

## First-Task Disconfirmation Attempt 1

The first `npm run campaign:sanitizer:one` invocation stopped after 401.6
seconds with no receipt and no sequence entry. Image resolution and protected
materialization completed, but the base-arm sanitizer failed after resetting
to base commit `55bcbd8d172b689811fae17cde2f09218dd74e9c`.
Strict Git validation reported the malformed loose ref
`refs/remotes/origin/HEAD` with all-zero object identity. The failure produced
infrastructure exclusion hash
`60d7ea5676a7314a962b48389b06cc5547eefdae8ba8cce7ff25116c06d0ae35`.

The exact exclusion bytes are retained at
`evidence/repair-attempts/django__django-16612-attempt-001.json` with file
SHA-256 `46e9c6bb17a368dcd578d30b1fb5b99cfcf02cc9b8db8165876cf5743aecf916`.
The external generated sanitizer and cleanup witnesses remain under the
prefix-bound runtime attempt root with SHA-256
`3e9a7f01f181c11a1a345fb77eda62b2d15575b882966ab68cc4c0dbca8a03b6`
and `aac10ee46bab68c87dccf33ea2326f909ae864b8a259e3a69aeb9a399e260cab`.
Post-failure census found zero labeled containers and no retained task image.
The observed attempt used one task, one base-arm container, one manifest
inspection, one non-preexisting image pull, zero model/provider/worker
requests, and unknown raw HTTP count. No gold arm, receipt, sequence,
experiment, benchmark, or live OMP request occurred.

Localization showed that `git for-each-ref` warns about but omits the broken
non-symbolic ref. With no matching configured remote, the ref survives to
strict `git fsck`. The first local diagnostic setup was rejected by shell
policy before execution because it contained a recursive removal. A
path-checked, non-destructive retry confirmed the omission warning; Git for
Windows removed the ref through `git remote remove`, so it did not reproduce
the container's no-config behavior. The execution exclusion remains the
authoritative disconfirmation.

The prospective repair adds one unconditional removal of only
`$git_dir/refs/remotes` and `$common_dir/refs/remotes`, after symbolic-ref
deletion and before configured remote removal. Ordering assertions were added
to the existing sanitizer test. All 13 sanitizer checks and all 19 focused
substrate/sanitizer tests passed. PORT verification retained exact 312/226/86
totals, MAP verification passed with 431 paths, source-bound S4c verification
passed, and both frozen S6 hashes remained exact. The archived failure remains
mapped while the fresh lane contains zero exclusions, receipts, or sequence
entries, making a second bounded `--one` invocation auditable rather than a
retroactive success claim.

Prediction deviation: L2. Symbolic-ref-first cleanup was necessary but not
sufficient for a malformed non-symbolic remote ref with no configured remote.
The changed mechanism is one exact pre-fsck cleanup boundary; the acceptance
gate, task order, and ten-receipt requirement are unchanged.

## First-Task Disconfirmation Attempt 2

The second `campaign:sanitizer:one` invocation completed both isolated arms
and cleanup in 528.9 seconds. It proved the malformed-ref repair: both arms
passed symbolic-ref deletion, remote-ref removal, strict fsck, protected-file
absence, base identity, and post-base inaccessibility. Base correctly graded
unresolved, but the runner graded gold unresolved too and wrote a rejected
receipt before stopping. It did not start task 2.

Rejected receipt hash
`e43eba31a74fe7a4c4c35b182e6e97bda4076c5603519429ffa9b83f3daddf05`
and sequence hash
`c3b3d1f0375b4d528b2c07c4145c8cb683319e3833529dfb566b085cb5c63647`
are retained under `evidence/repair-attempts/`. Their exact file SHA-256
values are `5d9af8cdf21704a0ff404c818c89618c5bdd51c5dc04b1619ede21fbda1cb231`
and `effef8ba34fdb3c074675bdeb2e77c49c459935e884bc2dbb2ab4db14c1b3768`.
The receipt records immutable image digest
`sha256:137a786fa5c144b030bad6340482edd74c902c5e7569d6f6bdced3fffd6fbe3a`,
zero model/provider requests, serial network-none containers, successful
container/image cleanup, and only `gold_unresolved` as its admission failure.
The attempt used one task, two containers, one manifest inspection, and one
non-preexisting image pull. Cumulative failed-attempt usage is therefore two
tasks, three containers, and four registry tool calls; raw HTTP remains
`unknown`.

The pinned evaluator script writes its start/end markers through Bash xtrace,
and Django writes unittest progress to stderr. The runner preserved stderr but
passed stdout alone to the pinned grader, producing 0/0 counts for both arms.
An initial zero-Docker diagnostic wrapped stdout in markers; it changed patch
application to true but still classified all expected tests missing. The
correct direct stderr replay then produced base fail-to-pass 0/2 with
pass-to-pass 335/335, and gold fail-to-pass 2/2 with pass-to-pass 335/335.
Both redacted count-only replay records are retained. Python emitted a local
RequestsDependencyWarning during both replays; the warning did not alter the
deterministic grade output.

The prospective runner repair executes the protected evaluator with `2>&1`
inside the container so xtrace markers and framework output enter one ordered
grading stream. A regression assertion forbids the old split invocation. All
14 sanitizer checks and all 20 focused substrate/sanitizer tests passed. PORT
and MAP verification, source-bound S4c verification, frozen target hashes, and
the expected-only target error census passed. The rejected receipt and
sequence remain mapped outside the fresh lane; fresh exclusions, receipts,
and sequence entries are zero before attempt 3.

Prediction deviation: L2. Attempt 2 validated the sanitizer mechanism but
disconfirmed the runner's stdout-only grading assumption. The repair changes
only stream capture; protected evaluator bytes, grader, task, gold patch,
receipt rules, and stopping boundary remain unchanged.

## First-Task Disconfirmation Attempt 3

The third `campaign:sanitizer:one` invocation completed in 537.9 seconds and
produced the first admitted v2 receipt. Receipt hash
`f5aa1dfd4ebb275700e09280d1233a1a0f3daf1bdf63bf1867a130cfeee798a6`
binds the same frozen task and immutable image digest, base fail-to-pass 0/2,
base pass-to-pass 335/335, gold fail-to-pass 2/2, gold pass-to-pass 335/335,
agreeing grade replays, exact base head/tree, empty refs/remotes/reflogs,
strict empty unreachable-object output, protected-material timing, serial
network-none execution, and complete container/image cleanup. The one-entry
sequence hash is
`1b74e16ddbc711a3b05eb65f556bcd250e9f4464c0fc695ac4d78a4428a19808`;
its exact command mode is `one` and no task 2 started.

Attempt 3 used one task, two containers, one manifest inspection, and one
non-preexisting image pull. Cumulative first-task-gate usage across all three
visible attempts is three task attempts, five containers, and six registry
tool calls. Model, provider, worker, experiment, benchmark, and live OMP
requests remain zero; raw HTTP remains `unknown`.

The first frozen target-verifier invocation at this valid partial state threw
`canonical JSON rejects undefined at receipt_hash` because its ten-entry
sequence comparison dereferences not-yet-created receipts. The frozen bytes
were not changed. Direct receipt validation, hash recomputation, and exact
one-entry sequence validation passed; fresh census found one admitted receipt,
zero exclusions, and no premature admitted slice or final manifest. The
verifier crash is retained as an intermediate-state limitation and makes no
final admission claim. Its ten-entry acceptance domain remains the frozen end
gate.

Prediction deviation: L1. The repaired execution matched the retained stderr
replay exactly. The only deviation was the frozen verifier's unsupported
partial-state path, not task, sanitizer, receipt, or sequence behavior.

## Uniform Gate Run 1

The first resumed `campaign:sanitizer:run` invocation stopped after 1432.6
seconds at the first non-admitted task, as required. Task 2
`django__django-16485` admitted with receipt hash
`79ffb52ff15c0e80cbbe11d5eba808f32dcc415e7bced85aba6a52a83ef1e0b1`;
task 3 `django__django-16100` admitted with receipt hash
`330b1db3fe98efef65f06abc8fa3e66c78cd134161f06b46474554c9a1c6e4cc`.
Task 4 `astropy__astropy-14539` completed both arms and cleanup but wrote
rejected receipt hash
`f4a198d8f0624836af445fcf0aa8e175e13dd941976819e906637074d19d50f6`.
Task 5 never started.

The exact rejected Astropy receipt, four-entry sequence snapshot, and two
redacted grades are retained under `evidence/repair-attempts/` with file
SHA-256 values
`964fd03fed291cd1d312a760b3d5ebb3da597853a15904e268265f2f8b523daa`,
`481b35e4452abd9d28afa5426483f1295a18703e356af0416af891e1c76cb0ea`,
`d8f4401eb4351eae84a371a4c19995c0d92bfc1d70436ae7ef1a2704c283748a`,
and `6b97284c8a89ff8f140478127817e1f2248fde46cbab5d69a1665b85f34b1344`.
Its immutable image digest is
`sha256:a8d0f9829ec24dfb23a2f0097a245ee60faf1b396b33b3af5c22d7ac5f3c00ab`.

Both arms failed before pytest collection because the pinned evaluator invoked
PEP 517 build isolation and attempted to download build requirements inside a
`--network none` container. Pip exhausted DNS retries for `setuptools`; both
grades therefore recorded fail-to-pass 0/2 and pass-to-pass 0/46. The gold
patch itself applied cleanly, sanitizer witnesses agreed, protected material
remained isolated, and container/image cleanup passed. The rejected result is
environmental evidence, not a task-resolution result.

The prospective runner repair sets `PIP_NO_BUILD_ISOLATION=1` and
`PIP_NO_INDEX=1` only for the protected evaluator process, forcing reuse of
the immutable image's pinned build toolchain while preserving network-none
execution. An exact source assertion covers both variables. The rejected task
4 receipt and sequence snapshot were archived; the fresh sequence was restored
to its prior valid three-admitted-entry hash
`e588c50983a87689f12af963984c2f7701ced344645acd9ce4498df9dbb0aed1`
without altering receipts 1-3. This enables an auditable task-4 retry rather
than rerunning or reclassifying admitted predecessors.

This run used three task attempts, six containers, and six registry tool
calls. Cumulative physical usage is six task attempts, eleven containers, and
twelve registry tool calls. Model/provider/worker/experiment/benchmark/live
OMP requests remain zero; raw HTTP remains `unknown`. PORT and MAP checks,
source-bound S4c verification, and all 20 focused tests passed after repair.

Prediction deviation: L2. The frozen network-none boundary exposed an
installer assumption in the pinned evaluator. The repair narrows package
installation to image-local dependencies and does not alter task selection,
gold patches, tests, parser, receipts, or admission thresholds.

## Uniform Gate Task-4 Attempt 2

The next resumed run retried only Astropy task 4 and stopped after 438.2
seconds with the same rejected receipt hash and no task 5 execution. The
runtime log proved `PIP_NO_INDEX=1` was active: pip made no index retry and
reported `--no-index`. It also proved `PIP_NO_BUILD_ISOLATION=1` retained
build isolation, creating another build environment and failing to locate its
requirements. Both redacted grades remained unresolved with 0/2 fail-to-pass
and 0/46 pass-to-pass.

The duplicate rejected receipt is retained under its distinct attempt-002
path with the same file SHA-256
`964fd03fed291cd1d312a760b3d5ebb3da597853a15904e268265f2f8b523daa`.
Its base and gold grade files have SHA-256
`0605cd20b7509c8448bf3ae386ea9a467c14303b7ea4408e3a11258c6d80fdef`
and `125fb31397105b1c41aba100df22946b4d3161d1b9868846307589a30265491e`.
The four-entry sequence was byte-identical to the already retained attempt-1
snapshot and is not duplicated again. Runtime test logs remain at attempt-002
with SHA-256
`147b6127b33fc6e17bf4bfef919e5bcc2ab5dc27c384dcbd969fcd1d6b46b39a`
and `90b97c8f42dcc17e9bb450f5df30355a419b7885122397b6eb0f3f7e69873d57`.

Inspection of pip's pinned option definition and configuration parser showed
that the negative environment name maps to the positive `build_isolation`
destination. Boolean value `1` therefore enables isolation; value `0`
disables it. A local parser disconfirmation with
`PIP_NO_BUILD_ISOLATION=0` and `PIP_NO_INDEX=1` returned exactly
`build_isolation: 0` and `no_index: 1`. The runner and exact source assertion
were corrected to those values. No network route or dependency was added.

Attempt 2 used one task, two containers, and two registry tool calls.
Cumulative physical usage is seven task attempts, thirteen containers, and
fourteen registry tool calls. Model/provider/worker/experiment/benchmark/live
OMP requests remain zero; raw HTTP remains `unknown`. The fresh lane was
restored to the same valid three-entry resume hash, and PORT/MAP,
source-bound S4c, `git diff --check`, and all 20 focused tests passed.

Prediction deviation: L2. The offline strategy was correct, but pip's
counterintuitive negative-option environment semantics invalidated the first
value. The correction is parser-derived and leaves every scientific gate
unchanged.

## Uniform Gate Task-4 Attempt 3

The next resumed run retried only Astropy task 4 and stopped after 431.1
seconds with the same rejected receipt hash and no task 5 execution. The
runtime log proved build isolation was disabled: pip prepared editable
metadata in the testbed interpreter rather than creating an isolated build
environment. It then failed because that interpreter lacks the image-local
build requirement `extension_helpers`. Both arms continued to pytest, but
the incomplete editable installation caused collection failure; both redacted
grades remained unresolved with 0/2 fail-to-pass and 0/46 pass-to-pass.

The duplicate rejected receipt is retained under its distinct attempt-003
path with file SHA-256
`964fd03fed291cd1d312a760b3d5ebb3da597853a15904e268265f2f8b523daa`.
Its base and gold grade files have SHA-256
`c098878a880c64d3866ee9622335742e75805f74733eeded84e3d9203a840c70`
and `a1d9a9ad0fcc1d46af0c9fb60cac8540a624e91ef2c334da5f2a1849ee8d24ab`.
The four-entry sequence was byte-identical to the retained attempt-1 snapshot
and is not duplicated. Runtime test logs remain at attempt-003 with SHA-256
`ad2ffc58fc873f8bc6ee6f694d5d39a2a8a80f247f2bf0f4a44ee05478aabba7`
and `0af86ad62acb3ac18d1f178458d0e2469fa3878a6ac5d91113104772287f5d83`.

Attempt 3 used one task, two containers, and two registry tool calls.
Cumulative physical usage is eight task attempts, fifteen containers, and
sixteen registry tool calls. Model/provider/worker/experiment/benchmark/live
OMP requests remain zero; raw HTTP remains `unknown`. All labeled containers
and the nonpreexisting image were removed. The live lane was restored to the
same valid three-entry resume hash before any bounded dependency inspection.

Prediction deviation: L2. Correct pip option semantics exposed the next
offline dependency boundary. This is an evaluator-environment failure, not a
sanitizer, gold-patch, parser, or task-selection result.

## Dependency Diagnostic and Aborted Attempt 4

A bounded diagnostic pulled the same immutable Astropy image and ran one
network-none container without protected material or workspace changes. The
image declares six build requirements, has Astropy, NumPy, setuptools, and
wheel installed in the testbed environment, but contains no filesystem
candidate for `extension_helpers` and no locally built pip wheel. The
interpreter import sub-probe was invalid because shell quoting removed its
string literals; that failure is explicit in the diagnostic record and is
not used by the dependency claim. The container and image were removed.

A subsequent read-only state-validation command was mistakenly invoked as
`--run` under a five-second shell timeout. The shell timeout orphaned the Node
runner and its image pull after the runner wrote attempt-004's task record,
but before any container, receipt, or sequence update. Both exact orphaned
processes were terminated. The partial task record remains under runtime with
SHA-256
`752a4d014481ccf03fe250211536cfd61815b780049b0a52ee6c47d7a12b9a66`;
the canonical three-entry sequence remained unchanged and no task image or
labeled container remained.

The diagnostic used one container and one registry tool call. The aborted
task attempt used no container and reached one manifest inspection plus one
pull call. Cumulative physical usage is nine task attempts, sixteen
containers including the diagnostic, and nineteen Docker registry tool
calls. Model/provider/worker/experiment/benchmark/live OMP requests remain
zero; raw HTTP remains `unknown`.

Prediction deviation: L2. The image inventory falsifies the assumption that
disabling isolation alone supplies all build requirements. The accidental
attempt is an operator execution failure and cannot be reused as evidence of
task behavior.

A second bounded diagnostic sanitized the same base in one network-none
container without copying protected material. Sanitization removed the
image's ignored generated C files and compiled extensions, as required by
`git clean -fdx`. The image's Astropy installation is editable from
`/testbed`, so collection then failed with exit 4 because those extension
modules no longer existed. The same offline editable install failed with exit
1 at `extension_helpers`; collection remained exit 4 before and after it.
Disabling pytest's warnings plugin also remained exit 4, proving plugin
capture is not the underlying boundary.

This diagnostic used one container and one registry tool call, bringing
cumulative physical usage to nine task attempts, seventeen containers
including diagnostics, and twenty Docker registry tool calls. Its container
and image were removed. Model/provider/worker/experiment/benchmark/live OMP
requests remain zero; raw HTTP remains `unknown`.

The diagnostic establishes that preserving post-base compiled artifacts
would weaken sanitization and still leave unverifiable build provenance. The
prospective repair must instead rebuild from the sanitized base using
hash-verified offline tools while retaining `--network none`.

PyPI primary metadata bound contemporaneous releases and wheel hashes for
`extension-helpers==1.0.0`, `setuptools-scm==7.1.0`, and the build-declared
`Cython==0.29.30`. A host-side `pip download --no-deps` materialized exactly
those three wheels under ignored runtime; all three SHA-256 values matched
PyPI. Raw HTTP request count for that retrieval is `unknown`; no model,
provider, Docker, worker, benchmark, or live OMP request performed it.

The first offline-build diagnostic installed all three wheels successfully
inside a sanitized, network-none container, then stopped before the editable
build because the diagnostic attempted to read a nonexistent
`setuptools_scm.__version__` attribute. That assertion failure is retained
and cannot support a build claim. Cleanup passed. It used one container and
one registry tool call, bringing cumulative physical usage to nine task
attempts, eighteen containers including diagnostics, and twenty-one Docker
registry tool calls.

The next diagnostic retry stopped even earlier: Windows argument transport
corrupted inline Bash command substitution and passed trailing probe text to
`conda activate`. No tool install, editable build, collection, or protected
material operation occurred. Cleanup passed. This transport failure used one
container and one registry tool call, bringing cumulative physical usage to
nine task attempts, nineteen containers including diagnostics, and
twenty-two Docker registry tool calls. The retry replaces inline transport
with a byte-stable script copied into the container.

The byte-stable diagnostic then installed the same three wheels, rebuilt the
sanitized Astropy base through the unchanged editable-install command, and
collected the existing FITS-diff test module. The editable build exited 0;
its 117252-byte, 832-line log has SHA-256
`e301ab3c8c2e7fa8e3ab5cd5af11590f9567206644c6a0343967ea46d675d532`.
Post-build Git status remained empty. Collection exited 0 with 48 tests; its
3809-byte, 52-line log has SHA-256
`bf5c9e22cdf554e6c40c9e14a5d9d83b4ba382b5ca53f6dd257bfdd2e0c286c5`.
No protected material was copied. Container and image cleanup passed.

The successful diagnostic used one container and one registry tool call,
bringing cumulative physical usage to nine task attempts, twenty containers
including diagnostics, and twenty-three Docker registry tool calls. The
three wheels are now immutable content-addressed CAS inputs under a manifest
that binds package, version, bytes, SHA-256, PyPI metadata source, license,
and the single applicable task. The runner validates all bytes before image
resolution and installs them identically in both arms with explicit
`--no-index --no-deps` inside the existing network-none container.

The offline bundle manifest has bundle hash
`89467746028129768c1378407673afe8578d4b97b6a489460617adcde9901ac3`
and file SHA-256
`9c47dbb77f761ab485691c96196acb440108d5e051f28a55c1ec3a0b3b894bdd`.
Diagnostic records 001 through 005 and the aborted-attempt record have file
SHA-256 values `d778c2137fb46abd29e5402cac2e135a930874632b1886c6145f3f94edccb1f3`,
`22ff914d8291c6626f995d31175f53364876518524809121720b0a7ad4bb62fa`,
`6e1b0ab05b04f8369160290f376394f98827cceb56f5a5b20a36a2dc685bf7a1`,
`dd3d7b56a08ec891b97afdc0dfa359bddfe3dca9d9c909a2aedba9c10a47a9e1`,
`03d238016c201d6070ad33825f69a4311858469963d86ea1bbf1d77dc90b2131`,
and `b115dc5dcfb1ca328f7919d443fc8d24831fc77882ce626d7d94cdeaedf31e11`.

The integrated runner and sanitizer-test hashes are
`4c7e3e4503687e5bcfe50bbf4c0ab1cd40f8459c24af945c6f9f6b6d44b82818`
and `07aac88c42ed8b0baaa519cb12fe9da71d20080da264911214221b2e6652fc60`.
PORT 312/226/86, MAP 455, 21 focused tests, verify-only substrate replay,
source-bound S4c verification, and `git diff --check` pass. A first MAP check
failed only on the two intentionally stale target hashes and passed after
their update. An earlier mistyped `npm run verify:port` command failed because
that alias does not exist; the canonical `verify:port-manifest` command passes.
No labeled diagnostic or sanitizer container and no Astropy task image remain.

## Uniform Gate Tasks 4-8

Task-4 attempt 5 admitted Astropy with base unresolved, gold resolved, replay
agreement, and receipt hash
`8e4ee9dfc3681b20d64e6aabf2a3d51a4dc93806cc91476ddea12086ad9b0711`.
The integrated offline bundle installed identically in both arms and the
image remained network-none. Tasks 5 `django__django-12308`, 6
`sympy__sympy-13647`, and 7 `django__django-11532` then admitted in exact
order with receipt hashes
`787e5130c90796f68ef22a2d15e47b22753ba62ecf9f6116769bd597a63a2ee0`,
`6e99d39d82a357a5522c411c736844422d049927232e4d85e38ba7f347d4c442`,
and `eacabfec531238947e6d0c025fcd505e421716e52a54e687736699860d2fb7ac`.
The seven-entry admitted sequence hash is
`275e0ea0473a9df3440b0e5e3331b8fbca18fbc029689e4a64bf95dd81a5cd57`.

Task 8 `scikit-learn__scikit-learn-14983` stopped in its base-arm sanitizer
before protected material or grading. Strict `git fsck` exited successfully
but emitted one warning for reachable historical tree
`5475d108765c5591003210e70fc01bf2a77fca55`:
`zeroPaddedFilemode: contains zero-padded file modes`. The sanitizer treated
all nonempty fsck diagnostics as unreachable-object evidence and wrote
infrastructure exclusion hash
`a39b3655a8d1837b42d80d2433cb6dbb77ef6e821c15cac84bded37ee47a1cf4`.
Its exact archived file SHA-256 is
`fba90803c9b129747ce4a4f66a3c4f8c3aabffd4666476f933703d34fb5ed0bd`.
The task record, sanitizer script, and cleanup record have SHA-256 values
`8fd35899d4112e1f905c13d9494c94fb0b28d53415a2d7156339796177b71dc1`,
`f732562f6b6b022a3ab64d5ed8a6ce6f074aedc6501a860cad6003132b51235b`,
and `aac10ee46bab68c87dccf33ea2326f909ae864b8a259e3a69aeb9a399e260cab`.
The container and nonpreexisting image were removed, no receipt or sequence
entry was written, and task 9 never started.

This campaign segment used five task attempts, nine containers, and ten
Docker registry tool calls. Cumulative physical usage is fourteen task
attempts, twenty-nine containers including diagnostics, and thirty-three
Docker registry tool calls. Model/provider/worker/experiment/benchmark/live
OMP requests remain zero; raw HTTP remains `unknown`.

Prediction deviation: L2. The empty-output fsck assertion conflated a
reachable legacy-tree warning with unreachable-object retention. The repair
must retain strict fsck exit/error handling and reject every unexpected line,
while classifying only the exact Git `zeroPaddedFilemode` warning form as an
allowed observation.

The prospective repair adds one shared classifier. Empty fsck output and the
exact `warning in tree <40-hex>: zeroPaddedFilemode: contains zero-padded file
modes` form yield an empty unreachable-object observation only when fsck exits
0. An unreachable-object line, any unrelated diagnostic, or nonzero exit
remains rejecting. The generated sanitizer preserves strict fsck execution,
filters only that exact warning form, emits it as an allowed observation, and
fails on every unexpected line. Receipt witness collection uses the same
classifier rather than testing total diagnostic emptiness.

The repaired library, runner, and sanitizer-test SHA-256 values are
`4d4e2499cc633297c61d76ec934b7979fb1575e246ceb9162b8715b537333e0d`,
`6f074d30591a4126ef6418a3e7d613b0ae1ec5ed705a6035737b8a00b6a1ad38`,
and `0ca1c9fb3fd302db87cffc38697b7817f09b35da67906d26d40f5c9c43115469`.
PORT 312/226/86, MAP 456, all 22 focused tests, verify-only substrate replay,
source-bound S4c verification, and `git diff --check` pass. The generated Bash
block was printed and inspected after one display-only Node invocation failed
from host quoting; that failed display changed no file or execution evidence.
The live lane remains exactly seven admitted receipts, zero exclusions, and
the same seven-entry sequence.

Task-8 attempt 2 stopped again in the base sanitizer, but at the new filter's
shell control path rather than fsck classification. The exact warning left
the inverted grep output empty and grep returned its normal no-selected-lines
status 1. The inherited `ERR` trap fired on line 65 despite `set +e`, before
the script could capture that status. Exact exclusion hash
`40cc28301b482d1311dcf42ba416a8462144a83cdc08b1ec0fe78cbd1364db7e`
is archived under its distinct attempt-002 path with file SHA-256
`08367fd915b294c6fb580decef0104dd44856d8ee11b5851bedbb86533d96f4c`.
The generated sanitizer and cleanup record SHA-256 values are
`fb3aa64c1156152458a8b7bc05d71d76b02b97d86109f679f3274b20049a038f`
and `aac10ee46bab68c87dccf33ea2326f909ae864b8a259e3a69aeb9a399e260cab`.
No receipt or sequence entry changed and task 9 again did not start.

Attempt 2 used one task, one container, and two registry tool calls.
Cumulative physical usage is fifteen task attempts, thirty containers
including diagnostics, and thirty-five Docker registry tool calls.
Model/provider/worker/experiment/benchmark/live OMP requests remain zero;
raw HTTP remains `unknown`. The repair moves grep into an `if` test, where
Bash suppresses `ERR`, and captures only the conditional's else status.

Prediction deviation: L2. The classifier and exact warning boundary remain
valid; only Bash ERR-trap semantics invalidated the first shell implementation.

An executable GNU Bash probe under the same `set -euo pipefail` and `ERR` trap
proved the corrected conditional: the allowed warning produces status 1 and
an empty unexpected log without firing the trap, while an unreachable line is
selected into the unexpected log. Probe script SHA-256 is
`6c6678e9d597bd7880c1f2484f3a2b336fecc5a136bfd598d9f925d21758ebac`.
The final library and sanitizer-test SHA-256 values are
`fdbc38c6856bfb2889ec0fb6c505336797b563137eaa9d3fd2e3e352a9f306a8`
and `e94b6a6d7508d24c82e996dceab5969babd650378c963ad1fc774e1ac20849e4`;
the runner remains
`6f074d30591a4126ef6418a3e7d613b0ae1ec5ed705a6035737b8a00b6a1ad38`.
PORT 312/226/86, MAP 457, all 22 focused tests, substrate replay,
source-bound S4c, and `git diff --check` pass. The retry lane is exactly seven
receipts, zero exclusions, and seven ordered entries.

## Uniform Gate Tasks 8-10 and Sphinx Replay

Task-8 attempt 3 admitted `scikit-learn__scikit-learn-14983` with receipt
hash `d6854c892b66718d3c47947d6ce3c191c1c2b0150e0009d52e310e7a529d0c35`.
Task 9 `django__django-14765` then admitted with receipt hash
`d8c508ffc5d4c60db73d998407f9afd3962d5778c35ace1cce7e965820a13276`.
The resulting nine-entry admitted sequence hash is
`0a1fcdce705597825842ef1fcd369341ed4987d7641f00055f183be61902bef5`.

Task-10 attempt 1 ran both network-none arms and produced rejected receipt
hash `19c4482a91412a9b7edac46b362d3112e9a08f23e42e333837c3fe069450e5e2`.
Its exact archived receipt and ten-entry rejected sequence file SHA-256 values
are `f009f3532a7f47d00bd0aa3e2a1235a5392addd9b1cdc95f005cffab825235a8`
and `0bcf65c42c4dbd928e07e97072be7b57902ea6ea2eacc6a8c676ff923bbde617`.
The redacted base and gold grade file SHA-256 values are
`1135074fc8b5673532718150cb9b443e78c0956985aafec784ca71987f2e8503`
and `6e9c22fe5dd67b46f1b7ed44d51e49023a096507da2ba3563c17ba9fffdd75e1`.
Both reported F2P 0/2 and P2P 0/3. Their raw test-log SHA-256 values remain
`b7f0b3403dbb0aa22a8e1144f6df6a675ba326924cdecafd47abe02f9c82cb39`
and `0526b858cb4a60e1a7a0aba0f9bb7ed758c208ecef4a8747e66e8e512de888b3`.
Cleanup passed, and the nonpreexisting image was removed.

The protected evaluator checks public W3C, Google, and Sphinx links. Under the
frozen Docker `network=none` boundary, DNS and connection failures made both
arms fail independently of the gold local-file patch. Sanitization also
restored base `tox.ini`, removing the image-setup `pytest -rA` reporting
adaptation required by the pinned grader to observe passing P2P tests. The
rejected receipt remains immutable. The active receipt was removed only after
archival, and the active sequence was restored to its nine admitted entries.
Its physical file SHA-256 is
`9989d3d98b6c4c5924eb51e67681bd7baad3ae8895d1fa7f86d0d1c0f4b8fcf0`.

The first diagnostic wrapper had two no-operation host failures before any
pull: one PowerShell parse error and one expected absent-image stderr promoted
to a terminating error. Its resource-bearing retry pulled the immutable
image and created one network-none container, then PowerShell promoted normal
sanitizer Git progress on stderr to a host transport failure. The `finally`
path removed the container and image. Diagnostic record 001 has file SHA-256
`36c5bb227fe56dd8619aaca83820cde2db36b7876a35fc9a2da7c4839108f299`.

Diagnostic 002 used one additional pull and one network-none container. A
pytest-scoped `requests.Response` replay intercepted only the exact public
linkcheck endpoints, delegated localhost, and recorded every replayed call.
Without `-rA`, pytest physically reported two failures and three passes while
the grader still classified P2P 0/3. With `PYTEST_ADDOPTS=-rA`, base graded
F2P 0/2 and P2P 3/3 unresolved; gold graded F2P 2/2 and P2P 3/3 resolved.
Both arms recorded the same 22-call manifest with SHA-256
`54e25e736977d7be7c7ae2ef669c8e2dc5014d6f596466a52e305ce47d0107b2`.
The base and gold test-log SHA-256 values are
`20370727103b28248227f65cf6ec667633b7180a6209845afd038c342660d3a1`
and `228b8a67b665ed7fcb765c765708242f8b47c5bd0abfa1b08fa08b55d20ada7e`.
The diagnostic record has file SHA-256
`640fa40d92254821449d946470ee90ea3218d895a093379ad5048e4ea9be0b1e`.
Its container and image were removed.

The prospective repair is confined to the three existing adapted S6 targets.
The library generates a task-scoped plugin, rejects unlisted public HTTP(S),
and validates the exact request multiset. The runner installs it after the
candidate seal, passes `-rA` through tox's existing `PYTEST_ADDOPTS` boundary,
retains a per-arm replay summary, and rejects base/gold profile disagreement.
The integrated plugin has SHA-256
`52481fc3ef9c36f31e817b7bc7d81f01d3d9dfb0eb63533f85d4c1145d4f09c8`,
2,346 bytes, and passes Python compilation. The library, runner, and test
SHA-256 values are
`84195d5d4aa1794246e6baae689535bd84f02cdbe4bcefe8c38c12e257822334`,
`b3d84491f08fac2e6c7f6f4b9220c1a25eaa483abfd833973417151cfce73cd3`,
and `7851ce6a3588888f172108359928cb693aafaf75e89b46b4be4dc8bfcae70844`.

PORT 312/226/86, MAP 463, all 28 focused substrate tests, verify-only
substrate replay, source-bound S4c verification, and `git diff --check` pass.
The active lane contains nine admitted receipts, zero exclusions, no Sphinx
receipt, and no labeled container or Sphinx image. Cumulative physical usage
is eighteen task attempts, thirty-eight containers including diagnostics,
and forty-three Docker registry tool calls. Model, provider, worker,
experiment, benchmark, and live OMP requests remain zero; raw HTTP remains
`unknown`.

Prediction deviation: L2. Deterministic transport replay was sufficient for
the live-network assumption, but the first replay exposed an independent
grader-observability dependency on the sanitized-away `-rA` setup change.

Task-10 attempt 2 admitted with receipt hash
`8504a8fde84ea1c08384111d0fc872a7b9b7dc582e55f6cbfa1302b9d0339285`.
The base grade is F2P 0/2, P2P 3/3, unresolved; the gold grade is F2P 2/2,
P2P 3/3, resolved. Their grade file SHA-256 values are
`156297054e34162f097fdbbc35a8616804e3e099660357bb3701f89d140768dc`
and `d93cb8effdd43eed851df0dd0e5314553b5ecd094e589ee2da5c2e02755593b5`.
Both retained replay summaries have file SHA-256
`63c8e6bfc22bedb0e8fb81aadec19c425f89db79513bdf53edf2599058111fa0`,
and both raw call manifests retain SHA-256
`54e25e736977d7be7c7ae2ef669c8e2dc5014d6f596466a52e305ce47d0107b2`.
Both cleanup records have SHA-256
`aac10ee46bab68c87dccf33ea2326f909ae864b8a259e3a69aeb9a399e260cab`;
zero labeled containers and no Sphinx image remain.

The finalized ten-entry execution sequence has hash
`3a7695c178ecd204ca76246c8bff1bceaad37da8af668415a1a41357a0b71fca`.
The admitted slice has hash
`ebc81eaf480c4f50b2d0c38722a677f3f148a47f38ceeda8ef78d3fe2345d1cf`,
and the fresh execution manifest has hash
`d562dcc68f7a5c4992f925e82c96ae6c84f171a8a897e748f3188f89fddb27e2`.
The manifest records ten admitted task runs, twenty arm containers, twenty
lane registry tool calls, zero model/provider/worker/experiment/benchmark/live
OMP requests, and raw HTTP `unknown`.

This retry adds one task attempt, two containers, and two registry tool calls.
Cumulative physical usage is nineteen task attempts, forty containers
including diagnostics, and forty-five Docker registry tool calls. The model,
provider, worker, experiment, benchmark, and live OMP request counts remain
zero; raw HTTP remains `unknown`.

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
- `CLAIM-S6-IMPLEMENTATION-001`: all 11 frozen targets and four exact S6
  successor adaptations are locally materialized with the required
  312/226/86 PORT boundary, but S6 remains unadmitted.
- `CLAIM-S6-IMPLEMENTATION-002`: static and focused executable verification
  passed without a Docker task or registry request; fresh sanitizer evidence
  remains the only admissible path to the candidate transition.
- `CLAIM-S6-STATIC-001`: the v2 static boundary is admitted and immutable, but
  it records zero task executions and cannot satisfy the fresh receipt gate.
- `CLAIM-S6-DISCONFIRMATION-001`: first-task attempt 1 is an immutable failed
  infrastructure result, not a sanitizer receipt or retroactive success.
- `CLAIM-S6-DISCONFIRMATION-002`: the failure is localized to one malformed
  remote-ref cleanup boundary, repaired prospectively with unchanged frozen
  task, receipt, and admission gates.
- `CLAIM-S6-DISCONFIRMATION-003`: attempt 2 is a valid rejected receipt caused
  by grading the wrong preserved stream, while direct pinned-grader replay
  establishes the expected base-fail/gold-pass behavior without admitting it.
- `CLAIM-S6-FIRST-TASK-001`: attempt 3 admits the exact frozen first task with
  an independently valid receipt and required `one` sequence entry, opening
  only the remaining nine-task uniform gate.
- `CLAIM-S6-UNIFORM-001`: tasks 2 and 3 are admitted in exact order, while the
  first task-4 result remains a visible environmental rejection and stopped
  the gate before task 5.
- `CLAIM-S6-UNIFORM-002`: task-4 attempt 2 independently reproduces the
  installer rejection and localizes it to pip's boolean environment semantics,
  not sanitizer or gold behavior.
- `CLAIM-S6-UNIFORM-003`: task-4 attempt 3 proves isolation is disabled and
  localizes the remaining rejection to an absent image-local build helper;
  task 5 remains unstarted and the three-task admitted prefix is restored.
- `CLAIM-S6-UNIFORM-004`: a bounded image inventory finds no offline
  `extension_helpers` source or wheel, and aborted attempt 4 changed no
  receipt, sequence, sanitizer witness, or task result.
- `CLAIM-S6-UNIFORM-005`: sanitized-base collection proves ignored compiled
  artifacts are required and correctly removed; pytest plugin changes cannot
  substitute for a base-derived offline rebuild.
- `CLAIM-S6-UNIFORM-006`: three exact PyPI wheels install under network-none,
  but diagnostic 003 stopped at its own invalid version assertion before it
  could establish an editable-build or collection result.
- `CLAIM-S6-UNIFORM-007`: diagnostic 004 is an argument-transport failure with
  no build result; its byte-stable-script replacement changes no tool bytes or
  task boundary.
- `CLAIM-S6-UNIFORM-008`: diagnostic 005 proves a hash-bound three-wheel bundle
  rebuilds the sanitized Astropy base and restores exact test collection
  without protected material or a container network route.
- `CLAIM-S6-UNIFORM-009`: tasks 4-7 are admitted in exact order, while task-8
  attempt 1 is an immutable pre-verifier fsck-warning exclusion that changed
  no receipt, sequence, task result, or downstream execution.
- `CLAIM-S6-UNIFORM-010`: task-8 attempt 2 is an immutable filter-control
  exclusion caused by ERR-trap semantics, not by an accepted fsck warning or
  any verifier result.
- `CLAIM-S6-UNIFORM-011`: tasks 8 and 9 are admitted in exact order, while
  task-10 attempt 1 is an immutable network-none rejection and the active lane
  is restored to its nine-receipt admitted prefix.
- `CLAIM-S6-UNIFORM-012`: bounded diagnostics preserve all host-wrapper
  failures and prove an exact task-scoped replay yields base unresolved and
  gold resolved without changing the protected evaluator or Docker network.
- `CLAIM-S6-UNIFORM-013`: the prospective Sphinx replay and reporting repair
  is integrated into the existing adapted S6 targets and passes its frozen
  pre-retry verifier boundary; S6 remains unadmitted pending task-10 retry.
- `CLAIM-S6-UNIFORM-014`: task-10 attempt 2 admits the exact frozen Sphinx task
  and finalizes ten fresh ordered receipts without relaxing the network-none,
  protected-material, grader, or cleanup boundaries.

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
- `EVIDENCE-S6-TARGET-FREEZE-004`: exact target-freeze commit reconstruction,
  no-local/no-hardlinks clone controls, zero unreachable objects, clean clone,
  and verified cleanup of the abandoned retry directory.
- `EVIDENCE-S6-IMPLEMENTATION-001`: archive-byte checks, adapted donor test,
  verify-only substrate replay, 312-row PORT manifest, 430-path MAP, and frozen
  implementation text checks.
- `EVIDENCE-S6-IMPLEMENTATION-002`: retained manifest-order, target-lifecycle,
  and S4d/S5 pre-candidate failures; passing 19 focused substrate/sanitizer
  tests and normal plus source-bound S4c verification.
- `EVIDENCE-S6-STATIC-001`: `swe-sanitization-v2/static-admission.json`, its
  admission hash, clean pinned harness worktree, and empty labeled-container
  census.
- `EVIDENCE-S6-DISCONFIRMATION-001`: retained attempt-001 exclusion, generated
  sanitizer and cleanup hashes, zero receipt/sequence census, and observed
  one-container/two-registry-call failed resource path.
- `EVIDENCE-S6-DISCONFIRMATION-002`: local malformed-ref diagnostic, exact
  remote-ref-directory repair, 19 focused passing tests, PORT/MAP checks, and
  source-bound S4c verification.
- `EVIDENCE-S6-DISCONFIRMATION-003`: exact rejected receipt and sequence,
  base/gold stderr hashes and redacted grader replays, stream-merge repair,
  and 20 focused passing tests.
- `EVIDENCE-S6-FIRST-TASK-001`: admitted attempt-3 receipt, base/gold grades
  and replays, one-entry sequence hash, cleanup census, cumulative resource
  accounting, and retained partial-verifier exception.
- `EVIDENCE-S6-UNIFORM-001`: task-2/task-3 admitted receipts, archived Astropy
  rejected receipt/sequence/grades, offline install logs, exact resume hash,
  and image-local installer repair.
- `EVIDENCE-S6-UNIFORM-002`: retained attempt-002 receipt/grades/log hashes,
  pip option/parser source, parser disconfirmation, corrected environment
  values, and validated three-entry resume state.
- `EVIDENCE-S6-UNIFORM-003`: retained attempt-003 receipt/grades/log hashes,
  metadata traceback for `extension_helpers`, cleanup census, cumulative
  resource accounting, and validated three-entry resume state.
- `EVIDENCE-S6-UNIFORM-004`: dependency diagnostic record, invalid import
  sub-probe disclosure, attempt-004 abort record and task-record hash, exact
  process cleanup, unchanged three-entry sequence, and resource accounting.
- `EVIDENCE-S6-UNIFORM-005`: protected-material-free collection diagnostic,
  sanitizer removal trace, pre/post-install and no-warnings exit codes,
  immutable image binding, cleanup census, and resource accounting.
- `EVIDENCE-S6-UNIFORM-006`: PyPI release metadata and hashes, downloaded
  wheel hashes, retained diagnostic-003 assertion failure, successful tool
  installation trace, cleanup census, and resource accounting.
- `EVIDENCE-S6-UNIFORM-007`: retained diagnostic-004 transport failure,
  no-operation boundary fields, cleanup census, byte-stable replacement
  script, and resource accounting.
- `EVIDENCE-S6-UNIFORM-008`: retained diagnostic-005 build/collection hashes,
  PyPI-bound bundle manifest, content-addressed wheel bytes, clean post-build
  status, runner preflight/install boundary, cleanup, and resource accounting.
- `EVIDENCE-S6-UNIFORM-009`: four new admitted receipts, seven-entry sequence,
  exact scikit-learn exclusion and runtime hashes, reachable-tree warning,
  cleanup census, stopped task order, and cumulative resource accounting.
- `EVIDENCE-S6-UNIFORM-010`: exact attempt-002 exclusion and runtime hashes,
  numbered generated script, Bash line-65 ERR trace, unchanged lane census,
  cleanup, and cumulative resource accounting.
- `EVIDENCE-S6-UNIFORM-011`: task-8/task-9 admitted receipts, archived Sphinx
  rejected receipt/sequence/grades, restored nine-entry sequence, cleanup,
  stopped finalization, and cumulative task resource accounting.
- `EVIDENCE-S6-UNIFORM-012`: diagnostic records 001/002, retained wrapper
  failures, sanitized source inspection, exact replay call manifests,
  base/gold grader results, network-none census, and cleanup hashes.
- `EVIDENCE-S6-UNIFORM-013`: generated plugin compile result, hostile replay
  profile tests, 28/28 focused suite, PORT/MAP checks, substrate replay,
  source-bound S4c verification, clean v1 status, and retry-lane census.
- `EVIDENCE-S6-UNIFORM-014`: admitted Sphinx receipt, base/gold grades and
  replay summaries, ten-entry sequence, admitted slice, execution manifest,
  cleanup and image census, and cumulative physical resource accounting.

## Candidate transition and whole-repository verification

The retained pre-transition S6 target run failed as intended because fresh
result evidence existed while canonical state still said `target-frozen`.
After the candidate transition, the first frozen target run exposed one
remaining lifecycle mismatch: the blocked repair still said
`repair-in-progress`. Changing only that field to `candidate-pass` restored
the frozen S6 target verifier and its eleven focused tests.

The first whole-repository test run then preserved a 502/506 candidate failure.
S3 correctly reported that the two new root registry files lacked canonical
STATE bindings; the S4d and S5 target tests still asserted the pre-S6
301/220/81 PORT totals; and the vocabulary verifier reported 284 occurrences
of thirty previously unadmitted evidence-hash labels. The byte-class S6 files
were not edited. The bounded repair added the two exact registry bindings,
advanced only the historical PORT-total assertions to 312/226/86, and admitted
the thirty observed hash labels into current vocabulary law. This follows the
same successor-test pattern used when S5 increased the PORT manifest.

The repaired candidate passes all 506 tests and the complete 26-stage default
verification chain. The frozen S6 verifier and test remain byte-identical at
SHA-256 `b73ef2f0b3692792f4e54bd9c9102a83aaff252599646b70d02afb77ece32f06`
and `4dadb58386a41ab3a1d3bd644882e8a1a5c0ece2fa9b3d6199e8a1477866a609`.
All thirteen source-bound commands pass against the sealed v1 commit; v1 is
clean before and after. Git LFS fsck passes. Strict Git fsck exits successfully
while preserving seven pre-existing local dangling objects: six blobs and one
commit. No S6-labeled container or image remains.

Verification did not add a task attempt, container, or registry call. Physical
usage remains nineteen task attempts, forty containers including diagnostics,
and forty-five Docker registry tool calls. Model, provider, worker, experiment,
benchmark, and live OMP request counts remain zero; raw HTTP remains `unknown`.

## CLAIMS

- `CLAIM-S6-CANDIDATE-001`: ten independently admitted fresh receipts and the
  exact frozen task substrate satisfy the S6 candidate gate without treating
  any kp-008 record as retroactive success.
- `CLAIM-S6-CANDIDATE-002`: the complete local test, default-verification, and
  source-bound chains pass after preserving and repairing the first 502/506
  whole-repository failure.
- `CLAIM-S6-CANDIDATE-003`: the candidate keeps v1 read-only, preserves the
  frozen S6 verifier, leaves no labeled Docker resource, introduces no code
  hash pin, and opens no downstream owner gate.

## EVIDENCE

- `EVIDENCE-S6-CANDIDATE-001`: ten receipt files, execution sequence hash
  `3a7695c178ecd204ca76246c8bff1bceaad37da8af668415a1a41357a0b71fca`,
  admitted-slice hash
  `ebc81eaf480c4f50b2d0c38722a677f3f148a47f38ceeda8ef78d3fe2345d1cf`,
  and manifest hash
  `d562dcc68f7a5c4992f925e82c96ae6c84f171a8a897e748f3188f89fddb27e2`.
- `EVIDENCE-S6-CANDIDATE-002`: retained 502/506 failure, repaired 506/506 run,
  26-stage `npm run verify`, eleven focused frozen-target tests, 479 MAP paths,
  312/226/86 PORT totals, and 27 registry bindings.
- `EVIDENCE-S6-CANDIDATE-003`: thirteen passing source-bound commands, clean
  v1 status before and after, frozen verifier hashes, passing LFS and strict Git
  fsck, seven disclosed local dangling objects, and empty labeled Docker
  container/image censuses.

## Candidate reconstruction

Candidate commit `b9d48630a18473b59cf1eb3a12ebc7caa6f7f4e4` was reconstructed
by the repository-owned clean-clone verifier in one 96.8-second invocation.
The disposable clone used `--no-local --no-hardlinks`, matched the exact source
commit, had no alternates file, and passed exact npm installation, admitted
source bootstrap and verification, all tests, the default verification chain,
Git LFS fsck, strict Git fsck, zero-unreachable inspection, and final clean
status. The verifier removed the clone after completion.

There was no orchestration retry. The structured receipt does not expose npm
audit vulnerability detail, source-bootstrap Git attempts or clone counts,
CPU, memory, energy, network, or helper usage; those values remain `unknown`.
The first state-recording patch used an insufficiently specific context and
placed the candidate commit in the historical S2 candidate block. An explicit
post-edit grep caught the error before staging or commit; the field was removed
from S2, inserted into S6, and the complete default chain then passed.
This receipt admits candidate reconstruction only. The packet remains active,
unsealed, and `s6_admitted: false` until a separately committed closure
transition and its own reconstruction pass.

## CLAIMS

- `CLAIM-S6-RECONSTRUCTION-001`: the exact S6 implementation candidate is
  independently reconstructable from reachable Git and LFS history with zero
  unreachable clone objects.
- `CLAIM-S6-RECONSTRUCTION-002`: reconstruction preserves all candidate gates
  without admitting S6 or opening S7, measurement, remote, archive, or cutover
  authority.

## EVIDENCE

- `EVIDENCE-S6-RECONSTRUCTION-001`: structured clean-clone receipt binding
  source and clone commit `b9d48630a18473b59cf1eb3a12ebc7caa6f7f4e4`,
  no local object reuse, absent alternates, zero unreachable objects, and clean
  final status.
- `EVIDENCE-S6-RECONSTRUCTION-002`: passing clone-local npm, admitted-source,
  506-test, 26-stage verification, LFS, and strict Git stages; zero setup
  retries and explicit unknown unreported usage fields.

## Closure disposition

The independently reconstructed candidate is admitted as the prospective S6
sanitizer repair. Canonical state records S6 and the blocked-repair disposition
as `pass`, while the packet reaches atomized `complete` with S7 named only as
its next slice. The six atoms, four-artifact registry, source closure, all fresh
and preserved evidence, reasoning record, and summary are bound by
`SEAL.json`.

The closure transition must preserve the same 506-test suite, 26-stage default
chain, thirteen source-bound commands, campaign substrate and sanitizer
replays, packet seal, Git/LFS integrity, clean v1 status, frozen target hashes,
and empty labeled-Docker census. A separately committed no-local reconstruction
of the closure transition remains required before S7 can open.

Prediction deviation is L2. The repair remained within the frozen milestone,
but the preserved installer, stream-order, malformed-ref, fsck-control,
Sphinx-network, vocabulary, and predecessor-total failures required bounded
prospective adaptations. No definition of done, source task, protected grader,
or archive byte was weakened. Unreported CPU, memory, energy, helper, and raw
HTTP usage remains `unknown`.

## CLAIMS

- `CLAIM-S6-CLOSURE-001`: independently reconstructed candidate
  `b9d48630a18473b59cf1eb3a12ebc7caa6f7f4e4` is admitted as the S6
  prospective sanitizer repair with ten fresh receipts.
- `CLAIM-S6-CLOSURE-002`: the canonical S6 packet is complete and seal-bound
  without changing the immutable blocked kp-008 result or its substrate bytes.
- `CLAIM-S6-CLOSURE-003`: S7 has not begun and all measurement, remote,
  archive-notice, and cutover gates remain pending.

## EVIDENCE

- `EVIDENCE-S6-CLOSURE-001`: candidate and reconstruction records, 506/506
  tests, default/source-bound/campaign verifiers, frozen hashes, clean v1, and
  Git/LFS integrity results.
- `EVIDENCE-S6-CLOSURE-002`: `packet.json`, `manifest.json`, `artifacts.json`,
  six atom files, `source-closure.json`, evidence trees, `SUMMARY.md`, and
  `SEAL.json`.
- `EVIDENCE-S6-CLOSURE-003`: `STATE.json`, exact resource counters, pending
  owner gates, and the required closure-transition reconstruction receipt.
