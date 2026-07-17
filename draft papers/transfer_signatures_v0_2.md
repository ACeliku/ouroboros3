# Distill the Mechanism, Not Just the Outcome

## Status

Draft v0.2 should currently be read as a methods, hypothesis, preregistration, and pilot document. Phoenix does not yet support an empirical transfer-signature result. The current implementation supports:

- paired measurement and replay;
- exact discordance accounting;
- reproducible exact-power, zero-cell, and scenario-recovery simulations;
- an additive canonical product-pilot projection with stable treatment IDs and exact implementation versions;
- product-bundle pilot observations on TB2.1;
- bounded cost decomposition and delegation telemetry;
- a zero-request matched/crossed/null artifact instrument whose frozen design search selected no live candidate;
- proposed external experiments.

It does not yet support:

- a measured transfer signature;
- a validated capability slope over independent within-family model rungs;
- a second admitted benchmark for transfer claims;
- heritability or filtered-RSI evidence.

The companion `lift_tensor_methods.md` is the methods core or supplement for this draft. The longer paper should carry the broader hypotheses and empirical program rather than duplicate the full statistical appendix.

Phoenix retains `terminal-bench-2.1` as its frozen internal benchmark identifier. The exact source commit used by the cohort identifies itself upstream as Terminal-Bench 2.0 and invokes `terminal-bench@2.0` [5]. `TB2.1` in this draft therefore denotes the Phoenix evidence identifier bound to that commit, not a verified upstream 2.1 release name.

## Abstract

Harness research often reports outcomes without isolating mechanism. This draft proposes a different unit of analysis: the **transfer signature** of a policy, defined over a tensor of paired policy lifts by policy, model or effort cell, and benchmark. The goal is not to reward arbitrary benchmark gains, but to identify which policy effects survive transfer and therefore deserve causal interpretation and, potentially, downstream distillation.

The current Phoenix evidence is intentionally narrower than that goal. One bounded context-management observation shows zero measured accuracy lift and a 77% provider-cost reduction on an internal relational fixture, with complete task cost unknown. The completed ten-task TB2.1 product pilot is adaptive 9/10 versus native 8/10, with $n_{10}=2$, $n_{01}=1$, and exact two-sided McNemar $p=1.0$. That pilot is a product-bundle comparison, not a delegation mechanism estimate, and it is not a transfer-signature result. Reproducible scenario simulations demonstrate the statistical machinery and show that only the frozen $8\times3\times3$ design with 80 pairs per cell passes every preregistered recovery gate; this is a design diagnostic, not empirical transfer evidence. This draft therefore frames the tensor, its estimands, the first receipt-bound artifact-transfer intervention, and the future experiments required to make a genuine empirical transfer claim.

## 1. Why this paper is narrower than its title

The motivating idea is that recursive self-improvement should eventually select for **mechanisms** that generalize, not merely for traces that happened to win on a benchmark. But that idea is currently a hypothesis. The independent implementation can justify a measurement instrument and a pilot update; it cannot yet justify a claim that transfer signatures have been measured, that policy-level generality is heritable through distillation, or that filtered-RSI beats outcome-filtered RSI.

Knowledge distillation [6] and policy distillation [7] establish adjacent ways to transfer predictions or policies into student networks, but neither tests whether a Phoenix-style cross-cell policy signature is heritable. Goedel machines [8], the Darwin Godel Machine [9], and AIDE [10] provide distinct theoretical or empirical precedents for self-modification and code-space search; they do not establish the hypotheses in this paper. Taskonomy [11] demonstrates that structured task-transfer maps also predate this proposal in another domain. This draft therefore makes no literature-priority claim for "transfer signatures" or policy-level curation; its contribution target is the specific paired, costed measurement definition and preregistered falsifiers.

This matters because several stronger conclusions would currently be overclaims:

- native Codex versus adaptive OMP is a product-bundle comparison, not a causal estimate of delegation;
- Sol medium versus high or xhigh is an effort axis, not a validated model-capability axis;
- TB2.1 task categories are strata, not independent benchmarks;
- a policy with $L=0$ may or may not yield trainable capability signal; that is a hypothesis, not a deduction;
- verification may remain complementary across model generations, but permanence is not established.

## 2. Core measurement proposal

For a policy $p$, baseline policy $p_0$, model or effort cell $m$, benchmark $b$, and paired task $t$, let the verifier-disposed outcome be $Y_{pmt} \in \{0,1\}$ and complete task cost be $C_{pmt}$.

