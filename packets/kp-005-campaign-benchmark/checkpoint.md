# S4c Campaign and Benchmark Checkpoint

## Scope

This packet opens one milestone: S4c. It inherits closed S4a and S4b but does
not admit S4 as a whole, the S4d OMP/verification surface, S5 knowledge, S6
Phase-C data, or any live model/provider/worker/Docker/experiment request.
The v1 source remains read-only at
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`.

## Primary Sources

1. SWE-bench, ICLR 2024: **adopt** benchmark instance, repository, and
   verifier semantics; reject imported scores and result claims.
   <https://openreview.net/pdf?id=VTF8yNQM66>
2. Official SWE-bench repository: **adapt** pinned-source and task
   materialization semantics without adding a dependency, vendoring the
   project, or running a live benchmark.
   <https://github.com/SWE-bench/SWE-bench>
3. Terminal-Bench 2 repository: **adopt** the exact clean detached commit and
   Apache-2.0 source boundary used by `source:bootstrap`.
   <https://github.com/laude-institute/terminal-bench-2>
4. Git `fsck` documentation: **adopt** strict full and unreachable-object
   checks for closure reconstruction. <https://git-scm.com/docs/git-fsck>
5. Docker daemon security guidance: **adapt** least-authority boundaries and
   reject socket, credential, or live-container use in S4c verification.
   <https://docs.docker.com/engine/security/protect-access/>

Four web-tool calls and one Git remote probe supported this prior-art record.
The number of underlying HTTP requests and helper resource usage is unknown,
not zero.

## Cheapest Disconfirmation

The frozen verifier fails before implementation if any of the 123 admitted
source rows changes, an import leaves the admitted/inherited graph other than
the three explicit extraction edges, a native/product/adaptive family enters
the target, a deferred v1-evidence test is reported as admitted, a new
code-level `*_SHA256` identifier appears, the repository policy omits the
Ouroboros3 canonical paths, the sanitizer boundary moves before S6, or any
project request counter becomes nonzero.

The exact no-local source control initially passed 218/219 tests and failed
only because `runtime/terminal-bench-2` was absent with network bootstrap
disabled. `source:bootstrap` then produced and verified the exact detached
`2fd12b88aafdd04a52c298e3940bcb189f9766d6` checkout; `source:verify` passed,
and the selected 34-file source suite passed 219/219. No benchmark, Docker,
model, provider, worker, experiment, or live OMP request occurred.

## Dependency Findings

1. The charter names adaptive OMP calibration but more specifically excludes
   its native-codex 021-030 protocol family. The source module imports
   `native-codex-pilot.mjs`; it, its runner, audit, test, and 026/028/030
   configs remain excluded. The exact `buildAdaptivePrompt` and
   `evaluateAdaptiveOutput` spans needed by SWE 061/062 move to one neutral
   target module. This is an L2 causal correction.
2. `admitted-source-bootstrap.mjs` imports the excluded product-cohort family.
   Its exact committed-task Git manifest helper is inlined and the TOML parser
   comes from admitted `external-task-source.mjs`. Product code does not port.
3. Five donor test files bind historical v1 evidence or future S4d/S6 inputs.
   They remain hash-recorded and are replaced by five target-owned synthetic
   verifier files with 25 cases. The adaptive donor test remains excluded.
4. The S3 repository policy is byte-identical to v1 and therefore denies
   current `packets/`, `registry/`, `contracts/`, and canonical root files.
   S4c freezes a v2 canonical-path successor. Runtime policy code will read
   that registry document instead of maintaining a second path law.
5. The v1 durability audit hash-pins a superseded large-artifact policy. Exact
   historical bytes relocate to a bounded fixture for utility tests;
   `registry/large-artifact-policy.json` remains current law and retained v1
   durability evidence remains archive-bound.
6. Sanitizer code and its synthetic test may port byte-for-byte, but no repair
   or Docker execution occurs. Fresh sanitizer evidence remains blocked until
   S6 under `phase-c-swe-workspace-sanitizer`.
7. Executable THINK protocols 020/v2, the tool wall, OMP profiles, and clean
   clone successors remain S4d dependencies. Their absence is visible rather
   than disguised as S4c execution evidence.

## Preserved Failures

- An initial PowerShell brace/glob test selection did not enumerate the
  intended files; the explicit 34-file source command replaced it.
- The first exact source test run failed 1/219 because the admitted runtime
  source was intentionally absent and network bootstrap was disabled.
- The disposable target transplant registered 121 tests and passed 100 while
  21 failed on missing root-schema aliases, canonical registry aliases,
  package scripts, excluded imports, or deferred evidence. Those failures
  define the frozen adaptation seams; they are not reported as target passes.
- A PowerShell import-graph probe used an unavailable .NET
  `Path.GetRelativePath` method and was discarded. A substring-safe retry
  identified exactly 13 inherited modules and three explicit source escapes.
- The first broader verify-chain run rejected two invented closure hash-field
  labels. They were replaced with governed `source_record_sha256` and
  `target_sha256` fields; the vocabulary verifier was not weakened.
- The first broader test run passed 179/181 and exposed both those labels and
  an S4b freeze verifier that only accepted S4b as the active packet. The S4b
  verifier now accepts its exact closed/pass state in later S4 sub-slices
  without weakening any source, adaptation, or whole-S4 admission check.

## Frozen Verifier

`scripts/verify-s4c-freeze.mjs` and `test/s4c-freeze.test.mjs` bind 38 charter
modules, 37 admitted runtime modules, 24 JavaScript and five Python scripts,
25 protocol configs, four fixtures, 28 donor test files/158 cases, five
deferred donor files/48 cases, one excluded adaptive file/13 cases, five
target-owned verifiers/25 cases, exact source pins, prior-art dispositions,
and the all-zero project request boundary. Porting may begin only after both
default and source-bound checks pass and the freeze commit reconstructs
without local object reuse.

## Freeze Reconstruction

Freeze commit `279423bb8ca48d9e3c1879e693519c25dd4d79cf` was reconstructed at
`C:\Users\armir\AppData\Local\Temp\ouroboros3-s4c-freeze-8ffc441474c64b5f963f51577573a95d`
with `--no-local --no-hardlinks`. The clone had no alternates file, exact HEAD,
and no setup retry. `npm ci` audited one package with zero vulnerabilities;
181/181 tests, the complete default verifier, and source-bound S4c verification
passed. The source-bound verifier observed 214 local imports and the exact 29
identifier/104 occurrence source pin inventory. Git LFS fsck and strict full
and unreachable Git fsck passed with zero reported unreachable objects. The
reconstructed target and immutable v1 source both remained clean.

## Implementation Candidate

The frozen 123-file admission set is materialized as 101 byte-identical ports
and 22 bounded adaptations. `PORT-MANIFEST.json` now contains 245 unique rows:
189 byte-identical and 56 adapted across all completed work. Its verifier
replays 244 unique source blobs from the pinned Git commit, checks every target
hash, and rejects unsafe, duplicate, unsorted, or unexplained rows.

Product-cohort and native adaptive-pilot imports remain absent. The admitted
source bootstrap uses the exact committed-task helper spans and the admitted
external-task parser; SWE model calibration imports only the two required
adaptive prompt/evaluation functions from a target-owned neutral module. Root
schema references resolve through canonical `contracts/`, environment locks
resolve through `registry/`, repository policy has one canonical v2 document,
and historical durability-policy bytes are confined to a named fixture rather
than competing with current law.

The 28 admitted donor files pass 158/158 cases, the five target-owned files
pass 25/25, and the hostile S4c target verifier passes 2/2. The complete
repository suite passes 366/366. The complete default verifier plus
source-bound port-manifest, freeze, and target verification pass with 217
target local imports, the exact 29 identifier/104 occurrence inherited source
pin inventory, and zero deferred or excluded target files.

The first target-owned run passed 23/25 because one synthetic artifact map used
the wrong property name and one hostile mutation produced non-JSON rather than
a valid hash mismatch. Corrected fixtures then passed 25/25. The first S3
compatibility run accepted the repository-policy successor but rejected the
equally governed benchmark-policy successor; the verifier now accepts only
those exact two S4c transitions. The first target verifier counted a
`RegExp.test` call as a test declaration, and the first source-bound target run
exposed four reconstruction-expectation errors: a structural closing brace, a
third source read, and two duplicate schema substitutions. The parsers and
expectations were corrected without changing admitted runtime behavior; none
of the failed runs is reported as passing evidence.

One target-side Git clone materialized the exact detached Terminal-Bench 2
source used by static verification. It made no benchmark request. No project
model, provider, worker, Docker, experiment, or live OMP request occurred;
underlying network and helper resource telemetry remains unknown, not zero.

## Candidate Reconstruction

Candidate commit `987f38237dd21260de71111474ec59bd776a512a` was cloned with
`--no-local --no-hardlinks` at
`C:\Users\armir\AppData\Local\Temp\ouroboros3-s4c-candidate-883b7573899b41cca5da813942789fad`.
The clone had exact HEAD, no alternates file, and a clean initial tree. `npm ci`
audited one package with zero vulnerabilities. The first external-source
bootstrap attempt stopped before tests because GitHub port 443 was unreachable;
it left no partial checkout. One retry cloned and verified exact detached
Terminal-Bench commit `2fd12b88aafdd04a52c298e3940bcb189f9766d6`,
its root tree, license blob, and ten-task manifest.

The clone then passed 366/366 tests, the complete default verifier, source-bound
port-manifest, S4c freeze, and S4c target verification, Git LFS fsck, and strict
full and unreachable Git fsck. No unreachable object was reported. The
reconstructed target, original target, and immutable v1 source worktrees
remained clean. The two external Git attempts, one successful source clone, and
one setup retry are recorded; underlying HTTP and helper resource usage remains
unknown.

This evidence closes only S4c. S4d verification and governed OMP runtime remain
pending, so S4 is not admitted.

## CLAIMS

- `CLAIM-S4C-FREEZE-001`: the exact S4c source, dependency, test, config, and
  adaptation boundary is frozen before target implementation.
- `CLAIM-S4C-FREEZE-002`: the exact source control passed 219/219 tests after
  the preserved runtime-absent failure and verified source bootstrap.
- `CLAIM-S4C-FREEZE-003`: native/product/adaptive pilot code, historical v1
  evidence, S6 sanitizer execution, and whole-S4 admission remain excluded.
- `CLAIM-S4C-FREEZE-004`: the exact committed freeze boundary reconstructs
  without local object reuse and satisfies every frozen verifier.
- `CLAIM-S4C-CANDIDATE-001`: all 123 admitted files are materialized with
  exact provenance, bounded adaptations, and no deferred or excluded target.
- `CLAIM-S4C-CANDIDATE-002`: canonical schema, registry, repository-policy,
  extraction, durability, sanitizer, and request boundaries fail closed under
  the frozen and hostile target verifiers.
- `CLAIM-S4C-CANDIDATE-003`: 366/366 tests and every ordinary and source-bound
  S4c verifier pass without a project execution request.
- `CLAIM-S4C-CLOSURE-001`: the exact implementation candidate reconstructs
  without local target-object reuse and passes every frozen closure gate.
- `CLAIM-S4C-CLOSURE-002`: packet kp-005 and S4c close while S4d and whole-S4
  admission remain pending.

## EVIDENCE

- `EVIDENCE-S4C-FREEZE-001`: `source-closure.json` plus default and
  source-bound S4c freeze verification.
- `EVIDENCE-S4C-FREEZE-002`: no-local source clone, exact archive HEAD,
  absent alternates, clean status, exact TB2 source verification, and 219/219
  selected tests.
- `EVIDENCE-S4C-FREEZE-003`: explicit deferred/excluded arrays, L2 extraction
  and repository-policy contracts, S6/S4d boundaries, and zero project
  request counters.
- `EVIDENCE-S4C-FREEZE-004`: exact reconstruction HEAD, absent alternates,
  npm/TAP/verifier outputs, source pin inventory, LFS/Git fsck results, and
  clean reconstructed and source worktrees.
- `EVIDENCE-S4C-CANDIDATE-001`: `PORT-MANIFEST.json`, 101 exact byte rows, 22
  bounded S4c adaptation reasons, 245 total unique rows, and source-blob replay.
- `EVIDENCE-S4C-CANDIDATE-002`: 158 donor cases, 25 target-owned cases, two
  hostile target-verifier cases, and the four preserved candidate failures.
- `EVIDENCE-S4C-CANDIDATE-003`: 366/366 TAP result, complete default verifier,
  source-bound port, freeze, and target outputs, zero project request counters,
  one source-bootstrap Git clone, and unknown helper resource telemetry.
- `EVIDENCE-S4C-CLOSURE-001`: exact candidate clone path and HEAD, absent
  alternates, clean install, verified source bootstrap, 366/366 tests, verifier
  outputs, Git/LFS fsck, zero unreachable-object output, and clean worktrees.
- `EVIDENCE-S4C-CLOSURE-002`: closed packet metadata, `SUMMARY.md`, S4c state
  transition, preserved setup retry, and explicit `whole_s4_admitted: false`.

## Closure Transition Reconstruction

Closure transition commit `dd15622b98ec807b2de904c9dd42f585c8636583`
was reconstructed at
`C:/Users/armir/AppData/Local/Temp/ouroboros3-s4c-closure-7a84e2e61b814e959b6e4f460a4310c4`
with `--no-local --no-hardlinks`, exact HEAD, no alternates, and no setup retry.
It reproduced one audited package, zero vulnerabilities, the exact detached
Terminal-Bench source, 366/366 tests, the complete default verifier, all three
source-bound S4c verifiers, passing LFS fsck, strict full and unreachable Git
fsck with no output, zero reported unreachable objects, and clean reconstructed,
original target, and immutable v1 source worktrees.

One external Git attempt produced one verified source clone. No project model,
provider, worker, Docker, experiment, benchmark, or live OMP request occurred;
underlying HTTP and helper resource usage remains unknown. This evidence-only
recording does not open S4d. Canonical state remains on closed S4c,
`whole_s4_admitted` is false, and `admitted_slices` remains S2/S3.

## CLAIMS

- `CLAIM-S4C-TRANSITION-001`: the exact closure transition reconstructs
  independently and preserves every candidate gate.
- `CLAIM-S4C-TRANSITION-002`: closure-transition setup and external-source
  bootstrap completed without retry or concealed verifier failure.
- `CLAIM-S4C-TRANSITION-003`: S4c closure does not admit the whole S4 slice.

## EVIDENCE

- `EVIDENCE-S4C-TRANSITION-001`: exact closure transition commit and no-local
  reconstruction path, HEAD, npm, TAP, verifier, source, LFS, Git, and clean
  status outputs.
- `EVIDENCE-S4C-TRANSITION-002`: zero setup retries, one external Git attempt,
  one verified source clone, zero project request counters, and unknown helper
  resource usage.
- `EVIDENCE-S4C-TRANSITION-003`: `STATE.json`, closed packet metadata, and
  explicit `whole_s4_admitted: false`.
