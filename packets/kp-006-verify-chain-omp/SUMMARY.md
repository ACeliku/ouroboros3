# S4d Verify Chain and OMP Summary

## Outcome

S4d closes at candidate commit
`c117e2a29a06e8b9b5ac55ab98935618d4d5dbae`. The target materializes the
frozen 34-file verifier, governed-runtime, utility, canonical-skill, and OMP
surface as 17 byte ports and 17 bounded adaptations. Its no-local/no-hardlink
reconstruction passes tests, the complete default verifier, admitted-source
bootstrap, Git LFS fsck, strict Git fsck, zero-unreachable-object inspection,
and final clone cleanliness.

S4a, S4b, S4c, and S4d are all closed and independently reconstructed. This
satisfies the charter's S4 admission boundary, so whole S4 is admitted. The
admission covers the verified harness only; it does not authorize live model,
provider, worker, benchmark, Docker, experiment, or OMP execution.

The exact admission transition at
`3b0944e57cbfb3e9145bd73164ef7a55f1496bfd` also reconstructs independently.
Its no-local/no-hardlink clone has the exact transition HEAD, no alternates,
passing install, admitted-source, test, verifier, LFS, and strict Git checks,
zero unreachable objects, and clean final status.

## Boundaries

- Historical semantic and complete-cost replays remain deferred until fresh v2
  evidence exists; projection remains disposable and on demand.
- The pinned OMP documentation snapshot and atom authoring remain S5 work.
- Live governed execution remains behind the pending signed S7 measurement
  lane, and hosted CI remains unclaimed before the remote owner gate.
- The kp-008 sanitizer repair remains blocked until S6.
- Missing npm-audit detail and helper/network resource telemetry from the
  captured clean-clone verifier are recorded as unknown, never zero.

## Verification

The candidate passes 25/25 frozen focused cases, 57/57 complete S4d cases,
423/423 repository tests, the complete default verifier, on-demand projection,
and source-bound manifest/S3/S4a/S4c/S4d replays. The clean-clone verifier
reports exact candidate/clone commits, no local object reuse, no alternates,
passing npm install, admitted source, tests, verifier, LFS fsck, strict Git
fsck, zero unreachable objects, and a clean final clone.

The same clean-clone verifier passes against the exact closure-transition
commit. Its observed wall time was 87.1 seconds with zero orchestration retries.
The captured receipt did not expose npm vulnerability counts, source-bootstrap
Git counts, CPU, memory, energy, HTTP, or helper usage; these remain unknown.

## CLAIMS

- `CLAIM-S4D-SUMMARY-001`: S4d closes with exact provenance, all frozen gates
  passing, and no live request.
- `CLAIM-S4D-SUMMARY-002`: S4a through S4d jointly satisfy the whole-S4
  admission boundary, and the exact admission transition reconstructs.
- `CLAIM-S4D-SUMMARY-003`: S5 authoring/snapshot work, the S6 sanitizer repair,
  S7 live execution, historical v2 replay evidence, and remote CI remain
  unavailable.

## EVIDENCE

- `EVIDENCE-S4D-SUMMARY-001`: candidate commit, 279-row port manifest, frozen
  closure, target verifier, focused/full tests, and ordinary/source-bound
  verifier outputs.
- `EVIDENCE-S4D-SUMMARY-002`: candidate clean-clone result with exact HEAD,
  no-local/no-hardlink isolation, admitted source, test/verifier, LFS/Git
  integrity, zero unreachable objects, and clean final status; exact transition
  reconstruction with the same passing receipt.
- `EVIDENCE-S4D-SUMMARY-003`: exact STATE transition admitting S4 while all
  downstream owner, S5, S6, and S7 gates remain explicit.
