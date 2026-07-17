# Methods: Lift Tensor Measurement, Exact Paired Inference, and an Honest Pilot Boundary

## Status note

This draft is a methods-and-preregistration paper with a small pilot update, not a populated tensor paper. As of 2026-07-15, Phoenix has reproducible statistical design simulations, an additive product-pilot projection, and a zero-request artifact-transfer measurement package. The artifact package selected no live design and contains no model outcome. Phoenix therefore does not yet support a measured transfer signature, a validated capability slope, or a generic empirical tensor materialization over multiple benchmarks and controlled policy families. All future-facing claims below are hypotheses, target estimands, or prospective protocols unless explicitly labeled as current evidence. This draft is the methods core or supplement for `transfer_signatures_v0_2.md`; the longer paper should not duplicate these methods unless its empirical program materially separates.

Benchmark naming is source-bound rather than inferred from a release label. Phoenix retains `terminal-bench-2.1` as the frozen internal identifier used by its cohort evidence. The exact upstream source at commit `2fd12b88aafdd04a52c298e3940bcb189f9766d6`, however, identifies itself as Terminal-Bench 2.0 and invokes `terminal-bench@2.0` [5]. Accordingly, `TB2.1` below means the Phoenix evidence identifier for that exact commit, not a verified upstream 2.1 release name.

## 1. Scope and units

Let $p$ denote a treatment policy, $p_0$ the paired baseline policy, $m$ a model or model-effort cell, $b$ a benchmark, and $t$ a task within benchmark $b$.

For each paired observation, the paper-facing dataset must bind at least:

- pair ID;
- task ID and benchmark;
- benchmark stratum if prespecified;
- arm;
- stable treatment-policy ID;
- exact implementation/protocol version;
- driver model;
- worker model bundle;
- effort setting;
- verifier;
- reward;
- exclusion class;
- complete-cost components;
- protocol hash;
- repository commit;
- archive replay disposition.

The core methods claims apply only to benchmarks with cheap executable verifiers. Extension to expensive or unverifiable domains is a separate proposed program, not current evidence.

## 2. Separate estimands

This paper distinguishes five different objects.

### 2.1 Marginal arm success probabilities

Let

$$
\pi_{pmb} = \Pr(Y_{pmt}=1), \qquad \pi_{0mb} = \Pr(Y_{p_0mt}=1).
$$

The primary marginal accuracy contrast is the **marginal logit lift**

$$
\Delta^{\text{logit}}_{pmb} = \operatorname{logit}(\pi_{pmb}) - \operatorname{logit}(\pi_{0mb}).
$$

This is a population-level contrast between marginal arm success probabilities. It is not identical to the conditional matched-pair discordance odds ratio below.

If either observed marginal arm rate is zero or one, the raw maximum-likelihood logit is non-finite. The raw rate and boundary condition remain primary. A Beta$(1/2,1/2)$ pseudo-count sensitivity motivated by the Jeffreys invariant-prior construction [3] may be shown only as a separately labeled finite summary; it is not substituted into the primary estimand.

### 2.2 Paired discordance odds ratio

For a paired task set, let:

- $n_{10}$ be tasks solved by treatment and failed by baseline;
- $n_{01}$ be tasks solved by baseline and failed by treatment.

Define the **conditional discordance odds ratio**

$$
\Delta^{\text{disc}}_{pmb} = \log\frac{n_{10}}{n_{01}}.
$$

This is the matched-pair estimand tied to McNemar inference on the discordant cells [1]. It is useful because the paired design concentrates information in $n_{10}$ and $n_{01}$, but it should not be presented as the exact estimator of $\Delta^{\text{logit}}_{pmb}$.

Zero-cell handling must be frozen in advance. The current plan is:

- exact two-sided McNemar inference uses the raw discordant counts and the doubled smaller exact binomial tail, capped at one;
- if $n_{10}=n_{01}=0$, the exact value is reported as $p=1$ with the result labeled uninformative because no discordant information exists;
- if either discordant cell is zero, the reported log-odds summary uses a Haldane-style $+0.5$ continuity correction [2] for finite-point reporting only;
- all tables must still show the raw $(n_{10}, n_{01})$ values.

### 2.3 Headroom-normalized lift

