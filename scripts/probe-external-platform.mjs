import { execFile as execFileCallback, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { atomicWrite, canonical, sha256 } from '../lib/canonical.mjs';
import {
  EXTERNAL_PLATFORM_PROBE_ROOT,
  createExternalPlatformReceipt,
  verifyExternalPlatformReceipt,
} from '../lib/external-platform-receipt.mjs';

const execFile = promisify(execFileCallback);
const root = process.cwd();
const live = process.argv.includes('--live');
if (!live) {
  process.stdout.write(`${JSON.stringify({ status: 'not-run', reason: 'pass --live to execute the zero-model E1-016 Docker probe' })}\n`);
  process.exit(0);
}
const imageArg = process.argv.indexOf('--image');
if (imageArg < 0 || !process.argv[imageArg + 1]) throw new Error('--image requires an existing local image reference');
const requestedRef = process.argv[imageArg + 1];
if (execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()) {
  throw new Error('external platform probe requires a clean, committed worktree');
}
const repositoryCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const protocolBytes = execFileSync('git', ['show', `${repositoryCommit}:config/e1-external-runtime-probe-016.json`], { cwd: root });
const protocol = JSON.parse(protocolBytes.toString('utf8'));
if (protocol.model_requests !== 0 || protocol.experiment_id !== 'e1-016-external-runtime-probe') {
  throw new Error('E1-016 protocol identity is invalid');
}
const protocolHash = sha256(canonical(protocol));
const docker = process.env.DOCKER_BIN || 'docker';
const probeId = `${protocol.experiment_id}-${randomUUID()}`;
const containerName = probeId.replaceAll(/[^a-zA-Z0-9_.-]/g, '-').slice(0, 120);
const runRoot = path.join(root, ...EXTERNAL_PLATFORM_PROBE_ROOT.split('/'), probeId);
const rawRoot = path.join(runRoot, 'raw');
await mkdir(rawRoot, { recursive: true });

async function dockerRaw(args, timeout = 30000) {
  const result = await execFile(docker, args, {
    cwd: root,
    encoding: 'buffer',
    timeout,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  return { stdout: Buffer.from(result.stdout), stderr: Buffer.from(result.stderr) };
}

let created = false;
let stage = 'runtime_identity';
try {
  const context = await dockerRaw(['context', 'show']);
  const version = await dockerRaw(['version', '--format', '{{json .}}']);
  stage = 'image_identity';
  const requestedImage = await dockerRaw(['image', 'inspect', requestedRef]);
  const requestedImageValue = JSON.parse(requestedImage.stdout.toString('utf8'));
  if (!Array.isArray(requestedImageValue) || requestedImageValue.length !== 1) throw new Error('image inspect returned an ambiguous identity');
  const imageRecord = requestedImageValue[0];
  const resolvedId = imageRecord.Id;
  const resolvedDigest = (imageRecord.RepoDigests || [])[0];
  if (!/^sha256:[a-f0-9]{64}$/.test(resolvedId || '') || !/^.+@sha256:[a-f0-9]{64}$/.test(resolvedDigest || '')) {
    throw new Error('local image lacks a registry digest and cannot be admitted');
  }
  const image = await dockerRaw(['image', 'inspect', resolvedId]);
  stage = 'container_create';
  const script = [
    "names=$(env | cut -d= -f1 | grep -Ei '(^|_)(API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|CREDENTIAL|COOKIE)($|_)' || true)",
    '[ -z "$names" ] || exit 91',
    "os=$(uname -s | tr '[:upper:]' '[:lower:]')",
    'arch=$(uname -m)',
    'uid=$(id -u)',
    "printf '{\"os\":\"%s\",\"arch\":\"%s\",\"uid\":%s,\"credential_markers\":[]}\\n' \"$os\" \"$arch\" \"$uid\"",
    'sleep 5',
  ].join('; ');
  const commandArgv = ['/bin/sh', '-c', script];
  const createdResult = await dockerRaw([
    'create', '--name', containerName,
    '--label', `org.mythipi.probe=${probeId}`,
    '--network', 'none', '--read-only',
    '--env', `MYTHIPI_PROBE_ID=${probeId}`,
    '--entrypoint', commandArgv[0],
    resolvedId, ...commandArgv.slice(1),
  ]);
  created = true;
  const containerId = createdResult.stdout.toString('utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(containerId)) throw new Error('Docker create did not return a full container ID');
  stage = 'container_execute';
  await dockerRaw(['start', containerName]);
  const stats = await dockerRaw(['stats', '--no-stream', '--format', '{{json .}}', containerName], 30000);
  const waited = await dockerRaw(['wait', containerName], 30000);
  if (waited.stdout.toString('utf8').trim() !== '0') throw new Error(`probe container exited ${waited.stdout.toString('utf8').trim()}`);
  const logs = await dockerRaw(['logs', containerName]);
  const inspect = await dockerRaw(['inspect', containerName]);
  stage = 'receipt_construction';
  const inspectValue = JSON.parse(inspect.stdout.toString('utf8'))[0];
  const raw = {
    context: context.stdout,
    version: version.stdout,
    image: image.stdout,
    stdout: logs.stdout,
    stderr: logs.stderr,
    inspect: inspect.stdout,
    stats: stats.stdout,
  };
  const receipt = createExternalPlatformReceipt({
    probeId,
    repositoryCommit,
    protocolHash,
    image: { requested_ref: requestedRef, resolved_id: resolvedId, resolved_digest: resolvedDigest },
    commandArgv,
    startedAt: inspectValue?.State?.StartedAt,
    finishedAt: inspectValue?.State?.FinishedAt,
    containerId,
    raw,
  });
  for (const [key, bytes] of Object.entries(raw)) await atomicWrite(path.join(rawRoot, `${key}.bin`), bytes);
  await atomicWrite(path.join(runRoot, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
  stage = 'receipt_verification';
  const primary = verifyExternalPlatformReceipt(receipt, raw, { probeId, repositoryCommit, protocolHash });
  await atomicWrite(path.join(runRoot, 'primary-verification.json'), `${JSON.stringify(primary, null, 2)}\n`);
  if (!primary.valid) throw new Error(`primary platform receipt verification failed: ${primary.errors.join('; ')}`);
  stage = 'complete';
  process.stdout.write(`${JSON.stringify({
    status: 'receipt-written',
    probe_id: probeId,
    run_root: path.relative(root, runRoot).replaceAll('\\', '/'),
    receipt_hash: receipt.receipt_hash,
    image_digest: resolvedDigest,
    model_requests: 0,
  })}\n`);
} catch (error) {
  const failure = {
    schema_version: 1,
    kind: 'external-platform-probe-failure-v1',
    probe_id: probeId,
    repository_commit: repositoryCommit,
    protocol_hash: protocolHash,
    requested_image: requestedRef,
    stage,
    error: error.message,
    model_requests: 0,
  };
  await atomicWrite(path.join(runRoot, 'failure.json'), `${JSON.stringify(failure, null, 2)}\n`);
  throw error;
} finally {
  if (created) {
    try { await dockerRaw(['rm', '-f', containerName]); } catch {}
  }
}