The long-run object is a tensor over policy, model or effort, and benchmark, but the paper separates several estimands rather than pretending they are one thing:

- marginal arm success probabilities;
- marginal logit lift;
- paired discordance odds ratio from $n_{10}/n_{01}$ with exact McNemar inference [1];
- headroom-normalized lift;
- log ratio of mean complete costs and component costs;
- descriptive cost-accuracy frontier displacement.

The paired discordance odds ratio is not the same estimand as the marginal logit lift. Both should be reported. The companion method freezes a Haldane-style finite reporting correction [2] for a zero discordant cell and a separate Jeffreys-motivated marginal sensitivity [3], while keeping exact inference on raw discordant counts and neither correction in the primary estimand.

The tensor contains derived effects, costs, and uncertainty, not task solutions. Specialist artifacts, recipient-produced candidates, transcripts, receipts, verifier outcomes, and usage remain in immutable archives and are referenced by IDs and hashes. The proposed intervention is receipt-bound externalized specialist information, not hidden chain-of-thought access or transplantation.

## 3. What Phoenix currently demonstrates

Phoenix currently demonstrates instrumentation, not transfer.

### 3.1 V6 observation

The corrected V6 observation is not a TB2.1 cell and not a cross-model result. V6 used Luna on an internal relational fixture. The measured effect was a 77% reduction in provider cost, with complete task cost unknown. That supports a bounded efficiency observation only.

### 3.2 Product pilot

The frozen product pilot is a completed ten-task TB2.1 cohort:

- adaptive 9/10 versus native 8/10;
- concordant counts $n_{11}=7$, $n_{00}=0$;
- discordant counts $n_{10}=2$, $n_{01}=1$;
- exact two-sided McNemar $p=1.0$.

This pilot supports only a bounded statement that Phoenix can run paired, replayable product comparisons with complete normalized cost projections on admitted pairs. It does not support a general product winner, a delegation mechanism claim, or a transfer claim.

The canonical projection reports mean normalized complete cost of `$0.35658012` adaptive versus `$0.4027934` native, a ratio of `0.8852680307`. Four adaptive pairs used no workers, eight admitted children were observed, and three product-bundle losses remain preserved. Actual subscription spend and worker counterfactual necessity remain unknown. These completed pilot values remain descriptive and underpowered.

## 4. What a genuine transfer-signature result would require

An empirical transfer-signature paper requires more than a pilot bundle comparison.

### 4.1 Artifact-context specificity

The first near-term comparison changes only context admission. One immutable receipt-verified Luna `phoenix_scout` artifact is generated per task. For each fixed recipient-system and effort cell, fresh recipients run with delegation disabled under three conditions:

- matched: the task receives its own specialist artifact;
- crossed: the task receives a genuine artifact from another task under a reward-blind deterministic derangement;
- null: the task receives no specialist artifact.

Matched versus crossed is primary because it distinguishes task-specific information from generic structure, style, priming, or token volume. Matched versus null and crossed versus null remain secondary. Donor policy, task, checkpoint, recipient contract, tools, effort, budget, verifier, and stopping rule stay fixed within a cell. The artifact may contain bounded evidence, constraints, hypotheses, suggested checks, uncertainty, and unresolved gaps, but not protected tests, verifier results, rewards, a finished patch, or a selected final command sequence.

Luna, Terra, and Sol are categorical recipient systems; low, medium, high, and xhigh are a separate effort factor. Neither axis is a validated capability ladder. A fixed donor permits claims about artifact transfer and recipient utilization only, not policy transfer. The canonical artifact design is `knowledge-packets/kp-002-delegation-economics/design/artifact-transfer.md`; the E1-055 benchmark/joint/Pi boundary is in `design/e1-055-benchmark-readiness.md` in the same packet. No live matched, crossed, or null result currently exists.

E1-044 implements the strict schemas, reward-blind derangement, task-blocked analysis, hostile synthetic checks, route and cost census, and frozen screening/confirmation simulator. Its 81,920 retained design-scenario replicates select no live candidate. Even the largest 1,440-execution candidate misses the frozen recipient-window selection, recipient-window confirmation, and crossed-harm gates. The route census also admits zero of twelve recipient cells under one common contract. These are prospective design and implementation findings, not artifact-transfer outcomes, and the frozen recommendation forbids a live screen without a new owner-approved prospective design.