The secondary descriptive accuracy scale is

$$
H_{pmb} = \frac{\pi_{pmb} - \pi_{0mb}}{1 - \pi_{0mb}}.
$$

This reports the fraction of remaining baseline failures eliminated by treatment. If conclusions differ in sign or practical interpretation between $\Delta^{\text{logit}}$ and $H$, the result is scale-fragile and must be reported as such.

### 2.4 Complete-cost contrasts

Let $C_{pmt}$ denote complete task cost, decomposed into recorded components. The marginal cost estimand is

$$
K_{pmb} = \log \frac{\mathbb{E}[C_{pmt}]}{\mathbb{E}[C_{p_0mt}]}.
$$

Component-wise versions are reported separately for provider model cost, tool execution, verification, and any other admitted complete-cost components. Missing telemetry remains `unknown`, not zero.

### 2.5 Cost-accuracy frontier displacement

The paper's composite endpoint is descriptive frontier displacement in the cost-accuracy plane, not a single scalar reward. A policy can be valuable as a pure efficiency multiplier even when measured accuracy lift is near zero.

## 3. Why the paired design matters

Every admitted treatment run must be bound to a paired baseline run over the same frozen task state, verifier, and benchmark artifact. The paired design does not eliminate all noise, but it removes much of the task-difficulty variance that would dominate an unpaired small-$N$ comparison.

The primary exact test is McNemar on the discordant counts. The marginal logit lift, the conditional discordance odds ratio, and the headroom-normalized lift are all reported because they answer different questions.

## 4. Tensor interpretation and current claim boundary

The long-run target is a tensor over policy, model or effort cell, and benchmark. That target does not imply that every axis is currently populated or even currently identifiable.

The tensor is an analysis object, not a solution corpus. A cell contains derived effect estimates, complete-cost contrasts, and uncertainty for a fixed benchmark, recipient system, effort, and controlled policy contrast. Task solutions, specialist artifacts, transcripts, receipts, verifier outputs, and raw usage remain in immutable run archives; the projection binds them by stable IDs and hashes rather than embedding their text.

A policy joint is one controller-visible decision rule. The E1-055 registry separates nine stable treatment meanings from their implementation versions: D1 context, D2 instructions, D3 model routing, D4 effort routing, D5 tools, D6 budgets, D7 topology and delegation, D8 disposition/verification/repair, and D9 session/cache. A causal comparison changes one joint while holding the others fixed. A model or effort value is a categorical factor unless a frozen rule chooses among values; changing context, routing, tools, and verification together yields a product-bundle estimand rather than a mechanism estimate.

The first proposed artifact-transfer experiment changes only context admission within each recipient cell. A frozen task receives either its own immutable Luna `phoenix_scout` artifact (matched), a genuine artifact from another task under a reward-blind deterministic derangement (crossed), or no specialist artifact (null). Matched versus crossed is the primary artifact-specificity contrast; matched versus null and crossed versus null are secondary total-context and nonspecific-context contrasts. The scout artifact may contain bounded evidence, constraints, hypotheses, checks, uncertainty, and unresolved gaps, but not protected tests, verifier results, rewards, a finished patch, or a selected final command sequence. This is externalized specialist information, not hidden chain-of-thought access.

Recipient model and effort vary across cells but are not the changed joint in this first experiment. Luna, Terra, and Sol are categorical recipient-system labels; low, medium, high, and xhigh form a separate effort factor. Neither names, effort labels, nor tariffs establish capability ordering. A fixed donor can test artifact transfer and recipient utilization, not policy transfer; the latter requires a later controlled donor-policy or representation intervention. The artifact design is recorded in `knowledge-packets/kp-002-delegation-economics/design/artifact-transfer.md`; the benchmark, joint, advisory, and Pi deployment boundary is recorded in `design/e1-055-benchmark-readiness.md` in the same packet.

Current boundary:

