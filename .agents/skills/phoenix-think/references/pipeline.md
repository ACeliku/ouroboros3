# Pipeline Reference

## LOCALIZE packet additions

In `checkpoint.md`, record:

```markdown
## Localization
- Behavior:
- Implicated files:
- Existing coverage:
- Smallest acceptance test:
- Confidence: high | medium | low
- Credible strategies remaining:
```

## Frozen verifier contract

```markdown
## Verifier
- Hard gates:
- Acceptance tests:
- Forbidden moves:
- Success evidence:
```

## THINK strategy record

For each strategy record thesis, expected files, predicted failure modes,
required tests, cheapest disconfirmation, reversibility, and rejection reason.
Rank by falsifiability, blast radius, reversibility, and testability.

## EXPERIMENT preregistration

Record experiment identity, frozen protocol hash, baseline, controls,
independent unit, effect threshold, stopping rule, promotion authority, and
what outcome would falsify the governing model.

## Observation

Capture exact commands and exit codes. Separate candidate failure,
infrastructure failure, verifier failure, and protocol failure. Never turn a
missing verdict into reward zero without evidence that the verifier stood up.

## Deviation grade

- L0: prediction matched.
- L1: local deviation, causal model survives.
- L2: significant causal-model update.
- L3: governing model or strategy was wrong.
