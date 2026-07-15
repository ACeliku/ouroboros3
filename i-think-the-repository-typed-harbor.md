# Ouroboros3 Clean Restart — Build Charter for Sol

Architect: Claude (Fable). Executor: Sol. Gatekeeper: owner.
Target: `B:\ouroboros3` (verified empty 2026-07-16). Source of truth:
`B:\MythiPiPhonenix` at **HEAD `f423030`** (verified 2026-07-16, not cached)
plus its uncommitted Phase-C working tree (inventoried in Appendix B).

This document supersedes the 2026-07-15 campaign master plan **as a file**;
the campaign science (phases A–G, Q0 three-arm screen, invariants) is
unchanged and re-hosted here. Sol executes one slice at a time; every slice
has preconditions, deliverables, definition of done (DoD), and forbidden
moves. On any divergence from an anchor fact: STOP and report.

## 0. Context and mandate

v1 (MythiPiPhonenix) proved the method but accreted structural debt: law vs
history mixed in the filesystem (successor chains, a 1,589-line checkpoint),
three drifting vocabulary spellings, per-packet schema copies, 37 tracked
zips / ~454 MiB git objects (too large to teleport), and model names as
schema consts. All expensive v1 evidence is calibration/plumbing — zero
confirmatory artifact-transfer arms have ever run — so restarting BEFORE Q0
spend means no causal evidence ever binds to v1's structure. That window is
the mandate. v1 becomes an immutable read-only archive volume; ouroboros3 is
the volume where Q0 and everything after happens.

Owner goals the design serves: (1) an OMP daily-driver harness optimized on
scientific principle; (2) clean data/tables for the paper and possible
CoT-distillation training — the receipts are the dataset, so evidence-path
purity is a product feature, not hygiene.

## 1. Baseline facts (verified 2026-07-16; Sol re-verifies at S0)

- v1 HEAD `f423030` "Close Phase B instrumentation candidate in KP-007".
  Nothing committed 2026-07-16. Three commits past `72f6275`: Phase A closed
  (`50d0708`), relocated to kp-006 (`9f232f7`), Phase B closed in kp-007
  (`f423030`).
- Campaign status: **A DONE+sealed** (kp-006; 5/6 fixes, table-wrap skipped
  as optional). **B DONE+sealed** (kp-007: 9 telemetry record schemas +
  `candidate-telemetry-envelope.schema.json`; tests 393/393; one transient
  392/393 preserved as SURPRISE-007-001). **C PARTIAL, UNCOMMITTED**
  (kp-008-task-substrate: frozen `swe-slice.json`+`tb-slice.json` 10 main +
  10 reserve per domain, seed `phoenix-e1-064-two-domain-task-substrate-v1`,
  excludes `django__django-14631`; `static-admission.json` admitted=true but
  `docker_runs: 0` — container-rebuild sanitization proof NOT yet executed;
  recipient census 12 cells → 2 admitted: luna-medium, sol-medium;
  `config/artifact-recipient-role-v1.md` + `-runtime-policy-v1.json`
  uncommitted). **D, E NOT started.** No `config/e1-064*` exists.
- Code: **zero third-party dependencies** (package.json has no dependency
  blocks at all). Node engine `>=22.5.0` (`node:sqlite` DatabaseSync); CI
  pins node 22.14.0 on windows-latest and runs
  `npm ci → source:bootstrap → npm test → npm run verify`.
  `lib/` = 90 files / 28,505 LOC; `scripts/` = 69 files / ~16,223 LOC;
  ~66 `test/*.test.mjs` (`node --test`). **No dead code**: all 90 lib files
  are import-reachable; "successor" = experiment-protocol succession.
- Port-critical pattern: many lib modules hash-pin their protocol JSON via
  `export const *_SHA256` — configs travel byte-for-byte with code, or the
  pin constants are updated in the same slice with tests asserting them.
- "Nine-stage verification" = the `npm run verify` chain of 9 scripts
  (foundation, living-corpus, slice-contract, delegation-contracts,
  semantic-rubric replay, complete-cost replay, data-pipeline,
  omp-orchestration, repository+secrets). Secrets scan =
  `lib/repository-policy.mjs` (`scanSecretText`) driven by
  `scripts/verify-repository.mjs` and `scripts/check-secrets.mjs`; history/
  archive scanning in `lib/durability-audit.mjs`.
