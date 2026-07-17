import { cp, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { compileContext, evaluateValidity, importFixture, rebuildProjection, sha256, verifyFixture } from '../lib/relational-foundation.mjs';

const root = process.cwd();
const canonicalFixture = path.join(root, 'fixtures', 'kp-000-closure-integrity');
const ddl = path.join(root, 'contracts', 'sqlite-v1.sql');
const temp = await mkdtemp(path.join(os.tmpdir(), 'ouroboros3-projection-'));
try {
  const fixtureCheck = await verifyFixture(canonicalFixture);
  if (!fixtureCheck.pass) throw new Error(fixtureCheck.errors.join('\n'));
  const fixture = path.join(temp, 'fixture');
  await cp(canonicalFixture, fixture, { recursive: true });
  const imported = await importFixture(fixture);
  const pristine = await evaluateValidity(fixture, imported);
  const dump1 = await rebuildProjection(path.join(temp, 'one.sqlite'), ddl, pristine);
  const dump2 = await rebuildProjection(path.join(temp, 'two.sqlite'), ddl, pristine);
  if (JSON.stringify(dump1) !== JSON.stringify(dump2)) throw new Error('projection rebuilds differ');
  const pristineContext = await compileContext(pristine, { mode: 'pristine', outputRoot: path.join(temp, 'output') });
  if (pristineContext.manifest.items.length !== 2 || pristineContext.manifest.exclusions.length !== 0) throw new Error('pristine context is incomplete');

  const evidencePath = path.join(fixture, 'source', 'evidence', 'full-test-suite.json');
  const changedEvidence = (await readFile(evidencePath, 'utf8')).replace('"expectation_met": true', '"expectation_met": false');
  await writeFile(evidencePath, changedEvidence);
  const invalidated = await evaluateValidity(fixture, imported);
  if (invalidated.artifacts.find(item => item.artifact_id === 'ART-900-003')?.integrity_status !== 'changed') throw new Error('changed evidence was not detected');
  if (invalidated.atoms.some(atom => atom.effective_status !== 'suspect')) throw new Error('suspect status did not propagate transitively');
  const invalidatedContext = await compileContext(invalidated, { mode: 'invalidated', outputRoot: path.join(temp, 'output') });
  if (invalidatedContext.manifest.items.length !== 0 || invalidatedContext.manifest.exclusions.length !== 2) throw new Error('invalidated atoms leaked into context');
  const canonicalAfter = await verifyFixture(canonicalFixture);
  if (!canonicalAfter.pass) throw new Error('canonical fixture was mutated');
  console.log(JSON.stringify({ status: 'pass', fixture_hashes: 'valid', imported_atoms: 2, projection_rebuild_sha256: sha256(JSON.stringify(dump1)), rebuilds_identical: true, changed_artifacts: 1, suspect_atoms: 2, pristine_context_atoms: 2, invalidated_context_atoms: 0 }));
} finally {
  await rm(temp, { recursive: true, force: true });
}
