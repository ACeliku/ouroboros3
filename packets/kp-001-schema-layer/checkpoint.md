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