E1-055 then separates D1 context from D2-D9 instructions, routing, effort, tools, budgets, delegation topology, verification/repair, and state reuse; model and effort remain factors unless a rule selects them. It demonstrates one dependency-free observation contract against local TB2.1- and SWE-bench-shaped base/reference/oracle fixtures and simulates a three-arm shared-null advisory design with task-level clustering, exact McNemar, Holm adjustment, fresh confirmation, and complete-cost uncertainty. Its manifest `b5350d45de762068f15aecbf684c02cae1792e1fe35e4b070a3b1a51855c88e8` records zero model/provider requests, Docker runs, benchmark runs, dependencies, and empirical results. This is methods conformance, not a second benchmark result.

### 4.2 Delegation mechanism isolation

A distinct same-runtime null-versus-treatment design may later change delegation availability alone:

- null: governed Sol with the same controller, task tools, effort, budget, and verifier, but no worker launch authority;
- treatment: governed Sol with adaptive admitted delegation;
- all other factors fixed.

Native Codex is not the right null for that mechanism claim.

### 4.3 Model and effort axes

Configured profiles and historical receipts currently establish only specific role/model/effort bundles, not one common recipient contract across a twelve-cell grid. Any future cell must verify its actual runtime model and effort and reject fallback, coercion, or profile drift. If authority or contracts differ, results are recipient-system bundles rather than pure model effects. Pricing alone is not capability ordering; report categorical model-specific cells and effort sensitivity unless independent rung evidence is later admitted.

### 4.4 Benchmark axis

A transfer claim needs at least one genuinely distinct second benchmark with a cheap executable verifier. TB2.1 strata are useful for prespecified subgroup analysis, but they are not independent benchmarks. Even with two admitted domains, the first artifact experiment can claim only two-domain consistency or reversal, not broad benchmark transfer.

The completed E1-056 source/data census fetched only the official SWE-bench tag v4.1.0/commit `726c5461e2ef52d83cf1ea2107870a8bb3328d57` [12] and Verified revision `c104f840cc67f8b6eec6f759ebc8b2693d585d4a` [13]. A full-frame reward-blind hash rank selected `django__django-14631` for plumbing. E1-057 then froze a true no-patch adapter, resolved linux/amd64 image digest `sha256:d94b6b8f16628752c95ddbbd97a303a905c3b6b695f49e83efdbb5e50979e2d3`, and pulled it once. Host-side candidate materialization failed before any container, verifier, reward, model request, or benchmark score. The retained `INFRA_EXCLUDED` record is therefore an implementation exclusion, not a benchmark observation; SWE-bench remains unadmitted.

Verified was introduced as a 500-task human-reviewed subset [14], but OpenAI's February 2026 audit concluded that faulty tests and contamination make it unsuitable as a frontier capability endpoint [15]. Its value here is reproducible plumbing and historical comparability. SWE-bench Pro is not an automatic replacement: its paper describes a newer long-horizon benchmark [17], while OpenAI's July 2026 audit reports widespread defects there as well [16]. Phoenix must prospectively audit task quality, licensing, verifier validity, contamination risk, runtime, and cost before admitting Pro or any other second domain.

## 5. Hypotheses, not deductions

The larger research program still contains meaningful hypotheses. They should remain hypotheses until data exist.

### 5.1 Mechanism-level filtering

A reasonable hypothesis is that traces from flatter transfer signatures are better distillation inputs than traces from spiky signatures. The current implementation does not test that hypothesis.

### 5.2 Heritability

The claim that policy-level generality is heritable through trace distillation is the single load-bearing empirical hypothesis of the broader theory. It should remain preregistered, falsifiable, and external-facing until a resourced group runs the required training experiment.

### 5.3 Verification residue

The claim that verification and environment access remain complementary while upstream policies are absorbed is a named prediction, not a settled theorem. It should be carried with explicit falsifiers.

## 6. Proposed experiments

The long paper should keep the following as executable proposals unless and until real data exist.

### Experiment A: powered mechanism or product cell

Run one prospectively frozen powered TB2.1 cell after the ten-task pilot is finished, the full 89-task census is complete, and $N$ is chosen by simulation. The pilot must not be silently extended into the powered cohort.

### Experiment B: heritability test

Generate matched-volume trace corpora from a flatter-signature policy and a spikier-signature policy, fine-tune equal base models, and compare held-out-domain generalization. This experiment is outside the current independent Phoenix implementation.