- policy axis: frozen product bundles, protocol successors, and a preregistered artifact-context joint exist, but no live controlled single-joint artifact observation exists;
- model axis: no defensible within-family capability ladder has yet been validated inside Phoenix; medium versus high or xhigh is an effort axis, not a capability axis;
- benchmark axis: current Phase 2 evidence is still one benchmark family, TB2.1; task categories inside TB2.1 are strata, not independent benchmarks.
- launch axis: the zero-request instrument exists, but the route census admits `0/12` common recipient cells and the frozen design search selects no live candidate.
- adapter axis: one core contract passes local TB2.1- and SWE-bench-shaped fixtures; E1-057 resolved and pulled one pinned Verified image but failed during host-side candidate materialization before any container or benchmark arm, so SWE-bench remains unadmitted and unexecuted.

Therefore Phoenix can currently support a methods paper and pilot instrumentation paper, but not a measured transfer-signature claim.

## 5. Implementation boundary

The current repository does not yet implement generic tensor materialization. It does implement an additive, rebuildable product-pilot projection from canonical evidence.

Supported now:

- paired executable benchmark runs with protected verifiers;
- replayable run archives;
- exact discordance accounting;
- normalized and componentized cost projections for admitted product pairs;
- protocol hashes, repository commits, and replay dispositions.
- one arm-level paper projection that separates stable E1-031 product-bundle semantics from exact E1-032 through E1-040 implementation successors.
- strict artifact and observation schemas, deterministic crossed assignment, task-blocked analysis, hostile synthetic disconfirmation, and a source-bound artifact-transfer design simulation.
- one D1-D9 policy-joint registry, a dependency-free neutral benchmark observation contract, a task-blocked shared-null advisory simulator, and a hash-bound Pi `shadow_only` policy example.

Not yet supported as a general current implementation:

- a generic populated `benchmark_domain` axis; the product projection binds `terminal-bench-2.1` and explicitly records that no E1-031 stratum was prespecified;
- a generic tensor materialization across benchmark x model x policy cells;
- generic empirical treatment/version materialization outside the bounded product-pilot projection; E1-055 defines prospective stable treatment identities but contains no claim-bearing arm rows.

In particular, `policy_version_id` in the legacy SQLite boundary still mixes treatment semantics with implementation successors. The additive paper projection does not rewrite those rows: it introduces stable native and adaptive product-bundle IDs while retaining each exact successor ref and hash.

## 6. Current evidence

Two Phoenix observations are currently admissible for a methods-and-pilot paper.

### 6.1 V6 context-management observation

The corrected V6 observation is not a TB2.1 tensor cell. V6 used Luna on an internal relational fixture. The measured reduction was a 77% provider-cost reduction on that fixture. Complete task cost was unknown, and the observation should therefore be reported as a bounded internal efficiency observation rather than a populated tensor entry.

### 6.2 Completed Phase 2 product pilot

The frozen ten-task TB2.1 product cohort is complete and independently replayed. Its paired outcome is:

- adaptive 9/10 versus native 8/10;
- concordant counts $n_{11}=7$, $n_{00}=0$;
- discordant counts $n_{10}=2$, $n_{01}=1$;
- exact two-sided McNemar $p = 1.0$.

The marginal logit lift is `0.8109302162`, the distinct paired discordance log odds is `0.6931471806`, and headroom-normalized lift is `0.5`. This is an underpowered pilot-only product-bundle comparison. It is not a causal estimate of delegation, because native Codex versus adaptive OMP changes more than one policy joint, and exact McNemar inference supplies no evidence of a general winner.

The rebuildable projection reports mean normalized complete cost of `$0.35658012` for adaptive OMP versus `$0.4027934` for native Codex, a ratio of `0.8852680307`. Actual subscription spend remains unknown. Four adaptive pairs selected zero workers, eight children were admitted in total, and three product-bundle losses remain explicit. These are descriptive telemetry and cost summaries, not a general-winner, delegation-mechanism, or artifact-transfer result. Worker counterfactual necessity remains unknown.

### 6.3 Zero-request artifact-transfer package

E1-044 executed 2,048 frozen replicates for each of five candidate designs under eight scenarios, retaining 81,920 raw simulation records. No candidate passed every adequacy gate, so the preregistered recommendation is `no_candidate_meets_frozen_gates` and live execution remains unauthorized. The largest candidate uses 1,440 recipient executions; it reaches broad-consistent confirmation `0.8887` but misses recipient-window selection (`0.3877` versus the `0.65` gate), recipient-window confirmation (`0.3872` versus `0.70`), and crossed-harm labeling (`0.6538` versus `0.70`). This rejects only the frozen candidate set under the frozen scenarios.

