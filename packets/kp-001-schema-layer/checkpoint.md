# S2 Schema Layer Checkpoint

## Authority

S2 is governed by the owner-approved build charter, the owner-ratified
constitution, and the archive binding at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. The v1 repository remains
read-only. Phase C is blocked input and is not used to widen this slice.

## Classification

Tier: `THINK`. A direct byte port is insufficient because admitted schemas
contain active assertion keywords that the inherited validator silently
ignores. More than one plausible repair existed, and a mistaken choice would
weaken every later evidence path.

No worker was delegated. The governed OMP runtime is not yet admitted in this
volume, and all current uncertainty is cheaper to resolve with deterministic
source and fixture checks.

## Restart Reconciliation

The host restarted after 38 S2 target files had been materialized but before
they were added to Git. On 2026-07-16 Sol treated every one of those files as
untrusted and reconciled them before continuing:

- Ouroboros3 remained at `72fa9d983812ac84cbdf05d10a8e641ea07473f7` with
  no tracked changes. The charter SHA-256 remained
  `362aba80be910eef9c3c89b6dc6d487965707fc56806c4f9474695bcae18d082`,
  `STATE.json` remained byte-identical to HEAD at SHA-256
  `446b4788f6c2e7817ecd1bf873db2ff7976bb0ca4e2d0c84e7b14851934fe061`,
  and the source-closure SHA-256 remained
  `c2179797e1b5a0984251007db7807c2b8afa9e2f1309c80da1ebf4dcb8f0e02e`.
- The bound v1 archive was clean at
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. The source-bound frozen
  verifier passed all 38 admitted files, both exclusions, every collapsed
  copy, the kp-007 seal, and all five preserved fail-open observations.
- The untracked set contained exactly the 38 admitted target paths and no
  others. All 36 `byte` rows matched their frozen v1 SHA-256 values. No file
  was absent, truncated, or mismatched.
- The adapted atom had pre-continuation SHA-256
  `28eb7f2837cd1fd6d9fea2ba3adbb6a588c18406c544a66bbbf74df30310be84`.
  Removing only `measured_under` and `binds_evidence` from its relation enum
  made it structurally identical to the frozen v1 source; inherited
  `supersedes` remained unchanged.
- The adapted validator had pre-continuation SHA-256
  `477b33c4e0edc135b0bc08922a77f499f0743a27d89120404eeda1a7d9209374`.
  Its diff was limited to the selected assertion-keyword repair, it parsed,
  every frozen valid witness returned zero errors, and every corresponding
  hostile instance returned a non-empty error list.

No restart artifact required rematerialization, so the reconciled files were
preserved rather than silently replaced. A clean tracked-tree clone then
passed `npm ci`, all 14 pre-S2-implementation tests, and the complete current
verify chain. Two failed setup attempts remain visible: `B:\tmp` rejected the
first clone with `Permission denied`, and the process temp directory rejected
the second clone because Git did not trust the source `.git` ownership under
the sandbox identity. A per-command read-only `safe.directory` override made
the third attempt pass without changing Git configuration.

## Localization

- Behavior: invalid values pass when rejection depends on `allOf`,
  `if`/`then`/`else`, `not`, `prefixItems`, or `contains`/`minContains`.
- Implicated files: v1 `lib/json-schema.mjs`, the exact 35 admitted source
  schemas, the six new root schemas, and the new subset guard.
- Existing coverage: no direct v1 `test/json-schema.test.mjs` or
  `test/canonical.test.mjs` exists at the archive commit. Downstream module
  tests exercise only portions of these helpers.
- Smallest acceptance test: each frozen invalid instance must return at least
  one error after the adapted port; the same cases return zero errors in v1.
- Confidence: high.
- Credible strategies remaining: one, after disconfirmation and hard-gate
  review.

## Hypothesis

`H-S2-001`: the charter assumed the admitted schema closure already fit the
validator's proved subset. If false, a static keyword census plus minimal
invalid instances will expose assertion keywords accepted as no-ops.

Prediction: every invalid instance produces a non-empty error list.
Observation: all five probes produced `[]`. This is an `L2` deviation because
the source validator's causal model, not merely one fixture, required repair.
The immutable inputs and observations are in `source-closure.json` and are
replayed by `scripts/verify-s2-freeze.mjs --source`.

## Strategies

### Selected: exact-keyword validator repair

