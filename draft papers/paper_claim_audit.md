# Paper Claim Audit

## Scope

This audit freezes the current evidence status of the two draft papers as of 2026-07-15.

Classification labels:

- `supported`: directly supported by current repository evidence.
- `pilot-only`: supported only as a bounded pilot or interim observation.
- `preregistered prediction`: a frozen future-facing hypothesis.
- `externally reported`: not a Phoenix result; depends on outside sources.
- `proposed experiment`: a protocol or experiment design with no current data.
- `incorrect`: contradicted by current repository evidence.
- `unknown`: not yet supported or not yet verified.

## Draft: `lift_tensor_methods.md`

| Claim family | Classification | Notes | Evidence |
|---|---|---|---|
| Paired executable measurement and replay exist | supported | Phoenix supports paired product observations, replayable bundles, and exact discordance accounting | `knowledge-packets/kp-002-delegation-economics/checkpoint.md` |
| Marginal logit lift equals the exact matched-pair estimator | incorrect | The marginal logit contrast and the conditional discordance odds ratio are different estimands | owner direction in current thread; corrected draft text |
| Cheap-verifier scope for admitted core benchmarks | supported | Core Phase 2 work is benchmarked only on executable verifier tasks | `knowledge-packets/kp-002-delegation-economics/checkpoint.md` |
| Generic tensor materialization already exists | incorrect | `benchmark_domain` is absent, generic materialization is absent, and `policy_version_id` mixes treatment semantics with protocol successors | `knowledge-packets/kp-002-delegation-economics/contracts/sqlite-v1.sql` |
| Stable treatment-policy identity is separated from exact protocol version in the paper product projection | supported | The additive product projection uses stable native/adaptive bundle IDs while retaining exact E1-032 through E1-040 refs and hashes; legacy SQLite remains unchanged | `config/paper-product-pilot-projection-v1.json`; product projection manifest |
| V6 is a populated TB2.1 tensor cell | incorrect | V6 used Luna on an internal relational fixture, not Sol on TB2.1 | `knowledge-packets/kp-000-relational-foundation/checkpoint.md:309` |
| V6 established complete-task-cost reduction | incorrect | The 77% reduction concerns provider cost; complete task cost was unknown | `knowledge-packets/kp-000-relational-foundation/checkpoint.md:309` |
| Completed product pilot values | pilot-only | The frozen ten-pair pilot is adaptive 9/10 vs native 8/10 with `n11=7`, `n10=2`, `n01=1`, `n00=0`, and exact two-sided McNemar `p=1.0`; finality of the projection is supported, but product conclusions remain pilot-only | final product projection statistics and manifest |
| Current product pilot is a delegation estimate | incorrect | It is a product-bundle comparison, not a single-joint delegation comparison | current owner direction |
| Tensor cells contain task solutions | incorrect | Tensor cells contain derived effect, cost, and uncertainty summaries; artifacts and recipient candidates remain in immutable archives referenced by IDs and hashes | `knowledge-packets/kp-002-delegation-economics/design/artifact-transfer.md` |
| Matched/crossed/null artifact-context design | preregistered prediction | The first proposed intervention changes D1 context admission only and has no current model outcome | E1-043 protocol and artifact-transfer design note |
| Current Phoenix evidence establishes artifact transfer | incorrect | No frozen artifact bank or matched, crossed, or null recipient execution exists | E1-043 claim boundary |
| E1-044 artifact-transfer measurement package exists | supported | Strict schemas, reward-blind derangement, task-blocked analysis, hostile synthetic fixtures, route/cost census, retained simulation, and deterministic outputs are implemented and byte-replayable | E1-044 manifest and tests |
| E1-044 selected a live design | incorrect | None of five frozen candidates passed every scenario gate; `selected_design_id` is null and live execution is unauthorized | E1-044 design recommendation and simulation summary |
| The twelve recipient cells are admitted | incorrect | OMP syntax is not route evidence; the census reports `0/12` cells admitted under one common recipient contract | E1-044 route census |
| E1-044 projects complete live-grid cost | incorrect | Historical role-specific provider usage supplies partial proxies only; unobserved routes, tools, verification, human attention, quota, and actual spend remain unknown | E1-044 cost projection |
| Capability slopes over validated model rungs are currently measurable in Phoenix | unknown | No defensible within-family rung set has yet been admitted | current owner direction |
| Appendix A statistical machinery is reproducible | supported | Dependency-free code, a locked runtime and seed, analytical tests, raw replicates, exact tables, and a source-bound manifest are present and byte-replayable | `config/paper-lift-tensor-analysis-v1.json`; `knowledge-packets/kp-002-delegation-economics/evidence/lift-tensor-simulation-v1/manifest.json` |
| The reproduced simulation is an empirical tensor result | incorrect | It is a prospective scenario diagnostic with zero model requests and zero benchmark runs | simulation manifest and protocol claim boundary |
| Canonical paper-facing materialization exists for the product pilot | supported | Twenty arm rows are rebuilt from ten active cost-admitted pairs; thirteen non-cohort records remain separately referenced | `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/manifest.json` |
| The product projection is generic tensor materialization | incorrect | It binds one product comparison on one benchmark and explicitly unprespecified strata | product projection protocol claim boundary |
| `TB2.1` is a verified upstream release label for the frozen source | incorrect | `terminal-bench-2.1` is Phoenix's internal evidence identifier; the exact pinned source README calls itself Terminal-Bench 2.0 and invokes `terminal-bench@2.0` | upstream README at source commit `2fd12b88aafdd04a52c298e3940bcb189f9766d6` |
| E1-057 produced a SWE-bench result | incorrect | One image was resolved and pulled, but host-side candidate materialization failed before any container, verifier, reward, model request, or score; the retained exclusion is plumbing evidence only | E1-057 manifest and archive replay |
| SWE-bench Verified is suitable as Phoenix's primary frontier-capability endpoint | incorrect | Current primary-source audits identify faulty tests and contamination; retain it for reproducible plumbing and historical comparison only | OpenAI 2026 Verified audit |

