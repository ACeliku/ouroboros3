# S8 Cutover Checkpoint

Status: target freeze in progress on 2026-07-17.

## Owner Authorization

Gatekeeper approved the continuation plan and the standing autonomous goal
authorizes Sol to cross fully specified owner gates using best judgment. That
authority covers the charter's S8 private-remote creation and first push, v1
ARCHIVE notice and final anchor push, PhoenixVault default switch, executable
v1 archival, and cutover declaration. It does not sign an E1-064 measurement
lane, select a spend cap, freeze a live protocol, or authorize a model request.

## Localization

- Behavior: S8 spans the current repository, the v1 archive repository, two
  private GitHub repository states, one GitHub Actions run, and the external
  disposable PhoenixVault projection.
- Implicated files: `STATE.json`, `archive.json`, its schema, owner/cutover
  documentation, package verification order, packet records, v1 `ARCHIVE.md`,
  and `C:/Users/armir/PhoenixVault/refresh-vault.ps1`.
- Existing coverage: forward-only push validation, clean-clone verification,
  Git/LFS integrity, GitHub CI, packet seals, and historical S7 reconstruction.
- Smallest acceptance test: reject the observed preflight because the new
  private origin, v1 archive anchor/state, vault switch, and cutover receipt do
  not yet exist; then reject hostile receipt mutations independently.
- Confidence: medium. Local contracts are clear, but GitHub and CI are external
  mutable systems and require observed receipts.
- Credible strategies remaining: executable GitHub archival versus notice-only
  policy; single combined create/push versus separate validated creation and
  explicit first push.

## Prior Art

- **Adopt** GitHub CLI's non-interactive private repository creation from an
  existing source, but separate creation from the first push so the exact
  `main:main` operation is independently visible:
  <https://cli.github.com/manual/gh_repo_create>.
- **Adapt** GitHub's workflow-runs API by binding a completed successful run to
  the exact first-push head SHA:
  <https://docs.github.com/en/rest/actions/workflow-runs>.
- **Adopt** Git's explicit refspec semantics and forbid force, deletion,
  matching, all-ref, and mirror forms: <https://git-scm.com/docs/git-push>.
- **Adopt** GitHub repository archival as the executable v1 read-only boundary
  after the notice anchor is pushed:
  <https://docs.github.com/en/repositories/archiving-a-github-repository/archiving-repositories>.
- **Adapt** PowerShell's declared parameter default mechanism by changing only
  the optional `Repo` default before projection:
  <https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_functions_advanced_parameters?view=powershell-7.5>.

## Strategy

### Selected: Separate Private Creation And Explicit First Push

Create `ACeliku/ouroboros3` as an empty private repository, verify visibility,
add only `origin`, validate an explicit `main:main` request, push without force,
and bind the resulting remote ref and successful workflow run. This is more
falsifiable than `gh repo create --push`, whose creation and push effects are
combined.

### Selected: Executable V1 Archive

Add one exact `ARCHIVE.md` at v1 HEAD, commit and push it forward-only, verify
remote `main`, then archive the GitHub repository. The archive state makes the
remote read-only for all users and directly satisfies the charter's write-
frozen definition of done.

### Rejected: Notice-Only Write Freeze

A notice communicates intent but does not prevent another push. It cannot be
the cheapest executable disconfirmation of future writes.

### Rejected: Move The Imported Archive Commit

Changing `archive.json.archive_commit` from the exact source used by S2-S7
would invalidate frozen provenance. S8 instead adds a `final_anchor` binding
while retaining the imported source commit unchanged.

### Rejected: Sign E1-064 During Cutover

Cutover is infrastructure state, not experimental authorization. Lane and live
spend gates remain pending.

## Frozen Verifier

Hard gates:

- Ouroboros3 is private, unarchived, has default branch `main`, and its observed
  first push is exactly `main:main` with no destructive flags.
- The first-push workflow run is completed successfully at the exact pushed
  SHA; configured CI is not accepted as execution evidence.
- v1's final anchor is a child of the frozen source HEAD, contains the exact
  `ARCHIVE.md`, is pushed to private `origin/main`, and the repository is then
  reported archived.
- `archive.json` retains the imported `archive_commit` and adds an exact path,
  commit, SHA-256, remote, and receipt binding for the final anchor.
- PhoenixVault's script defaults to `B:/ouroboros3`; the generated projection
  binds the S8 corpus census and Atlas hash.
- Canonical state admits S8 and declares Ouroboros3 active while E1-064 lane
  signature and live spend remain pending.
- Frozen S7 verifier and test bytes remain byte-identical to their historical
  target-freeze commit; S8 replaces only current-tree invocation.

Acceptance tests:

- `npm run test:s8-target`
- `npm run verify:s8-source`
- `npm run verify:s8-target` must fail before materialization.
- After implementation, focused tests, target and live target checks, full
  tests, default verification, packet seal, CI, Git/LFS integrity, and remote
  no-local clean-clone reconstruction must pass.

Forbidden moves:

- No force, delete, mirror, all-ref, matching-ref, or history-rewrite push.
- No public repository or unverified visibility transition.
- No v1 edit beyond the exact notice and its commit metadata.
- No measurement-lane signature, protocol freeze, spend authorization, model,
  provider, worker, Docker, benchmark, experiment, or live OMP request.
- No edit to frozen S7 verifier or test bytes.

## Expected Blast Radius