Port `lib/canonical.mjs` byte-for-byte. Adapt `lib/json-schema.mjs` only to
evaluate the assertion keywords already present in byte-admitted schemas.
Add a structural subset guard and direct positive/hostile tests. This is the
smallest reversible change that satisfies D1 and preserves schema bytes.

Predicted failure modes: incorrect branch composition, treating annotations
as assertions, accepting unsupported sibling behavior, and adding an
unexercised keyword to the allowlist. Tests must attack each directly.

### Rejected: rewrite schemas into the old subset

This would change byte-admitted contracts and violates S2's explicit semantic
change boundary.

### Rejected: add a full JSON Schema dependency

This violates D1's strict zero-dependency law and expands the trusted base.

### Rejected: allowlist unsupported keywords

This preserves the observed silent fail-open and therefore cannot satisfy the
frozen verifier.

## Authority Resolution

D4's general no-behavior-change port rule conflicts with D1's specific
fail-closed subset requirement and S2's byte-admitted schemas. The specific
D1/S2 requirements control. The validator is therefore an `adapted` port,
limited to restoring constraints already declared by admitted contracts. No
constitutional term, external effect, or measurement protocol changes, so an
owner stop is not required.

The charter recorded six packet-local atom copies. The bound archive commit
contains a seventh in blocked kp-008; all seven have SHA-256
`fc319adb4233363ab3fcfddfe9b64594fd15bccf657f8eb2213dd6fe9a4bce83`.
This source-evolution difference is `L1`. The three event copies match the
charter and share SHA-256
`2ad4116601c53f34d755a96d79f8f326e3676d70fb2cc5c202c213ff8480a415`.

## Prior Art

- JSON Schema Draft 2020-12 core defines applicator and assertion semantics:
  <https://json-schema.org/draft/2020-12/json-schema-core.html>. Adopt the
  semantics only for the locally proved subset; do not claim full conformance.
- The official JSON Schema Test Suite demonstrates positive and negative case
  pairing: <https://github.com/json-schema-org/JSON-Schema-Test-Suite>. Adapt
  the fixture discipline; do not vendor the suite.
- RFC 8785 defines a broader canonical JSON scheme:
  <https://www.rfc-editor.org/info/rfc8785/>. Retain the v1 canonical module
  byte-for-byte under D4 rather than replacing it with JCS.
- SQLite's `CREATE TABLE` grammar defines the DDL smoke-test boundary:
  <https://sqlite.org/lang_createtable.html>. Parse and constraint-smoke-test
  the projection; do not make SQLite canonical state.

## Verifier

- Hard gates: zero third-party packages; 35 exact source schemas; six and only
  six new schemas; kp-007 byte identity; one adapted atom enum; every active
  schema keyword implemented and directly tested; source remains unchanged.
- Acceptance tests: source closure replay; subset guard over every root schema;
  one valid witness per schema; frozen hostile probes reject; atom relation
  delta is exact; PORT-MANIFEST and MAP close over every target; SQLite DDL
  creates a disposable in-memory projection when a local SQLite executable is
  available, with a deterministic structural fallback otherwise.
- Forbidden moves: schema semantic edits beyond atom relations; dependency
  installation; unsupported keyword allowlisting; external `$ref`; v1 edits;
  weakening a fixture after implementation.
- Expected blast radius: `contracts/`, two `lib/` modules, schema verifiers,
  schema fixtures/tests, PORT-MANIFEST, MAP, STATE, and this packet.
- Success evidence: committed test output plus a no-local clean reconstruction
  from the S2 closure commit.

## Standing Owner Gate Policy

The owner directed that fully specified gates of this type resolve as approved
after two consecutive unanswered goal continuations. This can resolve decision
authority only; it cannot fabricate signatures, credentials, pushes, runtime
executions, or measurements.

## CLAIMS

- `CLAIM-S2-FREEZE-001`: the exact admitted source closure is frozen against
  the bound archive commit.
- `CLAIM-S2-FREEZE-002`: v1 silently accepts invalid instances for assertion
  keywords used by admitted schemas.
- `CLAIM-S2-FREEZE-003`: a minimal exact-keyword validator adaptation is the
  only remaining strategy compatible with the harder S2 gates.

## EVIDENCE

- `EVIDENCE-S2-FREEZE-001`: `source-closure.json` and
  `scripts/verify-s2-freeze.mjs --source`.
- `EVIDENCE-S2-FREEZE-002`: five frozen disconfirmation cases, each with
  observed error list `[]` at source module SHA-256 `a58dc5d...`.
