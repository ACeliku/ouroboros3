# S3 Registries And Pinned Data Checkpoint

## Authority

S3 is governed by the owner-approved build charter, the ratified constitution,
and the read-only archive binding at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. S2 closed at commit
`a84d133eda4442b9166f45963a4dac304679937c` after both its implementation
candidate and closure transition reconstructed without local object reuse.

No worker was delegated. The governed OMP runtime is not admitted, and S3 is a
zero-model-request slice. The v1 archive remains read-only.

## Classification

Tier: `THINK`. Most S3 inputs are byte ports, but five targets have explicit
semantic adaptations and one named generator is not target-executable until
its S4c dependency closure arrives. A blind copy would either import a
forbidden protocol family or make a false executable-generation claim.

## Prior Art

- The Git LFS specification defines unique UTF-8 pointer files carrying a
  SHA-256 object ID and size:
  <https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md>. **Adopt** Git
  LFS pointer integrity and object verification. **Adapt** routing to the
  constitution's one MiB threshold and all-archive rule; do not import a
  second object store or assume a remote object exists merely from a pointer.
- RFC 8785 defines invariant JSON representation for repeatable hashing:
  <https://www.rfc-editor.org/rfc/rfc8785.html>. **Adapt** its deterministic
  hashing rationale. **Reject** replacing the inherited byte-bound canonical
  module or claiming JCS conformance during S3.
- SLSA provenance defines verifiable information that tracks an artifact back
  through how and where it was produced:
  <https://slsa.dev/spec/v1.2/provenance>. **Adapt** subject/source digest and
  generation-replay discipline. **Reject** importing the SLSA attestation
  taxonomy, dependency stack, or external service.
- NIST SP 800-128 defines security-focused configuration baselines and change
  control:
  <https://csrc.nist.gov/pubs/sp/800/128/upd1/final>. **Adapt** explicit
  baselines, bounded changes, and verification for registries and environment
  locks. **Reject** the broader enterprise control and monitoring framework.
- TUF specification v1.0.33 identifies rollback, mix-and-match, fast-forward,
  and indefinite-freeze attacks:
  <https://theupdateframework.github.io/specification/v1.0.33/>. **Adapt** the
  threat model for immutable frozen entries and stale-policy detection.
  **Reject** update-client roles, network fetching, expiry policy, and PKI;
  Ouroboros3 freeze authority remains the signed measurement lane and owner.

## Frozen Source Closure

`source-closure.json` binds 17 source files: 12 exact byte targets and five
bounded adaptations. It also freezes one new target, `registry/frozen.json`,
whose entries must remain empty until an owner-signed measurement lane creates
a freeze event.

The 66 source `config/e1-*.json` protocols are excluded from S3 and remain
deferred to S4 strict code closure. The closure records the one e1-055 input
needed by the policy-joint generator as a deferred dependency, not an admitted
target. The kp-008 sanitizer remains blocked input until S6.

## Localization

- Behavior: S3 must create current registry law without changing inherited
  bytes except at five charter-named adaptation boundaries.
- Source surface: 14 JSON files, two role documents, and
  `lib/benchmark-readiness-policy.mjs`.
- Existing target contracts: routes, policy-joint registry, contract registry,
  archive reference, frozen ledger, and STATE schemas from S2.
- Smallest acceptance test: source closure and exclusions replay against the
  pinned archive; every byte target hashes exactly; each adapted target
  reconstructs or equals its frozen expected object; all live instances pass
  their S2 schema where one exists.
- Confidence: high for source identity; medium for the staged generator
  boundary until the disconfirmation is committed and replayed.

## Cheapest Disconfirmation

`H-S3-001`: byte-porting `lib/benchmark-readiness-policy.mjs` in S3 makes its
target import executable without importing an e1 protocol.

Prediction: every local import and runtime input required by the generator is
admitted by the end of S3.

Observation: the module imports `lib/benchmark-readiness.mjs`, whose pinned
e1-055 constants and runtime family are explicitly deferred to S4c. The source
archive contains exactly 66 `config/e1-*.json` protocol files, all excluded
from S3. The prediction is false. This is `L2` because the planned generation
causal path, not merely a path string, changes.

The executable freeze verifier must report this boundary as staged and reject
any closure that either claims S3 target executability or admits the deferred
module or protocol. Source-bound replay executes the byte-identical generator
inside the pinned v1 closure and compares its generated canonical registry to
the admitted source record. Target-side import execution waits for S4c.

## Authority Resolution

The charter's explicit S3 instruction to byte-port the policy generator and
its more specific S4c instruction to defer the 66 e1 protocols both remain in
force. S3 may stage the byte-identical generator but may not widen its import
closure. Regeneration evidence comes from executing those identical bytes in
the pinned source environment. S4c later ports the missing runtime family and
its tests together.

The ported generator defines no new code-level `*_SHA256` constant. Existing
data-example hash fields remain byte-identical. No pin is changed in S3 merely
to make a staged module importable.

## Strategies

### Selected: exact ports plus five bounded adaptations