- Misplacement to fix in v2: `runtime-tool-wall.ts` lives in `scripts/`, not
  `.omp/extensions/` (only `delegation-gate.ts` is there).
- Stale v1 pointers found: `knowledge-packets/CURRENT` still `kp-002…`;
  kp-008 checkpoint says "Implementation has not begun" while its outputs
  exist. Do not import these contradictions — S6 ports sealed state only.
- Weight distribution (measured): everything portable ≈ 4 MB (config 0.49,
  docs 0.06, draft papers 0.07, lib+scripts+test ≈ 2.6, .omp ≈ 0.01,
  knowledge/ 0.18, kp-008 0.86). Heavy leave-behind = kp-002 evidence
  **563.13 MB** (37 tracked zips ≈ 500 MB + 2 grandfathered regenerable
  JSONLs ≈ 60 MB). Git-ignored, never ported: `runtime/` 2.83 GB (TB2
  checkout, task bytes, codex caches — re-materialized via
  `source:bootstrap` + SWE scripts), `runs/` 489 MB. `.git` = 150 MB.
- `config/` = 85 files: **19 live law/registry** + **66 frozen e1 protocol
  configs** (no "other"). No `e1-054` config exists (design-dir proposal
  only); `046` has two variants.
- Schema copies verified byte-identical: `atom.schema.json` ×6 (sha256
  `fc319adb…`), `event.schema.json` ×3 (sha256 `2ad41166…`) — clean
  collapse, no divergence to reconcile. kp-002 `contracts/` holds 27
  schemas + `sqlite-v1.sql` DDL.
- `knowledge/omp-v16.4.6/` is a docs-only snapshot (12 files, 0.18 MB),
  not vendored runtime — OMP itself is an external pinned dependency.
- Packet numbering has an intentional-looking gap: kp-003/kp-004 do not
  exist. A gap, not an error — do not renumber.

## 2. Decisions log (owner-ratified or architect-recommended)

- **D1 Dependencies — strict zero-dependency retained.** Evidence path,
  law validation, and all runtime code stay Node-stdlib-only, exactly as v1
  (it demonstrably works and is the biggest port simplifier). Structural
  fix for the one real risk: a **schema subset-guard** (new verify stage)
  that fail-closes any schema in `contracts/` using JSON-Schema keywords
  outside `lib/json-schema.mjs`'s proven subset — authoring-time rejection
  instead of silent fail-open. Constitution keeps an owner-gated escape
  hatch (vendored, hash-recorded, pure-JS only); the allowlist starts empty.
- **D2 Git + LFS from day one** (owner-selected). `.gitattributes` routes
  `cas/**`, `*.zip`, `*.db`, `*.sqlite`, `*.parquet` through LFS from the
  first commit. Blobs live in `cas/` by sha256 name; git holds manifests.
- **D3 Cutover after v1 Phase C** (owner-selected). Sol finishes Phase C in
  v1 (container-rebuild sanitization proof + commit + seal kp-008). S6
  ports its outputs as byte-identical data. Phases D/E (all model spend)
  execute only in ouroboros3.
- **D4 Port, don't rewrite.** The harness code ports with minimal edits
  (paths, pinned hashes, the tool-wall relocation). No behavior changes, no
  API "improvements", every module travels with its test file. Deeper code
  refactors happen later inside v2's own experiment discipline. The v2
  novelty is the LAW/KNOWLEDGE layer wrapped around a proven harness.
- **D5 Experiment numbering continues** — next is E1-064 (the Q0 screen);
  the kp-008 slice seed already binds that name. Continuity beats aesthetic
  reset; `STATE.json` carries the counter.
- **D6 One schema set at root `contracts/`**, versioned; packets reference
  a schema version in `packet.json` instead of carrying copies; `kp-seal`
  is adapted to bind the referenced schema hash (small, at the new-law seam).
- **D7 Ledger-vs-law split**: `experiments/` = append-only one-file-per-
  experiment records; `registry/` = few mutable law files; `STATE.json` =
  the single current-state index; MAP.md machine-checked. checkpoint-style
  monoliths are generated projections, never stores.
