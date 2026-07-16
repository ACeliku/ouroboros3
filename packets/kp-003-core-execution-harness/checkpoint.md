# S4a Core Execution Harness Checkpoint

## Authority

The owner-approved build charter admits the S4a core execution modules and
their tests after S3 review. `AGENTS.md`, `constitution.md`, `STATE.json`, the
closed S3 packet, exact v1 contracts, and the S4 charter text were read before
this packet was opened. The source volume remains read-only at commit
`a2e4c1950aaf0a1f302c891ae292d18ef8d517f5`.

This packet closes one milestone only: S4a core execution. It does not open a
measurement lane, execute a live OMP session, admit S4b governance modules
other than one forced dependency, or import the S5 knowledge corpus.

## Classification

- `artifact`: pinned v1 module, test, and fixture bytes.
- `observation`: executable source tests and dependency/path probes.
- `claim`: a verifier-backed statement below.
- `owner_requirement`: charter ordering, port rule, zero-request boundary, and
  source read-only law.
- `verifier_finding`: closure drift, an undeclared dependency, a broadened
  adaptation, a live request, or a concealed donor-test exclusion.

## Prior Art

Five external primary sources were reviewed before freezing implementation:

1. [Node.js test runner](https://nodejs.org/api/test.html): **adopt** explicit
   file execution, asynchronous completion, and non-zero failure semantics;
   **adapt** by freezing the S4a file list; **reject** skipped donor tests or a
   pass inferred from process startup.
2. [Node.js child processes](https://nodejs.org/api/child_process.html):
   **adopt** explicit command, argv, streams, exit, timeout, and kill evidence;
   **adapt** to the local fake RPC process only; **reject** shell or live OMP
   transport in S4a verification.
3. [Node.js v22 filesystem API](https://nodejs.org/docs/latest-v22.x/api/fs.html):
   **adopt** explicit read/write/open/rename and cleanup outcomes; **adapt** to
   the ledger's atomic write and hash commitments; **reject** prose-only claims
   about persisted bytes.
4. [Node.js v22 SQLite API](https://nodejs.org/download/release/v22.13.1/docs/api/sqlite.html):
   **adopt** the standard-library synchronous database surface already used by
   v1; **adapt** SQLite to a rebuildable analysis projection; **reject** a new
   package dependency or SQLite as canonical truth.
5. [SQLite transactions](https://www.sqlite.org/lang_transaction.html):
   **adopt** explicit transaction and close boundaries; **adapt** them to
   deterministic projection setup; **reject** partially committed projection
   state as evidence.

Direct browser opens of three version-qualified Node pages were rejected by
the browsing safety wrapper. The indexed official Node records and the
successfully opened v22 filesystem page were used instead; failed opens supply
no technical evidence.

## Frozen Source Closure

`source-closure.json` freezes two inherited S2 foundations, 35 new target
files, 28 byte ports, seven bounded adaptations, 12 donor test files containing
55 tests, nine fixture files, two S5-deferred test files, and zero code hash
pins. Every donor file has an exact SHA-256 and byte count.

`lib/canonical.mjs` is already a byte-admitted S2 target.
`lib/json-schema.mjs` is the already-admitted S2 fail-closed adaptation. S4a
does not overwrite or re-author either file.

## Cheapest Disconfirmation

The source control ran in detached no-local reconstruction
`C:/Users/armir/AppData/Local/Temp/ouroboros3-s4a-source-54f7c69c8efb43bf9d4ecf4fdb3f6c55`.
It had the exact archive HEAD, no alternates file, one installed package, zero
audit vulnerabilities, 55/55 frozen donor tests passing, and an unchanged v1
worktree. A broader mixed suite including `run-projection.test.mjs` also passed
62/62 in v1; that result proves donor behavior, not target closure.

The first test launch was a setup failure: it ran from the target directory and
PowerShell passed the list as one argument. No tests ran. The corrected launch
ran from the detached clone with explicit arguments. Read-only inventory also
had quoting failures before useful output; those attempts provide no evidence.

## Dependency Findings

1. `lib/run-projection.mjs` imports `lib/bounded-repair.mjs`, which the charter
   placed in S4b. Porting the former without the latter is not executable, and
   porting the module without its test violates the port rule. The module and
   its four-test file therefore move forward together as an L2 causal
   correction.
2. `test/execution-runtime.test.mjs` launches
   `test/fixtures/fake-omp-rpc.mjs` through the local Node executable. The fake
   process joins the closure; a live OMP executable remains forbidden.
3. `test/run-projection.test.mjs` is a mixed integration file. Six of seven
   cases load the complete v1 `knowledge-packets` corpus and its packet-local
   DDL. `test/corpus-projection.test.mjs` has the same S5 dependency.
4. The charter-listed closure-integrity fixture is not a corpus packet. An
   executable substitution probe failed on its absent `packet.json`, so it
   cannot honestly replace the S5 corpus through a path-only edit.

## Authority Resolution

The two corpus-bound donor test files are deferred intact to S5. S4a will not
copy the v1 knowledge corpus early, skip donor cases, or rewrite test behavior.
The byte-identical `run-projection` module still ports now. A new target-owned
test will exercise the closure-fixture projection and the independent paired
query surface, but is explicitly not represented as replacement evidence for
the deferred donor files. This is an L2 causal correction made necessary by
the charter's S4a-before-S5 order.

## Frozen Adaptations

Five schema URLs move from deleted v1 knowledge-packet copies to their
byte-admitted root `contracts/` counterparts. `contract-registry` moves its
default schema and registry locations to root `contracts/` and `registry/`,
and maps only the two exact legacy output-schema references into root
`contracts/`. Registry definitions and resulting contract hashes must remain
unchanged; any other output-schema prefix fails closed.

No other behavior, string constant, import, fixture, pin, or protocol is
authorized to change.

## Post-Freeze Disconfirmation Amendment

The first target-owned projection run passed all 55 donor tests but failed both
new cases. The query expectation was corrected to the observed and intended
mixed state: one known Driver branch plus one unknown branch is `partial`, and
the known direct cost remains visible. The fixture case first exposed a
Windows cleanup lock, then an in-memory rerun removed that environmental
variable and exposed the causal failure: `rebuildProjection` supplied 16 atom
values to the admitted 15-column DDL.

The donor module's `rebuildCorpusProjection` already uses the correct 15-value
insert and omits stored `effective_status`; the DDL derives that value through
the `atom_effective_status` view. The freeze is therefore amended before the
module repair to authorize exactly one behavioral deletion:
`atom.effective_status` from `rebuildProjection`'s insert. No schema, fixture,
status computation, or corpus path changes. This prospective L2 repair raises
adapted targets from six to seven and lowers byte targets from 29 to 28.

After the insert correction, the in-memory verifier progressed to the fixture
dump and failed on `no such column: effective_status`. The donor fixture dump
still selected that obsolete stored column directly from `atom`, while the
same module's corpus dump already joins the authoritative
`atom_effective_status` view. The amendment therefore covers that exact query
localization as the second and final half of the same DDL-alignment repair.

## Frozen Verifier

Before implementation, the following verifier contract is executable:

- `scripts/verify-s4a-freeze.mjs` validates the archive binding, exact file
  sets, SHA-256 values, byte counts, classes, dependency corrections,
  adaptations, deferrals, zero-request boundary, inherited targets, and local
  import closure.
- `npm run verify:s4a-source` additionally reads the immutable archive and
  checks every admitted, inherited, and deferred source byte.
- `test/s4a-freeze.test.mjs` mutates the forward dependency, fake RPC fixture,
  corpus deferral, path contract, request boundary, pin count, and donor-test
  count and requires every hostile closure to fail.
- Target admission later requires all donor tests, target-owned projection
  tests, the complete default verifier chain, source-bound replay, clean Git,
  Git LFS fsck, strict Git fsck, and no-local reconstruction at the exact
  candidate commit.

## Freeze Status

The local freeze run passed 68/68 repository tests, the complete default
verifier chain, and source-bound replay over 35 new source files, two inherited
foundations, two deferred tests, and 44 local import edges. The source replay
found zero code hash pins and the v1 worktree remained clean. `STATE.json`
identifies S4 and this open packet with status `verifier-frozen`.

Implementation is not yet admitted. Harness target bytes enter only after this
checkpoint is committed and reconstructed without local object reuse.

## Freeze Commit Reconstruction

Freeze commit `0a94e36ea4218cc4a2535ee83e1e31a43c4a7588` was reconstructed at
`C:/Users/armir/AppData/Local/Temp/ouroboros3-s4a-freeze-bc608d7229c546d5942e98972be581c9`
with `--no-local --no-hardlinks`; no alternates file exists. `npm ci` audited
one package with zero vulnerabilities, 68/68 tests passed, every default
verifier stage passed, source-bound replay checked 44 local import edges, Git
LFS fsck passed, strict Git fsck emitted no output, and both target clone and
v1 source were clean.

The first reconstruction replay treated Node's expected experimental SQLite
warning on stderr as a terminating PowerShell error. The corrected replay used
explicit native exit-code checks in the same detached clone. The failed setup
attempt is preserved and supplies no pass evidence; reconstruction setup
retries equal one.

## CLAIMS

- `CLAIM-S4A-FREEZE-001`: the S4a source and dependency boundary is exact and
  hash-bound.
- `CLAIM-S4A-FREEZE-002`: 55 selected donor tests pass at the immutable source
  commit without a live runtime request.
- `CLAIM-S4A-FREEZE-003`: bounded repair must move forward, while both
  corpus-bound integration files must remain deferred intact until S5.
- `CLAIM-S4A-FREEZE-004`: implementation is not admitted by this checkpoint.
- `CLAIM-S4A-FREEZE-005`: the committed freeze reconstructs without local Git
  object reuse and passes all frozen gates.
- `CLAIM-S4A-FREEZE-006`: the closure-fixture projection is incompatible with
  the admitted DDL until the one-value relational adaptation is applied.

## EVIDENCE

- `EVIDENCE-S4A-FREEZE-001`: `source-closure.json`, `archive.json`, and the
  source-bound freeze verifier.
- `EVIDENCE-S4A-FREEZE-002`: detached no-local 55/55 and broader 62/62 TAP
  results, exact archive HEAD, absent alternates file, and unchanged source.
- `EVIDENCE-S4A-FREEZE-003`: the static import edge, local fake RPC references,
  corpus-path reads, and failed closure-fixture corpus substitution probe.
- `EVIDENCE-S4A-FREEZE-004`: 68/68 local tests, the passing default verifier
  chain, passing source-bound replay with 44 local imports, open packet status,
  and `verifier-frozen` state.
- `EVIDENCE-S4A-FREEZE-005`: exact freeze commit, no-local reconstruction path,
  npm, test, verifier, source, LFS, strict Git, and clean-worktree outputs.
- `EVIDENCE-S4A-FREEZE-006`: preserved 55/57 and 1/2 target runs, the 16-value
  source insert, the 15-column admitted DDL, and the existing 15-value corpus
  insert in the same donor module.
- `EVIDENCE-S4A-FREEZE-007`: preserved 1/2 post-insert target run, the missing
  stored-column error, and the donor module's existing corpus-view join.