The freeze adds one active packet, four control atoms, one preflight artifact,
the S8 verifier/test, package entry points, state metadata, MAP rows, and narrow
living-corpus successor recognition. It performs no external write. Candidate
materialization later adds two result atoms, three artifacts, the canonical
cutover documents/receipt, the archive final-anchor schema adaptation, and the
default-chain transition from current-tree S7 verification to S8.

## Freeze Development Observations

- The first focused boundary passed all 27 hostile S8 tests and all fifteen
  source bindings. The target verifier exited 1 and reported the missing
  cutover receipt, declaration, document bindings, owner-gate transitions,
  package transition, MAP rows, result artifacts, and active S8 lifecycle.
- S4d, S5, MAP, and living-corpus replay passed with the exact target-frozen
  overlay at four atomized packets, 22 atoms, and eight artifacts.
- The first full suite passed 562/563 tests. Vocabulary law rejected two newly
  coined JSON hash-field names. Both records were reshaped to existing
  canonical nested `sha256` and
  `verifier_tests_sha256` fields; no vocabulary or verifier rule was widened.
- The repaired focused suite passed 27/27 and vocabulary verification linted
  171 JSON and 31 Markdown documents. The final freeze suite passed 563/563 in
  18.1 seconds.
- The unchanged current default chain passed all 27 stages in 40.9 seconds,
  including 41 schemas, 513 MAP paths, 312/226/86 port rows, four atomized
  packets, 22 atoms, eight artifacts, 29 registry bindings, and zero live OMP
  requests.
- `npm run verify:s8-target` remains an expected failure before external
  materialization. No GitHub repository creation, push, v1 mutation, vault
  mutation, model request, provider request, worker request, Docker request,
  benchmark execution, experiment execution, or live OMP request occurred.
  Raw HTTP usage remains `unknown`.

Frozen candidate identities:

- `scripts/verify-s8-target.mjs`:
  `d62fdee8384fc7b84684ebf0c1154975d8fc528ff72f90ca9fdee392aecef7b1`
- `test/s8-target.test.mjs`:
  `2cc57243c19feff8e4d3702c2567b589fb7e8d5497fae5b32ebdf9b23a9246a9`
- `evidence/preflight.json`:
  `4a9649e4f3c75cf2abfac6aa5e2d08f883c7aa1910d9b6365f2b3ace394524ae`

Prediction deviation: L1. The external-state and lifecycle model survived;
only two record field names violated the existing canonical hash vocabulary.

## Target Freeze Reconstruction

Commit `9456c5534a61eec58c0366d3d7d3fdbc11cafe1a` freezes the S8 source
closure, preflight, target verifier/test, control atoms, and predecessor
lifecycle adaptations. The repository-owned clean-clone verifier reconstructed
that exact commit in one 90.2-second invocation with zero setup retries.

Source and clone commits matched. The clone used `--no-local --no-hardlinks`,
had no alternates file, and reused no local objects. Clone-local `npm ci`,
admitted-source bootstrap and verification, all 563 tests, the 27-stage default
chain, Git LFS fsck, strict Git fsck, zero-unreachable inspection, and final
clean status passed. The disposable clone was removed after completion.

This receipt authorizes only the owner-approved S8 external actions against the
frozen target. It does not sign a measurement lane, authorize live model spend,
or make configured GitHub state evidence before creation and push execute.

## First Push Failure And Retry Boundary

- The first repository instance was created private and received exact
  `main:main` commit `4e44b37b8cfd60c722eaaf77dc8c701fbb46596d`
  without force, deletion, or mirror flags. Three LFS objects uploaded and the
  remote ref matched.
- GitHub Actions run `29575450145` reached `npm test` and failed after 2m40s.
  Five hosted-only failures all had one cause: the runner did not have the
  private v1 archive at frozen path `B:/MythiPiPhonenix`. S3, S4c, S5, and S6
  source-bound checks could not read the archive. The default verification
  stage was consequently skipped.
- Configured CI had been proven only in local clean clones where the archive
  volume existed. Treating that as hosted execution evidence was an L2
  prediction error. The failed run is preserved rather than retried in place.
- The failed repository was renamed
  `ACeliku/ouroboros3-bootstrap-failed-20260717`, described as non-active, and
  archived private. Its failed run remains externally inspectable.
- The repair uses a dedicated read-only v1 deploy key and a second
  `actions/checkout` pinned to archive commit
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. CI places that checkout under
  ignored `runtime/archive/`, mounts its parent as `B:`, verifies exact HEAD and
  clean state, and then retains the original `npm test` and `npm run verify`
  commands. No archive byte is copied into Ouroboros3 Git history.
- The canonical repository will be recreated only after the repair passes all
  local verifiers. Its repository secret receives the temporary private key
  before the actual first push; the local private key is deleted after a
  successful hosted run.

## CLAIMS

- `CLAIM-S8-FREEZE-001`: the observed environment can execute the owner-
  approved cutover but none of its external effects yet exists.
- `CLAIM-S8-FREEZE-002`: the selected verifier distinguishes private creation,
  exact push, successful CI, archive enforcement, vault projection, and state
  admission rather than collapsing them into prose.
- `CLAIM-S8-FREEZE-003`: measurement-lane and live-spend authority are outside
  S8 and remain pending.

## EVIDENCE

- `source-closure.json` and `evidence/preflight.json`.
- Owner-approved charter and continuation in the active 2026-07-17 session.
- Five external primary sources with dispositions above.
- Frozen verifier and hostile tests once committed.