The same package reports zero of twelve candidate recipient cells admitted under one common contract. Historical receipts provide role-specific cost proxies for only Luna-medium, Luna-high, Terra-high, and Sol-medium; unsupported routes, future complete cost, quota use, and actual subscription spend remain unknown. Its matched/crossed/null projection, table, and figure are synthetic instrument checks and are visibly watermarked as non-empirical.

### 6.4 Zero-request benchmark-readiness package

E1-055 adds a source-bound OMP 16.4.6 capability matrix, QoL decision matrix, neutral benchmark contract, D1-D9 registry, shared-control advisory simulation, and Pi shadow-policy schema/example. The local adapter executes six synthetic base/reference/oracle observations across TB2.1- and SWE-bench-shaped fixtures with protected-verifier isolation, fresh resets, independent replay, and unknown rather than fabricated cost. The advisory simulator treats task as the independent unit, executes one shared null per three-arm task block, applies exact McNemar and Holm adjustment, and keeps calibration plumbing-only.

The retained manifest is `b5350d45de762068f15aecbf684c02cae1792e1fe35e4b070a3b1a51855c88e8`. Its explicit boundary is zero model/provider requests, zero Docker or benchmark runs, zero dependencies admitted, zero common recipient cells, and SWE-bench Verified unadmitted. The Pi artifact is illustrative and `shadow_only`; it is not a promoted daily-driver policy.

### 6.5 Preserved SWE-bench plumbing exclusion

E1-056 pinned the official harness and Verified dataset revision and selected `django__django-14631` by a reward-blind full-frame hash rank. E1-057 froze a true no-patch base plus independently materialized reference and oracle paths, resolved linux/amd64 image digest `sha256:d94b6b8f16628752c95ddbbd97a303a905c3b6b695f49e83efdbb5e50979e2d3`, and pulled it once. The attempt then failed during host-side candidate materialization before any container, verifier, reward, model request, or benchmark score. Its retained machine disposition is `INFRA_EXCLUDED`; the scientific interpretation is an implementation exclusion, not a SWE-bench result. The archive and cleanup replay independently.

The exact implementation defects are prospective repair targets: Windows text-mode translation changed the frozen LF patch bytes and a stale extractor variable raised `NameError`. A post-closure path audit established that Docker's apparent `C:` disk directory is a junction to the already-used `B:\DockerData` backing store, so no storage migration is required; a successor should nevertheless receipt-bind that resolution. No result was discarded or replaced. SWE-bench Verified was introduced as a 500-task human-reviewed subset [6], but later audits identify faulty tests and contamination that make it unsuitable as a frontier capability endpoint [7]. A July 2026 audit also reports widespread defects in SWE-bench Pro [8]. Phoenix therefore treats Verified as a reproducible plumbing and historical-comparability target; any empirical second benchmark requires a separate prospective task-quality admission.

## 7. What this short paper can honestly claim

With the frozen Phase 2 cohort completed and replayed under its existing rules, this short paper can claim that Phoenix demonstrates:

- a paired measurement instrument;
- replayable evidence bundles;
- exact discordance accounting;
- complete-cost decomposition at the product-pair level;
- adaptive delegation telemetry;
- an additive arm-level product-pilot projection with stable treatment IDs and exact implementation identities;
- a bounded pilot observation under a frozen rule.
- a prospective registry of distinct policy joints and a synthetic benchmark-adapter/advisory-analysis conformance package.

It cannot honestly claim, yet:

- a measured transfer signature;
- a capability slope across validated model rungs;
- benchmark transfer;
- policy heritability;
- harmlessness of mechanism filtering when heritability fails;
- permanent complementarity of verification;
- a general product winner.

## 8. Reproducibility requirement

The statistical implementation is dependency-free and hash-bound to protocol revision 4, canonical SHA-256 `1841b5ac43c7a896e4bf0c0c9f45cbc74c333621cf0dd4a7b0fe90f3792ebd1e`, under Node `v22.14.0` and V8 `12.4.254.21-node.22`.

Deterministic commands are:

