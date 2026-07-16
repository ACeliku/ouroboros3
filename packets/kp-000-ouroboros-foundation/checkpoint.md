# Ouroboros3 Foundation Checkpoint

## Status

S0 and S1 are complete and independently reconstructed. The owner ratified the
S1 constitution; S2 has not begun. The owner approved the build charter and
subsequently resolved its Phase-C anchor divergence: kp-008 is immutable
blocked input, and the sanitizer repair occurs prospectively in ouroboros3 at
S6. v1 is read-only.

## Classification

Tier: `THINK`.

`DIRECT` and `LOCALIZE` are insufficient because the work crosses repository
history, law, schemas, execution, evidence storage, and owner-gated scientific
protocols. The charter selects the architecture; this packet tests each slice
without allowing implementation to redefine its verifier.

## Prior Art

Checked 2026-07-16 against primary specifications and reference projects:

| Source | Disposition | Application |
| --- | --- | --- |
| Git LFS specification, https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md | adopt | Store large content outside ordinary Git objects with SHA-256 pointer identity and committed `.gitattributes` routes. |
| RFC 8493 BagIt, https://www.rfc-editor.org/rfc/rfc8493 | adapt | Use path-plus-checksum manifests and fail-closed completeness checks; reject BagIt's full directory convention as a second canonical store. |
| W3C PROV-DM, https://www.w3.org/TR/prov-dm/ | adapt | Preserve entity, activity, and agent provenance distinctions; reject a general provenance ontology in V1. |
| JSON Schema 2020-12, https://json-schema.org/draft/2020-12 | adapt | Use schemas as executable contracts while admitting only the locally implemented, fail-closed keyword subset. |
| RO-Crate 1.2, https://www.researchobject.org/ro-crate/specification/1.2/index.html | reject | Its self-describing research package is relevant prior art, but JSON-LD and a broad domain model exceed the narrow typed-harbor boundary. |

## Frozen Evidence Model

- Observed problem: v1 mixes current law with historical protocols and large
  evidence, while Phase C is sealed with no admitted SWE sanitizer receipt.
- Hypothesis: a port-by-closure into typed root law, append-only experiment
  records, and content-addressed evidence can preserve verified harness behavior
  without importing v1 structural debt.
- Cheapest disconfirmation: fail S0 if source anchors differ, Git LFS routing
  is ineffective, a MAP path is absent, a declared byte port differs, JSON is
  invalid, v1 changes, or the first commit cannot be reconstructed cleanly.
- Hard gates: v1 remains clean and read-only; no model/provider request; no
  history rewrite; no S6 success claim from kp-008; no relaxed verifier.
- Expected S0 blast radius: bootstrap documentation, Git/LFS policy, package/CI
  stubs, state/map/archive/provenance records, and this open packet only.

## Pending Owner Inputs

- The architect preview at
  `C:\Users\armir\OneDrive\Desktop\QUESTIONS.md` was supplied by the owner for
  S1. SHA-256:
  `8222c827efdee3ed5e553826b61b98350de135b9452fb090e7f733d0c98c0668`.
  The preview declares itself non-canonical and cites the sealed kp-006
  delegation-function-space design as its semantic source. S1 will create the
  canonical root `QUESTIONS.md`, preserve Q0-Q8 and the honesty invariants, and
  record both provenances rather than treating the Desktop path as state.

## Localization

- Behavior: establish an independent Git/LFS volume and explicit archive/state
  boundaries before code enters.
- Implicated files: root bootstrap files, `.github/workflows/ci.yml`, and this
  packet.
- Existing coverage: v1 source hashes, kp-008 seal, Git status, Git LFS tools,
  and Node/npm versions.
- Smallest acceptance test: execute the frozen S0 verifier below.
- Confidence: high for bootstrap mechanics; medium for later port closure.
- Credible strategies remaining: chartered port-by-closure only. In-place v1
  refactor and copy-then-prune are rejected by owner scope and evidence debt.

## Verifier

Hard gates:

- Source HEAD is `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5` with no worktree changes.
- The charter hash is
  `362aba80be910eef9c3c89b6dc6d487965707fc56806c4f9474695bcae18d082`.
