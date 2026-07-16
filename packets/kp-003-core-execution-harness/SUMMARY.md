# S4a Core Execution Harness Summary

## Outcome

S4a is closed at candidate commit
`59e1ef790ae77894e232249d18bf49005a422140`. The target ports 35 donor
files: 28 byte-identical files and seven bounded adaptations. Two inherited S2
foundations remain untouched. The focused harness suite passes 57/57 and the
complete repository suite passes 127/127 in a no-local reconstruction.
Closure transition `e6f0f048d453b2b669a9ce8bacfa1007516ea04e` independently
reproduces the same result.

This closes only S4a. `S4` is not admitted: S4b governance/cost/knowledge,
S4c campaign/benchmark, and S4d verify-chain/OMP surface remain pending.

## Corrections

- `bounded-repair` moved forward from S4b with its tests because the admitted
  `run-projection` module imports it.
- `run-projection.test.mjs` and `corpus-projection.test.mjs` remain intact in
  v1 until S5 supplies the target knowledge corpus.
- Five schema URLs and the contract-registry root paths were localized without
  changing registry definitions or contract hashes.
- `rebuildProjection` was aligned with the admitted 15-column atom table and
  authoritative `atom_effective_status` view, matching the donor module's
  existing corpus rebuild behavior.

## Verification

The exact candidate was reconstructed with `--no-local --no-hardlinks`, no
alternates file, one audited package, zero vulnerabilities, 127/127 tests, the
complete verifier chain, both source-bound S4a replays, Git LFS fsck, strict
Git fsck, and clean target/source worktrees. Runtime tests used only the pinned
local fake RPC process. No project model, provider, worker, Docker, experiment,
or live OMP request occurred.

## CLAIMS

- `CLAIM-S4A-SUMMARY-001`: S4a core execution is closed with exact provenance
  and all frozen gates passing.
- `CLAIM-S4A-SUMMARY-002`: S4b-S4d and the two S5 corpus tests remain outside
  this milestone.
- `CLAIM-S4A-SUMMARY-003`: S4 remains unadmitted.

## EVIDENCE

- `EVIDENCE-S4A-SUMMARY-001`: `source-closure.json`, `PORT-MANIFEST.json`, and
  normal/source-bound freeze and target verifiers.
- `EVIDENCE-S4A-SUMMARY-002`: candidate commit and its no-local reconstruction
  at `C:/Users/armir/AppData/Local/Temp/ouroboros3-s4a-candidate-2c74d2874bcb4b1eb8f8ac8163f446e1`.
- `EVIDENCE-S4A-SUMMARY-003`: 57/57 focused tests, 127/127 complete tests,
  LFS/fsck results, and clean source status.