```text
npm run paper:analysis:test
npm run paper:analysis:regenerate
npm run paper:pilot:test
npm run paper:pilot:regenerate
npm run paper:artifact:test
npm run paper:artifact:regenerate
npm run benchmark:readiness:test
npm run benchmark:readiness:regenerate
```

The analysis test includes analytically checkable McNemar and zero-cell cases, and its regeneration command reproduces the exact tables and 4,096-replicate recovery study. Raw outputs, tables, rendered Appendix A, and their source-bound manifest are retained under `knowledge-packets/kp-002-delegation-economics/evidence/lift-tensor-simulation-v1/`. A second invocation verified every artifact byte-for-byte. The manifest hash is `513fbfeadc57ae0796c8515e102aa9c4f22369fd8b4f3862e2668dbb4559d6af`; the table result hash is `6e83214759b7fb7b6725ed336cfd6bce87afd194ac289d97b9800fd1b214709f`.

The pilot commands rebuild the paired JSONL and CSV, excluded-attempt references, exact statistics, component cost summary, delegation summary, and manuscript tables from canonical evidence. The completed projection hash is `6034859d0000d84f7bffab366d8c1ea162631c9f1bd8894f0928ddf44c181e5c`; manifest hash `8dce7cd14872d1417279025e5aadcd5012badb05ca8a56d12fe7ebec0b070682` binds the evidence cut and all ten selected archives. A second invocation verified every output byte.

The artifact commands validate the strict three-condition instrument and regenerate the E1-044 route census, cost projection, retained simulation, recommendation, crossed fixture, synthetic projection, table, and figure. A second invocation verified all outputs byte-for-byte. The package manifest hash is `20bafc12c36281e42f9de6ea4c98e1d5258a6f9c0c0462665962df90fac79e36`; its explicit claim boundary records zero model requests, zero benchmark runs, and no empirical artifact evidence.

The benchmark-readiness commands validate and byte-reproduce the E1-055 OMP matrix, QoL census/matrix, six synthetic adapter observations, D1-D9 registry, seven shared-control design scenarios at 4,096 replicates each, Pi shadow artifact, exact owner request, and manifest. Its manifest hash is `b5350d45de762068f15aecbf684c02cae1792e1fe35e4b070a3b1a51855c88e8`; this is reproducible methods evidence, not a benchmark or transfer result.

## Appendix A. Reproduced statistical design tables

These are prospective scenario diagnostics, not empirical Phoenix transfer results. Tables A1 and A2 are exact and use no Monte Carlo. Table A3 uses 4,096 locked `xoshiro128**` replicates from the Blackman-Vigna generator family [4] and retains every replicate metric.

Scenario definitions:

- `moderate_sparse`: discordance probability 0.2, treatment-win probability given discordance 0.7;
- `strong_sparse`: discordance probability 0.2, treatment-win probability given discordance 0.8;
- `moderate_common`: discordance probability 0.4, treatment-win probability given discordance 0.7;
- `strong_common`: discordance probability 0.4, treatment-win probability given discordance 0.8.

### Table A1. Exact two-sided McNemar power

| Pairs | moderate_sparse | strong_sparse | moderate_common | strong_common |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 0.0007 | 0.0016 | 0.0176 | 0.0406 |
| 20 | 0.0205 | 0.0480 | 0.1089 | 0.2645 |
| 30 | 0.0630 | 0.1510 | 0.1909 | 0.4567 |
| 40 | 0.1080 | 0.2620 | 0.2793 | 0.6218 |
| 60 | 0.1918 | 0.4551 | 0.4227 | 0.8221 |
| 89 | 0.3133 | 0.6759 | 0.6157 | 0.9513 |

The result at 89 pairs ranges from 0.3133 to 0.9513 over the frozen scenarios. Therefore 89 is a benchmark census size, not a generally powered sample size.

### Table A2. Exact risk of at least one zero discordant cell

| Pairs | moderate_sparse | strong_sparse | moderate_common | strong_common |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 0.6525 | 0.7324 | 0.3099 | 0.4495 |
| 20 | 0.3276 | 0.4611 | 0.0789 | 0.1891 |
| 30 | 0.1659 | 0.2980 | 0.0217 | 0.0820 |
| 40 | 0.0864 | 0.1962 | 0.0060 | 0.0356 |
| 60 | 0.0245 | 0.0864 | 0.0005 | 0.0067 |
| 89 | 0.0041 | 0.0264 | 0.0000 | 0.0006 |

