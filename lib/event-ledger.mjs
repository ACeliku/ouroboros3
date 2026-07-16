import { access, open, mkdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { atomicWrite, canonical, hashObject, sha256 } from './canonical.mjs';
import { validateSchema } from './json-schema.mjs';

const schema = JSON.parse(await readFile(new URL('../contracts/event.schema.json', import.meta.url), 'utf8'));

export function preflightEventSequence(drafts, { repositoryCommit, policyVersion }) {
  const ids = new Set();
  let previous = null;
  for (const [offset, draft] of drafts.entries()) {
    const event = {
      event_id: draft.event_id,
      schema_version: 1,
      event_kind: draft.event_kind,
      run_id: draft.run_id,
      gate_type: draft.gate_type,
      timestamp: draft.timestamp || '1970-01-01T00:00:00.000Z',
      repository_commit: repositoryCommit,
      ledger_offset: offset,
      state_ref: { ledger_offset: offset - 1, event_hash: previous },
      parent_event_id: draft.parent_event_id ?? (offset ? drafts[offset - 1].event_id : null),
      policy_version: policyVersion,
      payload: draft.payload || {},
      previous_event_hash: previous,
      event_hash: '',
    };
    event.event_hash = hashObject(event, ['event_hash']);
    const errors = validateSchema(schema, event);
    if (errors.length) throw new Error(`event schema rejection at preflight offset ${offset}:\n${errors.join('\n')}`);
    if (event.parent_event_id && !ids.has(event.parent_event_id)) throw new Error(`event preflight parent is missing at offset ${offset}`);
    if (ids.has(event.event_id)) throw new Error(`event preflight duplicate event_id ${event.event_id}`);
    ids.add(event.event_id);
    previous = event.event_hash;
  }
  return { count: drafts.length, tail_hash: previous };
}

export class EventLedger {
  constructor(file, { repositoryCommit, policyVersion }) {
    this.file = path.resolve(file);
    this.headFile = `${this.file}.head.json`;
    this.lockFile = `${this.file}.lock`;
    this.repositoryCommit = repositoryCommit;
    this.policyVersion = policyVersion;
  }

  async append(draft) {
    await mkdir(path.dirname(this.file), { recursive: true });
    let lock;
    try {
      lock = await open(this.lockFile, 'wx');
    } catch (error) {
      if (error?.code === 'EEXIST') throw new Error('ledger writer lock is already held');
      throw error;
    }
    try {
      const exists = target => access(target).then(() => true, () => false);
      const [ledgerExists, headExists] = await Promise.all([exists(this.file), exists(this.headFile)]);
      if (ledgerExists !== headExists) throw new Error('ledger file and head commitment are inconsistent; refusing to append');
      let current = { events: [], count: 0, tail_hash: null };
      if (ledgerExists) current = await verifyLedger(this.file, this.headFile);
      const offset = current.count;
      const event = {
        event_id: draft.event_id,
        schema_version: 1,
        event_kind: draft.event_kind,
        run_id: draft.run_id,
        gate_type: draft.gate_type,
        timestamp: draft.timestamp,
        repository_commit: this.repositoryCommit,
        ledger_offset: offset,
        state_ref: { ledger_offset: offset - 1, event_hash: current.tail_hash },
        parent_event_id: draft.parent_event_id ?? null,
        policy_version: this.policyVersion,
        payload: draft.payload || {},
        previous_event_hash: current.tail_hash,
        event_hash: '',
      };
      event.event_hash = hashObject(event, ['event_hash']);
      const errors = validateSchema(schema, event);
      if (errors.length) throw new Error(`event schema rejection:\n${errors.join('\n')}`);
      if (event.parent_event_id && !current.events.some(item => item.event_id === event.parent_event_id)) throw new Error('parent event must already exist');
      if (current.events.some(item => item.event_id === event.event_id)) throw new Error('duplicate event_id');
      const line = `${canonical(event)}\n`;
      const handle = await open(this.file, 'a');
      try { await handle.write(line); await handle.sync(); } finally { await handle.close(); }
      const ledgerBytes = await readFile(this.file);
      await atomicWrite(this.headFile, `${JSON.stringify({ schema_version: 1, event_count: offset + 1, tail_hash: event.event_hash, ledger_sha256: sha256(ledgerBytes) }, null, 2)}\n`);
      return event;
    } finally {
      await lock.close();
      await unlink(this.lockFile).catch(() => {});
    }
  }
}

export async function verifyLedger(file, headFile = `${file}.head.json`) {
  const bytes = await readFile(file);
  const text = bytes.toString('utf8');
  if (!text.endsWith('\n')) throw new Error('ledger must end with one complete line');
  const lines = text.trimEnd() ? text.trimEnd().split('\n') : [];
  const events = [];
  let previous = null;
  const ids = new Set();
  for (let index = 0; index < lines.length; index += 1) {
    let event;
    try { event = JSON.parse(lines[index]); } catch (error) { throw new Error(`ledger line ${index} is invalid JSON: ${error.message}`); }
    const errors = validateSchema(schema, event);
    if (errors.length) throw new Error(`ledger line ${index} schema rejection: ${errors.join('; ')}`);
    if (event.ledger_offset !== index) throw new Error(`ledger offset gap at ${index}`);
    if (event.previous_event_hash !== previous) throw new Error(`previous event hash mismatch at ${index}`);
    if (event.state_ref.ledger_offset !== index - 1 || event.state_ref.event_hash !== previous) throw new Error(`state reference mismatch at ${index}`);
    if (event.event_hash !== hashObject(event, ['event_hash'])) throw new Error(`event hash mismatch at ${index}`);
    if (ids.has(event.event_id)) throw new Error(`duplicate event_id ${event.event_id}`);
    if (event.parent_event_id && !ids.has(event.parent_event_id)) throw new Error(`future or missing parent ${event.parent_event_id}`);
    ids.add(event.event_id); events.push(event); previous = event.event_hash;
  }
  const head = JSON.parse(await readFile(headFile, 'utf8'));
  if (head.event_count !== events.length) throw new Error('head event count mismatch');
  if (head.tail_hash !== previous) throw new Error('head tail hash mismatch');
  if (head.ledger_sha256 !== sha256(bytes)) throw new Error('head ledger hash mismatch');
  return { events, count: events.length, tail_hash: previous, ledger_sha256: sha256(bytes) };
}