- `EVIDENCE-S2-FREEZE-003`: the strategy and authority-resolution records in
  this checkpoint.

## S2 Implementation Candidate

The exact-keyword strategy is implemented as an open candidate. This section
records the precommit boundary; it does not close S2 or admit S3.

### Materialization

- The root contains exactly 41 JSON schemas: all 35 frozen source schemas and
  exactly the six charter-required new schemas. The SQLite DDL and canonical
  helper remain byte-identical to the frozen source. The 34 other `byte`
  targets also retain exact source hashes.
- The adapted atom reconstructs the frozen source bytes after removing only
  `measured_under` and `binds_evidence`. The target verifier performs this
  reconstruction rather than trusting a second copied source schema.
- `PORT-MANIFEST.json` now binds all 38 source-derived targets. `MAP.md` closes
  over every source target, every new schema, and the verifier/test surface.
- The six new contracts cover experiment preregistration plus observation,
  route tariffs without model-name consts, the live state index, the immutable
  archive binding, the protocol/law freeze ledger, and signed bounded
  measurement lanes. The experiment contract restricts primary and secondary
  questions to the current Q0-Q8 registry.

### Validator And Subset Guard

- `lib/json-schema.mjs` exposes one exact 32-keyword surface. The verifier
  found those same 32 keywords active across all 41 schemas, 64 local refs,
  and zero external refs.
- The five preserved fail-open families now reject their hostile instances:
  `allOf`, conditional branches, `not`, `prefixItems`, and
  `contains`/`minContains`. `$ref` and `oneOf` now compose with sibling
  assertions; direct hostile tests prevent the inherited early-return behavior
  from returning.
- The structural guard rejects unknown keywords, external or unresolved refs,
  unsupported formats, boolean schema nodes, malformed keyword values, and
  orphaned conditional or `minContains` assertions. A property literally
  named `anyOf` remains valid because property names are not schema keywords.
- One deterministic valid witness is synthesized and validated for each of the
  41 root schemas. `STATE.json` and `archive.json` additionally validate as
  live instances. The six frozen hostile pairs all return zero errors for the
  valid member and non-empty errors for the invalid member.
- Node's local SQLite engine parsed the byte-bound DDL in memory and created
  exactly 16 tables, one view, and eight explicit indexes. The deterministic
  structural fallback is reserved for hosts without `node:sqlite`; a DDL error
  from an available engine is never converted into a fallback pass.

### Candidate Execution

- `npm.cmd ci` audited the one zero-dependency root package and reported zero
  vulnerabilities.
- `npm.cmd test` passed 62/62 tests. This includes direct behavior for every
  active keyword, all frozen hostile pairs, a temporary-tree unsupported
  keyword CLI rejection, 41 schema witnesses, six new-contract hostile cases,
  provenance closure, and SQLite execution.
- `npm.cmd run verify` passed all five stages. Vocabulary reported 9 joints, 6
  profiles, 9 telemetry records, 9 questions, 48 JSON inputs, and 7 Markdown
  inputs. MAP reported 77 paths, 46 port rows, and one current registry hash.
  Source freeze, the 32-keyword subset, and the 41-schema target verifier all
  passed with the counts above.
