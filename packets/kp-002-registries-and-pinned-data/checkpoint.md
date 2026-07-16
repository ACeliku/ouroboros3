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

## Target Verifier Freeze

Before registry materialization, `scripts/verify-s3-target.mjs` and its hostile
test were added to the default verification chain. The first target run exited
one and named exactly 18 missing targets: the 17 source-derived files and the
new empty freeze ledger. No semantic or provenance error was hidden behind the
missing-file gate.

The target verifier binds byte targets to the frozen source SHA-256 values,
reseals the D1-D9 policy registry, reconstructs both runtime-policy source
objects after reversing only `controller_extension`, validates live registry
instances, checks every S3 port row and STATE registry hash, rejects early e1
or benchmark-runtime admission during S3, and checks the CAS/LFS path rules.
Its six hostile cases are tariff drift, an extra runtime-policy change, an
unsigned freeze entry, early e1 admission, policy-joint semantic drift, and a
missing LFS rule.

Verifier SHA-256:
`e6c42ba73c0e170f5678af05bcaeea9822a040fcd5d822c915cc23d1cc1bc167`.
Verifier-test SHA-256:
`259d92f9895fade49c46e7edc8811595335ad898449a48db7744d3ec2d4d1c80`.

## Materialization Candidate

The 12 byte-class files are hash-identical to the pinned v1 blobs. Executing
the byte-identical generator in the clean pinned source tree produced a
pretty-serialized policy-joint registry whose complete file SHA-256 is
`5fddc5fe40d0400dc0c128a2accc76376e0012a2b4e5b8b75dda1d548fad383e`,
identical to the source record, and whose semantic `registry_hash` is
`a6c5a3397ce0985881b782a3698e83e04865004710d3372ee03e104fbf5466eb`.
The target generator remains staged because neither deferred import exists in
the target tree.

The five source adaptations match the frozen contract. Routes contain only
luna, terra, and sol with the exact tariffs. The two runtime policies
reconstruct their source hashes after reversing the one tool-wall path. The
large-artifact policy requires SHA-256 CAS, Git LFS, the inclusive one MiB
boundary, all archives, immutable addressed objects, and missing-evidence
disposition. `registry/frozen.json` is schema-valid and empty. `archive.json`
and `contracts/archive-ref.schema.json` now bind the pinned policy-joint source
path, source-record SHA-256, and semantic registry hash.

STATE binds all 17 registry files by complete-file SHA-256 but leaves
`admitted_routes` empty and does not admit S3 before reconstruction. The port
manifest has 63 total rows, including all 17 S3 source targets, and MAP has 103
current paths. The target reports 17 registry files, nine policy joints, zero
deferred e1 targets, and zero code-level `*_SHA256` pins.

## Preserved Candidate Failures And Retries

The first source-text materialization helper stopped before `apply_patch`
because the orchestration isolate lacked `TextDecoder`. Its retry also stopped
before edits because the isolate lacked `atob`. A bounded UTF-8 JSON transfer
then materialized the same pinned bytes through `apply_patch`; all 12 byte
targets and the regenerated policy registry matched their frozen hashes.

After materialization, the first full test run passed 65/66 and failed only
because `test/schema-layer.test.mjs` still expected the S2 total of 64 distinct
local schema references. The new archive binding definition adds one distinct
local reference, and the executable subset verifier reported 65. The test was
updated to that observed count without changing a keyword or assertion. The
same run's complete verifier chain passed.

The corrected candidate passed 66/66 tests, the complete default verifier, and
the combined source-bound S3 verifier. The source-bound run rechecked the v1
HEAD at `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`, its clean worktree, every
source hash, the 66-file exclusion, and source-side policy regeneration. The
v1 status remained clean and ahead of its remote by the pre-existing four
commits. No project model, provider, worker, Docker, or experiment request ran.
Raw Driver and helper-command resource telemetry remains `unknown`.

Git LFS fsck exited zero. Source-tree strict Git fsck exited zero and repeated
the same six dangling blobs already observed at S3 opening, with no new object.
They remain local object-store residue rather than candidate evidence; the
candidate commit must still pass strict fsck without unreachable objects in a
no-local reconstruction.

## CLAIMS

- `CLAIM-S3-CANDIDATE-001`: all 12 byte targets and five bounded adaptations
  materialize the frozen S3 source closure without importing deferred code.
- `CLAIM-S3-CANDIDATE-002`: current registry law is hash-bound in STATE and the
  archive records the generator source relationship without admitting routes.
