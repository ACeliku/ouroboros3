import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { canonical, sha256 } from './canonical.mjs';

export { canonical, sha256 };

export function atomHash(atom) {
  const { content_hash: ignored, ...content } = atom;
  return sha256(canonical(content));
}

export async function verifyFixture(fixtureRoot) {
  const manifest = JSON.parse(await readFile(path.join(fixtureRoot, 'manifest.json'), 'utf8'));
  const errors = [];
  for (const entry of manifest.files) {
    const bytes = await readFile(path.join(fixtureRoot, entry.path));
    if (bytes.length !== entry.bytes) errors.push(`${entry.path}: byte count changed`);
    if (sha256(bytes) !== entry.sha256) errors.push(`${entry.path}: hash changed`);
  }
  return { pass: errors.length === 0, errors, manifest };
}

export async function importFixture(fixtureRoot) {
  const source = path.join(fixtureRoot, 'source');
  const claims = JSON.parse(await readFile(path.join(source, 'claims.json'), 'utf8'));
  const sourceState = JSON.parse((await readFile(path.join(source, 'state.jsonl'), 'utf8')).trim());
  const recordedAt = '2026-07-12T00:00:00.000Z';
  const artifacts = [
    ['ART-900-001', 'source/code/kp-closure-excerpt.txt', 'source'],
    ['ART-900-002', 'source/tests/metadata-rewrite-excerpt.txt', 'source'],
    ['ART-900-003', 'source/evidence/full-test-suite.json', 'direct_evidence'],
  ].map(([artifact_id, relativePath, role]) => ({ artifact_id, relativePath, role }));
  for (const artifact of artifacts) {
    const bytes = await readFile(path.join(fixtureRoot, artifact.relativePath));
    artifact.declared_sha256 = sha256(bytes);
    artifact.byte_count = bytes.length;
  }
  const claim = claims.claims.find(item => item.id === 'C007');
  const base = {
    schema_version: 1,
    kp_id: 'kp-900-closure-integrity',
    status: 'active',
    confidence: 1,
    source_commit: null,
    provenance: { kind: 'repository', actor: 'deterministic-importer-v1', recorded_at: recordedAt, source_ref: 'kp-000-phoenix-bootstrap' },
  };
  const atoms = [
    {
      ...base, atom_id: 'CLAIM-900-001', logical_key: 'closure.metadata-bound', type: 'claim',
      summary: claim.statement, body: null, content_hash: '',
      source_artifacts: artifacts.map(item => item.artifact_id), relations: [],
      details: { source_id: claim.id, source_type: claim.source_type, source_confidence: claim.confidence },
    },
    {
      ...base, atom_id: 'VERIFIER_FINDING-900-001', logical_key: 'closure.initial-design-falsified', type: 'verifier_finding',
      summary: sourceState.statement, body: null, content_hash: '', source_artifacts: ['ART-900-003'],
      relations: [{ type: 'depends_on', target: 'CLAIM-900-001' }],
      details: { source_id: sourceState.id, source_type: sourceState.type, source_status: sourceState.status, deviation_level: sourceState.deviation_level },
    },
  ];
  for (const atom of atoms) atom.content_hash = atomHash(atom);
  return { artifacts, atoms };
}

export async function evaluateValidity(fixtureRoot, imported) {
  const artifacts = [];
  for (const artifact of imported.artifacts) {
    let observed = null;
    try { observed = sha256(await readFile(path.join(fixtureRoot, artifact.relativePath))); } catch {}
    artifacts.push({ ...artifact, observed_sha256: observed, integrity_status: observed === null ? 'missing' : observed === artifact.declared_sha256 ? 'valid' : 'changed' });
  }
  const statuses = new Map(imported.atoms.map(atom => [atom.atom_id, atom.status]));
  for (const atom of imported.atoms) {
    if (atom.source_artifacts.some(id => artifacts.find(item => item.artifact_id === id)?.integrity_status !== 'valid')) statuses.set(atom.atom_id, 'suspect');
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const atom of imported.atoms) {
      if (statuses.get(atom.atom_id) !== 'active') continue;
      if (atom.relations.some(rel => rel.type === 'depends_on' && statuses.get(rel.target) !== 'active')) {
        statuses.set(atom.atom_id, 'suspect'); changed = true;
      }
    }
  }
  return { artifacts, atoms: imported.atoms.map(atom => ({ ...atom, effective_status: statuses.get(atom.atom_id) })) };
}

