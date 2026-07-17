# Receipt-Bound Artifact Transfer

## Status and claim boundary

This document is the canonical design note for Phoenix's proposed
artifact-transfer experiment. It is a preregistered scientific object and not
an empirical result. Phoenix has not yet generated the frozen artifact bank,
admitted a common recipient contract, admitted a second benchmark, or executed
matched, crossed, or null recipient arms.

The intervention is **receipt-bound artifact transfer** or **externalized
specialist information**. It is not access to, transplantation of, or
measurement of hidden chain of thought.

## Separate objects

Five objects must not be conflated.

1. A **task** is the frozen benchmark problem, checkpoint, and verifier.
2. A **specialist artifact** is a bounded task-specific information object
   generated under one frozen Luna `phoenix_scout` contract.
3. A **recipient solution** is the fresh patch, answer, or command sequence
   produced by a recipient after receiving its assigned context condition.
4. A **raw archive** preserves the artifact, recipient output, transcript,
   receipts, verifier outcome, usage, costs, exclusions, and replay material.
5. A **tensor cell** is a derived effect-and-uncertainty summary over tasks. It
   references evidence by stable IDs and hashes and contains no solution text.

For a fixed benchmark `b`, categorical recipient system `m`, and effort `e`, a
first-stage cell is conceptually:

```text
T[b, m, e] = {
  matched_vs_crossed_artifact_specificity,
  matched_vs_null_total_context_effect,
  crossed_vs_null_nonspecific_context_effect,
  complete_cost_contrasts,
  uncertainty
}
```

The tensor is therefore an analysis projection, not an artifact bank and not a
solution corpus. The canonical evidence remains in immutable archives.

## Artifact contract

The Luna `phoenix_scout` contract is read-only and never selects the final
strategy. A conforming artifact may contain:

- task diagnosis and relevant facts;
- constraints and likely failure modes;
- evidence handles or bounded observations;
- candidate hypotheses and suggested checks;
- explicit uncertainty and unresolved gaps.

It must not contain:

- protected tests or verifier outputs;
- reward or outcome information;
- a finished patch or final executable answer;
- a final command sequence selected as the solution;
- hidden-chain-of-thought claims.

An artifact that contains a complete answer is a different intervention. It
must be labeled answer or oracle-context injection rather than specialist-
information transfer.

Each admitted artifact must bind artifact ID, task and benchmark identity,
checkpoint, donor policy and exact implementation, actual receipt route,
contract hash, repository commit, content hash, token count, provenance, and
archive disposition. Artifact generation cost remains part of single-use
product cost even when the experiment reuses one immutable artifact across
recipient cells.

## Policy joints

A policy joint is a controller-visible decision rule in the harness. It is not
synonymous with tool use or a model name.

| Joint | Decision surface | Example controlled change |
|---|---|---|
| D1 Context admission | content, selection, ordering, exclusions | no artifact versus task-matched artifact |
| D2 Worker instructions | role contract and objective | evidence-oriented versus plan-oriented contract |
| D3 Model routing | provider/model route | fixed model versus task-feature routing |
| D4 Effort routing | reasoning budget | fixed effort versus task-feature effort |
| D5 Tool authority | admitted host tools | minimal tools versus one additional tool |
| D6 Budgets | context, output, requests, cost | one prospectively changed budget |
| D7 Topology and agent selection | delegation, profile, fan-out, persistence | no worker authority versus admitted delegation |
| D8 Disposition | accept, verify, repair, escalate | fixed verification versus one bounded repair |
| D9 Session and cache | fresh/persistent state and reuse | fresh session versus an admitted persistence rule |

`Use Terra` is a model factor value. `Route between Luna and Terra using frozen
task features` is a model-routing policy. Similarly, `high` is an effort value,
while a rule selecting medium or high is an effort-routing policy.

A causal comparison changes one joint while holding the others fixed. If
context, routing, tools, and verification change together, the estimand belongs
to a product bundle. The completed native-Codex-versus-adaptive-OMP pilot has
that bundle interpretation and does not isolate delegation.

## First causal intervention

The first artifact experiment changes only D1 context admission within each
recipient cell:

```text
matched: Task A + immutable Artifact A
crossed: Task A + genuine Artifact B
null:    Task A + no specialist artifact
```

The crossed mapping is a deterministic reward-blind derangement of genuine
artifacts within the frozen benchmark task set. It prevents a task from
receiving its own artifact while matching provenance, schema, and donor style
without synthesizing a weak placebo.

The primary contrast is matched versus crossed. It asks whether task-specific
semantic content adds value beyond receiving a genuine structured artifact.
Matched versus null is the secondary total-context contrast. Crossed versus
null is the secondary nonspecific context, priming, or negative-transfer
contrast.

