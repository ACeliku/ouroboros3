# Phoenix Ouroboros3 Cutover

Status: active.

`B:\ouroboros3` is the active Phoenix volume. Its canonical private remote is
<https://github.com/ACeliku/ouroboros3>, and the exact first-push commit is
`018040c3bec41c6486024263ad19756121e2c941`.

`B:\MythiPiPhonenix` is the write-frozen v1 archive. Its final notice anchor is
`c9b13cfc621f8464a7d32ce84f34f9da356bb001`, whose sole parent is imported
source commit `a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`. The private GitHub
repository is archived; no further writes or history rewrites are authorized.

GitHub Actions run `29576202530`, attempt 2, passed on the exact first-push
commit after source verification, all tests, and the default verifier chain.
The earlier failed repository run and attempt 1 of the canonical run remain
recorded as L2 ordering errors. The canonical receipt is
`packets/kp-009-cutover/evidence/cutover-receipt.json`.

PhoenixVault now defaults to `B:\ouroboros3` and remains a disposable,
non-authoritative projection. Claude session memory was not updated because no
admitted connector was available.

The E1-064 measurement lane remains unsigned. Live freeze and spend authority
remain pending, and this cutover made zero model, provider, worker, Docker,
experiment, benchmark, or live OMP requests. Raw HTTP usage remains `unknown`.

## CLAIMS

- Ouroboros3 is the active Phoenix volume with successful hosted verification.
- v1 is bound by an executable private archive lock and exact final anchor.
- S8 changes no measurement-lane or live-spend authority.

## EVIDENCE

- GitHub Actions run `29576202530` on `018040c3bec41c6486024263ad19756121e2c941`.
- v1 anchor `c9b13cfc621f8464a7d32ce84f34f9da356bb001` and GitHub archive state.
- `packets/kp-009-cutover/evidence/cutover-receipt.json` and its document bindings.