### Experiment C: filtered versus unfiltered RSI

Compare an outcome-filtered loop with a mechanism-filtered loop in a resourced outer-optimization environment. This is also outside the current independent Phoenix implementation.

## 7. Appendix A reproduced methods evidence

The previously missing simulation program has been recreated without third-party dependencies and frozen before output. Protocol revision 4 has canonical SHA-256 `1841b5ac43c7a896e4bf0c0c9f45cbc74c333621cf0dd4a7b0fe90f3792ebd1e`; the environment lock fixes Node `v22.14.0` and V8 `12.4.254.21-node.22`. The implementation includes analytically checkable unit tests, seed `1592639710`, 4,096 `xoshiro128**` replicates from the Blackman-Vigna generator family [4] per recovery design, retained raw output, and deterministic regeneration:

```text
npm run paper:analysis:test
npm run paper:analysis:regenerate
```

The exact McNemar-power table shows that 89 pairs yield power from 0.3133 to 0.9513 across the four frozen scenarios, so the 89-task census is not itself a generally powered protocol. The zero-cell table quantifies the corresponding boundary risk. In the recovery simulation, only `precision_8x3x3_n80` passes every preregistered scenario gate; both `2x2x2` designs remain materialization-only regardless of their metrics.

The complete tables are reproduced in the companion methods core and generated at `knowledge-packets/kp-002-delegation-economics/evidence/lift-tensor-simulation-v1/appendix-a.md`. Raw metrics and a source-bound manifest are retained beside them. The manifest hash is `513fbfeadc57ae0796c8515e102aa9c4f22369fd8b4f3862e2668dbb4559d6af`, and a second invocation verified every output byte. These results constrain future design claims but do not establish an empirical transfer signature or select a powered cohort from the current pilot. The passing `8x3x3`, 80-pair-per-cell design entails 5,760 paired task-cell observations and still more arm executions; it is infeasible at Phoenix's observed one-to-three valid pairs per day and is not the active collection plan. The active sequence is one plumbing task, then a small screen, then sparse fresh-task confirmation only if integrity and advisory value justify it.

## 8. Appendix B implementation boundary

Earlier drafts overstated generic materialization. The legacy SQLite boundary still lacks `benchmark_domain`, still lacks generic benchmark x model x policy materialization, and still uses `policy_version_id` in a way that mixes treatment semantics with implementation successors. E1-055 now supplies a prospective D1-D9 registry that separates stable treatment IDs from implementation versions, but it does not retroactively alter legacy rows or create empirical tensor cells.

Phoenix now adds a rebuildable paper-facing projection rather than forcing product runs into those legacy rows. Each admitted arm row binds pair, task, Terminal-Bench 2.1 identity, explicitly unprespecified stratum, stable product-bundle policy ID, exact successor ref and hash, driver and receipt-backed worker bundle, effort, checkpoint, verifier hashes, reward, complete-cost components, run commit, and archive replay. Failed and superseded attempts remain in a separate reference-and-hash projection.

This is canonical materialization for the product pilot only. It is not generic tensor materialization, does not create a second hand-maintained truth, and does not populate a benchmark-transfer axis.

## 9. Claim boundary

An honest current claim set is:

- a methods-and-pilot publication is feasible with the present implementation; Phase 2, the final ten-pair projection, statistical correction, reproducible simulations, canonical product-pilot materialization, and the zero-request artifact instrument are implemented, while publication remains unauthorized;
- a measured transfer signature is not yet supported;
- artifact transfer and recipient utilization are preregistered targets with no current matched/crossed/null model evidence and no E1-044 live design selected;
- benchmark parity currently means synthetic adapter-shape conformance, a pinned E1-056 source/data census, and a preserved E1-057 pre-container exclusion; SWE-bench Verified remains license-risk-ratified for private plumbing only, unadmitted, and unexecuted;
- heritability and filtered-RSI evidence are outside the present independent implementation and remain proposed external experiments.

## 10. Reference status

References [1]-[17] were checked against primary publisher, author, preprint, conference, exact source-repository, dataset, or official audit pages on 2026-07-15. That check establishes bibliographic identity and adjacent prior art only. It does not establish novelty, validate Phoenix's hypotheses, or turn an externally reported result into Phoenix evidence. The benchmark's project-local 2.1 identifier and upstream 2.0 label remain explicitly distinguished. Publication or external submission is not authorized from this repository state.

