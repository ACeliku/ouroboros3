# Phoenix Ouroboros3 Cutover Summary

Status: complete on 2026-07-17 as a verified, zero-request S8 cutover
milestone.

## Outcome

Ouroboros3 is the canonical active Phoenix volume at `B:/ouroboros3`, backed
by private repository `ACeliku/ouroboros3`. Canonical first-push commit
`018040c3bec41c6486024263ad19756121e2c941` has successful matching hosted CI.
The previous Phoenix repository remains private, archived, read-only, and
write-frozen at final notice anchor
`c9b13cfc621f8464a7d32ce84f34f9da356bb001`, whose sole parent is the imported
source commit.

PhoenixVault now projects Ouroboros3 by default. Its bound projection contains
four packet notes, 24 atom notes, and 11 artifact notes. The packet cutover
receipt binds the private remote, explicit non-force push, successful first
push CI, both first-push failures, v1 archive state, cutover declaration,
vault witness, and zero governed request counts.

Replacement candidate `9adc59cadcb53c64d0c53867d3dd38fa373760e6`
and its no-local reconstruction pass all 563 tests, the 25-stage default
verification chain, byte-identical corpus reconstruction, Git LFS fsck, and
strict Git fsck. Exact-head hosted run `29580110458` passes the imported-source
mount, tests, and verifier chain. The frozen live verifier passes current
Ouroboros3, v1, and PhoenixVault state. Frozen S6, S7, and S8 target verifier
and test bytes remain unchanged.

Three CI failures are preserved in the checkpoint. No model, provider, worker,
Docker, experiment, benchmark, or live OMP request occurred. The E1-064
measurement lane and live freeze/spend gates remain pending; raw HTTP usage
remains `unknown`.

## CLAIMS

- S8 completes the owner-approved private cutover and establishes Ouroboros3
  as the verified canonical active Phoenix volume.
- The replacement candidate is independently reconstructable and the complete
  packet is bound by a repository-owned seal.
- S8 preserves archived v1 provenance, frozen target bytes, failed-run
  evidence, and the unsigned zero-request measurement boundary.

## EVIDENCE

- `evidence/cutover-receipt.json`, `evidence/document-bindings/`,
  `source-closure.json`, `manifest.json`, `artifacts.json`, and `atoms/`
- `checkpoint.md`, `docs/cutover.md`, `archive.json`, and `SEAL.json`
- Candidate commits `9adc59cadcb53c64d0c53867d3dd38fa373760e6` and
  `7b5107a0897b371e59f39d5e8094fd225581327f`
- GitHub Actions run `29580110458` and frozen `verify:s8-live` pass
