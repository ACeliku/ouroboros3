import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { canonical, hashObject, sha256 } from '../lib/canonical.mjs';
import {
  EXTERNAL_PLATFORM_PROBE_ROOT,
  createExternalPlatformReceipt,
  verifyExternalPlatformReceipt,
} from '../lib/external-platform-receipt.mjs';
import { independentlyReplayExternalPlatformReceipt } from '../lib/external-platform-replay.mjs';

test('zero-model platform diagnostics cannot enter governed preserved-run projection', () => {
  assert.equal(EXTERNAL_PLATFORM_PROBE_ROOT, 'runtime/platform-probes');
  assert.equal(EXTERNAL_PLATFORM_PROBE_ROOT.startsWith('runs/'), false);
});

const protocol = JSON.parse(await readFile(new URL('../config/e1-external-runtime-probe-016.json', import.meta.url), 'utf8'));
const expected = {
  probeId: 'e1-016-platform-probe-test',
  repositoryCommit: 'a'.repeat(40),
  protocolHash: sha256(canonical(protocol)),
};

function fixture() {
  const startedAt = '2026-07-13T16:40:00.000Z';
  const finishedAt = '2026-07-13T16:40:02.000Z';
  const containerId = 'b'.repeat(64);
  const imageId = `sha256:${'c'.repeat(64)}`;
  const digest = `alpine@sha256:${'d'.repeat(64)}`;
  const commandArgv = ['/bin/sh', '-c', 'probe'];
  const raw = {
    context: Buffer.from('desktop-linux\n'),
    version: Buffer.from(`${JSON.stringify({
      Client: { Version: '29.2.0' },
      Server: { Version: '29.2.0', Os: 'linux', Arch: 'amd64', Platform: { Name: 'Docker Desktop' } },
    })}\n`),
    image: Buffer.from(`${JSON.stringify([{
      Id: imageId, RepoDigests: [digest], Os: 'linux', Architecture: 'amd64',
    }])}\n`),
    stdout: Buffer.from(`${JSON.stringify({ os: 'linux', arch: 'x86_64', uid: 0, credential_markers: [] })}\n`),
    stderr: Buffer.from(''),
    inspect: Buffer.from(`${JSON.stringify([{
      Id: containerId,
      Image: imageId,
      Config: {
        Image: imageId,
        Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'MYTHIPI_PROBE_ID=e1-016-platform-probe-test'],
        Cmd: commandArgv.slice(1),
        Entrypoint: [commandArgv[0]],
        Labels: { 'org.mythipi.probe': expected.probeId },
      },
      HostConfig: { NetworkMode: 'none', Binds: null, ReadonlyRootfs: true },
      Mounts: [],
      State: { Status: 'exited', ExitCode: 0, StartedAt: startedAt, FinishedAt: finishedAt },
    }])}\n`),
    stats: Buffer.from(`${JSON.stringify({ Container: expected.probeId, ID: containerId.slice(0, 12), Name: expected.probeId, CPUPerc: '0.00%', MemUsage: '1MiB / 2GiB' })}\n`),
  };
  return {
    raw,
    receipt: createExternalPlatformReceipt({
      ...expected,
      image: { requested_ref: 'alpine:3.21', resolved_id: imageId, resolved_digest: digest },
      commandArgv,
      startedAt,
      finishedAt,
      containerId,
      raw,
    }),
  };
}

function verifyBoth(receipt, raw) {
  return [
    verifyExternalPlatformReceipt(receipt, raw, expected),
    independentlyReplayExternalPlatformReceipt(receipt, raw, expected),
  ];
}

test('digest-pinned no-authority Linux platform receipt passes both verifiers', () => {
  const { receipt, raw } = fixture();
  for (const result of verifyBoth(receipt, raw)) {
    assert.equal(result.valid, true, result.errors.join('; '));
    assert.equal(result.disposition, 'platform_admitted');
  }
});

test('raw artifact mutation fails both verifiers without trusting receipt prose', () => {
  for (const key of ['context', 'version', 'image', 'stdout', 'stderr', 'inspect', 'stats']) {
    const { receipt, raw } = fixture();
    raw[key] = Buffer.concat([raw[key], Buffer.from('tamper')]);
    for (const result of verifyBoth(receipt, raw)) assert.equal(result.valid, false, key);
  }
});

test('resealed identity, authority, lifecycle, and command mutations fail closed', () => {
  const mutations = [
    value => { value.image.resolved_digest = `alpine@sha256:${'e'.repeat(64)}`; },
    value => { value.authority.network_mode = 'bridge'; },
    value => { value.authority.mounts = [{ source: 'C:/Users', destination: '/host' }]; },
    value => { value.authority.credential_environment = ['OPENAI_API_KEY']; },
    value => { value.lifecycle.exit_code = 1; },
    value => { value.lifecycle.status = 'failed'; },
    value => { value.command.argv = ['/bin/sh', '-c', 'different']; },
    value => { value.runtime.server_os = 'windows'; },
  ];
  for (const mutate of mutations) {
    const { receipt, raw } = fixture();
    mutate(receipt);
    receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
    for (const result of verifyBoth(receipt, raw)) assert.equal(result.valid, false);
  }
});

test('credential-like environment in raw inspect is rejected even after resealing artifacts', () => {
  const { receipt, raw } = fixture();
  const inspect = JSON.parse(raw.inspect);
  inspect[0].Config.Env.push('OPENAI_API_KEY=secret');
  raw.inspect = Buffer.from(`${JSON.stringify(inspect)}\n`);
  receipt.observations.inspect.sha256 = sha256(raw.inspect);
  receipt.observations.inspect.bytes = raw.inspect.length;
  receipt.receipt_hash = hashObject(receipt, ['receipt_hash']);
  for (const result of verifyBoth(receipt, raw)) assert.equal(result.valid, false);
});
