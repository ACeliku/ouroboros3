import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from './canonical.mjs';

export const EXTERNAL_PLATFORM_PROBE_ROOT = 'runtime/platform-probes';
import { validateSchema } from './json-schema.mjs';

const schema = JSON.parse(await readFile(new URL(
  '../contracts/external-platform-receipt.schema.json',
  import.meta.url,
), 'utf8'));

const observationKeys = ['context', 'version', 'image', 'stdout', 'stderr', 'inspect', 'stats'];
const credentialName = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;

function parseJson(bytes, label) {
  try { return JSON.parse(Buffer.from(bytes).toString('utf8')); }
  catch (error) { throw new Error(`${label} is invalid JSON: ${error.message}`); }
}

function one(value, label) {
  if (!Array.isArray(value) || value.length !== 1 || !value[0] || typeof value[0] !== 'object') {
    throw new Error(`${label} must contain exactly one object`);
  }
  return value[0];
}

function envNames(inspect) {
  return [...new Set((inspect?.Config?.Env || []).map(entry => String(entry).split('=', 1)[0]))].sort();
}

function commandFromInspect(inspect) {
  const entrypoint = Array.isArray(inspect?.Config?.Entrypoint)
    ? inspect.Config.Entrypoint
    : inspect?.Config?.Entrypoint ? [inspect.Config.Entrypoint] : [];
  return [...entrypoint, ...(inspect?.Config?.Cmd || [])];
}

function parsedRaw(raw) {
  const context = Buffer.from(raw.context).toString('utf8').trim();
  const version = parseJson(raw.version, 'Docker version observation');
  const image = one(parseJson(raw.image, 'image inspect observation'), 'image inspect observation');
  const inspect = one(parseJson(raw.inspect, 'container inspect observation'), 'container inspect observation');
  const stdout = parseJson(raw.stdout, 'probe stdout');
  const stats = parseJson(raw.stats, 'Docker stats observation');
  return { context, version, image, inspect, stdout, stats };
}

function artifact(bytes) {
  const value = Buffer.from(bytes);
  return { bytes: value.length, sha256: sha256(value) };
}

export function createExternalPlatformReceipt({
  probeId,
  repositoryCommit,
  protocolHash,
  image,
  commandArgv,
  startedAt,
  finishedAt,
  containerId,
  raw,
}) {
  const parsed = parsedRaw(raw);
  const environment = envNames(parsed.inspect);
  const receipt = {
    schema_version: 1,
    kind: 'external-platform-probe-receipt-v1',
    probe_id: probeId,
    bindings: { repository_commit: repositoryCommit, protocol_hash: protocolHash },
    runtime: {
      context: parsed.context,
      client_version: parsed.version?.Client?.Version,
      server_version: parsed.version?.Server?.Version,
      server_os: parsed.version?.Server?.Os,
      server_arch: parsed.version?.Server?.Arch,
      engine: parsed.version?.Server?.Platform?.Name,
    },
    image: structuredClone(image),
    command: { argv: [...commandArgv], sha256: sha256(canonical(commandArgv)) },
    authority: {
      network_mode: parsed.inspect?.HostConfig?.NetworkMode,
      read_only_rootfs: parsed.inspect?.HostConfig?.ReadonlyRootfs,
      mounts: structuredClone(parsed.inspect?.Mounts || []),
      environment,
      credential_environment: environment.filter(name => credentialName.test(name)),
    },
    lifecycle: {
      started_at: startedAt,
      finished_at: finishedAt,
      elapsed_ms: Date.parse(finishedAt) - Date.parse(startedAt),
      exit_code: parsed.inspect?.State?.ExitCode,
      status: parsed.inspect?.State?.Status === 'exited' && parsed.inspect?.State?.ExitCode === 0 ? 'completed' : 'failed',
    },
    platform: {
      container_id: containerId,
      os: parsed.stdout?.os,
      arch: parsed.stdout?.arch,
      uid: parsed.stdout?.uid,
      credential_markers: structuredClone(parsed.stdout?.credential_markers || []),
    },
    observations: Object.fromEntries(observationKeys.map(key => [key, artifact(raw[key])])),
  };
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  return receipt;
}