- `LICENSE` and `SECURITY.md` remain byte-identical to v1.
- LFS attributes apply to `cas/**`, ZIP, DB, SQLite, and Parquet paths.
- Every path in `MAP.md` exists and all JSON documents parse.
- `npm ci`, `npm test`, the stage-aware `npm run verify`, `git diff --check`,
  and `git lfs fsck` exit zero.
- Source status and HEAD are unchanged after target verification.

Acceptance commands, frozen before the remaining S0 implementation:

```powershell
git -C B:\MythiPiPhonenix status --porcelain=v2 --branch
git -C B:\MythiPiPhonenix rev-parse HEAD
Get-FileHash -Algorithm SHA256 B:\ouroboros3\i-think-the-repository-typed-harbor.md
git -C B:\ouroboros3 check-attr filter diff merge text -- cas/probe.bin probe.zip probe.db probe.sqlite probe.parquet
node --input-type=module -e "import fs from 'node:fs'; for (const p of fs.readdirSync('.').filter(x => x.endsWith('.json'))) JSON.parse(fs.readFileSync(p)); JSON.parse(fs.readFileSync('packets/kp-000-ouroboros-foundation/packet.json'));"
npm.cmd ci
npm.cmd test
npm.cmd run verify
git diff --check
git lfs fsck
```

The MAP-path check extracts every first-column backtick path and fails on any
missing item. The byte-port check compares SHA-256 for every `class=byte` row.
Both checks must be captured in the S0 observation before closure.

Forbidden moves:

- Editing v1, rewriting either history, or importing v1 evidence blobs.
- Treating placeholder package scripts as scientific verification.
- Starting S1 before the S0 report is reviewed.

Success evidence:

- First target commit, clean target status, S0 command outputs, LFS attribute
  results, MAP/JSON/byte-port checks, and unchanged source status.

## Strategies

| Strategy | Cheapest disconfirmation | Failure mode | Disposition |
| --- | --- | --- | --- |
| Port exact dependency closure into typed root law | Missing import/hash pin or byte mismatch | Silent behavior drift | selected by charter |
| Refactor v1 in place | Historical/evidence paths remain coupled | Causal evidence binds to debt | rejected by owner clean-restart mandate |
| Copy all then prune | Git objects or stale truth survive | Hidden evidence contamination | rejected by archive and cost gates |

## Deviations

- L1 sequencing deviation: `.gitattributes` was created from the charter-exact
  S0 content immediately before this packet was persisted. No test, outcome, or
  verifier changed; the file remains subject to the frozen checks above.
- Owner amendment: S6 receives kp-008 as blocked evidence and owns a prospective
  sanitizer repair. The original charter's successful-v1-proof precondition is
  superseded for this migration; no success claim is inherited.

## S0 Precommit Observation