- Port 12 source targets byte-for-byte.
- Build routes from the three frozen model-rate rows and validate against the
  S2 routes schema.
- Regenerate the policy-joint registry through pinned source replay, requiring
  canonical semantic equality and registry hash `a6c5a339...`.
- Change only `controller_extension` in the two runtime policies.
- Replace v1 grandfathering with the constitution's prospective SHA-256 CAS,
  LFS, one MiB, all-archive, immutable-object, and missing-evidence rules.
- Add an empty schema-valid freeze ledger and bind the v1 policy-joint source
  record in `archive.json` and its schema.

### Rejected: import generator dependencies early

This would violate the explicit S4c code-closure boundary and pull at least one
of the 66 deferred protocols into S3.

### Rejected: copy the policy-joint record without replay

Byte identity alone would not establish the charter-required generator
relationship or preserve a falsifiable generation claim.

### Rejected: rewrite stale internal references broadly

S3 authorizes only the two tool-wall path changes. Rewriting role, schema, or
repository paths would widen behavior beyond the frozen boundary.

### Rejected: add a registry or canonicalization dependency

This violates the zero-dependency law and increases the trusted base without
resolving an uncertainty that the current standard-library verifier cannot
resolve.

## Frozen Verifier

- Hard gates: exact archive commit and clean v1 tree; 17 admitted source files;
  12 byte and five adapted targets; one empty freeze ledger; 66 deferred e1
  protocols; no target `config/e1-*`; no new code-level hash pin.
- Routes: exact luna, terra, and sol tariffs; categorical routing; target
  schema validation; no model-name `const` added to a schema.
- Policy joints: nine D1-D9 rows, canonical equality to source replay, exact
  inherited registry hash, and explicit non-executable S3 target boundary.
- Runtime policies: removing only the target tool-wall value reconstructs the
  two source objects exactly.
- Byte targets: exact SHA-256 for all policies, locks, roles, contract registry,
  repository policy, and staged generator.
- Large artifacts: exact frozen v2 object; SHA-256 CAS; Git LFS; one MiB
  inclusive boundary; every archive governed; missing object is missing
  evidence; no history rewrite.
- Canonical state: archive source-registry binding, every current registry hash
  in STATE, MAP and PORT-MANIFEST closure, empty schema-valid freeze ledger.
- Hostile checks: tariff drift, one extra runtime-policy change, nonempty
  unsigned freeze entry, early e1 admission, policy-joint semantic drift, and
  a missing LFS/CAS rule all fail closed.
- Final evidence: full npm test and verify chains, source-bound replay, Git/LFS
  integrity, unchanged v1, and no-local reconstruction of the committed S3
  candidate.

## Freeze Execution

The ordinary freeze verifier passed with 17 admitted source files, 12 byte
targets, five adapted targets, one new target, 18 registry/library targets,
and 66 deferred e1 protocols. The source-bound mode passed the same counts and
additionally verified every source and deferred-input SHA-256, v1 HEAD and
cleanliness, exact route tariffs, source-side policy-joint regeneration, and
the generator's three local imports.

The source closure SHA-256 is
`5b492309a4d2138e274e0531d9af8cf3fc8ffaaa15258060a61994254f5158c4`.
No target registry, protocol, model, provider, worker, Docker, or experiment
request was created or executed while freezing S3. Raw Driver and helper
resource telemetry remains `unknown`.

The first full-tree test run passed 63/64 and failed closed because the source
closure named the inherited policy-joint digest `INVALID:required_registry_hash`,
which is not a governed hash field. The field was renamed to the existing
`registry_hash`; its value and every verifier expectation remained unchanged.
No vocabulary term was added to obtain a pass.

The corrected opening transition passed 64/64 tests and the complete verify
chain. Vocabulary reported 50 JSON and nine Markdown inputs; MAP reported 83
paths, 46 port rows, and two source-closure hashes. The source-bound S3 replay
then passed again with the frozen 17/12/5/1/18/66 counts.

Git LFS fsck exited zero. Source-tree strict fsck also exited zero and repeated
exactly the six unreachable blobs already recorded at S2 closure, with no new
object. They remain local object-store residue and are not S3 evidence; the
committed opening transition still requires no-local reconstruction.

## CLAIMS

- `CLAIM-S3-FREEZE-001`: the exact 17-file S3 source closure and the 66-file
  protocol exclusion are frozen against the bound archive commit.
- `CLAIM-S3-FREEZE-002`: five and only five source-derived targets require
  bounded adaptation; the remaining 12 are byte ports.
- `CLAIM-S3-FREEZE-003`: target-side policy-generator execution is deferred to
  S4c, while pinned source replay can still prove the S3 registry semantics.

## EVIDENCE

- `EVIDENCE-S3-FREEZE-001`: `source-closure.json` and the source-bound mode of
  `../../scripts/verify-s3-freeze.mjs`.
- `EVIDENCE-S3-FREEZE-002`: the five explicit adaptation objects and hashes in
  `source-closure.json`.
- `EVIDENCE-S3-FREEZE-003`: generator imports, deferred input hashes, the
  66-protocol archive census, and the authority resolution above.