- **D8 Archive law**: v1 is never edited again except one owner-gated
  ARCHIVE notice; ouroboros3 references v1 by {remote URL, commit, path,
  sha256} through `archive.json`. History rewrite remains forbidden in both.
- **D9 Program identity**: program name stays Phoenix; `ouroboros3` is the
  volume name. Vault/tooling gets repointed at cutover (S8).
- **D10 Question registry.** The research questions (Q0–Q8 from the kp-006
  design note) become a first-class root file `QUESTIONS.md` — the
  mandate's ledger, NOT constitution text (they evolve as answers arrive;
  the constitution should not need amendment when Q0's branch tree kills a
  question). The constitution gains one enforcing sentence: every
  experiment record must name the question it serves. v1 ran 63 experiment
  IDs and answered zero causal questions — this rule is what prevents that.
- **D11 Two-phase hash regime** (fixes "hashes hindered development").
  Hashing splits by what it protects. (a) EVIDENCE — receipts, artifacts,
  archives, replays: always hashed, non-negotiable; this is where v1's
  hashes demonstrably paid (E1-063's history contamination was caught via
  receipt-bound tool calls; byte-identical replays; secrets discipline).
  (b) PROTOCOLS & LAW — frozen by hash ONLY at the moment of first spend:
  the measurement-lane signature (A1) is the freeze event, recorded in
  `registry/frozen.json`, the single freeze ledger. Before that moment,
  configs and schemas are ordinary versioned files; git history is the
  ledger; tests gate correctness. No NEW `*_SHA256` pin constants in code.
  Rationale: preregistration guards against outcome-contingent flexibility;
  during zero-request build phases there are no outcomes, so v1 paid
  science-grade immutability prices on engineering iteration (the
  66-config sprawl; nine successor protocols for one experiment family).
- **D12 Prior-art record.** Every packet OPENS with a donor check: 3–5
  external sources (papers, libraries, benchmarks, reference repos)
  checked, each with an adopt/adapt/reject disposition recorded in the
  packet checkpoint. This strengthens the constitution's existing
  "external primary source" evidence class into a ritual, and feeds the
  paper's related-work section for free.
- **D13 Atomic packets.** One packet per closed milestone, sealed on close
  — codifies what kp-006/007/008 already do, against the kp-002
  mega-packet pattern (62 atoms, 1,589-line checkpoint, 563 MB). Split
  rule: a packet open past ~a week of work or ~15 atoms splits.
- **D14 Projection demoted to tooling.** The SQLite-as-disposable-
  projection idea was right but overweighted: knowledge state needs only
  atoms + contracts at current scale. The ported projection code stays
  (it earns rent at paper-analysis scale for task-blocked paired queries)
  but leaves the default verify chain; rebuilds are on-demand analysis.

## 3. Target layout of B:\ouroboros3

```text
ouroboros3/
  constitution.md          # law v2 = v1's 10 sections + amendments A1-A5 (S1)
  MAP.md                   # canonical-locations manifest, machine-checked
  STATE.json               # current-state index: active packet, next E-id,
                           #   registry hashes, admitted routes/slices
  vocabulary.json          # ALL enums, single source (S1)
  QUESTIONS.md             # the question registry Q0-Q8 (D10) — the mandate
  archive.json             # v1 binding: remote, commit f423030+, paths, hashes
  AGENTS.md                # Sol's v2 operating rules
  package.json             # engines >=22.5.0; scripts incl. verify chain
  .gitattributes/.gitignore# LFS day one; runtime/, runs/, *.db ignored
  .github/workflows/ci.yml # ported CI (node 22.14.0)
  contracts/               # ONE versioned schema set (S2)
  registry/                # routes.json (tariffs), policy-joint-registry.json,
                           #   contract-registry.json, driver/runtime policy,
                           #   repository-policy.json, large-artifact-policy,
                           #   frozen.json (D11 freeze ledger),
                           #   measurement-lanes.json (A1, S7)
  experiments/             # append-only E-records (prereg+observation per file)
  packets/                 # kp-000-ouroboros-foundation + future packets
  docs/design/             # delegation-function-space.md, artifact-transfer.md
  docs/roadmap.md
  evidence/                # manifests only (hashes); blobs in cas/
  cas/                     # content-addressed blobs (LFS)
  lib/  scripts/  test/    # ported harness (S4)
  .omp/                    # config.yml, agents/ (6), skills/, extensions/
                           #   (delegation-gate.ts AND runtime-tool-wall.ts)
  .agents/skills/phoenix-think/
  runtime/                 # gitignored; terminal-bench-2 checkout via bootstrap
  PORT-MANIFEST.json       # per-file provenance: v1 path, v1 sha256, class
```