## References

1. Quinn McNemar. "Note on the Sampling Error of the Difference Between Correlated Proportions or Percentages." *Psychometrika* 12, 153-157 (1947). [doi:10.1007/BF02295996](https://doi.org/10.1007/BF02295996).
2. J. B. S. Haldane. "The Estimation and Significance of the Logarithm of a Ratio of Frequencies." *Annals of Human Genetics* 20(4), 309-311 (1956). [doi:10.1111/j.1469-1809.1955.tb01285.x](https://doi.org/10.1111/j.1469-1809.1955.tb01285.x).
3. Harold Jeffreys. "An Invariant Form for the Prior Probability in Estimation Problems." *Proceedings of the Royal Society A* 186(1007), 453-461 (1946). [doi:10.1098/rspa.1946.0056](https://doi.org/10.1098/rspa.1946.0056).
4. David Blackman and Sebastiano Vigna. "Scrambled Linear Pseudorandom Number Generators." *ACM Transactions on Mathematical Software* 47(4), Article 36, 1-32 (2021). [doi:10.1145/3460772](https://doi.org/10.1145/3460772).
5. Harbor Framework. "Terminal-Bench 2.0," source repository README at commit `2fd12b88aafdd04a52c298e3940bcb189f9766d6` (accessed 2026-07-15). [Exact source](https://github.com/harbor-framework/terminal-bench-2/blob/2fd12b88aafdd04a52c298e3940bcb189f9766d6/README.md).
6. Geoffrey Hinton, Oriol Vinyals, and Jeff Dean. "Distilling the Knowledge in a Neural Network." arXiv:1503.02531 (2015). [Primary preprint](https://arxiv.org/abs/1503.02531).
7. Andrei A. Rusu et al. "Policy Distillation." arXiv:1511.06295 (2015; revised 2016). [Primary preprint](https://arxiv.org/abs/1511.06295).
8. Juergen Schmidhuber. "Goedel Machines: Self-Referential Universal Problem Solvers Making Provably Optimal Self-Improvements." arXiv:cs/0309048 (2003; revised 2006). [Primary preprint](https://arxiv.org/abs/cs/0309048).
9. Jenny Zhang, Shengran Hu, Cong Lu, Robert Lange, and Jeff Clune. "Darwin Godel Machine: Open-Ended Evolution of Self-Improving Agents." arXiv:2505.22954 (2025; revised 2026). [Primary preprint](https://arxiv.org/abs/2505.22954).
10. Zhengyao Jiang et al. "AIDE: AI-Driven Exploration in the Space of Code." arXiv:2502.13138 (2025). [Primary preprint](https://arxiv.org/abs/2502.13138).
11. Amir R. Zamir et al. "Taskonomy: Disentangling Task Transfer Learning." *Proceedings of CVPR*, 3712-3722 (2018). [Primary conference copy](https://openaccess.thecvf.com/content_cvpr_2018/html/Zamir_Taskonomy_Disentangling_Task_CVPR_2018_paper.html).
12. SWE-bench. "SWE-bench evaluation harness," tag v4.1.0, commit `726c5461e2ef52d83cf1ea2107870a8bb3328d57` (2025). [Exact source](https://github.com/SWE-bench/SWE-bench/tree/726c5461e2ef52d83cf1ea2107870a8bb3328d57).
13. Princeton NLP. "SWE-bench Verified," dataset revision `c104f840cc67f8b6eec6f759ebc8b2693d585d4a` (2025). [Exact dataset revision](https://huggingface.co/datasets/princeton-nlp/SWE-bench_Verified/tree/c104f840cc67f8b6eec6f759ebc8b2693d585d4a).
14. OpenAI. "Introducing SWE-bench Verified" (2024). [Primary source](https://openai.com/index/introducing-swe-bench-verified/).
15. OpenAI. "Why we no longer evaluate SWE-bench Verified" (2026). [Primary source](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/).
16. OpenAI. "Separating signal from noise in coding evaluations" (2026). [Primary source](https://openai.com/index/separating-signal-from-noise-coding-evaluations/).
17. Xiang Deng et al. "SWE-Bench Pro: Can AI Agents Solve Long-Horizon Software Engineering Tasks?" arXiv:2509.16941 (2025). [Primary preprint](https://arxiv.org/abs/2509.16941).
