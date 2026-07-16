# Ouroboros3 Schema Layer Summary

Status: closed on 2026-07-16 after the frozen S2 verifier passed in a
no-local, no-hardlink reconstruction of candidate commit
`12b493392409339fad9f0e18ad922f1d0bcb6ba7`.

## Outcome

S2 materialized one root schema layer containing 35 v1-admitted schemas
and exactly six Ouroboros3 schemas. Thirty-six source targets remain
byte-identical to v1; the atom contract and JSON Schema validator are the only
bounded adaptations. The validator now fails closed for every active keyword,
and the structural subset guard rejects unsupported authoring and external
references.

The v1 archive remains read-only at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. The immutable kp-008 sanitizer
input remains blocked until prospective S6 repair.

## Verification

- A `--no-local --no-hardlinks` clone reconstructed the exact candidate with
  no object alternates.
- `npm.cmd ci` reported one zero-dependency package and zero vulnerabilities;
  `npm.cmd test` passed 62/62 tests.
- The full verifier passed 41 schema witnesses, 32 active and supported
  keywords, 64 local references, zero external references, six hostile cases,
  and SQLite execution with 16 tables, one view, and eight indexes.
- The source-bound verifier replayed all 38 admitted files, two exclusions,
  collapsed copies, the kp-007 seal, and five preserved fail-open observations.
- Git LFS fsck and strict Git fsck passed; reconstructed strict fsck emitted no
  unreachable-object observations. Both reconstructed and v1 trees stayed
  clean.
- No project model, provider, worker, Docker, or experiment request ran.
  Driver and helper-command resource telemetry remains `unknown`.

## CLAIMS

- `CLAIM-S2-CLOSURE-001`: the S2 source closure is materialized with 36 exact
  byte ports and two bounded adaptations.
- `CLAIM-S2-CLOSURE-002`: every active root-schema keyword is implemented,
  directly exercised, and guarded against unsupported authoring.
- `CLAIM-S2-CLOSURE-003`: candidate commit
  `12b493392409339fad9f0e18ad922f1d0bcb6ba7` is independently reconstructable,
  passes the frozen verifier, and closes S2 without changing v1.

## EVIDENCE

- `EVIDENCE-S2-CLOSURE-001`: `source-closure.json`, `../../PORT-MANIFEST.json`,
  and the 41 root contracts under `../../contracts/`.
- `EVIDENCE-S2-CLOSURE-002`: `../../scripts/verify-schema-subset.mjs`,
  `../../scripts/verify-s2-target.mjs`, and `../../test/schema-layer.test.mjs`.
- `EVIDENCE-S2-CLOSURE-003`: candidate commit
  `12b493392409339fad9f0e18ad922f1d0bcb6ba7` and the no-local npm, source,
  Git, LFS, alternates, and unchanged-v1 outputs recorded in `checkpoint.md`.