- `npm.cmd run verify:s2-source` independently replayed all 38 source files,
  both exclusions, every collapsed copy, the kp-007 seal, and all five source
  fail-open observations. v1 remained clean at
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`.
- The 52-file staged candidate had no unstaged or untracked paths;
  `git diff --cached --check` and `git lfs fsck` exited zero. Strict Git fsck
  also exited zero while reporting five unreachable local blobs:
  `34702df0da35ab0888d3497743e1342c7180cb4a`,
  `5cff91382e65bbdb23947995502deeec04602086`,
  `9be75fc2448f575efedb3b2a0a44521f18744cb9`,
  `ab1d9bc76a2d733e9df8ff3db287fa2b20acc93c`, and
  `ad7940ee00f6a371be536796c36769703f393f02`. They are not candidate
  evidence; the required no-local reconstruction will test reachable history
  independently of this object-store residue.
- No project model, provider, worker, Docker, or experiment request ran. Raw
  Driver and helper-command resource telemetry is unavailable and remains
  `unknown`.

### Preserved Development Failures

- Two read-only ad hoc validator probes failed before execution because native
  PowerShell argument handling stripped JavaScript quote characters. Feeding
  the same source through standard input produced the recorded passing result;
  no repository file changed during either failed attempt.
- The first vocabulary run over the new contracts rejected the schema-local
  helper name `INVALID:nullable_hash` as an unregistered hash field. It was
  renamed to `optional_digest`; the governed `protocol_sha256` and
  `verifier_sha256` fields and their constraints did not change.
- The first witness prototype passed 34 of 35 inherited schemas. The remaining
  controlled-egress schema requires an `observed` property without defining a
  child schema and leaves additional properties admitted. The witness builder
  was corrected to materialize such required names as `null`; no contract or
  validator rule was weakened. The committed verifier passes all 41 targets.
- The first target-verifier run failed closed on the intentionally absent
  PORT-MANIFEST and MAP rows while already reporting 41 witnesses and a
  successful 16-table SQLite parse. Adding the required canonical bindings,
  rather than suppressing those errors, made the same verifier pass.

The first full-tree retry after recording these failures also failed closed:
the rejected helper name was initially written as a governed backtick token.
Changing only that historical mention to the explicit `INVALID:` diagnostic
namespace restored the intended distinction; no hash field was admitted.

Prediction deviation is `L1`. The frozen checkpoint had already predicted
branch-composition and unsupported-authoring risks. Review found and removed
the inherited `$ref`/`oneOf` early returns even though no admitted inherited
`oneOf` node currently has assertion siblings, and tightened experiment
question IDs from an unbounded numeric pattern to Q0-Q8. Neither finding
changes the frozen strategy or source closure. Candidate commit and no-local
reconstruction remain required before closure.

### S2 Candidate CLAIMS

- `CLAIM-S2-CANDIDATE-001`: the S2 source closure is materialized exactly,
  with 36 byte ports and two bounded adaptations whose provenance is recorded.
- `CLAIM-S2-CANDIDATE-002`: every active root schema keyword is implemented,
  directly tested, and guarded against unsupported authoring.
- `CLAIM-S2-CANDIDATE-003`: all 41 root schemas have executable valid
  witnesses, and the six new contracts reject the tested lifecycle and
  authority drift.
- `CLAIM-S2-CANDIDATE-004`: the candidate is locally green but S2 remains open
  until its committed history is reconstructed without local object reuse.

### S2 Candidate EVIDENCE

- `../../contracts/`, `../../lib/canonical.mjs`, and
  `../../lib/json-schema.mjs`
- `../../scripts/verify-schema-subset.mjs` and
  `../../scripts/verify-s2-target.mjs`
- `../../test/schema-layer.test.mjs` and the frozen hostile fixture
- `../../PORT-MANIFEST.json`, `../../MAP.md`, and `source-closure.json`
- Direct npm, source-bound archive, SQLite, Git, and v1 status command outputs

## S2 Candidate Reconstruction And Closure

### Pre-closure Anchor Replay

On 2026-07-16 the target was clean at
`12b493392409339fad9f0e18ad922f1d0bcb6ba7`. The charter SHA-256 was
`362aba80be910eef9c3c89b6dc6d487965707fc56806c4f9474695bcae18d082`,
and the frozen source-closure SHA-256 was
`c2179797e1b5a0984251007db7807c2b8afa9e2f1309c80da1ebf4dcb8f0e02e`.
The v1 archive was clean at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`; its branch relation remained
`main...origin/main [ahead 4]` before and after reconstruction.

The target replay passed 62/62 tests and all five ordinary verify stages. The
first source-bound replay failed closed because its child Git commands did not
inherit the exact v1 `safe.directory` override. No source read was admitted
from that failed attempt. A retry with process-scoped Git configuration for
only `B:/MythiPiPhonenix` passed all 38 admitted files, both exclusions, every
collapsed copy, the kp-007 seal, and all five source fail-open observations.
No global Git configuration changed.

### No-local Reconstruction

The frozen disconfirmation used this unique destination:

`C:\Users\armir\AppData\Local\Temp\ouroboros3-s2-reconstruction-0cf22430373145fd9d5723bf66dd9a4b`

The material commands were:

```powershell
git clone --no-local --no-hardlinks --branch main --single-branch B:\ouroboros3 <destination>
git -c safe.directory=<exact-destination> -C <destination> rev-parse HEAD
Test-Path <destination>\.git\objects\info\alternates
npm.cmd ci
npm.cmd test
npm.cmd run verify
npm.cmd run verify:s2-source
git -c safe.directory=<exact-destination> -C <destination> lfs fsck
git -c safe.directory=<exact-destination> -C <destination> fsck --strict
git -c safe.directory=<exact-destination> -C <destination> status --short --branch --untracked-files=all
```