- `CLAIM-S3-CANDIDATE-003`: the local candidate passes the frozen target,
  hostile, schema, source-replay, vocabulary, MAP, and provenance gates.

## EVIDENCE

- `EVIDENCE-S3-CANDIDATE-001`: the 18 target files, `../../PORT-MANIFEST.json`,
  and exact target hashes enforced by `../../scripts/verify-s3-target.mjs`.
- `EVIDENCE-S3-CANDIDATE-002`: `../../STATE.json`, `../../archive.json`,
  `../../contracts/archive-ref.schema.json`, and the empty freeze ledger.
- `EVIDENCE-S3-CANDIDATE-003`: 66/66 npm tests, the complete verifier chain,
  and source-bound S3 replay described above; committed reconstruction remains
  pending and S3 is not yet closed.

## Candidate Reconstruction And Closure

Candidate commit `8269b4ce99233464293caf5e5b1bc85b8e020f2c` was cloned with
`--no-local --no-hardlinks`. The first reconstruction setup at
`C:\Users\armir\AppData\Local\Temp\ouroboros3-s3-candidate-3cff1982a76f420b800734298fe7afdc`
stopped before verification because PowerShell treated Git's normal clone
progress on stderr as a terminating error. It is preserved as a setup failure
and supplies no admission evidence.

The corrected fresh reconstruction at
`C:\Users\armir\AppData\Local\Temp\ouroboros3-s3-candidate-aeba56dd5e624c6386ba0084a802b98b`
resolved to the exact candidate commit and had no object alternates. Clean
`npm.cmd ci` reported one package and zero vulnerabilities. Tests passed 66/66;
the complete default verifier and combined source-bound S3 verifier passed;
Git LFS fsck passed; strict Git fsck exited zero with no output; and the clone
remained clean.

The source replay again observed v1 at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5` with a clean worktree. No e1
target, deferred benchmark runtime, model, provider, worker, Docker, or
experiment request was admitted or run. Raw Driver and helper-command resource
telemetry remains `unknown`.

S3 therefore admits the three categorical routes and the current registry
hash bindings. It does not admit the staged generator as executable, does not
freeze any protocol or law without a signed lane, and does not advance the 66
protocol files from their S4c boundary.

## CLAIMS

- `CLAIM-S3-CLOSURE-001`: the frozen 12-byte/five-adaptation S3 closure and the
  empty prospective freeze ledger are fully materialized.
- `CLAIM-S3-CLOSURE-002`: all 17 registry files are hash-bound, and luna,
  terra, and sol are the only admitted routes.
- `CLAIM-S3-CLOSURE-003`: candidate commit
  `8269b4ce99233464293caf5e5b1bc85b8e020f2c` reconstructs without local object
  reuse and passes every frozen S3 gate without changing v1.

## EVIDENCE

- `EVIDENCE-S3-CLOSURE-001`: `source-closure.json`, the 18 materialized target
  files, and `../../PORT-MANIFEST.json`.
- `EVIDENCE-S3-CLOSURE-002`: `../../STATE.json`, `../../archive.json`, the
  schema-valid empty freeze ledger, and the target verifier's hash checks.
- `EVIDENCE-S3-CLOSURE-003`: the exact candidate commit and corrected no-local
  reconstruction outputs above, including tests, both verifier modes, LFS,
  strict Git fsck, no alternates, clean trees, and unchanged v1.

## Closure Transition Reconstruction

Closed-state transition commit
`37e65265b8f48c2a89abf8972d8e7b3821b59d03` was independently cloned with
`--no-local --no-hardlinks` at
`C:\Users\armir\AppData\Local\Temp\ouroboros3-s3-closure-25b140ff2d954854b8fd10c3749c8e28`.
The clone resolved to the exact transition commit and had no alternates.

Clean install reported one package and zero vulnerabilities; tests passed
66/66; the complete verifier and source-bound S3 verifier passed; Git LFS fsck
passed; strict Git fsck emitted no output; and the reconstructed worktree stayed
clean. The source archive remained clean at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. This evidence-only recording does
not change registry law, route admission, protocol deferral, or freeze state.

## CLAIMS

- `CLAIM-S3-TRANSITION-001`: closed-state transition commit
  `37e65265b8f48c2a89abf8972d8e7b3821b59d03` reconstructs without local object
  reuse and preserves every S3 closure gate.

## EVIDENCE

- `EVIDENCE-S3-TRANSITION-001`: the exact no-local reconstruction path and npm,
  verifier, source, LFS, Git, alternates, cleanliness, and v1 outputs above.