- Source HEAD remained
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5` with a clean worktree.
- Source `npm test` passed 412/412 tests; the full nine-stage `npm run verify`
  exited zero.
- Target tooling resolved Git 2.48.1, Git LFS 3.6.1, Node 22.14.0, and npm
  10.9.2. `npm ci` audited one zero-dependency package with zero findings.
- All current MAP paths existed; root and packet JSON parsed; every provenance
  source hash and target hash matched; byte ports matched v1.
- All five required large-file path classes resolved `filter=lfs`, `diff=lfs`,
  `merge=lfs`, and `text=unset`.
- Target `npm test` passed with zero tests, as expected in S0. The source and
  verify package commands printed their explicit S0 placeholder boundaries;
  neither is counted as scientific verification.
- `git diff --cached --check` exited zero for the 16-file staged candidate.
- Precommit `git lfs fsck` reported `HEAD` unresolved because the branch was
  unborn. This is a verifier precondition, not a passing verdict or candidate
  failure. The exact command remains required after the bootstrap commit.

Prediction deviation: L1. The causal model survives; LFS initialization and
attributes passed, but repository-wide LFS fsck requires the first commit.
No project live-model, delegated-worker, Docker, or experiment request ran.
Driver inference and external-source lookup cost are not available in raw
repository telemetry and remain `unknown`.

## S0 Postcommit Observation

- Root commit `fb5fba2c2426d4047f1d362ac54ae09744630fca` exists on `main`.
- Postcommit `git lfs fsck` and `git fsck --strict` exited zero. The original
  local object store reported two unreachable blobs created by precommit index
  replacements; they are retained as an observation and are not reachable from
  the commit.
- A `--no-local --no-hardlinks` clone reconstructed only reachable commit
  objects. In that clone, LFS fsck and strict Git fsck were green with no
  dangling-object notice; status was clean at the exact root commit.
- The clean clone repeated MAP, JSON, complete provenance, byte-port, npm
  install, zero-test, and explicit-placeholder checks successfully.
- v1 remained clean at `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5` and its
  canonical `git ls-tree` manifest SHA-256 remained
  `5fc0315a337cada27a93e8df86ae219b686276e137a008e8d06e38cb5aea56c7`.

Deviation grade remains L1. No causal or acceptance criterion changed.

## CLAIMS

- S0 establishes an independently reconstructable Git/LFS bootstrap volume.
- The v1 archive binding and blocked Phase-C disposition are explicit and
  source bytes remained unchanged.
- Every S0 MAP path exists, every bootstrap JSON parses, and byte-class ports
  match their recorded v1 SHA-256 values.
- S0 authorizes no project live-model, delegated-worker, or experiment request.

## EVIDENCE

- `../../i-think-the-repository-typed-harbor.md`
- `../../archive.json`
- `../../STATE.json`
- Git commit `fb5fba2c2426d4047f1d362ac54ae09744630fca`
- Clean-clone Git/LFS fsck, MAP, JSON, provenance, and npm command outputs
- v1 kp-008 `SEAL.json`, `SUMMARY.md`, and `failure-manifest.json`
- Primary-source URLs in the Prior Art table

## S1 Law And Vocabulary

### S1 Observed Problem

v1 has binding constitutional law but distributes governed names across the
policy-joint registry, event and atom schemas, profile frontmatter, cost law,
and telemetry contracts. Free-text reuse would preserve the known spelling
drift and make S2/S3 contracts capable of silently inventing vocabulary.

Source localization also found a charter/source discrepancy: `supersedes` is
already present in v1's atom relation enum. S1 therefore treats it as inherited
and reaffirmed, while `measured_under` and `binds_evidence` are the only net-new
relation values.

### S1 Hypothesis

A structured root vocabulary with exact source bindings, namespace-aware tree
linting, and hostile fixtures can make law drift executable without turning
ordinary prose or every JSON property into a second schema system.

### S1 Localization

- Behavior: establish candidate v2 law and reject unknown governed enum or
  hash-field labels before schemas and registries enter.
- Implicated files: `constitution.md`, `QUESTIONS.md`, `vocabulary.json`, two
  verification scripts, hostile tests/fixtures, MAP/STATE/package/provenance,
  and this packet.
- Existing coverage: v1 constitution; kp-006 function-space design; kp-002
  policy, event, atom, and cost contracts; kp-007 sealed telemetry envelope;
  six exact agent profiles; owner-supplied question preview.
- Smallest acceptance test: the drifted `INVALID:D10_context` fixture must be rejected
  while the canonical tree and all source-derived arrays pass.
- Confidence: medium. Exact enums are high-confidence; field-namespace linting
  must remain narrow enough to avoid misclassifying ordinary prose.
- Credible strategies remaining: structured vocabulary plus targeted linter;
  prose-only law; generated vocabulary derived from later schemas.

### S1 Verifier

Hard gates:

- The candidate constitution preserves v1's ten sections in substance, records
  A1-A8 and the question mandate, and remains explicitly pending owner
  ratification.
- Q0-Q8 appear exactly once with `open|answered|killed` status and a non-empty
  evidence-reference field. Their estimands remain those of sealed kp-006.
- Joint IDs, decision gates, event gates/kinds, atom types, inherited relation
  types, effort levels, profile names, ten cost components, and nine telemetry
  record names equal their recorded v1 sources in exact order.
- `supersedes` remains inherited; only `measured_under` and `binds_evidence`
  are net-new relation values.
- Every governed label found by the linter is admitted by `vocabulary.json`.
  The hostile drift fixture must fail for the intended reason.
- Every source binding hash matches v1 when run with `--source-root`; the
  Desktop question preview hash remains
  `8222c827efdee3ed5e553826b61b98350de135b9452fb090e7f733d0c98c0668`.
- MAP/STATE paths and hashes, target provenance hashes, package lock, zero
  third-party dependencies, tests, and staged whitespace all pass.
- v1 HEAD and worktree remain unchanged.

Acceptance tests:

```powershell
node scripts/verify-vocabulary.mjs --source-root B:\MythiPiPhonenix --questions-preview C:\Users\armir\OneDrive\Desktop\QUESTIONS.md
node scripts/verify-map.mjs
npm.cmd test
npm.cmd run verify
git diff --check
git lfs fsck
git -C B:\MythiPiPhonenix status --porcelain=v2 --branch
```

Forbidden moves:

- Ratifying the constitution on the owner's behalf.
- Inventing governed vocabulary beyond the charter-authorized relation values.
- Treating all prose words or ordinary JSON keys as governed enums.
- Adding dependencies, model requests, delegation, registries, or S2 schemas.
- Editing v1 or the architect's Desktop preview.

Success evidence:

- Hostile and positive test output, source-binding verifier output, map verifier
  output, exact hashes, candidate commit, clean-clone replay, and unchanged v1
  status.

### S1 Strategies

| Strategy | Expected files | Predicted failure | Cheapest disconfirmation | Reversibility | Disposition |
| --- | --- | --- | --- | --- | --- |
| Structured vocabulary plus namespace-aware checks | JSON law, two scripts, hostile tests | Missed context-specific enum or over-broad prose match | Drift fixture plus canonical-tree lint | high before ratification | selected: most falsifiable and testable |
| Constitution and questions as prose only | two Markdown files | spelling drift remains non-executable | introduce one unknown joint | high | rejected: fails A3 |
| Generate vocabulary from S2 schemas | generator plus schemas | schemas become authority over law and S1 cannot close independently | remove one schema and observe lost term | medium | rejected: reverses authority and slice order |

### S1 Predictions

- The exact source arrays will compare without ordering changes.
- The hostile fixture will fail on `INVALID:D10_context` before any positive tree
  result is accepted.
- Existing S0 documents will require only hash-field lexicon entries, not
  semantic rewrites.
- Expected deviation grade: L0. Any source enum conflict beyond the known
  `supersedes` discrepancy is at least L2 and stops the slice.

### S1 CLAIMS

- S1's verifier is frozen before law and verifier implementation.
- The constitution owner gate remains pending.
- The net-new relation boundary is explicit and source-grounded.

### S1 EVIDENCE

- `../../i-think-the-repository-typed-harbor.md` S1 contract
- v1 `docs/constitution.md`
- v1 kp-006 `design/delegation-function-space.md`
- v1 kp-002 policy-joint registry and event/atom/cost schemas
- v1 kp-007 telemetry envelope and seal
- v1 `.omp/agents/*.md`
- Owner-supplied Desktop `QUESTIONS.md` hash recorded above

### S1 Candidate Observation

The structured-vocabulary hypothesis is supported for the S1 scope. The
candidate remains unratified and authorizes neither S2 nor live execution.

- `npm.cmd ci` installed and audited the single zero-dependency root package;
  it reported zero vulnerabilities.
- `npm.cmd test` passed 9/9 tests. The suite includes direct positive and
  hostile linter cases, schema-keyword disambiguation, exact Q0-Q8 checks,
  constitution structure and cost-vector checks, full-tree verification, a
  temporary-repository CLI mutation that exits nonzero on
  `INVALID:D10_context`, and
  duplicate/missing MAP mutations.
- `npm.cmd run verify` passed both stages. Vocabulary verification reported 9
  joints, 6 exact profiles, 9 telemetry records, 9 questions, 5 linted JSON
  files, and 5 linted Markdown files. MAP verification reported 23 paths, 8
  provenance rows, and no premature registry hashes.
- The source-bound vocabulary command passed against v1 and the owner-supplied
  Desktop preview. All recorded source hashes and exact ordered arrays matched.
- Candidate law SHA-256 is
  `b327b8284b99f19cc51accf5b611a8719700e6f9df3c7505d82fc3253a1407ef`;
  candidate question-registry SHA-256 is
  `c914b93bb70c75c02d74510df5059d25ea358bc8fb874295bb51ec8af9c75420`.
  The PORT manifest binds both and the map verifier recomputed them.
- `git diff --check` and `git lfs fsck` exited zero. Strict Git fsck retained
  the two previously observed unreachable S0 staging blobs; neither is
  reachable from `HEAD`. A no-local reconstruction remains required after the
  S1 candidate commit.
- v1 remained clean at
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`; its canonical tree-manifest
  SHA-256 remained
  `5fc0315a337cada27a93e8df86ae219b686276e137a008e8d06e38cb5aea56c7`.
- No project model, provider, worker, Docker, or experiment request ran. Raw
  Driver and helper-command cost telemetry is unavailable and remains
  `unknown`.

Prediction deviation: L1. The first focused hostile run rejected the invented
joint as intended but its test expected a different diagnostic phrase. The
diagnostic was normalized and the same frozen hostile boundary then passed.
Review also found that v1-style prose could make retrieval, escalation, and
reintegration look like extra governed cost components; the candidate now
names exactly the ten source-bound components and attributes those activities
within them. Neither repair changed the causal model or acceptance criterion.

One evidence-reporting retry is preserved separately from candidate behavior:
the host PowerShell lacked the static `.NET` `SHA256.HashData` method. A
compatible `SHA256.Create().ComputeHash` retry reproduced the existing source
tree hash. This was not a project verifier failure.

The first full-tree retry after appending this observation also failed closed:
the historical invented joint was initially written as a governed backtick
token rather than `INVALID:D10_context`. The checkpoint was corrected to use
the explicit diagnostic namespace; no linter rule or admitted value changed.

### S1 Candidate CLAIMS

- The unratified constitution carries the ten-section law, A1-A8, the question
  mandate, and the exact ten-component cost-vector boundary.
- The root vocabulary is source-bound, internally coherent, and fail-closed for
  the tested governed-label, schema-context, hash-field, and tree-drift cases.
- Q0-Q8 retain their source estimands and all required registry fields.
- The owner ratification gate remains pending; S1 is not complete and S2 is not
  authorized by this candidate.

### S1 Candidate EVIDENCE

- `../../constitution.md`
- `../../vocabulary.json`
- `../../QUESTIONS.md`
- `../../scripts/verify-vocabulary.mjs`
- `../../scripts/verify-map.mjs`
- `../../test/verify-law.test.mjs`
- `../../test/fixtures/vocabulary-drift.json`
- `../../PORT-MANIFEST.json`
- Direct npm, source-binding, Git/LFS, and v1 tree-manifest command outputs

### S1 Candidate Reconstruction

- Candidate commit `85589521ca8df432361d501b34fa2c88144587e2`
  contains the 13-file S1 change and has a clean source worktree.
- A `--no-local --no-hardlinks` clone at
  `B:\tmp\ouroboros3-s1-8558952` reconstructed that exact commit with a clean
  branch tracking its local origin at zero divergence.
- In the clone, `npm.cmd ci` retained the zero-dependency lock and reported
  zero vulnerabilities; `npm.cmd test` passed 9/9; `npm.cmd run verify` passed
  both stages; and the explicit v1 plus Desktop-preview source-binding command
  passed.
- Clone-local `git lfs fsck` and `git fsck --strict` exited zero without the
  source repository's unreachable S0 staging objects. This distinguishes
  reachable candidate history from local object-store residue.
- The reconstruction changes no authority disposition: constitution
  ratification remains pending, S1 remains open, and S2 has not begun.

### S1 Reconstruction CLAIMS

- The S1 candidate is independently reconstructable from reachable Git/LFS
  history and replays its frozen verifiers successfully.
- The reconstructed candidate remains an owner-gated proposal, not ratified
  law.

### S1 Reconstruction EVIDENCE

- Git commit `85589521ca8df432361d501b34fa2c88144587e2`
- Clean-clone npm, vocabulary, MAP, source-binding, Git, and LFS outputs

### S1 Ratification Falsification Audit

The owner gate remained pending, so no S2 artifact was created. Instead, the
candidate was tested against the downstream namespaces it is intended to
govern before ratification.

- A broad census found 333 hash-like property names across all tracked v1 text.
  That set is not the S1 authority boundary: it includes historical evidence,
  excluded libraries, credentials, and protocol families that do not port.
  Importing it would recreate v1 namespace debt rather than enforce the typed
  harbor.
- The corrected charter-exact S2 closure contains 25 admitted kp-002 schemas
  and 10 admitted kp-007 schemas. All 35 pass the candidate vocabulary. The
  product-comparison cost schema and kp-007's packet-local atom copy are the 2
  explicit exclusions; the former is the sole source of
  `INVALID:human_cost_policy_hash` in that contract census.
- Preflight over the 14 named S3 JSON laws and 2 role documents exposed two
  real omissions: `tariff_source_sha256` and `source_record_sha256`. Both are
  now canonical fields, bound respectively to the already hashed normalized
  provider policy and newly bound complete-cost policy source.
- The same S3 preflight exposed an over-broad rule: generic JSON `profile` in
  driver runtime policy means `driver`, not a worker profile. The linter now
  governs only `profile_name` and `worker_profile`; hostile invented worker
  profiles still fail.
- Constitution verification now checks one inherited semantic anchor in each
  of sections 1-10, the substantive boundary of every A1-A8 amendment, the
  exact ten-component cost vector, and the question mandate. Hostile removal
  of the A1 authorization predicate or section-6 proposer/verifier boundary
  fails.
- A new authority-consistency check requires pending state, candidate
  vocabulary, and both pending constitution markers to agree. A partial
  transition of only `STATE.json` to approved fails closed; the verifier also
  defines the corresponding all-at-once ratified state for an explicit owner
  decision.
- The source-bound command now reports 35 S2 schemas, 2 exclusions, 14 S3 JSON
  files, and 2 S3 Markdown files in addition to the exact v1 enum, profile,
  telemetry, question, alias, and hash checks.

Preserved verifier-development failures remain L1. The initial broad census
misidentified `INVALID:human_cost_policy_hash` as missing until the charter's explicit
product-comparison exclusion was applied. One new hostile amendment test first
changed prose outside its checked predicate; another replacement missed a
line-wrapped source phrase. Both test mutations were corrected to remove the
actual governed clauses. No admitted term, authority rule, or acceptance
boundary was weakened to make the tests pass.

The first full-tree run after this audit also failed because the excluded field
was repeated once without its `INVALID:` diagnostic namespace. Correcting that
historical mention restored the intended fail-closed distinction; the field
was not admitted.

Current direct verification passes 11/11 tests, both ordinary verify stages,
and the expanded source-bound preflight. No model, provider, worker, Docker, or
experiment request ran. v1 remained read-only.

### S1 Hardening CLAIMS

- The candidate vocabulary is sufficient for every charter-admitted S2 source
  schema and every named S3 source law checked before ratification.
- Excluded historical namespaces remain excluded rather than silently admitted.
- The candidate constitution is verified for substantive inherited and A1-A8
  boundaries, not merely heading presence.
- Ratification cannot be represented by changing only one of state,
  constitution, or vocabulary.
- Owner ratification remains pending and S2 has not begun.

### S1 Hardening EVIDENCE

- Expanded `../../scripts/verify-vocabulary.mjs` source preflight
- `../../test/verify-law.test.mjs` hostile and authority-consistency tests
- `../../vocabulary.json` source bindings and canonical fields
- v1 kp-002/kp-007 contract closure and named S3 config files
- Direct 11-test, ordinary verify, and expanded source-bound command outputs

### S1 Hardened Candidate Reconstruction

- Commit `a8ddc0800dd497381b9409c667c54f7ab1651c45` records the
  ratification-hardening changes with a clean target worktree.
- A `--no-local --no-hardlinks` clone at
  `B:\tmp\ouroboros3-s1-hardened-a8ddc08` reconstructed that exact commit.
- The first helper invocation ran `npm.cmd ci` from `B:\tmp`, the clone's
  parent, and failed because that directory correctly has no package lock. The
  retry ran from the clone root and audited the zero-dependency package with no
  vulnerabilities.
- Clone-local tests passed 11/11. The ordinary vocabulary and MAP stages, the
  expanded source-bound S2/S3 preflight, Git LFS fsck, and strict Git fsck all
  exited zero. The clone was clean at zero divergence from its local origin.
- v1 remained clean at
  `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`.
- The owner gate remains pending. This reconstruction is evidence for a
  ratification decision, not a substitute for that decision.

### S1 Hardened Reconstruction CLAIMS

- The hardened S1 candidate is reproducible from reachable history and its
  expanded authority and downstream-vocabulary checks replay independently.
- No S2 implementation or live execution authority is implied.

### S1 Hardened Reconstruction EVIDENCE

- Git commit `a8ddc0800dd497381b9409c667c54f7ab1651c45`
- Clean-clone npm, test, ordinary verify, source-preflight, Git, and LFS outputs

## S1 Owner Ratification

### Owner Decision

On 2026-07-16 the owner stated:

> I ratify constitution.md SHA-256
> b327b8284b99f19cc51accf5b611a8719700e6f9df3c7505d82fc3253a1407ef
> at repository commit 0b1da0bb209c804d748fb8faaba3b12cc5e2dc74.

Direct verification found target `HEAD` equal to that commit, the constitution
SHA-256 equal to the stated digest, and both target and v1 worktrees clean.
The transition records ratification without claiming live-execution or spend
authority.

### Standing Owner Gate Policy

The same owner message states:

> Also now on for these type of gate, whenever you reach such assume approval
> after 2 no answers.

For fully specified owner-gated handoffs of this type, two consecutive goal
continuations without an owner answer now resolve the decision as approved.
The prompt must identify the candidate and verifier evidence. The count resets
on an answer or candidate change. Approval by silence resolves decision
authority only; it never fabricates evidence that an external account action,
signature artifact, credential operation, or runtime execution occurred.

### Ratification Transition Verifier

Before editing, an in-memory all-at-once transition of state, vocabulary, and
both constitution status markers passed `validateS1Authority` and the full
constitution validator. The existing split-state hostile test remains the
cheapest disconfirmation: changing only one authority surface fails closed.

The transition must also pass 11/11 tests, ordinary verification, the expanded
S2/S3 source preflight, MAP/provenance verification, Git/LFS integrity, a
no-local clean-clone replay, and unchanged-v1 checks. Until that replay passes,
S2 remains unopened.

### S1 Ratification CLAIMS

- The owner ratified the exact S1 constitution candidate identified by hash
  and repository commit.
- S1 law is current, the foundation packet is closed, and no live execution or
  spend was authorized.
- The standing two-unanswered-handoff policy is an explicit owner requirement
  and does not substitute prose for evidence of external actions.

### S1 Ratification EVIDENCE

- Owner message quoted above
- Ratified candidate commit `0b1da0bb209c804d748fb8faaba3b12cc5e2dc74`
- Candidate constitution SHA-256 recorded above
- `../../STATE.json`, `../../constitution.md`, and `../../vocabulary.json`
- Pre-edit in-memory authority-transition verifier output

### S1 Ratification Reconstruction

- Commit `f4dc8a01293ebf501afbcf981de3a2dfd26a08a7` records the
  owner-ratified state, closes this packet, and adds its summary without
  introducing an S2 artifact.
- A `--no-local --no-hardlinks` clone at
  `B:\tmp\ouroboros3-s1-ratified-f4dc8a0` reconstructed that exact commit at
  zero divergence.
- Clone-local `npm.cmd ci` retained the zero-dependency lock with no
  vulnerabilities. Tests passed 11/11; ordinary vocabulary/MAP verification
  passed with 24 mapped paths; and the source-bound verifier passed 35 S2
  schemas, 2 explicit exclusions, 14 S3 JSON files, and 2 S3 Markdown files.
- Clone-local Git LFS fsck and strict Git fsck exited zero. v1 remained clean
  at `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`.

### S1 Closure CLAIMS

- S1 is owner-ratified, closed, and independently reconstructable.
- The frozen transition verifier authorizes opening S2 but no live execution,
  provider request, or spend.

### S1 Closure EVIDENCE

- Git commit `f4dc8a01293ebf501afbcf981de3a2dfd26a08a7`
- Clean-clone npm, test, verify, source-preflight, Git, and LFS outputs