## Draft: `transfer_signatures_v0_2.md`

| Claim family | Classification | Notes | Evidence |
|---|---|---|---|
| Transfer signature is the publishable unit for harness research | preregistered prediction | Reasonable framing, but not yet empirically established by Phoenix | corrected draft text |
| Phoenix currently measures a transfer signature | incorrect | No second benchmark, validated model ladder, or single-joint policy family is present | current owner direction |
| V6 was Sol on TB2.1 with 77% complete-cost reduction | incorrect | V6 was Luna on an internal relational fixture; 77% refers to provider cost only | `knowledge-packets/kp-000-relational-foundation/checkpoint.md:309` |
| Product pilot is 3/3 vs 1/3 with `p=0.5` | incorrect | Final pilot is 9/10 vs 8/10 with `n10=2`, `n01=1`, exact two-sided McNemar `p=1.0` | final product projection statistics |
| Product pilot establishes a mechanism effect | incorrect | Native Codex vs adaptive OMP is a bundle comparison | current owner direction |
| E1-031 froze a powered `N=89` protocol | incorrect | E1-031 froze a ten-pair pilot; any powered cohort must be a separate future protocol | current owner direction |
| Appendix A simulation code is present and executed | supported | Revision 4 was frozen before output; 4,096 replicates per design and exact tables are retained, and a second invocation verified all artifact bytes | `lib/lift-tensor-simulation.mjs`; `knowledge-packets/kp-002-delegation-economics/evidence/lift-tensor-simulation-v1/manifest.json` |
| The 89-task census is a powered design | incorrect | Exact power at 89 pairs ranges from 0.3133 to 0.9513 over the frozen scenarios; a separate future protocol must select N prospectively | reproduced Table A1 |
| An 8x3x3 design with 80 pairs per cell passes the frozen recovery gates | supported | It is the only passing A3 row, but only for the preregistered simulation scenario | reproduced Table A3 |
| Passing the A3 gates establishes a transfer signature | incorrect | A3 is simulated design recovery, not a Phoenix benchmark result or universal threshold | protocol claim boundary |
| Appendix B generic materialization is implemented | incorrect | The new product projection is bounded to E1-031; `benchmark_domain` and generic tensor materialization remain absent from legacy SQLite | SQLite contract; product projection protocol |
| Appendix B product-pilot materialization is implemented | supported | Stable policy semantics, exact successors, checkpoints, verifier hashes, costs, commits, replay dispositions, and exclusions are deterministically projected | product projection manifest and paired rows |
| Interventional single-joint policy search is already implemented for transfer-signature cells | unknown | Phoenix has protocol successors and product pilots, but not yet the required single-joint transfer program | `knowledge-packets/kp-002-delegation-economics/checkpoint.md` |
| A fixed Luna donor establishes policy transfer | incorrect | The proposed first experiment can test artifact specificity across recipients only; policy transfer requires a later donor-policy or representation intervention | artifact-transfer design note |
| Luna/Terra/Sol and effort labels form a validated capability ladder | incorrect | Model labels are categorical recipient systems and effort is separate; pricing, names, and effort labels do not establish capability ordering | E1-043 protocol and corrected drafts |
| Two benchmarks establish broad transfer | incorrect | Two admitted domains could support only two-domain consistency or reversal | E1-043 protocol and corrected drafts |
| SWE-bench Pro is an automatically clean replacement for Verified | incorrect | The July 2026 primary-source audit also reports widespread Pro task defects; any use requires separate prospective admission | OpenAI 2026 coding-evaluation audit |
| L=0 implies no trainable capability signal | preregistered prediction | This is a hypothesis tied to future distillation experiments, not a deduction | current owner direction |
| If heritability fails, mechanism filtering is harmless | preregistered prediction | Also a hypothesis, not a proven asymmetry | current owner direction |
| Verification is permanently complementary | preregistered prediction | Should remain a named falsifiable hypothesis | current owner direction |
| Heritability and filtered-RSI experiments are executable inside current Phoenix | incorrect | They require fine-tuning or AIDE-scale resources outside the current independent implementation | current owner direction |
| Experiments A-C are current evidence | proposed experiment | Keep as executable proposals unless the data actually exist | corrected draft text |
| Distillation literature establishes policy-signature heritability | incorrect | Knowledge and policy distillation are adjacent prior art, but the checked primary papers do not test Phoenix's proposed cross-cell signature or filtering hypothesis | Hinton et al.; Rusu et al. primary preprints |
| Goedel-machine, DGM, or AIDE results establish Phoenix filtered-RSI claims | incorrect | These sources concern proof-driven self-rewrite, empirical coding-agent mutation, or ML code-space tree search; none tests the proposed Phoenix estimand | Schmidhuber; Zhang et al.; Jiang et al. primary preprints |

