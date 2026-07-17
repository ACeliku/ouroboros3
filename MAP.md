# Phoenix Canonical Map

This map lists only paths that exist in the current completed or active slice.
Later slices extend it before their paths become canonical. Every
backtick-delimited path in the table is a required repository-relative path.

| Path | Authority | Status |
| --- | --- | --- |
| `.gitattributes` | Git and LFS path policy | current |
| `.gitignore` | Local-state exclusion policy | current |
| `.github/workflows/ci.yml` | Hosted verification entry point | current |
| `AGENTS.md` | Agent operating rules | current |
| `archive.json` | v1 archive binding | current |
| `config/e1-scout-task-002.json` | Byte-bound repository scout task | current |
| `constitution.md` | Owner-ratified binding law | current |
| `contracts/action-set-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/admission-trace.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/archive-ref.schema.json` | Ouroboros3 archive-binding contract | current |
| `contracts/artifact-transfer-artifact.schema.json` | Byte-bound root artifact-transfer contract | current |
| `contracts/artifact-transfer-observation.schema.json` | Byte-bound root artifact-transfer contract | current |
| `contracts/atom.schema.json` | Adapted root atom contract | current |
| `contracts/benchmark-adapter-observation.schema.json` | Byte-bound root benchmark contract | current |
| `contracts/candidate-telemetry-envelope.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/complete-cost-vector.schema.json` | Byte-bound root complete-cost contract | current |
| `contracts/context-manifest.schema.json` | Byte-bound root context contract | current |
| `contracts/context-selection-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/contract-registry.schema.json` | Byte-bound root registry contract | current |
| `contracts/contract-selection-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/controlled-egress-receipt.schema.json` | Byte-bound root egress contract | current |
| `contracts/decomposition-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/disposition-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/event.schema.json` | Byte-bound root event contract | current |
| `contracts/execution-receipt.schema.json` | Byte-bound root execution contract | current |
| `contracts/experiment-record.schema.json` | Ouroboros3 experiment-record contract | current |
| `contracts/external-platform-receipt.schema.json` | Byte-bound root platform contract | current |
| `contracts/external-task-admission-receipt-v2.schema.json` | Byte-bound root admission contract | current |
| `contracts/external-task-admission-receipt.schema.json` | Byte-bound root admission contract | current |
| `contracts/frozen.schema.json` | Ouroboros3 freeze-ledger contract | current |
| `contracts/human-attention-allocation.schema.json` | Byte-bound root human-cost contract | current |
| `contracts/integration-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/measurement-lane.schema.json` | Ouroboros3 measurement-lane contract | current |
| `contracts/pi-policy-artifact.schema.json` | Byte-bound root policy contract | current |
| `contracts/policy-joint-registry.schema.json` | Byte-bound root joint-registry contract | current |
| `contracts/repo-scout-output-ref.schema.json` | Byte-bound root scout contract | current |
| `contracts/repo-scout-output.schema.json` | Byte-bound root scout contract | current |
| `contracts/repo-scout-task.schema.json` | Byte-bound root scout contract | current |
| `contracts/routes.schema.json` | Ouroboros3 route-registry contract | current |
| `contracts/routing-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/semantic-replay-fixture.schema.json` | Byte-bound root semantic-replay contract | current |
| `contracts/semantic-replay-protocol.schema.json` | Byte-bound root semantic-replay contract | current |
| `contracts/semantic-rubric-v2.schema.json` | Byte-bound root semantic-rubric contract | current |
| `contracts/semantic-rubric.schema.json` | Byte-bound root semantic-rubric contract | current |
| `contracts/sqlite-v1.sql` | Byte-bound disposable projection DDL | current |
| `contracts/state.schema.json` | Ouroboros3 current-state contract | current |
| `contracts/task-feature-record.schema.json` | Byte-bound root telemetry contract | current |
| `contracts/think-protocol.schema.json` | Byte-bound root THINK contract | current |
| `contracts/worker-result.schema.json` | Byte-bound root worker-result contract | current |
| `docs/design/artifact-transfer.md` | Byte-bound v1 artifact-transfer design with archive provenance | current |
| `docs/design/delegation-economics.md` | Byte-bound v1 delegation-economics design with archive provenance | current |
| `docs/design/delegation-function-space.md` | Byte-bound delegation-function design and question source | current |
| `docs/owner-gates.md` | S7 owner-visible authority ledger with unsigned downstream gates | current |
| `docs/roadmap.md` | Adapted Ouroboros3 S5-S8 and E0-E4 roadmap | current |
| `draft papers/lift_tensor_methods.md` | Byte-bound draft with claim status preserved | current |
| `draft papers/paper_claim_audit.md` | Byte-bound paper claim-audit record | current |
| `draft papers/transfer_signatures_v0_2.md` | Byte-bound draft with claim status preserved | current |
| `experiments/E1-064.md` | S7 schema-valid unsigned zero-request campaign skeleton | current |
| `experiments/README.md` | Append-only experiment ledger boundary and E1-064 draft status | current |
| `packets/kp-008-e1-064-campaign-rebind/artifacts.json` | S7 canonical-document binding artifact registry | current |
| `packets/kp-008-e1-064-campaign-rebind/atoms/CONSTRAINT-008-001.json` | S7 zero-request-until-signature constraint | current |
| `packets/kp-008-e1-064-campaign-rebind/atoms/DECISION-008-001.json` | S7 unsigned-lane-registry decision | current |
| `packets/kp-008-e1-064-campaign-rebind/atoms/GOAL-008-001.json` | S7 campaign-rebind goal | current |
| `packets/kp-008-e1-064-campaign-rebind/atoms/INVARIANT-008-001.json` | S7 task-blocked three-arm invariant | current |
| `packets/kp-008-e1-064-campaign-rebind/atoms/OBSERVATION-008-001.json` | S7 zero-request skeleton observation | current |
| `packets/kp-008-e1-064-campaign-rebind/atoms/VERIFIER_FINDING-008-001.json` | S7 frozen-target verifier finding | current |
| `packets/kp-008-e1-064-campaign-rebind/checkpoint.md` | S7 frozen reasoning and CLAIMS/EVIDENCE checkpoint | current |
| `packets/kp-008-e1-064-campaign-rebind/evidence/document-bindings/experiment-record.json` | S7 canonical experiment-record byte binding | current |
| `packets/kp-008-e1-064-campaign-rebind/evidence/document-bindings/measurement-lanes.json` | S7 empty lane-registry byte binding | current |
| `packets/kp-008-e1-064-campaign-rebind/evidence/document-bindings/owner-gates.json` | S7 owner-gates-ledger byte binding | current |
| `packets/kp-008-e1-064-campaign-rebind/manifest.json` | S7 target-freeze atom manifest | current |
| `packets/kp-008-e1-064-campaign-rebind/packet.json` | S7 unsigned campaign-rebind packet metadata | current |
| `packets/kp-008-e1-064-campaign-rebind/SEAL.json` | S7 repository-owned packet closure seal | current |
| `packets/kp-008-e1-064-campaign-rebind/source-closure.json` | S7 campaign source and prior-art closure | current |
| `packets/kp-008-e1-064-campaign-rebind/SUMMARY.md` | S7 closed-milestone CLAIMS/EVIDENCE summary | current |
| `scripts/verify-s7-target.mjs` | Frozen S7 source and target verifier | current |
| `test/s7-target.test.mjs` | Frozen S7 hostile target-verifier tests | current |
| `fixtures/kp-000-closure-integrity/expected.json` | Byte-bound closure-integrity expected outcome | current |
| `fixtures/kp-000-closure-integrity/manifest.json` | Byte-bound closure-integrity fixture manifest | current |
| `fixtures/kp-000-closure-integrity/source/claims.json` | Byte-bound closure-integrity claim source | current |
| `fixtures/kp-000-closure-integrity/source/code/kp-closure-excerpt.txt` | Byte-bound closure-integrity code excerpt | current |
| `fixtures/kp-000-closure-integrity/source/evidence/full-test-suite.json` | Byte-bound closure-integrity test evidence | current |
| `fixtures/kp-000-closure-integrity/source/state.jsonl` | Byte-bound closure-integrity state source | current |
| `fixtures/kp-000-closure-integrity/source/tests/metadata-rewrite-excerpt.txt` | Byte-bound closure-integrity test excerpt | current |
| `fixtures/kp-000-closure-integrity/task-contract.json` | Byte-bound closure-integrity task contract | current |
| `fixtures/s4b-complete-cost/phase2-human-rate-sources.json` | Relocated byte-bound human-rate source record | current |
| `i-think-the-repository-typed-harbor.md` | Owner-approved build charter | current |
| `LICENSE` | Project license | current |
| `lib/audit-policy.mjs` | Byte-bound branch and early-stop audit policy | current |
| `lib/canonical.mjs` | Byte-bound canonical JSON and hash helper | current |
| `lib/benchmark-readiness-policy.mjs` | Byte-bound staged policy-joint generator | current |
| `lib/bounded-repair.mjs` | Adapted bounded one-round repair controller | current |
| `lib/complete-cost-input.mjs` | Adapted human-attention input binding | current |
| `lib/complete-cost-replay.mjs` | Byte-bound independent complete-cost replay | current |
| `lib/complete-cost-run-audit.mjs` | Byte-bound run-audit complete-cost adapter | current |
| `lib/complete-cost-vector.mjs` | Byte-bound complete-cost vector builder | current |
| `lib/complete-cost.mjs` | Adapted complete-cost policy and vector verifier | current |
| `lib/context-authority.mjs` | Byte-bound fixture and execution-sandbox authority | current |
| `lib/contract-registry.mjs` | Adapted root contract-registry loader | current |
| `lib/delegation-policy.mjs` | Byte-bound admitted-worker policy | current |
| `lib/direct-comparator.mjs` | Byte-bound independent direct comparator | current |
| `lib/driver-usage.mjs` | Byte-bound Driver usage receipt binding | current |
| `lib/evaluator.mjs` | Byte-bound structured result evaluator | current |
| `lib/event-ledger.mjs` | Adapted append-only hash-chain ledger | current |
| `lib/execution-receipt.mjs` | Adapted execution receipt verifier | current |
| `lib/execution-runtime.mjs` | Byte-bound receipt-producing RPC runtime | current |
| `lib/json-schema.mjs` | Adapted exact-subset schema validator | current |
| `lib/knowledge-authoring.mjs` | Adapted root-schema knowledge authoring | current |
| `lib/kp-seal.mjs` | D6 root-schema-bound packet sealing | current |
| `lib/normalized-provider-cost.mjs` | Adapted canonical route-cost projection | current |
| `lib/omp-capacity.mjs` | Byte-bound OMP capacity parser | current |
| `lib/paired-driver.mjs` | Adapted paired Driver review | current |
| `lib/relational-foundation.mjs` | Adapted disposable relational projection | current |
| `lib/repo-scout-runner.mjs` | Adapted repository scout controller | current |
| `lib/repo-scout-verifier.mjs` | Adapted repository excerpt verifier | current |
| `lib/replay.mjs` | Byte-bound replay cut and branch comparator | current |
| `lib/run-projection.mjs` | Byte-bound preserved-run projection | current |
| `lib/semantic-rubric.mjs` | Adapted semantic rubric evaluator | current |
| `lib/semantic-witnesses.mjs` | Private extracted legacy semantic witnesses | current |
| `lib/slice-orchestrator.mjs` | Adapted context and slice orchestration | current |
| `lib/think-pipeline.mjs` | Adapted four-stage THINK pipeline | current |
| `MAP.md` | Canonical location map | current |
| `package-lock.json` | Reproducible zero-dependency package lock | current |
| `package.json` | Node engine and staged command surface | current |
| `packets/kp-000-ouroboros-foundation/checkpoint.md` | Foundation reasoning, S5 freeze, and closure record | current |
| `packets/kp-000-ouroboros-foundation/artifacts.json` | Empty founding artifact registry | current |
| `packets/kp-000-ouroboros-foundation/atoms/CONSTRAINT-000-001.json` | Zero-request founding constraint | current |
| `packets/kp-000-ouroboros-foundation/atoms/DECISION-000-001.json` | Clean-restart founding decision | current |
| `packets/kp-000-ouroboros-foundation/atoms/DECISION-000-002.json` | Zero-dependency founding decision | current |
| `packets/kp-000-ouroboros-foundation/atoms/DECISION-000-003.json` | Owner-gated cutover founding decision | current |
| `packets/kp-000-ouroboros-foundation/atoms/GOAL-000-001.json` | Two-owner-goal founding atom | current |
| `packets/kp-000-ouroboros-foundation/atoms/INVARIANT-000-001.json` | Read-only archive founding invariant | current |
| `packets/kp-000-ouroboros-foundation/manifest.json` | Six-atom founding packet manifest | current |
| `packets/kp-000-ouroboros-foundation/packet.json` | Foundation packet and one-time S5 migration metadata | current |
| `packets/kp-000-ouroboros-foundation/s5-source-closure.json` | Frozen S5 source, corpus, projection, and request boundary | current |
| `packets/kp-000-ouroboros-foundation/SEAL.json` | Verified S5 foundation packet closure seal | current |
| `packets/kp-000-ouroboros-foundation/SUMMARY.md` | Closed S0-S1 and S5 foundation outcome | current |
| `packets/kp-001-schema-layer/checkpoint.md` | Closed S2 reasoning and verifier record | current |
| `packets/kp-001-schema-layer/packet.json` | Closed S2 packet metadata | current |
| `packets/kp-001-schema-layer/SUMMARY.md` | Closed S2 schema-layer outcome | current |
| `packets/kp-001-schema-layer/source-closure.json` | Frozen S2 source closure and disconfirmation | current |
| `packets/kp-002-registries-and-pinned-data/checkpoint.md` | Closed S3 reasoning and frozen verifier contract | current |
| `packets/kp-002-registries-and-pinned-data/packet.json` | Closed S3 packet metadata | current |
| `packets/kp-002-registries-and-pinned-data/SUMMARY.md` | Closed S3 registry outcome | current |
| `packets/kp-002-registries-and-pinned-data/source-closure.json` | Frozen S3 source closure and generator boundary | current |
| `packets/kp-003-core-execution-harness/checkpoint.md` | Closed S4a reasoning and verifier record | current |
| `packets/kp-003-core-execution-harness/packet.json` | Closed S4a packet metadata | current |
| `packets/kp-003-core-execution-harness/SUMMARY.md` | Closed S4a core harness outcome | current |
| `packets/kp-003-core-execution-harness/source-closure.json` | Frozen S4a source, dependency, adaptation, and test boundary | current |
| `packets/kp-004-governance-cost-knowledge/checkpoint.md` | Closed S4b reasoning and verifier record | current |
| `packets/kp-004-governance-cost-knowledge/packet.json` | Closed S4b packet metadata | current |
| `packets/kp-004-governance-cost-knowledge/SUMMARY.md` | Closed S4b governance, cost, and knowledge outcome | current |
| `packets/kp-004-governance-cost-knowledge/source-closure.json` | Frozen S4b source, exclusion, adaptation, and test boundary | current |
| `packets/kp-005-campaign-benchmark/checkpoint.md` | Closed S4c reasoning, prior-art, failure, and verifier record | current |
| `packets/kp-005-campaign-benchmark/packet.json` | Closed S4c packet metadata | current |
| `packets/kp-005-campaign-benchmark/SUMMARY.md` | Closed S4c campaign and benchmark outcome | current |
| `packets/kp-005-campaign-benchmark/source-closure.json` | Frozen S4c source, exclusion, adaptation, config, and test boundary | current |
| `packets/kp-006-verify-chain-omp/checkpoint.md` | Closed S4d reasoning, failure, dependency, and verifier record | current |
| `packets/kp-006-verify-chain-omp/packet.json` | Closed S4d packet metadata | current |
| `packets/kp-006-verify-chain-omp/SUMMARY.md` | Closed S4d and whole-S4 outcome | current |
| `packets/kp-006-verify-chain-omp/source-closure.json` | Frozen S4d verify-chain, OMP, deferral, and adaptation boundary | current |
| `packets/kp-007-phase-c-sanitizer-repair/checkpoint.md` | Closed S6 reasoning, prior-art, failure, repair, and verifier record | current |
| `packets/kp-007-phase-c-sanitizer-repair/artifacts.json` | Four-artifact S6 source and qualified-run registry | current |
| `packets/kp-007-phase-c-sanitizer-repair/atoms/CONSTRAINT-007-001.json` | S6 isolated zero-model execution constraint | current |
| `packets/kp-007-phase-c-sanitizer-repair/atoms/DECISION-007-001.json` | S6 prospective-only repair decision | current |
| `packets/kp-007-phase-c-sanitizer-repair/atoms/GOAL-007-001.json` | S6 fresh sanitizer repair goal | current |
| `packets/kp-007-phase-c-sanitizer-repair/atoms/INVARIANT-007-001.json` | S6 substrate and archive immutability invariant | current |
| `packets/kp-007-phase-c-sanitizer-repair/atoms/OBSERVATION-007-001.json` | S6 fresh sanitizer execution observation | current |
| `packets/kp-007-phase-c-sanitizer-repair/atoms/VERIFIER_FINDING-007-001.json` | S6 frozen target-verifier finding | current |
| `packets/kp-007-phase-c-sanitizer-repair/manifest.json` | S6 atom manifest | current |
| `packets/kp-007-phase-c-sanitizer-repair/packet.json` | Complete S6 prospective sanitizer repair metadata | current |
| `packets/kp-007-phase-c-sanitizer-repair/SEAL.json` | S6 packet closure seal | current |
| `packets/kp-007-phase-c-sanitizer-repair/source-closure.json` | Frozen S6 sealed-blocked archive, substrate, execution, and request boundary | current |
| `packets/kp-007-phase-c-sanitizer-repair/SUMMARY.md` | Complete S6 prospective sanitizer repair outcome | current |
| `PORT-MANIFEST.json` | Per-file v1 provenance | current |
| `knowledge/omp-v16.4.6/README.md` | Byte-bound pinned OMP snapshot description | current |
| `knowledge/omp-v16.4.6/manifest.json` | Byte-bound pinned OMP snapshot manifest | current |
| `knowledge/omp-v16.4.6/docs/auth-broker-gateway.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/config-usage.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/context-files.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/extension-loading.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/extensions.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/models.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/rpc.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/settings.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/system-prompt-customization.md` | Byte-bound pinned OMP reference | current |
| `knowledge/omp-v16.4.6/docs/task-agent-discovery.md` | Byte-bound pinned OMP reference | current |
| `QUESTIONS.md` | Q0-Q8 research-question registry | current |
| `registry/adaptive-driver-role.md` | Byte-bound adaptive Driver role law | current |
| `registry/artifact-transfer-environment-lock-v1.json` | Byte-bound artifact-transfer environment lock | current |
| `registry/benchmark-readiness-environment-lock-v1.json` | Byte-bound benchmark-readiness environment lock | current |
| `registry/complete-cost-policy-014.json` | Byte-bound complete-cost and human-attention law | current |
| `registry/contract-registry.json` | Byte-bound scout contract registry | current |
| `registry/cost-policy.json` | Byte-bound provider-cost evidence law | current |
| `registry/driver-runtime-policy.json` | Adapted Driver runtime policy | current |
| `registry/frozen.json` | Prospective protocol and law freeze ledger | current |
| `registry/large-artifact-policy.json` | Prospective SHA-256 CAS and Git LFS law | current |
| `registry/measurement-lanes.json` | S7 exact empty unsigned measurement-lane registry | current |
| `registry/paired-driver-role.md` | Byte-bound paired Driver role law | current |
| `registry/paper-lift-tensor-environment-lock-v1.json` | Byte-bound lift-tensor environment lock | current |
| `registry/policy-joint-registry.json` | Generator-bound D1-D9 policy-joint registry | current |
| `registry/repository-policy.json` | Byte-bound repository surface policy | current |
| `registry/routes.json` | Categorical route and tariff registry | current |
| `registry/runtime-policy.json` | Adapted bounded-worker runtime policy | current |
| `registry/swe-bench-calibration-environment-lock-v1.json` | Byte-bound SWE-bench calibration lock | current |
| `registry/swe-bench-census-environment-lock-v1.json` | Byte-bound SWE-bench census lock | current |
| `README.md` | Human entry point | current |
| `scripts/verify-map.mjs` | MAP, STATE, and provenance verifier | current |
| `scripts/verify-s2-freeze.mjs` | S2 source-closure and disconfirmation verifier | current |
| `scripts/verify-s2-target.mjs` | S2 materialization, witness, provenance, and SQLite verifier | current |
| `scripts/verify-s3-freeze.mjs` | S3 source-closure, protocol-deferral, and regeneration verifier | current |
| `scripts/verify-s3-target.mjs` | S3 registry materialization and hostile-drift verifier | current |
| `scripts/verify-s4a-freeze.mjs` | S4a source-closure, dependency, adaptation, and request-boundary verifier | current |
| `scripts/verify-s4a-target.mjs` | S4a target provenance, adaptation, import, and transport verifier | current |
| `scripts/verify-s4b-freeze.mjs` | S4b source-closure, exclusion, adaptation, and request-boundary verifier | current |
| `scripts/verify-s4c-freeze.mjs` | S4c source-closure, config, exclusion, adaptation, and request-boundary verifier | current |
| `scripts/verify-s4d-freeze.mjs` | S4d source-closure, verify-chain, OMP, deferral, and request-boundary verifier | current |
| `scripts/verify-s5-freeze.mjs` | S5 source, packet migration, corpus, projection, and gate verifier | current |
| `scripts/verify-s5-target.mjs` | S5 target, atom corpus, packet seal, vault evidence, and gate verifier | current |
| `scripts/verify-s6-freeze.mjs` | S6 archive seal, blocked disposition, immutable substrate, lifecycle, and request-boundary verifier | current |
| `scripts/verify-s6-target.mjs` | S6 ports, verify-only replay, v2 sanitizer evidence, atom, and gate verifier | current |
| `scripts/verify-s4b-target.mjs` | S4b target provenance, D6, cost, semantic, and deferral verifier | current |
| `scripts/verify-schema-subset.mjs` | Fail-closed root schema subset guard | current |
| `scripts/verify-vocabulary.mjs` | Governed vocabulary and source-binding verifier | current |
| `SECURITY.md` | Security policy | current |
| `STATE.json` | Current-state index | current |
| `test/fixtures/schema-subset-hostile.json` | Frozen hostile schema assertion cases | current |
| `test/fixtures/vocabulary-drift.json` | Required hostile vocabulary fixture | current |
| `test/s2-freeze.test.mjs` | S2 closure-freeze tests | current |
| `test/s3-freeze.test.mjs` | S3 source-freeze and hostile-boundary tests | current |
| `test/s3-target.test.mjs` | S3 target and hostile-adaptation tests | current |
| `test/s4a-freeze.test.mjs` | S4a closure-freeze and hostile-boundary tests | current |
| `test/s4b-freeze.test.mjs` | S4b source-freeze and hostile-boundary tests | current |
| `test/s4c-freeze.test.mjs` | S4c source-freeze and hostile-boundary tests | current |
| `test/s4d-freeze.test.mjs` | S4d source-freeze and hostile-boundary tests | current |
| `test/s5-freeze.test.mjs` | S5 source-freeze and hostile-boundary tests | current |
| `test/s5-target.test.mjs` | S5 target and hostile-drift tests | current |
| `test/s6-freeze.test.mjs` | S6 sealed-blocked source-freeze and hostile-boundary tests | current |
| `test/s6-target.test.mjs` | S6 absent-target lifecycle and hostile candidate tests | current |
| `test/audit-policy.test.mjs` | Byte-bound branch-audit tests | current |
| `test/bounded-repair.test.mjs` | Byte-bound bounded-repair tests | current |
| `test/complete-cost-vector.test.mjs` | Adapted complete-cost vector tests | current |
| `test/context-authority.test.mjs` | Byte-bound context-authority tests | current |
| `test/corpus-projection.test.mjs` | Adapted whole-corpus rebuild and invalidation tests | current |
| `test/contract-registry.test.mjs` | Byte-bound contract-registry test | current |
| `test/delegation-policy.test.mjs` | Byte-bound delegation-policy tests | current |
| `test/direct-comparator.test.mjs` | Byte-bound direct-comparator tests | current |
| `test/driver-usage.test.mjs` | Byte-bound Driver usage tests | current |
| `test/evaluator.test.mjs` | Adapted evaluator tests | current |
| `test/event-ledger.test.mjs` | Byte-bound event-ledger tests | current |
| `test/execution-receipt.test.mjs` | Byte-bound execution-receipt tests | current |
| `test/execution-runtime.test.mjs` | Byte-bound local fake-RPC runtime tests | current |
| `test/fixtures/fake-omp-rpc.mjs` | Byte-bound local RPC lifecycle fixture | current |
| `test/kp-seal.test.mjs` | Adapted D6 packet-seal test | current |
| `test/knowledge-authoring.test.mjs` | Adapted current-corpus authoring tests | current |
| `test/omp-capacity.test.mjs` | Byte-bound OMP capacity tests | current |
| `test/paired-driver.test.mjs` | Byte-bound paired Driver test | current |
| `test/replay.test.mjs` | Byte-bound replay tests | current |
| `test/repo-scout-runner.test.mjs` | Byte-bound repository scout controller tests | current |
| `test/repo-scout-verifier.test.mjs` | Byte-bound repository excerpt verifier test | current |
| `test/run-projection.test.mjs` | Adapted preserved-run projection tests | current |
| `test/s4a-run-projection.test.mjs` | Target-owned closure-fixture and run-projection tests | current |
| `test/s4a-target.test.mjs` | S4a target and hostile-drift tests | current |
| `test/s4b-knowledge-authoring.test.mjs` | Target-owned D6 knowledge-authoring tests | current |
| `test/s4b-normalized-provider-cost.test.mjs` | Target-owned canonical route-cost tests | current |
| `test/s4b-semantic-rubric.test.mjs` | Target-owned semantic rubric and witness tests | current |
| `test/s4b-target.test.mjs` | S4b target and hostile-drift tests | current |
| `test/s4b-think-pipeline.test.mjs` | Target-owned synthetic THINK pipeline tests | current |
| `test/slice-orchestrator.test.mjs` | Byte-bound slice-orchestrator tests | current |
| `test/schema-layer.test.mjs` | Direct schema, hostile, witness, and target tests | current |
| `test/verify-law.test.mjs` | S1 law and verifier tests | current |
| `config/e1-artifact-package-manifest-replay-successor-047.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-artifact-transfer-documentation-successor-043.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-artifact-transfer-throughput-bridge-053.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-artifact-transfer-zero-request-launch-package-044.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-benchmark-readiness-zero-request-055.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-controlled-egress-audit-018.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-durability-known-fixture-allowlist-046.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-durability-replay-successor-051.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-executable-task-admission-017.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-executable-task-admission-019.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-external-runtime-probe-016.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-forward-only-durability-fixture-successor-046.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-forward-only-durability-hardening-045.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-git-object-repack-048.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-logical-object-reconstruction-successor-052.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-calibration-probe-057.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-calibration-probe-057a.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-calibration-repair-058.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-calibration-repair-059.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-calibration-repair-060.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-model-adjudication-063.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-model-calibration-061.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-model-calibration-062.json` | S4c admitted campaign or benchmark protocol | current |
| `config/e1-swe-bench-source-data-census-056.json` | S4c admitted campaign or benchmark protocol | current |
| `config/paper-lift-tensor-analysis-v1.json` | S4c admitted campaign or benchmark protocol | current |
| `fixtures/artifact-transfer-synthetic-v1.json` | S4c admitted synthetic or historical fixture | current |
| `fixtures/benchmark-readiness-v1/benchmark-adapter-fixtures.json` | S4c admitted synthetic or historical fixture | current |
| `fixtures/benchmark-readiness-v1/qol-measurement.json` | S4c admitted synthetic or historical fixture | current |
| `fixtures/s4c-durability/large-artifact-policy-v1.json` | S4c admitted synthetic or historical fixture | current |
| `lib/admitted-source-bootstrap.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/artifact-transfer-projection.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/artifact-transfer-simulation.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/artifact-transfer-statistics.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/artifact-transfer-throughput.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/benchmark-readiness-adapter.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/benchmark-readiness-advisory.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/benchmark-readiness-omp.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/benchmark-readiness-qol.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/benchmark-readiness.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/controlled-egress-receipt.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/controlled-egress-replay.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/delegation-campaign-simulation.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/delegation-task-substrate.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/delegation-telemetry-candidate.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/durability-audit.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/executable-think-pair.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/executable-think-replay.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-attempt-audit-replay.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-attempt-audit.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-platform-receipt.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-platform-replay.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-task-admission-replay.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-task-admission.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/external-task-source.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/git-object-store.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/lift-tensor-simulation.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/lift-tensor-statistics.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/repository-policy.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/structured-worker-output.mjs` | S4c bounded structured-worker output extraction | current |
| `lib/swe-bench-calibration-replay.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/swe-bench-calibration.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/swe-bench-census.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/swe-bench-model-adjudication.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/swe-bench-model-calibration.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/swe-workspace-sanitization.mjs` | S4c admitted campaign and benchmark runtime | current |
| `lib/verifier-owned-state.mjs` | S4c admitted campaign and benchmark runtime | current |
| `scripts/adjudicate-swe-bench-model-calibration.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/audit-controlled-egress-probe.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/audit-executable-think-task.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/audit-external-platform-probe.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/audit-external-task-admission.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/bootstrap-admitted-source.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/build-artifact-transfer-launch-package.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/build-artifact-transfer-throughput-bridge.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/build-benchmark-readiness.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/build-delegation-instrumentation-candidate.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/build-delegation-task-substrate.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/build-durability-audit.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/census-swe-bench-source-data.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/controlled-egress-probe-client.py` | S4c admitted campaign and benchmark command | current |
| `scripts/controlled-egress-proxy.py` | S4c admitted campaign and benchmark command | current |
| `scripts/extract-swe-bench-calibration.py` | S4c admitted campaign and benchmark command | current |
| `scripts/materialize-swe-task.py` | S4c admitted campaign and benchmark command | current |
| `scripts/probe-controlled-egress.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/probe-external-platform.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/read-swe-bench-parquet.py` | S4c admitted campaign and benchmark command | current |
| `scripts/repack-git-object-store.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/replay-swe-bench-calibration.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-artifact-transfer-block.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-executable-think-task.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-external-task-admission.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-lift-tensor-simulations.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-swe-bench-calibration.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-swe-bench-model-calibration.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/run-swe-workspace-sanitization.mjs` | S4c admitted campaign and benchmark command | current |
| `scripts/verify-port-manifest.mjs` | Repository-wide source and target port-manifest verifier | current |
| `scripts/verify-s4c-target.mjs` | S4c target provenance, adaptation, exclusion, and request-boundary verifier | current |
| `test/admitted-source-bootstrap.test.mjs` | S4c admitted donor tests | current |
| `test/artifact-transfer-simulation.test.mjs` | S4c admitted donor tests | current |
| `test/artifact-transfer-statistics.test.mjs` | S4c admitted donor tests | current |
| `test/artifact-transfer-throughput.test.mjs` | S4c admitted donor tests | current |
| `test/benchmark-readiness-adapter.test.mjs` | S4c admitted donor tests | current |
| `test/benchmark-readiness-advisory.test.mjs` | S4c admitted donor tests | current |
| `test/benchmark-readiness-build.test.mjs` | S4c admitted donor tests | current |
| `test/benchmark-readiness-omp.test.mjs` | S4c admitted donor tests | current |
| `test/benchmark-readiness-policy.test.mjs` | S4c admitted donor tests | current |
| `test/benchmark-readiness-qol.test.mjs` | S4c admitted donor tests | current |
| `test/controlled-egress.test.mjs` | S4c admitted donor tests | current |
| `test/delegation-campaign-simulation.test.mjs` | S4c admitted donor tests | current |
| `test/delegation-telemetry-candidate.test.mjs` | S4c admitted donor tests | current |
| `test/durability-audit.test.mjs` | S4c admitted donor tests | current |
| `test/external-attempt-audit.test.mjs` | S4c admitted donor tests | current |
| `test/external-platform-receipt.test.mjs` | S4c admitted donor tests | current |
| `test/external-task-admission.test.mjs` | S4c admitted donor tests | current |
| `test/git-object-store.test.mjs` | S4c admitted donor tests | current |
| `test/lift-tensor-simulation.test.mjs` | S4c admitted donor tests | current |
| `test/lift-tensor-statistics.test.mjs` | S4c admitted donor tests | current |
| `test/repository-policy.test.mjs` | S4c admitted donor tests | current |
| `test/s4c-artifact-transfer.test.mjs` | S4c target-owned synthetic boundary tests | current |
| `test/s4c-boundaries.test.mjs` | S4c target-owned synthetic boundary tests | current |
| `test/s4c-delegation-substrate.test.mjs` | S4c target-owned synthetic boundary tests | current |
| `test/s4c-executable-think.test.mjs` | S4c target-owned synthetic boundary tests | current |
| `test/s4c-swe-calibration.test.mjs` | S4c target-owned synthetic boundary tests | current |
| `test/s4c-target.test.mjs` | S4c target and hostile-drift tests | current |
| `test/swe-bench-calibration-replay.test.mjs` | S4c admitted donor tests | current |
| `test/swe-bench-calibration-runner.test.mjs` | S4c admitted donor tests | current |
| `test/swe-bench-census-core.test.mjs` | S4c admitted donor tests | current |
| `test/swe-bench-census-runner.test.mjs` | S4c admitted donor tests | current |
| `test/swe-bench-model-adjudication.test.mjs` | S4c admitted donor tests | current |
| `test/swe-bench-model-calibration.test.mjs` | S4c admitted donor tests | current |
| `test/swe-workspace-sanitization.test.mjs` | S4c admitted donor tests | current |
| `vocabulary.json` | Governed enum and hash-field source | current |
| `.agents/skills/phoenix-think/SKILL.md` | Canonical adapted phoenix-think skill | current |
| `.agents/skills/phoenix-think/agents/openai.yaml` | Byte-bound phoenix-think helper metadata | current |
| `.agents/skills/phoenix-think/references/pipeline.md` | Byte-bound phoenix-think pipeline reference | current |
| `.omp/agents/phoenix_falsifier.md` | Byte-bound admitted OMP falsifier profile | current |
| `.omp/agents/phoenix_implementer.md` | Byte-bound admitted OMP implementer profile | current |
| `.omp/agents/phoenix_omp_specialist.md` | Byte-bound admitted OMP specialist profile | current |
| `.omp/agents/phoenix_record_auditor.md` | Byte-bound admitted OMP record-auditor profile | current |
| `.omp/agents/phoenix_scout.md` | Byte-bound admitted OMP scout profile | current |
| `.omp/agents/phoenix_test_adversary.md` | Byte-bound admitted OMP test-adversary profile | current |
| `.omp/config.yml` | Byte-bound governed OMP runtime configuration | current |
| `.omp/extensions/delegation-gate.ts` | Byte-bound project delegation gate | current |
| `.omp/extensions/runtime-tool-wall.ts` | Byte-bound governed RPC host-tool wall | current |
| `.omp/skills/phoenix-think/SKILL.md` | Byte-identical OMP mirror of the canonical skill | current |
| `.omp/skills/phoenix-think/agents/openai.yaml` | Byte-identical OMP helper mirror | current |
| `.omp/skills/phoenix-think/references/pipeline.md` | Byte-identical OMP pipeline-reference mirror | current |
| `scripts/audit-governed-run.mjs` | Adapted governed slice-run auditor | current |
| `scripts/audit-governed-scout-run.mjs` | Adapted governed scout-run auditor | current |
| `scripts/audit-governed-think.mjs` | Adapted governed THINK-run auditor | current |
| `scripts/author-atom.mjs` | Pre-S5 fail-closed atom-authoring utility | current |
| `scripts/check-secrets.mjs` | Byte-bound repository secret-name scanner | current |
| `scripts/kp.mjs` | STATE-indexed packet lifecycle utility | current |
| `scripts/run-governed-scout.mjs` | Explicit-input, lane-gated scout runner | current |
| `scripts/run-governed-slice.mjs` | Explicit-preregistration, lane-gated slice runner | current |
| `scripts/run-governed-think.mjs` | Explicit-protocol, lane-gated THINK runner | current |
| `scripts/run-omp.cmd` | Byte-bound Windows OMP launcher shim | current |
| `scripts/run-omp.ps1` | Byte-bound exact-version OMP launcher | current |
| `scripts/verify-clean-clone.mjs` | No-local/no-hardlink clean reconstruction verifier | current |
| `scripts/verify-data-pipeline.mjs` | On-demand disposable projection verifier | current |
| `scripts/verify-delegation-contracts.mjs` | Current synthetic delegation-contract verifier | current |
| `scripts/verify-foundation.mjs` | Root packet, registry, contract, and DDL verifier | current |
| `scripts/verify-living-corpus.mjs` | Build-packet and optional atom-corpus verifier | current |
| `scripts/verify-omp-orchestration.mjs` | Static governed OMP surface verifier | current |
| `scripts/verify-repository.mjs` | Prospective repository and CI-law verifier | current |
| `scripts/verify-slice-contract.mjs` | Byte-bound synthetic slice-contract verifier | current |
| `scripts/verify-s4d-target.mjs` | S4d target provenance, authority, deferral, and admission verifier | current |
| `test/s4d-boundaries.test.mjs` | S4d fail-closed deferral and admission tests | current |
| `test/s4d-governed-runtime.test.mjs` | S4d governed runner and auditor boundary tests | current |
| `test/s4d-omp-surface.test.mjs` | S4d OMP config, profile, gate, wall, and mirror tests | current |
| `test/s4d-target.test.mjs` | S4d target and hostile-drift tests | current |
| `test/s4d-verify-chain.test.mjs` | S4d default-chain and on-demand projection tests | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/archive-kp-008/failure-manifest.json` | S6 immutable blocked kp-008 failure archive | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/archive-kp-008/static-admission.json` | S6 immutable blocked kp-008 static preflight archive | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/manifest.json` | S6 immutable task-substrate manifest | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/recipient-route-census.json` | S6 static artifact-recipient route census | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/swe-eligible-frame.json` | S6 complete solution-free SWE eligible frame | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/swe-slice.json` | S6 fixed SWE task slice | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/tb-eligible-frame.json` | S6 complete Terminal-Bench eligible frame | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/task-substrate-v1/tb-slice.json` | S6 fixed Terminal-Bench task slice | current |
| `registry/artifact-recipient-role-v1.md` | S6 canonical static artifact-recipient role contract | current |
| `registry/artifact-recipient-runtime-policy-v1.json` | S6 canonical static artifact-recipient runtime policy | current |
| `test/delegation-task-substrate.test.mjs` | S6 adapted immutable substrate and recipient-census tests | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/django__django-16612-attempt-001.json` | S6 retained prospective sanitizer infrastructure exclusion | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/django__django-16612-attempt-002-receipt.json` | S6 retained first-task rejected receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/django__django-16612-attempt-002-sequence.json` | S6 retained first-task rejected sequence | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/django__django-16612-attempt-002-base-grade-replay.json` | S6 redacted base stderr grade replay | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/django__django-16612-attempt-002-gold-grade-replay.json` | S6 redacted gold stderr grade replay | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-001-receipt.json` | S6 retained offline-install rejected Astropy receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-001-sequence.json` | S6 retained four-entry rejected sequence snapshot | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-001-base-grade.json` | S6 redacted Astropy base offline-install grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-001-gold-grade.json` | S6 redacted Astropy gold offline-install grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-002-receipt.json` | S6 retained pip-boolean rejected Astropy receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-002-base-grade.json` | S6 redacted Astropy base pip-boolean grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-002-gold-grade.json` | S6 redacted Astropy gold pip-boolean grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-003-receipt.json` | S6 retained missing-build-helper rejected Astropy receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-003-base-grade.json` | S6 redacted Astropy base missing-build-helper grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-003-gold-grade.json` | S6 redacted Astropy gold missing-build-helper grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-dependency-diagnostic-001.json` | S6 bounded network-none Astropy dependency inventory | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-attempt-004-aborted.json` | S6 retained pre-container Astropy runner abort | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-collection-diagnostic-002.json` | S6 protected-material-free sanitized Astropy collection diagnostic | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-offline-build-diagnostic-003.json` | S6 retained offline-build probe assertion failure | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-offline-build-diagnostic-004.json` | S6 retained offline-build probe transport failure | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/astropy__astropy-14539-offline-build-diagnostic-005.json` | S6 successful network-none sanitized-base Astropy rebuild diagnostic | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/offline-build-tools-v1/manifest.json` | S6 hash-bound Astropy offline build-tool bundle manifest | current |
| `cas/sha256/acb72e0b42079862cf2f894964b41f261e941e75677e902c5f4304b3eb00af33` | S6 Cython 0.29.30 offline build wheel | current |
| `cas/sha256/7e361038cf7f6f42a821a5e55828d526890b65b35da3ac159c96d3bc18fde7b0` | S6 extension-helpers 1.0.0 offline build wheel | current |
| `cas/sha256/73988b6d848709e2af142aa48c986ea29592bbcfca5375678064708205253d8e` | S6 setuptools-scm 7.1.0 offline build wheel | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/scikit-learn__scikit-learn-14983-attempt-001.json` | S6 retained scikit-learn reachable-tree fsck-warning exclusion | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/scikit-learn__scikit-learn-14983-attempt-002.json` | S6 retained scikit-learn fsck-filter ERR-trap exclusion | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/sphinx-doc__sphinx-7985-attempt-001-receipt.json` | S6 retained network-none Sphinx rejected receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/sphinx-doc__sphinx-7985-attempt-001-sequence.json` | S6 retained ten-entry rejected sequence snapshot | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/sphinx-doc__sphinx-7985-attempt-001-base-grade.json` | S6 redacted Sphinx base network-none grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/sphinx-doc__sphinx-7985-attempt-001-gold-grade.json` | S6 redacted Sphinx gold network-none grade | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/sphinx-doc__sphinx-7985-network-diagnostic-001.json` | S6 retained Sphinx host-wrapper diagnostic failure | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/repair-attempts/sphinx-doc__sphinx-7985-network-diagnostic-002.json` | S6 successful network-none Sphinx replay diagnostic | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/static-admission.json` | S6 fresh zero-task static admission | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/execution-sequence.json` | S6 fresh one-first ordered execution sequence | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/admitted-slice.json` | S6 ten-task admitted sanitizer slice | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/manifest.json` | S6 fresh sanitizer execution manifest | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/astropy__astropy-14539.json` | S6 admitted Astropy sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/django__django-11532.json` | S6 admitted Django 11532 sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/django__django-12308.json` | S6 admitted Django 12308 sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/django__django-14765.json` | S6 admitted Django 14765 sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/django__django-16100.json` | S6 admitted Django 16100 sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/django__django-16485.json` | S6 admitted Django 16485 sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/django__django-16612.json` | S6 admitted Django 16612 sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/scikit-learn__scikit-learn-14983.json` | S6 admitted scikit-learn sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/sphinx-doc__sphinx-7985.json` | S6 admitted Sphinx sanitizer receipt | current |
| `packets/kp-007-phase-c-sanitizer-repair/evidence/swe-sanitization-v2/receipts/sympy__sympy-13647.json` | S6 admitted SymPy sanitizer receipt | current |
| `packets/kp-009-cutover/artifacts.json` | S8 cutover artifact registry | current |
| `packets/kp-009-cutover/atoms/CONSTRAINT-009-001.json` | S8 forward-only private cutover constraint | current |
| `packets/kp-009-cutover/atoms/DECISION-009-001.json` | S8 executable v1 archive decision | current |
| `packets/kp-009-cutover/atoms/GOAL-009-001.json` | S8 verified cutover goal | current |
| `packets/kp-009-cutover/atoms/INVARIANT-009-001.json` | S8 no-spend-authority invariant | current |
| `packets/kp-009-cutover/checkpoint.md` | S8 localization, verifier, and claims record | current |
| `packets/kp-009-cutover/evidence/preflight.json` | S8 immutable external-action preflight | current |
| `packets/kp-009-cutover/manifest.json` | S8 atom manifest | current |
| `packets/kp-009-cutover/packet.json` | S8 cutover packet index | current |
| `packets/kp-009-cutover/source-closure.json` | S8 frozen source and external-action contract | current |
| `scripts/verify-s8-target.mjs` | S8 cutover source, target, and live verifier | current |
| `test/s8-target.test.mjs` | S8 hostile cutover target tests | current |
| `docs/cutover.md` | S8 active-volume and authority declaration | current |
| `packets/kp-009-cutover/atoms/OBSERVATION-009-001.json` | S8 external cutover-state observation | current |
| `packets/kp-009-cutover/atoms/VERIFIER_FINDING-009-001.json` | S8 frozen-target admission finding | current |
| `packets/kp-009-cutover/evidence/cutover-receipt.json` | S8 external-action and zero-request receipt | current |
| `packets/kp-009-cutover/evidence/document-bindings/archive-binding.json` | S8 final archive document binding | current |
| `packets/kp-009-cutover/evidence/document-bindings/cutover-declaration.json` | S8 cutover declaration binding | current |
| `packets/kp-009-cutover/SEAL.json` | S8 repository-owned packet closure seal | current |
| `packets/kp-009-cutover/SUMMARY.md` | S8 closed-milestone CLAIMS/EVIDENCE summary | current |
| `scripts/run-s8-tests.mjs` | Current tests plus historical frozen lifecycle suites | current |