## 4. Slices (causal order; each independently verifiable)

### S0 — Bootstrap (docs+config only; ~1 Sol session)
Inputs: none (empty dir). Work: `git init`; LFS install; `.gitattributes` =
v1's verbatim (`* text=auto eol=lf`; cmd/png/jpg/jpeg/gif/sqlite rules) +
LFS routes (`cas/**`, `*.zip`, `*.db`, `*.sqlite`, `*.parquet`);
`.gitignore` = v1's verbatim (`node_modules/`, `.env*`, `*.local.*`,
`private/`, `runs/`, `runtime/`, `data/*.sqlite*`, `*.log`) + `cas/tmp/`;
port `LICENSE` (MIT), `SECURITY.md`, `README.md` (adapted);
`package.json` skeleton (engines, empty-scripts placeholders); `AGENTS.md`
(v2 operating rules: slice discipline, stop-on-divergence, zero-request
default, prior-art record at packet open per D12, one-milestone-per-packet
per D13, build-mode vs measurement-mode hash rules per D11);
`archive.json` binding v1 (remote
`https://github.com/ACeliku/MythicPiPhoenix`, baseline commit `f423030`,
declared read-only); `MAP.md` + `STATE.json` v0; README stub; ported
`.github/workflows/ci.yml` (adapted paths).
DoD: first commit exists; `git lfs env` clean; every MAP path exists.
Forbidden: any code beyond stubs; any v1 write.

### S1 — Law (docs+2 small scripts)
Work: `constitution.md` v2 — port v1's ten sections verbatim-in-spirit,
then amendments: **A1 measurement lanes** (owner pre-authorizes a protocol
FAMILY with a spend cap and stopping boundary; runs inside a lane need no
per-run gate; claims remain fully gated), **A2 evidence CAS** (blobs ≥1 MiB
and all archives live in `cas/` via LFS; git holds manifests+hashes),
**A3 single vocabulary** (every joint/gate/profile/effort/field name in law,
schemas, and docs must exist in `vocabulary.json`; verification fails on
drift), **A4 dependency law** (D1 above), **A5 archive volumes** (D8 above),
**A6 two-phase hash regime** (D11: evidence always hashed; protocols freeze
only at lane signature via `registry/frozen.json`), **A7 prior-art record
at packet open** (D12), **A8 atomic packets** (D13), plus the one-sentence
question-mandate rule (D10: experiments name the question they serve).
NEW root file `QUESTIONS.md` — the question registry: Q0–Q8 seeded verbatim
from the kp-006 design note, each entry {id, estimand, changed joint,
authority gate, status: open|answered|killed, evidence ref}.
`vocabulary.json`: enums copied byte-exact from v1 sources — D1–D9 joint IDs
+ decision gates (registry), event `gate_type` + `event_kind`
(kp-002 `contracts/event.schema.json`), atom types + relation types
(+ NEW: `measured_under`, `binds_evidence`, `supersedes`), effort levels
`[low, medium, high, xhigh, max]`, six profile names, ten cost-vector
components, nine telemetry record names (kp-007), hash-field lexicon with
an aliases map (documents v1's observed drift: e.g.
`normalized_cost_policy_canonical_sha256` ≡ `normalized_cost_policy_hash` ≡
`policy_canonical_sha256`). New scripts: `scripts/verify-vocabulary.mjs`
(linter over contracts/, registry/, docs/, packets/) and
`scripts/verify-map.mjs` (MAP+STATE paths/hashes exist).
DoD: linter green over tree; a hostile fixture with a drifted label FAILS;
vocabulary strings byte-diff-verified against their v1 sources;
`QUESTIONS.md` carries all nine questions with statuses.
Forbidden: inventing any term absent from v1 except the three new relation
types and telemetry names already sealed in kp-007.

