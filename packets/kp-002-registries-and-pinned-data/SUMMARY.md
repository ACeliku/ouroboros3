# Ouroboros3 Registries And Pinned Data Summary

Status: closed on 2026-07-16 after candidate commit
`8269b4ce99233464293caf5e5b1bc85b8e020f2c` passed the frozen S3 verifier in a
no-local, no-hardlink reconstruction.

## Outcome

S3 materialized 17 registry files and one staged policy generator from the
frozen 17-file source closure. Twelve targets are byte-identical to v1. Five
targets implement only the charter-authorized route, runtime tool-wall,
policy-joint generation, and large-artifact adaptations. The prospective
freeze ledger is schema-valid and empty.

STATE binds every registry file by SHA-256 and admits only luna, terra, and sol
with their frozen categorical tariffs. The archive binds the pinned v1
policy-joint source record and semantic registry hash. The target generator is
byte-identical but remains non-executable until S4c ports its deferred runtime
and the 66 e1 protocols.

## Verification

- A `--no-local --no-hardlinks` clone reconstructed the exact candidate with
  no object alternates.
- Closed-state transition commit
  `37e65265b8f48c2a89abf8972d8e7b3821b59d03` passed a second no-local,
  no-hardlink reconstruction with the same clean results.
- `npm.cmd ci` reported one zero-dependency package and zero vulnerabilities;
  `npm.cmd test` passed 66/66 tests.
- The complete verifier and source-bound S3 replay passed 17 source targets,
  12 byte targets, five adaptations, 17 registry hashes, nine policy joints,
  six hostile cases, zero target e1 protocols, and zero code-level hash pins.
- Git LFS fsck and strict Git fsck passed; reconstructed strict fsck emitted no
  unreachable-object observations. The reconstruction and v1 trees stayed
  clean, with v1 fixed at `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`.
- No project model, provider, worker, Docker, or experiment request ran.
  Driver and helper-command resource telemetry remains `unknown`.

## CLAIMS

- `CLAIM-S3-CLOSURE-001`: all S3 source targets are materialized as 12 exact
  byte ports and five bounded adaptations, with one empty freeze ledger.
- `CLAIM-S3-CLOSURE-002`: every current registry file is hash-bound in STATE,
  and only the three frozen categorical routes are admitted.
- `CLAIM-S3-CLOSURE-003`: candidate commit
  `8269b4ce99233464293caf5e5b1bc85b8e020f2c` is reconstructable without local
  object reuse and closes S3 without changing v1 or importing S4c inputs.

## EVIDENCE

- `EVIDENCE-S3-CLOSURE-001`: `source-closure.json`, `../../PORT-MANIFEST.json`,
  and the registry and generator targets named there.
- `EVIDENCE-S3-CLOSURE-002`: `../../STATE.json`, `../../archive.json`,
  `../../scripts/verify-s3-target.mjs`, and `../../test/s3-target.test.mjs`.
- `EVIDENCE-S3-CLOSURE-003`: candidate commit
  `8269b4ce99233464293caf5e5b1bc85b8e020f2c` and the no-local npm, source,
  Git, LFS, alternates, cleanliness, and unchanged-v1 outputs in
  `checkpoint.md`.
