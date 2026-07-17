---
name: phoenix-think
description: Evidence-first reasoning workflow for uncertain, cross-component, high-blast-radius, or multi-strategy work in MythiPiPhonenix. Use when the Driver must localize behavior, freeze a verifier, compare credible approaches, run an experiment, or make an auditable decision; skip it for obvious low-risk DIRECT edits.
---

# MythiPiPhonenix Think

Read `constitution.md`, the current packet, and the exact implementation
surface before acting. Use `references/pipeline.md` for artifact templates and
tier-specific detail.

## Classify

Choose the smallest sufficient tier:

- `DIRECT`: one reversible path and an obvious verifier.
- `LOCALIZE`: behavior, ownership, or the acceptance test is unclear.
- `THINK`: at least two credible strategies remain after localization.
- `EXPERIMENT`: the outcome is scientific evidence or changes RSI protocol.

State why the cheaper tier is insufficient whenever escalating.

## Freeze evidence before implementation

For non-DIRECT work, create or resume a packet. Record:

1. the observed problem;
2. the hypothesis;
3. the cheapest disconfirming test;
4. hard gates and forbidden moves;
5. expected files and blast radius.

Do not let implementation redefine the verifier.

## Seek independent disagreement only when useful

Use delegated agents for distinct evidence roles, not headcount:

- `phoenix_scout` identifies the implicated surface with Luna at medium effort;
- `phoenix_implementer` performs only the already-selected bounded change with
  Luna at high effort;
- `phoenix_falsifier` attacks the leading causal model with Terra at high effort;
- `phoenix_test_adversary` searches for missing valid cases against the frozen
  verifier with Terra at high effort;
- `phoenix_record_auditor` checks claims against raw results with Terra at high
  effort.
- `phoenix_omp_specialist` diagnoses difficult OMP-specific runtime, extension,
  routing, telemetry, or cache issues with Luna at max effort after direct use
  of the pinned documentation is insufficient.

These exact agent types are mandatory when their work-class trigger applies and
must pass `.omp/extensions/delegation-gate.ts`. Do not delegate authority checks
or create agent chains merely to demonstrate delegation. The governed RPC
runtime attests results with fail-closed controller receipts; native `task`
results carry none, so label every worker result unattested unless it carries a
verified controller execution receipt. Unattested results may guide inspection
but cannot support final claims or automatic fan-out. Generic or inherited
agents are rejected.

Same-model agents with related prompts are correlated evidence. Execution is
the independent vote.

## Act empirically

Follow `HYPOTHESIS -> IMPLEMENT -> OBSERVE -> CLASSIFY`. Run the smallest test
first, then the relevant regression suite. Grade prediction deviation Level
0-3 and persist surprises, including verifier failures.

Stop for owner judgment only when values, irreversible external effects,
constitutional changes, or scope-expanding tests require it.

## Close

Validate the repository, update structured claims and state atoms, and write a
short `SUMMARY.md`. Every conclusion maps to a file, command, test log, owner
requirement, or primary source.
