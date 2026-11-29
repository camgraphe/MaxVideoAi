import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { Readable } from 'node:stream';
import type { EnsureFastStartVideoDependencies } from '../frontend/server/video-faststart';

const sdk = createRequire(resolve('frontend/package.json'))('@aws-sdk/client-s3') as typeof import('@aws-sdk/client-s3');
const publicBase = 'https://offline-copy.example.test';
Object.assign(process.env, {
  S3_BUCKET: 'offline-stable-copy', S3_REGION: 'eu-west-1', S3_PUBLIC_BASE_URL: publicBase,
  S3_ACCESS_KEY_ID: 'offline', S3_SECRET_ACCESS_KEY: 'offline', VIDEO_FASTSTART_MAX_BYTES: '12',
});
const modules = Promise.all([import('../frontend/server/video-faststart'), import('../frontend/server/storage-read')]);
const owner = { jobId: 'job-sensitive', userId: 'account-sensitive', idempotentOutput: true, videoUrl: 'https://provider.example.test/output.mp4' };
type StoredVideo = { bytes: Buffer; marker?: string; mime?: string };
const unavailable = (status: number) => Object.assign(new Error('offline storage'), { $metadata: { httpStatusCode: status } });

function storageFixture(t: TestContext) {
  const objects = new Map<string, StoredVideo>();
  const puts: string[] = [];
  const state = { loseAcknowledgement: false, invalidHead: false, missingStatus: 404 };
  t.mock.method(sdk.S3Client.prototype, 'send', async (command: InstanceType<typeof sdk.HeadObjectCommand> | InstanceType<typeof sdk.PutObjectCommand>) => {
    const key = command.input.Key!;
    if (command instanceof sdk.HeadObjectCommand) {
      const saved = objects.get(key);
      if (state.invalidHead) return { ContentType: 'video/mp4', ContentLength: 10, Metadata: { 'wan-recovery-id': 'unrelated' } };
      if (!saved) throw unavailable(state.missingStatus);
      return { ContentType: saved.mime, ContentLength: saved.bytes.length, Metadata: { 'wan-recovery-id': saved.marker } };
    }
    assert.ok(command instanceof sdk.PutObjectCommand);
    assert.equal(command.input.IfNoneMatch, '*');
    const chunks = [];
    for await (const chunk of command.input.Body as Readable) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    assert.equal(command.input.ContentLength, bytes.length);
    puts.push(key);
    if (objects.has(key)) throw unavailable(412);
    objects.set(key, { bytes, marker: command.input.Metadata?.['wan-recovery-id'], mime: command.input.ContentType });
    if (state.loseAcknowledgement) throw unavailable(503);
    return {};
  });
  return { objects, puts, state };
}

function copyWith(bytes: string): EnsureFastStartVideoDependencies {
  return {
    fetchFn: async () => new Response(bytes, { headers: { 'content-type': 'video/mp4', 'content-length': String(bytes.length) } }),
    ensureExecutableFfmpegPathFn: async file => file,
    getFfmpegPathFn: () => '/offline/ffmpeg',
    runFastStartFn: async (_ffmpeg, input, output) => { await writeFile(output, Buffer.concat([Buffer.from('remux:'), await readFile(input)])); },
    probeVideoFileFn: async () => ({ streams: [{ codec_type: 'video', duration: '4.0' }] }),
  };
}

test('racing buffered and oversized recovery writes pick the same owned original and preserve its actual bytes', async t => {
  const [{ ensureFastStartVideo }, { isOwnedMediaStorageKey }] = await modules;
  const { objects, puts } = storageFixture(t);
  let bufferedFacts = 0;
  const [small, large] = await Promise.all([
    ensureFastStartVideo({ ...owner, onVideoMediaFacts: () => { bufferedFacts++; } }, copyWith('small')),
    ensureFastStartVideo(owner, copyWith('original-is-larger-than-the-remux-budget')),
  ]);
  assert.equal(objects.size, 1);
  assert.equal(puts.length, 2);
  const [key, stored] = [...objects][0];
  assert.deepEqual(puts, [key, key]);
  assert.equal(small, publicBase + '/' + key);
  assert.equal(large, small);
  assert.doesNotMatch(key, /job-sensitive|account-sensitive/);
  assert.equal(isOwnedMediaStorageKey({ key, userId: owner.userId }), true);
  assert.equal(isOwnedMediaStorageKey({ key, userId: 'other' }), false);
  assert.match(stored.marker!, /^[a-f0-9]{64}$/);
  assert.ok(['remux:small', 'original-is-larger-than-the-remux-budget'].includes(stored.bytes.toString()));
  assert.equal(bufferedFacts, stored.bytes.toString() === 'remux:small' ? 1 : 0);
});

test('a lost PUT acknowledgement reuses the verified original even when the supplier URL expires', async t => {
  const [{ ensureFastStartVideo }] = await modules;
  const { objects, puts, state } = storageFixture(t);
  t.mock.method(console, 'warn', () => {});
  state.missingStatus = 403;
  state.loseAcknowledgement = true;
  assert.equal(await ensureFastStartVideo(owner, copyWith('short')), null);
  assert.equal(objects.size, 1);
  const [key] = objects.keys();
  let fetches = 0;
  const next = await ensureFastStartVideo(owner, {
    ...copyWith('unused'), fetchFn: async () => { fetches++; return new Response(null, { status: 403 }); },
  });
  assert.equal(next, publicBase + '/' + key);
  assert.deepEqual(puts, [key]);
  assert.equal(fetches, 0);
});

test('a failed download can retry and different jobs or owners receive distinct scoped keys', async t => {
  const [{ ensureFastStartVideo }] = await modules;
  const { objects, puts } = storageFixture(t);
  t.mock.method(console, 'warn', () => {});
  const truncated = { ...copyWith('unused'), fetchFn: async () => new Response('short', { headers: {
    'content-type': 'video/mp4', 'content-length': '54',
  } }) };
  assert.equal(await ensureFastStartVideo(owner, truncated), null);
  const truncatedBuffer = { ...copyWith('unused'), fetchFn: async () => new Response('short', { headers: {
    'content-type': 'video/mp4', 'content-length': '8',
  } }) };
  assert.equal(await ensureFastStartVideo(owner, truncatedBuffer), null);
  assert.equal(objects.size, 0);
  const one = await ensureFastStartVideo(owner, copyWith('retry'));
  const two = await ensureFastStartVideo({ ...owner, jobId: owner.jobId + '-other' }, copyWith('retry'));
  const three = await ensureFastStartVideo({ ...owner, userId: owner.userId + '-other' }, copyWith('retry'));
  assert.ok(one && two && three);
  assert.equal(new Set([one, two, three]).size, 3);
  assert.equal(puts.length, 3);
});

test('a foreign object or missing owner cannot be returned or overwritten', async t => {
  const [{ ensureFastStartVideo }] = await modules;
  const { puts, state } = storageFixture(t);
  state.invalidHead = true;
  const deps = { ...copyWith('unused'), fetchFn: async () => { throw Error('unexpected fetch'); } };
  assert.equal(await ensureFastStartVideo(owner, deps), null);
  assert.equal(await ensureFastStartVideo({ ...owner, userId: null }, deps), null);
  assert.deepEqual(puts, []);
});
