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

## CLAIMS

- `CLAIM-S6-FREEZE-001`: the exact sealed blocked archive input and 11-file S6
  admission boundary are frozen before any target materialization.
- `CLAIM-S6-FREEZE-002`: kp-008 remains a valid immutable blocked result;
  static admission and archived failures cannot count as fresh v2 receipts.
- `CLAIM-S6-FREEZE-003`: S6 is not active or admitted, and no model,
  measurement, remote, archive-notice, or cutover gate is opened.

## EVIDENCE

- `EVIDENCE-S6-FREEZE-001`: `source-closure.json`, archive Git blobs, kp-008
  `SEAL.json`, `SUMMARY.md`, failure manifest, and source-bound verifier.
- `EVIDENCE-S6-FREEZE-002`: exact target-absence checks, hostile closure tests,
  unchanged slice/seed contract, 2-of-12 census contract, and zero fresh
  receipt requirement.
- `EVIDENCE-S6-FREEZE-003`: five primary-source dispositions, retained Docker
  localization failure, clean v1 status, explicit unknown raw HTTP usage, and
  pending downstream gates.