export function verifyExternalPlatformReceipt(receipt, raw, expected = {}) {
  const errors = validateSchema(schema, receipt);
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt hash mismatch');
  for (const key of observationKeys) {
    const bytes = raw?.[key];
    if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) {
      errors.push(`${key} observation bytes are missing`);
      continue;
    }
    if (receipt?.observations?.[key]?.bytes !== bytes.length || receipt?.observations?.[key]?.sha256 !== sha256(bytes)) {
      errors.push(`${key} observation binding mismatch`);
    }
  }
  if (expected.probeId && receipt?.probe_id !== expected.probeId) errors.push('probe identity mismatch');
  if (expected.repositoryCommit && receipt?.bindings?.repository_commit !== expected.repositoryCommit) errors.push('repository commit mismatch');
  if (expected.protocolHash && receipt?.bindings?.protocol_hash !== expected.protocolHash) errors.push('protocol hash mismatch');

  try {
    const parsed = parsedRaw(raw);
    const inspect = parsed.inspect;
    const image = parsed.image;
    const environment = envNames(inspect);
    const credentials = environment.filter(name => credentialName.test(name));
    if (receipt.runtime.context !== parsed.context
      || receipt.runtime.client_version !== parsed.version?.Client?.Version
      || receipt.runtime.server_version !== parsed.version?.Server?.Version
      || receipt.runtime.server_os !== parsed.version?.Server?.Os
      || receipt.runtime.server_arch !== parsed.version?.Server?.Arch
      || receipt.runtime.engine !== parsed.version?.Server?.Platform?.Name) errors.push('runtime observation mismatch');
    if (parsed.version?.Server?.Os !== 'linux') errors.push('Docker server is not Linux');
    if (image.Id !== receipt.image.resolved_id || image.Os !== 'linux'
      || !Array.isArray(image.RepoDigests) || !image.RepoDigests.includes(receipt.image.resolved_digest)) {
      errors.push('image digest or platform mismatch');
    }
    if (inspect.Id !== receipt.platform.container_id
      || inspect.Image !== receipt.image.resolved_id) errors.push('container image identity mismatch');
    if (canonical(commandFromInspect(inspect)) !== canonical(receipt.command.argv)
      || receipt.command.sha256 !== sha256(canonical(receipt.command.argv))) errors.push('container command mismatch');
    if (inspect?.Config?.Labels?.['org.mythipi.probe'] !== receipt.probe_id) errors.push('container probe label mismatch');
    if (inspect?.HostConfig?.NetworkMode !== 'none' || receipt.authority.network_mode !== 'none') errors.push('network authority is not none');
    if (inspect?.HostConfig?.ReadonlyRootfs !== true || receipt.authority.read_only_rootfs !== true) errors.push('root filesystem is not read-only');
    if ((inspect?.HostConfig?.Binds || []).length || (inspect?.Mounts || []).length || receipt.authority.mounts.length) errors.push('host mount authority is nonempty');
    if (canonical(receipt.authority.environment) !== canonical(environment)) errors.push('environment inventory mismatch');
    if (credentials.length || receipt.authority.credential_environment.length) errors.push('credential-like environment is exposed');
    if (inspect?.State?.Status !== 'exited' || inspect?.State?.ExitCode !== 0
      || inspect?.State?.StartedAt !== receipt.lifecycle.started_at
      || inspect?.State?.FinishedAt !== receipt.lifecycle.finished_at) errors.push('container lifecycle mismatch');
    const elapsed = Date.parse(receipt.lifecycle.finished_at) - Date.parse(receipt.lifecycle.started_at);
    if (!Number.isFinite(elapsed) || elapsed < 0 || receipt.lifecycle.elapsed_ms !== elapsed
      || receipt.lifecycle.exit_code !== 0 || receipt.lifecycle.status !== 'completed') errors.push('receipt lifecycle is invalid');
    if (parsed.stdout?.os !== 'linux' || parsed.stdout?.os !== receipt.platform.os
      || parsed.stdout?.arch !== receipt.platform.arch || parsed.stdout?.uid !== receipt.platform.uid
      || !Array.isArray(parsed.stdout?.credential_markers) || parsed.stdout.credential_markers.length
      || receipt.platform.credential_markers.length) errors.push('probe output is not an isolated Linux identity');
    const statsId = String(parsed.stats?.ID || '');
    if (!statsId || !receipt.platform.container_id.startsWith(statsId)
      || parsed.stats?.Name !== receipt.probe_id) errors.push('stats container identity mismatch');
  } catch (error) {
    errors.push(`raw platform reconstruction failed (${error.message})`);
  }
  const unique = [...new Set(errors)];
  return {
    valid: unique.length === 0,
    disposition: unique.length === 0 ? 'platform_admitted' : 'platform_rejected',
    errors: unique,
    receipt_hash: receipt?.receipt_hash || null,
  };
}
