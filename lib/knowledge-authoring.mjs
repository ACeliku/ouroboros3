import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { atomicWrite, canonical, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';
import { loadPacketAtomSchema } from './kp-seal.mjs';
import { loadKnowledgeCorpus } from './relational-foundation.mjs';

function atomPrefix(type) {
  return type.toUpperCase().replaceAll(/[^A-Z0-9]+/g, '_');
}

export async function authorAtom(packetRoot, input) {
  const packetFile = path.join(packetRoot, 'packet.json');
  const manifestFile = path.join(packetRoot, 'manifest.json');
  const packet = JSON.parse(await readFile(packetFile, 'utf8'));
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  const registry = JSON.parse(await readFile(path.join(packetRoot, 'artifacts.json'), 'utf8'));
  const { schema } = await loadPacketAtomSchema(packetRoot, packet);
  if (packet.status !== 'active') throw new Error(`cannot author into ${packet.status} packet ${packet.kp_id}`);
  if (packet.kp_id !== manifest.kp_id || packet.kp_id !== registry.kp_id) throw new Error('packet identity mismatch');

  const knowledgeRoot = path.dirname(packetRoot);
  const corpus = await loadKnowledgeCorpus(knowledgeRoot);
  const knownAtoms = new Set(corpus.atoms.map(atom => atom.atom_id));
  const knownArtifacts = new Set(corpus.artifacts.map(artifact => artifact.artifact_id));
  for (const relation of input.relations || []) {
    if (!knownAtoms.has(relation.target)) throw new Error(`unknown relation target ${relation.target}`);
  }
  for (const artifactId of input.source_artifacts || []) {
    if (!knownArtifacts.has(artifactId)) throw new Error(`unknown source artifact ${artifactId}`);
  }

  const packetNumber = packet.kp_id.slice(3, 6);
  const prefix = atomPrefix(input.type);
  const pattern = new RegExp(`^${prefix}-${packetNumber}-([0-9]{3})$`);
  const last = manifest.atoms.reduce((maximum, entry) => {
    const match = pattern.exec(entry.atom_id);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
  const atomId = `${prefix}-${packetNumber}-${String(last + 1).padStart(3, '0')}`;
  const atom = {
    atom_id: atomId,
    schema_version: 1,
    logical_key: input.logical_key,
    type: input.type,
    kp_id: packet.kp_id,
    summary: input.summary,
    body: input.body ?? null,
    status: input.status,
    confidence: input.confidence ?? null,
    source_commit: input.source_commit,
    content_hash: '',
    provenance: structuredClone(input.provenance),
    source_artifacts: [...(input.source_artifacts || [])].sort(),
    relations: [...(input.relations || [])].sort((left, right) => `${left.type}:${left.target}`.localeCompare(`${right.type}:${right.target}`)),
    details: structuredClone(input.details || {}),
  };
  atom.content_hash = sha256(canonical(Object.fromEntries(Object.entries(atom).filter(([key]) => key !== 'content_hash'))));
  const errors = validateSchema(schema, atom);
  if (errors.length > 0) throw new Error(`atom schema rejection:\n${errors.join('\n')}`);

  const relativePath = `atoms/${atomId}.json`;
  const nextManifest = structuredClone(manifest);
  nextManifest.atoms.push({ atom_id: atomId, path: relativePath, content_hash: atom.content_hash });
  nextManifest.atoms.sort((left, right) => left.atom_id.localeCompare(right.atom_id));
  const nextPacket = {
    ...packet,
    updated_at: Date.parse(input.provenance.recorded_at) > Date.parse(packet.updated_at)
      ? input.provenance.recorded_at
      : packet.updated_at,
  };
  await atomicWrite(path.join(packetRoot, relativePath), `${JSON.stringify(atom, null, 2)}\n`);
  await atomicWrite(manifestFile, `${JSON.stringify(nextManifest, null, 2)}\n`);
  await atomicWrite(packetFile, `${JSON.stringify(nextPacket, null, 2)}\n`);
  return atom;
}
