# Phoenix on Ouroboros3

Ouroboros3 is the clean active-volume candidate for Phoenix, a governed
research harness optimizing:

```text
verified task accuracy / complete task cost
```

The build is governed by
[`i-think-the-repository-typed-harbor.md`](i-think-the-repository-typed-harbor.md).
The v1 repository at `B:\MythiPiPhonenix` is a read-only archive bound by
[`archive.json`](archive.json); code and evidence enter this repository only
through recorded provenance in [`PORT-MANIFEST.json`](PORT-MANIFEST.json).

Phase C is intentionally retained as a sealed blocked result. Its workspace
sanitizer repair will be implemented and reverified prospectively in this
repository before any Phase D model request.

The repository is currently in S0 bootstrap. The package scripts are explicit
stage placeholders until executable verification is introduced in S1 and the
harness enters in S4. Passing a placeholder is not scientific evidence; the
frozen S0 verifier is recorded in the active foundation packet.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run verify
```
