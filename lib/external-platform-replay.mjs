import { canonical, hashObject, sha256 } from './canonical.mjs';

const keys = ['context', 'version', 'image', 'stdout', 'stderr', 'inspect', 'stats'];
const credential = /(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)(?:$|_)/i;

function json(bytes) {
  return JSON.parse(Buffer.from(bytes).toString('utf8'));
}

function singleton(bytes) {
  const value = json(bytes);
  if (!Array.isArray(value) || value.length !== 1) throw new Error('expected one inspect object');
  return value[0];
}

export function independentlyReplayExternalPlatformReceipt(receipt, raw, expected = {}) {
  const errors = [];
  if (receipt?.schema_version !== 1 || receipt?.kind !== 'external-platform-probe-receipt-v1') errors.push('receipt identity is invalid');
  if (receipt?.receipt_hash !== hashObject(receipt, ['receipt_hash'])) errors.push('receipt hash mismatch');
  if (expected.probeId && receipt?.probe_id !== expected.probeId) errors.push('probe identity mismatch');
  if (expected.repositoryCommit && receipt?.bindings?.repository_commit !== expected.repositoryCommit) errors.push('repository commit mismatch');
  if (expected.protocolHash && receipt?.bindings?.protocol_hash !== expected.protocolHash) errors.push('protocol hash mismatch');
  for (const key of keys) {
    const bytes = raw?.[key];
    if (!bytes || receipt?.observations?.[key]?.bytes !== bytes.length
      || receipt?.observations?.[key]?.sha256 !== sha256(bytes)) errors.push(`${key} bytes do not match the receipt`);
  }
  try {
    const context = Buffer.from(raw.context).toString('utf8').trim();
    const version = json(raw.version);
    const image = singleton(raw.image);
    const inspect = singleton(raw.inspect);
    const output = json(raw.stdout);
    const stats = json(raw.stats);
    const env = [...new Set((inspect.Config?.Env || []).map(value => String(value).split('=', 1)[0]))].sort();
    const entrypoint = Array.isArray(inspect.Config?.Entrypoint)
      ? inspect.Config.Entrypoint : inspect.Config?.Entrypoint ? [inspect.Config.Entrypoint] : [];
    const argv = [...entrypoint, ...(inspect.Config?.Cmd || [])];
    if (receipt.runtime.context !== context || receipt.runtime.client_version !== version.Client?.Version
      || receipt.runtime.server_version !== version.Server?.Version || version.Server?.Os !== 'linux'
      || receipt.runtime.server_os !== version.Server?.Os || receipt.runtime.server_arch !== version.Server?.Arch
      || receipt.runtime.engine !== version.Server?.Platform?.Name) errors.push('runtime replay mismatch');
    if (!/^sha256:[a-f0-9]{64}$/.test(receipt.image.resolved_id || '')
      || !/^.+@sha256:[a-f0-9]{64}$/.test(receipt.image.resolved_digest || '')
      || image.Id !== receipt.image.resolved_id || image.Os !== 'linux'
      || image.Architecture !== version.Server?.Arch
      || !image.RepoDigests?.includes(receipt.image.resolved_digest)) errors.push('image replay mismatch');
    if (inspect.Id !== receipt.platform.container_id || inspect.Image !== image.Id) errors.push('container replay mismatch');
    if (canonical(argv) !== canonical(receipt.command.argv)
      || receipt.command.sha256 !== sha256(canonical(argv))) errors.push('command replay mismatch');
    if (inspect.Config?.Labels?.['org.mythipi.probe'] !== receipt.probe_id) errors.push('probe label replay mismatch');
    if (inspect.HostConfig?.NetworkMode !== 'none' || receipt.authority.network_mode !== 'none'
      || inspect.HostConfig?.ReadonlyRootfs !== true || receipt.authority.read_only_rootfs !== true
      || (inspect.HostConfig?.Binds || []).length || (inspect.Mounts || []).length
      || receipt.authority.mounts?.length) errors.push('authority replay mismatch');
    if (canonical(receipt.authority.environment) !== canonical(env)
      || env.some(name => credential.test(name)) || receipt.authority.credential_environment?.length) {
      errors.push('credential environment replay mismatch');
    }
    const start = Date.parse(inspect.State?.StartedAt);
    const finish = Date.parse(inspect.State?.FinishedAt);
    if (inspect.State?.Status !== 'exited' || inspect.State?.ExitCode !== 0
      || receipt.lifecycle.started_at !== inspect.State?.StartedAt
      || receipt.lifecycle.finished_at !== inspect.State?.FinishedAt
      || receipt.lifecycle.elapsed_ms !== finish - start || !Number.isFinite(start) || !Number.isFinite(finish)
      || finish < start || receipt.lifecycle.exit_code !== 0 || receipt.lifecycle.status !== 'completed') {
      errors.push('lifecycle replay mismatch');
    }
    if (output.os !== 'linux' || output.os !== receipt.platform.os || output.arch !== receipt.platform.arch
      || output.uid !== receipt.platform.uid || !Array.isArray(output.credential_markers)
      || output.credential_markers.length || receipt.platform.credential_markers?.length) errors.push('platform output replay mismatch');
    if (!receipt.platform.container_id.startsWith(String(stats.ID || ''))
      || stats.Name !== receipt.probe_id) errors.push('resource replay identity mismatch');
  } catch (error) {
    errors.push(`independent raw replay failed (${error.message})`);
  }
  const unique = [...new Set(errors)];
  return {
    valid: unique.length === 0,
    disposition: unique.length === 0 ? 'platform_admitted' : 'platform_rejected',
    errors: unique,
    receipt_hash: receipt?.receipt_hash || null,
  };
}