### S2 — Schema layer (root contracts/)
Inputs (byte-for-byte unless noted), from kp-002 `contracts/` (27 files —
port the dependency closure of ported lib): `atom.schema.json` (ADAPTED:
relations enum extended per S1), `event`, `context-manifest`,
`execution-receipt`, `worker-result`, `contract-registry`,
`repo-scout-output`, `repo-scout-output-ref`, `repo-scout-task`,
`semantic-rubric`, `semantic-rubric-v2`, `semantic-replay-fixture`,
`semantic-replay-protocol`, `think-protocol`, `human-attention-allocation`,
`external-platform-receipt`, `external-task-admission-receipt`(+`-v2`),
`controlled-egress-receipt`, `complete-cost-vector`,
`artifact-transfer-observation`, `artifact-transfer-artifact`,
`benchmark-adapter-observation`, `pi-policy-artifact`,
`policy-joint-registry` (all `.schema.json`) + `sqlite-v1.sql` DDL.
EXCLUDED: `product-comparison-cost-vector.schema.json` (its lib family
stays in v1). From kp-007 `contracts/`: all 9 telemetry record schemas +
envelope (byte-for-byte). NEW: `experiment-record.schema.json` (one E-file:
preregistration block + observation block + disposition enum),
`routes.schema.json`, `state.schema.json`, `archive-ref.schema.json`,
`frozen.schema.json` (D11 ledger), `measurement-lane.schema.json` (A1).
Port `lib/json-schema.mjs` + `lib/canonical.mjs` early (S2 needs them) and
add NEW `scripts/verify-schema-subset.mjs` (D1 subset-guard).
DoD: subset-guard green on every schema; fixture instances validate;
hostile fixtures fail closed; kp-007 schemas hash-identical to v1 (recorded
in PORT-MANIFEST); the collapse of packet-local copies is recorded against
the verified v1 hashes (atom ×6 `fc319adb…`, event ×3 `2ad41166…`).
Forbidden: semantic schema changes beyond the documented atom-relations
extension.

### S3 — Registries and pinned data
Work: `registry/routes.json` (tariffs verbatim from
`config/normalized-provider-cost-v1.json`: luna 1/6, terra 2.5/15, sol 5/30,
cache_read .1/.25/.5, cache_write 1.25/3.125/6.25; categorical-routes rule);
`registry/policy-joint-registry.json` regenerated via ported
`lib/benchmark-readiness-policy.mjs` — semantic content identical to v1
(v1 registry_hash `a6c5a339…` recorded in archive.json; new hash in STATE);
`registry/contract-registry.json` (scout templates v1/v2 verbatim);
`registry/driver-runtime-policy.json` + `runtime-policy.json` (ADAPTED:
tool-wall path moves to `.omp/extensions/runtime-tool-wall.ts`);
`repository-policy.json`; `large-artifact-policy` v2 (CAS/LFS rules).
Also port the remaining live law verbatim: `cost-policy.json`,
`complete-cost-policy-014.json` (human-attention rate law),
`paired-driver-role.md`, `adaptive-driver-role.md`, and the five
`*-environment-lock-v1.json` (paper-lift-tensor, artifact-transfer,
benchmark-readiness, swe-bench-census, swe-bench-calibration).
The 66 frozen `e1-*` protocol configs do NOT port here — they port in S4
strictly by code closure (see S4c).
Ported lib `*_SHA256` pin constants are re-pointed ONCE here (same commit
as their config, test-asserted) and grandfathered; per D11 no new pin
constants are ever written — `registry/frozen.json` is the single freeze
ledger and stays near-empty until the first measurement lane opens.
DoD: STATE.json lists every registry hash; pin-constant tests green.

### S4 — Harness port (the big slice; sub-sliced; test-gated throughout)
Port rule (all sub-slices): module + its `test/*.test.mjs` together;
minimal edits ONLY (import paths, pin constants, tool-wall path); each
ported file logged in PORT-MANIFEST.json {v1_path, v1_sha256, class:
byte|adapted, reason}. No behavior changes.
- **S4a Core execution** (~2.1k LOC lib): canonical, json-schema,
  event-ledger, execution-receipt, execution-runtime, relational-foundation,
  run-projection, replay, evaluator, context-authority, slice-orchestrator,
  contract-registry, delegation-policy, omp-capacity, driver-usage; plus
  `fixtures/kp-000-closure-integrity/` (foundation tests depend on it).
  DoD: their tests green.