### Table A3. Policy-signature recovery

| Design | Policies | Models | Benchmarks | Pairs/cell | Cell RMSE | Policy-mean RMSE | Spikiness MAE | Mean policy rank rho | Mean spikiness rank rho | Zero-boundary rate | Passes all gates |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| demo_2x2x2_n10 | 2 | 2 | 2 | 10 | 0.7054 | 0.3211 | 0.4237 | 0.5693 | 0.0669 | 0.4865 | no |
| demo_2x2x2_n40 | 2 | 2 | 2 | 40 | 0.3515 | 0.1612 | 0.1734 | 0.7280 | 0.2251 | 0.0268 | no |
| narrow_4x3x3_n20 | 4 | 3 | 3 | 20 | 0.5115 | 0.1607 | 0.2903 | 0.8058 | 0.1830 | 0.1706 | no |
| width_8x3x3_n20 | 8 | 3 | 3 | 20 | 0.5133 | 0.1668 | 0.2900 | 0.8524 | 0.2014 | 0.1686 | no |
| precision_8x3x3_n40 | 8 | 3 | 3 | 40 | 0.3603 | 0.1166 | 0.1745 | 0.9070 | 0.3564 | 0.0253 | no |
| precision_8x3x3_n80 | 8 | 3 | 3 | 80 | 0.2542 | 0.0825 | 0.1043 | 0.9399 | 0.5133 | 0.0012 | yes |
| resourced_12x3x3_n40 | 12 | 3 | 3 | 40 | 0.3608 | 0.1182 | 0.1744 | 0.9200 | 0.3723 | 0.0258 | no |

Only `precision_8x3x3_n80` passes every frozen screening gate in this scenario. A passing row is not a universal minimum design. It would require 5,760 paired task-cell observations and still more arm executions; this is infeasible at Phoenix's observed one-to-three valid pairs per day, so it is not the active collection plan. The active design stages one plumbing task, a small screen, and sparse fresh-task confirmation. Both `2x2x2` rows remain materialization-only by protocol, and no row establishes a measured transfer signature.

## References

1. Quinn McNemar. "Note on the Sampling Error of the Difference Between Correlated Proportions or Percentages." *Psychometrika* 12, 153-157 (1947). [doi:10.1007/BF02295996](https://doi.org/10.1007/BF02295996).
2. J. B. S. Haldane. "The Estimation and Significance of the Logarithm of a Ratio of Frequencies." *Annals of Human Genetics* 20(4), 309-311 (1956). [doi:10.1111/j.1469-1809.1955.tb01285.x](https://doi.org/10.1111/j.1469-1809.1955.tb01285.x).
3. Harold Jeffreys. "An Invariant Form for the Prior Probability in Estimation Problems." *Proceedings of the Royal Society A* 186(1007), 453-461 (1946). [doi:10.1098/rspa.1946.0056](https://doi.org/10.1098/rspa.1946.0056).
4. David Blackman and Sebastiano Vigna. "Scrambled Linear Pseudorandom Number Generators." *ACM Transactions on Mathematical Software* 47(4), Article 36, 1-32 (2021). [doi:10.1145/3460772](https://doi.org/10.1145/3460772).
5. Harbor Framework. "Terminal-Bench 2.0," source repository README at commit `2fd12b88aafdd04a52c298e3940bcb189f9766d6` (accessed 2026-07-15). [Exact source](https://github.com/harbor-framework/terminal-bench-2/blob/2fd12b88aafdd04a52c298e3940bcb189f9766d6/README.md).
6. OpenAI. "Introducing SWE-bench Verified" (2024). [Primary source](https://openai.com/index/introducing-swe-bench-verified/).
7. OpenAI. "Why we no longer evaluate SWE-bench Verified" (2026). [Primary source](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/).
8. OpenAI. "Separating signal from noise in coding evaluations" (2026). [Primary source](https://openai.com/index/separating-signal-from-noise-coding-evaluations/).