The first clone-local `rev-parse` reproduced Git's dubious-ownership guard.
The exact per-command `safe.directory` retry shown above was used for every
clone-local Git command. No global exception was added. The source-bound npm
command inherited exactly two process-scoped safe directories: the unique
clone and the read-only v1 path.

The decisive outputs were:

```text
HEAD: 12b493392409339fad9f0e18ad922f1d0bcb6ba7
object alternates present: False
npm ci: up to date, audited 1 package; 0 vulnerabilities
npm test: tests 62; pass 62; fail 0
verify:vocabulary: pass; 9 joints; 6 profiles; 9 telemetry records; 9 questions
verify:map: pass; 77 paths; 46 port rows; 1 registry hash
verify:s2-freeze: pass; 38 admitted source files; 35 source schemas; 2 exclusions
verify:schema-subset: pass; 41 schemas; 32/32 keywords; 64 local refs; 0 external refs
verify:s2-target: pass; 41 witnesses; 6 hostile cases; SQLite 16 tables/1 view/8 indexes
verify:s2-source: pass; 38 admitted files; 2 exclusions; 5 disconfirmation cases
git lfs fsck: Git LFS fsck OK
git fsck --strict: exit 0; no output
clone status: ## main...origin/main
v1 status before/after: ## main...origin/main [ahead 4]
```

The visible `node:sqlite` ExperimentalWarning remained non-fatal. Unlike the
source object store, reconstructed strict fsck reported none of the five
preserved unreachable blobs. The clone remained clean after every command,
and v1 HEAD and worktree status were unchanged.

### S2 Closure Disposition

The first test run over the closure representation passed 61/62 and failed
the packet-summary transition test because that test still hardcoded the active
packet as `open`. The test was not removed or relaxed. It now proves both
branches: the real closed packet must include its mapped summary, while a
temporary open-packet projection may omit both summary and MAP row; closing
that same projection without a summary fails closed.

The corrected closure representation passed 62/62 tests. The ordinary verify
chain passed with 78 mapped paths, 46 port rows, one registry hash, all 41
schemas, and the same SQLite counts. The process-scoped source-bound replay
also passed after the closure-only edits.

Final source-tree strict fsck exited zero and repeated the five preserved
unreachable blobs plus one additional local unreachable blob observed during closure editing,
`4e5b6346da7da3f4b5138f9d9c83fcb4860131a1`. None is closure evidence. The
no-local candidate reconstruction reported no unreachable object, and the
committed closure transition remains subject to the same reachable-history
check.

The frozen S2 verifier passed against independently reconstructed reachable
history. The exact candidate commit is therefore admitted, S2 is closed, and
the packet summary and current-state index record that transition. The frozen
source closure, selected strategy, failed runs, and hostile fixtures are
unchanged. S3 may open only after this closure transition is committed.

No project model, provider, worker, Docker, or experiment request ran during
the repository verification. Raw Driver inference and helper-command resource
telemetry is unavailable and remains `unknown`, never zero.

### S2 Closure CLAIMS

- `CLAIM-S2-CLOSURE-001`: candidate commit
  `12b493392409339fad9f0e18ad922f1d0bcb6ba7` reconstructs without local object
  reuse and passes the complete frozen S2 verifier.
- `CLAIM-S2-CLOSURE-002`: all 41 root schemas, 32 active keywords, six hostile
  cases, source provenance, and SQLite DDL pass executable verification.
- `CLAIM-S2-CLOSURE-003`: v1 remained read-only and unchanged, so S2 closes
  without importing the source repository's unreachable object residue.

### S2 Closure EVIDENCE

- `EVIDENCE-S2-CLOSURE-001`: no-local clone HEAD, absent-alternates, npm,
  verifier, Git, and LFS outputs recorded above.
- `EVIDENCE-S2-CLOSURE-002`: `source-closure.json`, the root contracts,
  `../../scripts/verify-schema-subset.mjs`, and
  `../../scripts/verify-s2-target.mjs`.
- `EVIDENCE-S2-CLOSURE-003`: exact v1 HEAD and clean before/after status plus
  the passing source-bound verifier output recorded above.