- **S4b Governance + cost + knowledge** (~3.5k LOC): bounded-repair,
  audit-policy, paired-driver, direct-comparator, repo-scout-runner/-verifier,
  semantic-rubric, semantic-witnesses, think-pipeline, knowledge-authoring,
  kp-seal (ADAPTED per D6), complete-cost ×6, normalized-provider-cost.
  DoD: tests green.
- **S4c Campaign + benchmark** (~6.5k LOC): delegation-telemetry-candidate,
  delegation-campaign-simulation, delegation-task-substrate,
  benchmark-readiness ×6, swe-bench ×5 + verifier-owned-state +
  swe-workspace-sanitization, artifact-transfer statistics/simulation/
  projection/throughput, lift-tensor-statistics/-simulation,
  admitted-source-bootstrap, external-task-source/-admission(+replay),
  external-platform-receipt(+replay), controlled-egress-receipt(+replay),
  external-attempt-audit(+replay), adaptive-omp-calibration,
  executable-think-pair/-replay, durability-audit, git-object-store,
  repository-policy. Matching scripts (runners/audits/builders/probes) and
  the 5 Python stdlib scripts. Frozen `e1-*` configs port strictly by
  closure — every config a ported module or test hash-pins travels
  byte-for-byte. Expected set: `e1-executable-task-admission-017/-019`,
  `e1-artifact-transfer-*-043/-044/-053`,
  `e1-benchmark-readiness-zero-request-055`, `e1-swe-bench-*-056` through
  `-063` (incl. `057a`), `paper-lift-tensor-analysis-v1`. The native-codex
  (021-030) and product-cohort (031-040) protocol families stay in v1 with
  their code. DoD: tests green; `source:bootstrap` produces
  `runtime/terminal-bench-2` and `source:verify` passes; NEW
  `scripts/verify-port-manifest.mjs` proves closure (no ported file
  imports or hash-pins anything absent).
- **S4d Verify chain v2 + OMP surface**: adapt the 9-stage chain — stages
  1-4 and 7-9 port (retargeted paths); stages 5-6 (v1-evidence replays)
  join only when v2 evidence exists; ADD verify-vocabulary,
  verify-schema-subset, verify-map as new stages; DEMOTE the projection
  rebuild (v1 stage 7) out of the default chain to on-demand
  `npm run projection:verify` per D14. Port `.omp/config.yml`,
  6 agent files, skills mirror (byte-identical rule), delegation-gate.ts;
  RELOCATE runtime-tool-wall.ts into `.omp/extensions/` and update every
  referencing config + hash pin. Port run-omp.ps1/.cmd, check-secrets,
  verify-clean-clone, kp.mjs, author-atom.mjs.
  DoD: **`npm test` green and `npm run verify` (v2 chain) green on a clean
  clone** (`verify-clean-clone.mjs`); CI workflow green if remote exists.

### S5 — Knowledge seed
Work: `packets/kp-000-ouroboros-foundation/` with founding atoms (schema-
valid, logical_key naming): GOAL (the two owner goals), DECISION-restart,
DECISION-dependency-law, DECISION-cutover, INVARIANT-archive-law,
CONSTRAINT-zero-request-default, each with `supersedes`/provenance
relations pointing at v1 via archive.json refs. Port docs:
`docs/design/delegation-function-space.md` (kp-006 version, byte-for-byte),
`docs/design/artifact-transfer.md` + `delegation-economics.md` (kp-002,
byte-for-byte, marked v1-design provenance), `docs/roadmap.md` v2
(distilled E0–E4 + campaign). Port `knowledge/omp-v16.4.6/` verbatim
(docs-only pinned snapshot, 12 files / 0.18 MB — phoenix_omp_specialist's
reference) and `draft papers/` ×3 (claim-audit status preserved verbatim).
`experiments/` opens with README + E-counter in STATE (`next: E1-064`).
DoD: atoms validate against root schema; packet seals verify; the Obsidian
vault generator runs against ouroboros3 (`refresh-vault.ps1 -Repo
B:\ouroboros3`) and renders the founding atoms.