## Novelty and citation status

| Claim family | Classification | Notes |
|---|---|---|
| Novelty claims about mechanism-level filtering, transfer signatures, and policy-level curation | unknown | A targeted primary-source check found adjacent task-transfer maps, distillation, policy distillation, self-modification, and code-search work. It was not an exhaustive novelty search, so the drafts now make no priority claim |
| Exact frozen benchmark artifact | supported | The source repository and commit are primary artifact evidence; its README says Terminal-Bench 2.0, not the project-local 2.1 identifier |
| AIDE, DGM, Goedel-machine, distillation, and policy-distillation context | externally reported | Bibliographic identity and high-level scope were verified against primary author/preprint pages; their reported results are not Phoenix evidence |
| Oracle-attack and forecasting leads | unknown | No live claim in either current draft depends on these historical leads; they must not re-enter without an exact primary source and claim mapping |
| Standard statistical references | supported | McNemar, Haldane, Jeffreys, and Blackman-Vigna bibliographic records were checked against primary publisher or author pages |

## Primary-source reference audit

Checked on 2026-07-15. `verified` means the bibliographic identity and stated scope match a primary publisher, author, preprint, conference, or exact source-repository page. It does not mean that Phoenix reproduced an external result.

| Ref | Status | Admissible use in the drafts | Primary source |
|---|---|---|---|
| McNemar (1947) | verified | Origin and scope of inference for correlated proportions; Phoenix's doubled-tail exact convention remains separately frozen in code | [Springer record](https://doi.org/10.1007/BF02295996) |
| Haldane (1956) | verified | Historical source for the finite zero-cell reporting correction; the correction remains sensitivity-only | [Wiley record](https://doi.org/10.1111/j.1469-1809.1955.tb01285.x) |
| Jeffreys (1946) | verified | Motivation for the separately labeled Beta$(1/2,1/2)$ pseudo-count sensitivity; not the primary estimand | [Royal Society record](https://doi.org/10.1098/rspa.1946.0056) |
| Blackman and Vigna (2021) | verified | Identifies the `xoshiro` generator family; Phoenix tests and retained output, not the citation, establish implementation replay | [ACM DOI](https://doi.org/10.1145/3460772) and [author page](https://vigna.di.unimi.it/papers.php) |
| Terminal-Bench source | verified with naming correction | Identifies the exact benchmark artifact and upstream 2.0 label; Phoenix retains its existing internal `terminal-bench-2.1` ID without presenting it as an upstream release name | [README at commit `2fd12b88`](https://github.com/harbor-framework/terminal-bench-2/blob/2fd12b88aafdd04a52c298e3940bcb189f9766d6/README.md) |
| Hinton et al. (2015) | verified adjacent prior art | Knowledge-distillation context only; no policy-signature heritability result | [Primary preprint](https://arxiv.org/abs/1503.02531) |
| Rusu et al. (2015) | verified adjacent prior art | Policy-distillation context only; no cross-benchmark signature or filtering result | [Primary preprint](https://arxiv.org/abs/1511.06295) |
| Schmidhuber (2003/2006) | verified adjacent prior art | Theoretical self-referential self-improvement context only | [Primary preprint](https://arxiv.org/abs/cs/0309048) |
| Zhang et al. (2025/2026) | verified adjacent prior art | DGM empirical code-mutation context only; not evidence for Phoenix RSI | [Primary preprint](https://arxiv.org/abs/2505.22954) |
| Jiang et al. (2025) | verified adjacent prior art | AIDE code-space tree-search context and external resource boundary only | [Primary preprint](https://arxiv.org/abs/2502.13138) |
| Zamir et al. (2018) | verified adjacent prior art | Demonstrates prior structured task-transfer mapping; it defeats a broad novelty claim but does not duplicate Phoenix's proposed estimand | [CVPR primary copy](https://openaccess.thecvf.com/content_cvpr_2018/html/Zamir_Taskonomy_Disentangling_Task_CVPR_2018_paper.html) |
| OpenAI SWE-bench Verified introduction (2024) | verified externally reported | Establishes the reported 500-task human-reviewed construction, not Phoenix benchmark validity | [Primary source](https://openai.com/index/introducing-swe-bench-verified/) |
| OpenAI Verified audit (2026) | verified externally reported | Supports using Verified for historical comparison rather than a frontier-capability endpoint | [Primary source](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) |
| OpenAI coding-evaluation audit (2026) | verified externally reported | Reports widespread SWE-bench Pro defects and defeats automatic substitution | [Primary source](https://openai.com/index/separating-signal-from-noise-coding-evaluations/) |
| SWE-Bench Pro (2025/2026) | verified adjacent benchmark work | Benchmark-design and long-horizon evaluation context only; does not establish admission or validity inside Phoenix | [Primary preprint](https://arxiv.org/abs/2509.16941) |

## Immediate manuscript consequences

- The short paper can be framed as a methods-and-pilot paper without a populated tensor.
- The long paper must currently be framed as a methods-and-hypothesis paper.
- The short paper should serve as the methods core or supplement to the long paper unless a later empirical program materially separates them.
- No manuscript should currently claim a measured transfer signature, capability slope, benchmark transfer, policy heritability, or general product winner.
- The proposed matched/crossed/null experiment should be labeled receipt-bound artifact transfer or externalized specialist information, never hidden chain-of-thought access or transplantation.
- The first artifact experiment should claim neither policy transfer nor an admitted twelve-cell recipient grid until common authority and actual routes are verified.
- No manuscript should claim literature priority from this targeted audit; novelty remains unknown pending a submission-grade search.
- Benchmark reporting must include the exact source commit and preserve the distinction between Phoenix's internal `terminal-bench-2.1` ID and the upstream 2.0 label.
- SWE-bench Verified may support plumbing and historical comparability but not a primary frontier-capability claim; SWE-bench Pro or another second domain requires a separate prospective quality admission.

## Core evidence refs

- `knowledge-packets/kp-000-relational-foundation/checkpoint.md:309`
- `knowledge-packets/kp-002-delegation-economics/checkpoint.md`
- `knowledge-packets/kp-002-delegation-economics/contracts/sqlite-v1.sql:72`
- `config/paper-lift-tensor-analysis-v1.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/lift-tensor-simulation-v1/manifest.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/lift-tensor-simulation-v1/tables.json`
- `config/paper-product-pilot-projection-v1.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/manifest.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/statistics.json`
- `knowledge-packets/kp-002-delegation-economics/design/artifact-transfer.md`
- `config/e1-artifact-transfer-documentation-successor-043.json`
- `config/e1-artifact-transfer-zero-request-launch-package-044.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/artifact-transfer-launch-package-v1/manifest.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-census-v1/manifest.json`
- `knowledge-packets/kp-002-delegation-economics/evidence/swe-bench-calibration-v1/manifest.json`
- current owner direction in this thread, dated 2026-07-15
