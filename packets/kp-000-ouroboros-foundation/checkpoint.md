# Ouroboros3 Foundation Checkpoint

## Status

S0 is in progress. The owner approved the build charter and subsequently
resolved its Phase-C anchor divergence: kp-008 is immutable blocked input, and
the sanitizer repair occurs prospectively in ouroboros3 at S6. v1 is read-only.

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