### S6 — Phase-C data port (GATED: v1 kp-008 committed + sealed by Sol)
Preconditions: in v1, Sol completes Phase C — container-rebuild sanitization
proof (currently `docker_runs: 0`), kp-008 checkpoint corrected, committed,
sealed. Then port byte-for-byte with provenance:
`swe-slice.json`, `tb-slice.json`, `static-admission.json` + rebuild proof,
`recipient-route-census.json`, `artifact-recipient-role-v1.md`,
`artifact-recipient-runtime-policy-v1.json` (→ `registry/`).
DoD: `build-delegation-task-substrate.mjs` in v2 reproduces both slice
hashes byte-identically from the ported frames; census re-verifies 2/12
admitted; PORT-MANIFEST rows carry the v1 kp-008 seal hash.
Forbidden: regenerating slices with a new seed; any edit to slice content.

### S7 — Campaign rebind (docs only, zero requests)
Work: `experiments/E1-064.md` skeleton per experiment-record schema —
preregistration section drafted from the approved campaign phases D+E
(donor bank: 20 phoenix_scout luna-medium artifacts, schema-enforced,
derangement; screen: 20 tasks × {null, crossed, matched}, recipient
sol-medium governed + luna-medium plumbing block first; frozen contrast
order; integrity-based continuation; branch tree F1/F2/F3 pre-specified).
`registry/measurement-lanes.json`: lane definitions per A1 (family, spend
cap, stopping boundary, owner signature field) — empty until owner signs.
Owner-gates ledger v2 (§8 below) as `docs/owner-gates.md`.
DoD: schema-valid E1-064 skeleton; zero model requests; owner review.

### S8 — Cutover
Preconditions: S0–S7 DoD green; owner approval. Work: owner creates GitHub
remote + first push (owner action); in v1, Sol adds ARCHIVE.md notice +
final anchor push (owner-gated); PhoenixVault `refresh-vault.ps1` default
`-Repo` flips to `B:\ouroboros3`; Claude updates session memory.
DoD: owner declares ouroboros3 the active volume; v1 write-frozen.

Parallelism: S1→S2→S3 sequential; S4a–d after S2 (S4c needs S3 pins);
S5 after S2; S6 external-gated (any time after S4c); S7 after S5.

Risk containment / abort criteria: v1 remains the fully operational active
volume until S8 — a stalled v2 build costs calendar time only, never
capability. Timeboxes: if S0–S3 together exceed two Sol sessions, or any
S4 sub-slice exceeds two sessions without its tests green, STOP and
escalate to owner + architect with the partial PORT-MANIFEST. Never push
through by relaxing a DoD. No slice begins before the previous slice's
report is reviewed.

## 5. What does NOT port (stays in v1 archive, referenced by hash)

- `native-codex-*` (4 files, 3,183 LOC) and `product-cohort-*` (13 files,
  ~5.5k LOC) families + their runners/tests: pilot-specific; their evidence
  and replays live in v1. Port later ONLY if a native-comparison arm is
  planned in v2 (new decision + lane).
- `paper-product-pilot.mjs` + `phase2-gate.mjs`: bound to v1 evidence trees;
  paper tables for the pilot section are BUILT IN v1 and imported into the
  paper as v1-provenance artifacts. v2's paper pipeline starts at
  `artifact-transfer-*` + `lift-tensor-*` (ported).
- kp-002 checkpoint monolith and its evidence tree — **563.13 MB**, i.e.
  effectively all of v1's weight: 37 zips (≈500 MB, largest 51.75 MB) + 2
  grandfathered JSONLs (≈60 MB, both regenerable via `paper:*` scripts).
- `product-comparison-cost.mjs` + `-replay.mjs` + their schema (pilot cost
  model; its evidence stays in v1).
- `runtime/` (2.83 GB, git-ignored): TB2 checkout, django/task bytes, codex
  caches — never ported; re-materialized in v2 via `source:bootstrap` and
  the SWE materialization scripts. `runs/` (489 MB, ignored) likewise.
- No ledger JSONL or `.sqlite` files are tracked in v1 (all live under
  ignored trees) — nothing to migrate there by construction.
- v1's per-packet schema copies and stale CURRENT/kp-008-checkpoint states.

## 6. Verification (end-to-end, per slice + final)

- Every slice ends: `npm test` green, `npm run verify` (current v2 chain)
  green, PORT-MANIFEST audit (`node scripts/verify-port-manifest.mjs` — NEW,
  hashes every ported file against its recorded v1 sha256; class=byte must
  match exactly), vocabulary linter green, subset-guard green.