If matched and crossed improve equally over null, the result does not establish
task-specific information value. If matched beats crossed, the admitted
artifact content carried task-specific downstream value. If crossed is worse
than null, negative transfer must remain explicit rather than being folded into
the primary effect.

Within a recipient cell, task, checkpoint, recipient contract, tools, effort,
budget, verifier, stopping rule, and disabled delegation remain fixed. Arm
order may be randomized prospectively, but no recipient may see another arm's
output, artifact assignment, reward, or verifier result.

## Recipient factors and domains

The candidate grid contains categorical recipient labels Luna, Terra, and Sol
and a separate effort factor low, medium, high, and xhigh. These labels do not
establish a capability ordering. Tariffs do not establish capability either.

D3 and D4 are operational policy dimensions, but they are **not** the changed
joint in this experiment. They define recipient cells in which the same D1
contrast is repeated. A matched Terra-high outcome must be compared with its
crossed and null Terra-high outcomes, not directly with Sol-low null and called
a context effect.

Configured profiles and historical receipts currently cover only specific
role/model/effort bundles. Until one identical bounded recipient contract and
authority surface is prospectively admitted and its actual route is verified,
cells must be labeled recipient-system bundles rather than pure model effects.
Silent fallback, effort coercion, profile drift, or model substitution excludes
a cell.

One benchmark supports no domain-transfer claim. Two independently admitted
benchmarks can support only two-domain consistency or reversal of the same
contrast. They do not establish broad benchmark transfer. Task categories
inside one benchmark are descriptive strata, not additional benchmarks.

## Estimands and experimental unit

Task is the independent unit. The three conditions and repeated recipient cells
within a task are correlated observations, not additional independent samples.
Execution count must never be presented as sample size.

The frozen contrast order is:

1. matched versus crossed artifact specificity;
2. matched versus null total context effect;
3. crossed versus null nonspecific context effect.

Binary verified reward, complete-cost components, and cost-accuracy frontier
displacement remain separate. Cell summaries report raw paired counts, exact
inference where applicable, explicit zero-cell handling, and uncertainty.
Multiple recipient cells require prospectively frozen multiplicity control or
an omnibus task-blocked analysis. Screening outcomes may select sparse cells
only under a frozen rule and only fresh tasks may supply confirmation.

**Artifact-effort substitution** is descriptive evidence that a lower-effort
matched cell reaches or exceeds a prespecified higher-effort null accuracy while
meeting its cost condition. **Crossover** means the sign or ordering of artifact
specificity differs across effort levels or recipient systems. Neither term
assumes effort monotonicity or capability ordering.

Downstream information value excludes donor-generation cost and asks whether
the already generated artifact helps the recipient. Single-use product value
charges the full artifact-generation cost. Experimental reuse may not be
amortized into a deployment claim.

## Research sequence

The program advances through distinct claims:

1. **Artifact transfer:** does task-specific external information causally help?
2. **Recipient utilization:** which categorical systems and efforts can use it?
3. **Artifact-effort substitution:** what fixed-effort outcome can an artifact
   replace, at what complete cost?
4. **Policy transfer:** does a later controlled donor-policy or representation
   joint produce artifacts with consistent lift across recipients and domains?
5. **Heritability:** can a later fine-tuning carrier preserve useful information
   that was first demonstrated through explicit context?

The fixed-donor first experiment reaches only stages 1-3. Policy transfer needs
a later donor-policy or representation intervention. Heritability needs a
separate fine-tuning experiment and is outside the current independent
implementation.

## Current boundary

Phase 2 and the ten-task product pilot are complete. They demonstrate pairing,
replay, complete-cost decomposition, exclusions, and adaptive telemetry. They
do not contain artifact-transfer arms and cannot answer whether any worker
artifact was counterfactually necessary.

Before live artifact evidence, Phoenix still requires a zero-request simulator,
artifact and recipient schemas, deterministic crossed mapping, canonical
projection, hostile tests, route census, exact committed live protocol, and
separate owner approval. A second benchmark and any new recipient profile are
independent owner gates.

## CLAIMS

- Tensor cells contain derived causal contrasts, costs, and uncertainty, not task solutions.
- The first proposed experiment changes only D1 artifact-context admission within each recipient cell.
- Model and effort are categorical recipient factors in that experiment, not assumed capability ranks.
- Agent selection, routing, delegation, verification, repair, and donor representation remain separate policy joints for later controlled experiments.
- A fixed donor can test artifact transfer but cannot establish policy transfer or heritability.

## EVIDENCE

- Policy dimensions: `docs/roadmap.md`.
- Driver and RSI authority: `docs/constitution.md`.
- Scout boundary: `.omp/agents/phoenix_scout.md`.
- Final product-pilot evidence: `knowledge-packets/kp-002-delegation-economics/evidence/paper-product-pilot-projection-v1/manifest.json` and derived summaries.
- Frozen documentation protocol: `config/e1-artifact-transfer-documentation-successor-043.json`.
