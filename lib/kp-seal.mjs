import { lstat, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { atomicWrite, canonical, sha256 } from './canonical.mjs';

const ATOM_SCHEMA_REF = 'contracts/atom.schema.json';
const ATOM_SCHEMA_KEYS = ['ref', 'sha256', 'version'];

function exactKeys(value, expected) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && canonical(Object.keys(value).sort()) === canonical([...expected].sort());
}

async function rejectSymlinkPath(root, target, label) {
  const rootStat = await lstat(root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error(`${label} root must be a regular directory`);
  const relative = path.relative(root, target);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`${label} escapes the repository root`);
  }
  let current = root;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stat = await lstat(current);
    if (stat.isSymbolicLink()) throw new Error(`${label} rejects symlink: ${path.relative(root, current)}`);
  }
}

export async function loadPacketAtomSchema(packetRoot, packet = null, { repositoryRoot = null } = {}) {
  const resolvedPacketRoot = path.resolve(packetRoot);
  const resolvedRepositoryRoot = path.resolve(repositoryRoot || path.join(resolvedPacketRoot, '..', '..'));
  const packetRecord = packet || JSON.parse(await readFile(path.join(resolvedPacketRoot, 'packet.json'), 'utf8'));
  const binding = packetRecord?.atom_schema;
  if (!exactKeys(binding, ATOM_SCHEMA_KEYS)
    || binding.version !== 1
    || binding.ref !== ATOM_SCHEMA_REF
    || !/^[a-f0-9]{64}$/.test(binding.sha256 || '')) {
    throw new Error('packet atom schema binding is invalid');
  }

  const schemaFile = path.resolve(resolvedRepositoryRoot, binding.ref);
  await rejectSymlinkPath(resolvedRepositoryRoot, schemaFile, 'packet atom schema');
  const schemaStat = await lstat(schemaFile);
  if (!schemaStat.isFile()) throw new Error('packet atom schema is not a regular file');
  const schemaBytes = await readFile(schemaFile);
  if (sha256(schemaBytes) !== binding.sha256) throw new Error('packet atom schema hash differs');

  let schema;
  try { schema = JSON.parse(schemaBytes.toString('utf8')); }
  catch (error) { throw new Error(`packet atom schema is invalid JSON: ${error.message}`); }
  if (schema?.$id !== `mythipi://schemas/atom-v${binding.version}`
    || schema?.properties?.schema_version?.const !== binding.version) {
    throw new Error('packet atom schema version differs');
  }
  return {
    schema,
    schema_binding: structuredClone(binding),
    schema_file: schemaFile,
  };
}

async function packetEntries(root) {
  const rootStat = await lstat(root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error('packet root must be a regular directory');
  const entries = [];
  async function walk(directory, prefix = '') {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (relative === 'SEAL.json') continue;
      const full = path.join(directory, entry.name);
      const stat = await lstat(full);
      if (stat.isSymbolicLink()) throw new Error(`packet seal rejects symlink: ${relative}`);
      if (stat.isDirectory()) await walk(full, relative);
      else if (stat.isFile()) {
        if (relative === 'packet.json') {
          const packet = JSON.parse(await readFile(full, 'utf8'));
          packet.closure_sha256 = null;
          entries.push({ path: relative, sha256: sha256(canonical(packet)), transform: 'canonical-json-with-null-closure_sha256' });
        } else entries.push({ path: relative, sha256: sha256(await readFile(full)), transform: 'raw-bytes' });
      } else throw new Error(`packet seal rejects non-regular entry: ${relative}`);
    }
  }
  await walk(root);
  return entries;
}

export async function sealPacket(root, { sealedAt = new Date().toISOString() } = {}) {
  root = path.resolve(root);
  const packetFile = path.join(root, 'packet.json');
  const packet = JSON.parse(await readFile(packetFile, 'utf8'));
  if (packet.status !== 'complete') throw new Error('only a complete packet may be sealed');
  const { schema_binding: schemaBinding } = await loadPacketAtomSchema(root, packet);
  packet.closure_sha256 = null;
  await writeFile(packetFile, `${JSON.stringify(packet, null, 2)}\n`);
  const entries = await packetEntries(root);
  const rootHash = sha256(canonical({ schema_binding: schemaBinding, entries }));
  packet.closure_sha256 = rootHash;
  await atomicWrite(packetFile, `${JSON.stringify(packet, null, 2)}\n`);
  const seal = {
    schema_version: 1,
    kind: 'knowledge-packet-seal',
    kp_id: packet.kp_id || null,
    sealed_at: sealedAt,
    schema_binding: schemaBinding,
    entries,
    root_hash: rootHash,
  };
  await atomicWrite(path.join(root, 'SEAL.json'), `${JSON.stringify(seal, null, 2)}\n`);
  return seal;
}

export async function verifyPacketSeal(root) {
  const errors = [];
  root = path.resolve(root);
  let seal;
  try { seal = JSON.parse(await readFile(path.join(root, 'SEAL.json'), 'utf8')); } catch (error) { return { ok: false, errors: [`seal missing or invalid: ${error.message}`] }; }
  let packet;
  try { packet = JSON.parse(await readFile(path.join(root, 'packet.json'), 'utf8')); }
  catch (error) { return { ok: false, errors: [`packet missing or invalid: ${error.message}`] }; }
  let schemaBinding = null;
  try {
    schemaBinding = (await loadPacketAtomSchema(root, packet)).schema_binding;
  } catch (error) {
    errors.push(error.message);
  }
  let entries = [];
  try { entries = await packetEntries(root); }
  catch (error) { errors.push(error.message); }
  const rootHash = schemaBinding ? sha256(canonical({ schema_binding: schemaBinding, entries })) : null;
  if (seal.schema_version !== 1 || seal.kind !== 'knowledge-packet-seal' || seal.kp_id !== (packet.kp_id || null)) {
    errors.push('seal identity differs');
  }
  if (!Array.isArray(seal.entries) || canonical(entries) !== canonical(seal.entries)) errors.push('sealed file manifest differs');
  if (!seal.schema_binding || !schemaBinding || canonical(schemaBinding) !== canonical(seal.schema_binding)) {
    errors.push('sealed schema binding differs');
  }
  if (rootHash === null || rootHash !== seal.root_hash) errors.push('seal root hash differs');
  if (packet.status !== 'complete') errors.push('sealed packet is not complete');
  if (packet.closure_sha256 !== rootHash) errors.push('packet closure hash differs');
  return { ok: errors.length === 0, errors, root_hash: rootHash };
}