- Final: clean-clone verify on a fresh `git clone` (LFS pull included);
  CI green; S6 slice-hash byte-reproduction; the founding-atom vault renders.
- Sol's per-slice report: CLAIMS/EVIDENCE format, preserved failures visible.

## 7. Sauce traps (carried + new)

Verify paths before citing (v1's phantom paths died of this). Copy enum
strings, never paraphrase. Zero-request slices mean zero — a "quick check"
model call is a protocol violation. Prefer committed scripts over ad-hoc
one-liners for anything gating evidence. The pin-constant pattern: config
and its `*_SHA256` constant change in the SAME commit with a test, or
verification is lying. Do not "improve" ported code — byte class means byte.
When kp-008 (v1) and S6 disagree, v1's sealed state wins and the plan stops.
kp-003/kp-004 do not exist in v1 — a numbering gap, not an error; never
renumber. v1's `knowledge-packets/CURRENT` lags the active packet; v2
replaces that mechanism with STATE.json — do not port the pointer.
Build mode (D11) defers the hash CEREMONY, never verification: tests and
the verify chain still gate every slice; a measurement-lane signature is
the only event that turns a file immutable, and after it, frozen means
frozen.

## 8. Owner gates ledger

1. This charter — owner-approved 2026-07-16.
2. S1 constitution v2 ratification (bootstrap clause, owner founding
   authority).
3. GitHub remote creation + first push (owner account action).
4. v1 Phase-C completion acceptance (gates S6).
5. Measurement-lane signatures (first: the E1-064 family with its spend cap
   and stopping boundary — supersedes/retires deferred E1-054 explicitly).
6. E1-064 live freeze (Phase D spend: 20 donors; Phase E: 12+16 plumbing,
   60 main recipients — cost anchors: one luna-high SWE run $0.1445928;
   e1-054 estimated $2.688–$3.021/28 luna executions; sol ≈5× luna rates;
   complete cost `unknown` until measured).
7. v1 ARCHIVE notice + final anchor push.
8. Cutover declaration.

## 9. Roles and cadence

Sol: all writes in ouroboros3 AND the remaining v1 Phase-C work; one slice
at a time; per-slice CLAIMS/EVIDENCE report; stop-on-divergence. Fresh
session per slice recommended — the charter is the shared state, not the
chat history.
Claude: reviews each slice DoD before the next opens; adjudicates
deviations; guards invariants; never writes to either repo.
Owner: gates §8; sets spend caps; owns claims.

## Appendix A — Port keep-list summary

lib (≈60 of 90 files, ~19k LOC): the S4a/S4b/S4c groups enumerated above.
scripts (≈40 of 69): verify chain (7 ported + 3 new + 2 deferred replay
stages), governed runners+audits (slice/scout/think), swe-bench family,
substrate/readiness/telemetry builders, artifact-transfer builders,
lift-tensor sims, admission+egress+platform probes, adaptive-omp runner,
executable-think runner, durability/repack/clean-clone/secrets, omp
launchers, kp/author-atom, the 5 Python scripts.
test: every test file of a ported module (~45 of 66).
.omp: config.yml, 6 agents, skills mirror, both extensions (tool-wall
relocated). .agents/skills/phoenix-think verbatim.
Schema-copy note: RESOLVED — all copies byte-identical (atom ×6
`fc319adb…`, event ×3 `2ad41166…`); clean collapse, both hashes recorded
in PORT-MANIFEST.

## Appendix B — v1 uncommitted WIP (S6 waits on Sol committing these)

`knowledge-packets/kp-008-task-substrate/` (incl.
`evidence/task-substrate-v1/{swe,tb}-slice.json`,
`evidence/swe-sanitization-v1/static-admission.json`,
`recipient-route-census.json`), `config/artifact-recipient-role-v1.md`,
`config/artifact-recipient-runtime-policy-v1.json`,
`lib/swe-workspace-sanitization.mjs`, `lib/delegation-task-substrate.mjs`,
`scripts/run-swe-workspace-sanitization.mjs`,
`test/delegation-task-substrate.test.mjs`,
`test/swe-workspace-sanitization.test.mjs`.
Note: the two lib files and runner ARE already committed; the two test
files are not — Sol commits them with kp-008 closure.