export async function rebuildProjection(dbPath, ddlPath, evaluated) {
  await mkdir(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(await readFile(ddlPath, 'utf8'));
  db.prepare('INSERT INTO knowledge_packet VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('kp-900-closure-integrity', 1, 'Closure integrity fixture', 'complete', 'fixtures/kp-000-closure-integrity', sha256('kp-900-closure-integrity-v1'), null, '2026-07-12T00:00:00.000Z');
  for (const artifact of evaluated.artifacts) db.prepare('INSERT INTO artifact VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(artifact.artifact_id, artifact.role, artifact.relativePath, artifact.declared_sha256, artifact.observed_sha256, artifact.integrity_status, artifact.byte_count, null, '{}');
  for (const atom of evaluated.atoms) {
    db.prepare('INSERT INTO atom VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(atom.atom_id, 1, atom.logical_key, atom.type, atom.kp_id, atom.summary, atom.body, atom.status, atom.confidence, atom.source_commit, atom.content_hash, JSON.stringify(atom.provenance), JSON.stringify(atom.details), JSON.stringify({ effective_status: atom.effective_status }), atom.provenance.recorded_at);
    for (const id of atom.source_artifacts) db.prepare('INSERT INTO atom_artifact VALUES (?, ?, ?, ?)').run(atom.atom_id, id, id === 'ART-900-003' ? 'direct_evidence' : 'source', null);
  }
  for (const atom of evaluated.atoms) for (const relation of atom.relations) db.prepare('INSERT INTO atom_relation VALUES (?, ?, ?, ?)').run(atom.atom_id, relation.type, relation.target, null);
  const dump = {
    artifacts: db.prepare('SELECT artifact_id, declared_sha256, observed_sha256, integrity_status FROM artifact ORDER BY artifact_id').all(),
    atoms: db.prepare('SELECT atom.atom_id, atom.content_hash, status.effective_status FROM atom JOIN atom_effective_status status USING (atom_id) ORDER BY atom.atom_id').all(),
    relations: db.prepare('SELECT source_atom_id, relation_type, target_atom_id FROM atom_relation ORDER BY source_atom_id, relation_type, target_atom_id').all(),
  };
  db.close();
  return dump;
}

function assertUnique(seen, value, label) {
  if (seen.has(value)) throw new Error(`duplicate ${label}: ${value}`);
  seen.add(value);
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export async function loadKnowledgeCorpus(knowledgeRoot) {
  const entries = (await readdir(knowledgeRoot, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && /^kp-[0-9]{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name))
    .sort((left, right) => left.name.localeCompare(right.name));
  const packetIds = new Set();
  const atomIds = new Set();
  const artifactIds = new Set();
  const packets = [];
  const artifacts = [];
  const atoms = [];

  for (const entry of entries) {
    const packetRoot = path.join(knowledgeRoot, entry.name);
    const packetFiles = new Set(await readdir(packetRoot));
    const hasManifest = packetFiles.has('manifest.json');
    const hasRegistry = packetFiles.has('artifacts.json');
    if (!hasManifest && !hasRegistry) continue;
    if (!hasManifest || !hasRegistry) throw new Error(`partial atomic packet metadata: ${entry.name}`);
    const packet = await readJson(path.join(packetRoot, 'packet.json'));
    const manifest = await readJson(path.join(packetRoot, 'manifest.json'));
    const registry = await readJson(path.join(packetRoot, 'artifacts.json'));
    if (packet.kp_id !== entry.name || manifest.kp_id !== entry.name || registry.kp_id !== entry.name) {
      throw new Error(`packet identity mismatch: ${entry.name}`);
    }
    assertUnique(packetIds, packet.kp_id, 'packet ID');
    packets.push({ packetRoot, packet, manifest, registry });

    for (const registered of [...registry.artifacts].sort((left, right) => left.artifact_id.localeCompare(right.artifact_id))) {
      assertUnique(artifactIds, registered.artifact_id, 'artifact ID');
      const artifactPath = path.resolve(packetRoot, registered.path);
      const relative = path.relative(packetRoot, artifactPath);
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`${registered.artifact_id}: artifact escapes packet`);
      let bytes = null;
      try { bytes = await readFile(artifactPath); } catch {}
      const observed = bytes === null ? null : sha256(bytes);
      artifacts.push({
        artifact_id: registered.artifact_id,
        kp_id: packet.kp_id,
        kind: registered.kind,
        uri: `${packet.kp_id}/${registered.path.replaceAll('\\', '/')}`,
        declared_sha256: registered.sha256,
        observed_sha256: observed,
        integrity_status: observed === null ? 'missing' : observed === registered.sha256 ? 'valid' : 'changed',
        byte_count: bytes?.length ?? null,
        repository_commit: packet.source_commit,
        metadata: { immutable: registered.immutable === true },
      });
    }

    for (const item of [...manifest.atoms].sort((left, right) => left.atom_id.localeCompare(right.atom_id))) {
      assertUnique(atomIds, item.atom_id, 'atom ID');
      const atom = await readJson(path.join(packetRoot, item.path));
      if (atom.atom_id !== item.atom_id || atom.kp_id !== packet.kp_id) throw new Error(`${item.atom_id}: atom identity mismatch`);
      const actualHash = atomHash(atom);
      if (actualHash !== atom.content_hash || actualHash !== item.content_hash) throw new Error(`${item.atom_id}: atom hash mismatch`);
      atoms.push(atom);
    }
  }

  for (const atom of atoms) {
    for (const artifactId of atom.source_artifacts) {
      if (!artifactIds.has(artifactId)) throw new Error(`${atom.atom_id}: unknown artifact ${artifactId}`);
    }
    for (const relation of atom.relations) {
      if (!atomIds.has(relation.target)) throw new Error(`${atom.atom_id}: unknown relation target ${relation.target}`);
    }
  }
  return { packets, artifacts, atoms };
}

export async function rebuildCorpusProjection(dbPath, ddlPath, corpus) {
  await mkdir(path.dirname(dbPath), { recursive: true });
  await rm(dbPath, { force: true });
  const db = new DatabaseSync(dbPath);
  db.exec(await readFile(ddlPath, 'utf8'));

  const insertPacket = db.prepare('INSERT INTO knowledge_packet VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const { packet, manifest, registry } of corpus.packets) {
    const contentHash = packet.closure_sha256 || sha256(canonical({ packet, manifest, registry }));
    insertPacket.run(packet.kp_id, packet.schema_version, packet.title, packet.status, `packets/${packet.kp_id}`, contentHash, packet.source_commit, packet.updated_at);
  }

  const insertArtifact = db.prepare('INSERT INTO artifact VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const artifact of corpus.artifacts) {
    insertArtifact.run(artifact.artifact_id, artifact.kind, artifact.uri, artifact.declared_sha256, artifact.observed_sha256, artifact.integrity_status, artifact.byte_count, artifact.repository_commit, canonical(artifact.metadata));
  }

  const insertAtom = db.prepare('INSERT INTO atom VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const insertAtomArtifact = db.prepare('INSERT INTO atom_artifact VALUES (?, ?, ?, ?)');
  for (const atom of corpus.atoms) {
    insertAtom.run(atom.atom_id, atom.schema_version, atom.logical_key, atom.type, atom.kp_id, atom.summary, atom.body, atom.status, atom.confidence, atom.source_commit, atom.content_hash, canonical(atom.provenance), canonical(atom.details), '{}', atom.provenance.recorded_at);
    for (const artifactId of [...atom.source_artifacts].sort()) {
      const artifact = corpus.artifacts.find(candidate => candidate.artifact_id === artifactId);
      const role = artifact?.kind === 'verifier' || artifact?.kind === 'qualified_run' ? 'direct_evidence' : 'source';
      insertAtomArtifact.run(atom.atom_id, artifactId, role, null);
    }
  }

  const insertRelation = db.prepare('INSERT INTO atom_relation VALUES (?, ?, ?, ?)');
  for (const atom of corpus.atoms) {
    for (const relation of [...atom.relations].sort((left, right) => `${left.type}:${left.target}`.localeCompare(`${right.type}:${right.target}`))) {
      insertRelation.run(atom.atom_id, relation.type, relation.target, null);
    }
  }

  const dump = {
    packets: db.prepare('SELECT kp_id, content_hash, status FROM knowledge_packet ORDER BY kp_id').all(),
    artifacts: db.prepare('SELECT artifact_id, declared_sha256, observed_sha256, integrity_status FROM artifact ORDER BY artifact_id').all(),
    atoms: db.prepare('SELECT atom.atom_id, atom.content_hash, status.effective_status FROM atom JOIN atom_effective_status status USING (atom_id) ORDER BY atom.atom_id').all(),
    relations: db.prepare('SELECT source_atom_id, relation_type, target_atom_id FROM atom_relation ORDER BY source_atom_id, relation_type, target_atom_id').all(),
  };
  db.close();
  return dump;
}

export async function compileContext(evaluated, { mode, outputRoot }) {
  const items = evaluated.atoms.filter(atom => atom.effective_status === 'active');
  const exclusions = evaluated.atoms.filter(atom => atom.effective_status !== 'active').map(atom => ({ atom_id: atom.atom_id, source_id: atom.details.source_id, reason: atom.effective_status === 'suspect' ? 'suspect_not_explicit' : atom.effective_status, details: `effective status is ${atom.effective_status}` }));
  const rendered = items.map(atom => `## ${atom.atom_id}\n${atom.summary}\nEvidence: ${atom.source_artifacts.join(', ')}\n`).join('\n');
  const contextHash = sha256(rendered);
  await mkdir(outputRoot, { recursive: true });
  await writeFile(path.join(outputRoot, `${mode}-context.md`), rendered);
  const manifest = { mode, policy_version: 'valid-active-pipeline-v1', items: items.map((atom, ordinal) => ({ atom_id: atom.atom_id, source_id: atom.details.source_id, content_hash: atom.content_hash, ordinal })), exclusions, token_count: Math.ceil(rendered.length / 4), context_hash: contextHash };
  await writeFile(path.join(outputRoot, `${mode}-manifest.json`), `${JSON.stringify(manifest, null, 2)}\n`);
  return { manifest, rendered };
}
