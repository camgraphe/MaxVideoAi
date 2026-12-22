import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';

// The real S3 client signs GETs and PUTs against a loopback bucket. ffprobe and ffmpeg read a real MP4.
test('private video derivatives use the job owner and persist only durable URLs', async t => {
  const bucket = 'video-derivatives-test';
  const originalPath = `/${bucket}/renders/owner/original.mp4`;
  const ownerHash = createHash('sha256').update('owner').digest('hex').slice(0, 32);
  const ownedPath = `/${bucket}/editorial/drafts/owned-media/by-content/${ownerHash}/`;
  const ownedOriginalPath = ownedPath + 'original.mp4';
  const original = readFileSync('frontend/public/media/mcp/project-demo/watch-wan-3-prime-scroll.mp4');
  const reads: Array<{ path: string; signed: boolean }> = [];
  const writes: Array<{ path: string; mime: string; bytes: number; cache?: string; acl?: string }> = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://localhost');
    if (req.method === 'PUT') {
      if (!req.headers.authorization || (!url.pathname.startsWith(`/${bucket}/renders/`) && !url.pathname.startsWith(ownedPath))) {
        res.writeHead(403).end();
        return;
      }
      let bytes = 0;
      for await (const chunk of req) bytes += chunk.length;
      writes.push({ path: url.pathname, mime: req.headers['content-type']!,
        bytes: Number(req.headers['x-amz-decoded-content-length']) || bytes,
        cache: req.headers['cache-control'], acl: req.headers['x-amz-acl'] as string | undefined });
      res.writeHead(200, { etag: '"test"' }).end();
      return;
    }
    const signed = url.searchParams.has('X-Amz-Signature');
    reads.push({ path: url.pathname, signed });
    if (url.pathname !== '/provider.mp4' && (!signed || ![originalPath, ownedOriginalPath].includes(url.pathname))) {
      res.writeHead(403).end();
      return;
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), original.length - 1) : original.length - 1;
    res.writeHead(range ? 206 : 200, { 'content-type': 'video/mp4', 'content-length': end - start + 1,
      'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${original.length}` } : {}) });
    res.end(original.subarray(start, end + 1));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); return new Promise<void>(done => server.close(() => done())); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}`;
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  Object.assign(process.env, { S3_PUBLIC_BASE_URL: base + '/' + bucket, S3_BUCKET: bucket, S3_REGION: 'us-east-1',
    AWS_ENDPOINT_URL_S3: base, S3_ACCESS_KEY_ID: 'qa', S3_SECRET_ACCESS_KEY: 'qa-secret', S3_UPLOAD_ACL: 'public-read' });
  const { createSignedDownloadUrl } = await import('../frontend/server/storage-read');
  assert.equal(new URL(await createSignedDownloadUrl('renders/owner/original.mp4', { expiresInSeconds: 300 })).origin, base);
  const { ensureJobThumbnail } = await import('../frontend/server/thumbnails');
  const { ensureJobPreviewVideo } = await import('../frontend/server/video-preview');
  const { ensureJobKeyframes } = await import('../frontend/server/video-keyframes');
  const { ensureFastStartVideo } = await import('../frontend/server/video-faststart');
  const { isOwnedPrivateVideoOutput, requiresOwnedPrivateFalOutput } = await import('../frontend/server/owned-private-video-output');
  for (const id of ['happywan', 'happywan-prime', 'kling-v4-5-preview']) {
    assert.equal(requiresOwnedPrivateFalOutput(id, true), true);
    assert.equal(requiresOwnedPrivateFalOutput(id, false), false);
  }
  assert.equal(requiresOwnedPrivateFalOutput('kling-v4', true), false);
  const { readVideoDerivativeSource } = await import('../frontend/server/video-derivative-source');
  const { detectHasAudioStream, detectVideoDimensions } = await import('../frontend/server/media/detect-has-audio');
  const canonical = base + originalPath;
  const ownedOriginal = base + ownedOriginalPath;
  const options = { userId: 'owner', jobId: 'job', videoUrl: canonical, durationSec: 6 };
  for (const [name, thumbSource, finalSource] of [
    ['private sources', canonical, canonical],
    ['readable provider and private copy', base + '/provider.mp4', canonical],
    ['readable sources', base + '/provider.mp4', base + '/provider.mp4'],
  ]) await t.test(name, async () => {
    reads.length = 0; writes.length = 0;
    const output = { ...options, videoUrl: finalSource, privateOutput: true };
    assert.deepEqual(await detectVideoDimensions(finalSource, { userId: 'owner' }), { width: 1920, height: 1080 });
    const thumb = await ensureJobThumbnail({ ...output, videoUrl: thumbSource });
    const preview = await ensureJobPreviewVideo(output);
    const frames = await ensureJobKeyframes(output);
    assert.ok(thumb && preview && frames?.start && frames.middle && frames.end);
    for (const url of [thumb, preview, frames.start, frames.middle, frames.end]) {
      assert.ok(url.startsWith(base + '/' + bucket + '/renders/'));
      assert.equal(new URL(url).search, '');
    }
    assert.equal(writes.length, 5);
    assert.equal(writes.filter(item => item.mime === 'image/jpeg').length, 4);
    assert.ok(writes.every(item => item.bytes > 0 && item.acl === undefined && item.cache === 'private, no-store'));
    assert.equal(reads.some(item => item.signed), finalSource === canonical);
    const readCount = reads.length;
    assert.equal(await ensureJobThumbnail({ ...options, existingThumbUrl: thumb }), thumb);
    assert.equal(await ensureJobPreviewVideo({ ...options, existingPreviewVideoUrl: preview }), preview);
    assert.deepEqual(await ensureJobKeyframes({ ...options, existingKeyframeUrls: frames }), frames);
    assert.equal(reads.length, readCount);
    assert.equal(writes.length, 5);
  });

  await t.test('private HappyWan original and all display derivatives share the protected owner directory', async () => {
    reads.length = 0;
    writes.length = 0;
    const source = { ...options, videoUrl: base + '/provider.mp4', ownedPrivateOutput: true };
    const mockProvider = { isStorageUrlFn: () => false };
    const remux = await ensureFastStartVideo(source, mockProvider);
    const directCopy = await ensureFastStartVideo(source, { ...mockProvider, getFfmpegPathFn: () => null });
    const output = { ...options, videoUrl: ownedOriginal, privateOutput: true };
    assert.equal(typeof await detectHasAudioStream(ownedOriginal, { userId: 'owner' }), 'boolean');
    const thumb = await ensureJobThumbnail(output);
    const preview = await ensureJobPreviewVideo(output);
    const frames = await ensureJobKeyframes(output);
    for (const url of [remux, directCopy, thumb, preview, frames?.start, frames?.middle, frames?.end]) {
      assert.ok(url?.startsWith(base + ownedPath));
      assert.ok(isOwnedPrivateVideoOutput(url, 'owner'));
      assert.ok(!isOwnedPrivateVideoOutput(url, 'other'));
      assert.ok(!isOwnedPrivateVideoOutput(url + '?X-Amz-Signature=temporary', 'owner'));
    }
    assert.equal(writes.length, 7);
    assert.equal(writes[1].bytes, original.length);
    assert.equal(writes.filter(write => write.mime === 'image/jpeg').length, 4);
    assert.ok(writes.every(write => write.path.startsWith(ownedPath) && !write.acl && write.cache === 'private, no-store'));
    assert.ok(reads.some(read => read.path === ownedOriginalPath && read.signed));

    writes.length = 0;
    assert.equal(await ensureJobThumbnail({ ...output, userId: 'other' }), null);
    assert.equal(await ensureJobPreviewVideo({ ...output, userId: 'other' }), null);
    assert.equal(await ensureJobKeyframes({ ...output, userId: 'other' }), null);
    assert.equal(writes.length, 0);
  });

  await t.test('a refused original cannot supply another owner or anonymous readers with a grant', async () => {
    for (const userId of ['other', null]) {
      reads.length = 0; writes.length = 0;
      const url = canonical + '?X-Amz-Signature=untrusted';
      assert.equal(await detectVideoDimensions(url, { userId }), null);
      assert.equal(await ensureJobThumbnail({ ...options, userId, videoUrl: url }), null);
      assert.equal(await ensureJobPreviewVideo({ ...options, userId, videoUrl: url }), null);
      assert.equal(await ensureJobKeyframes({ ...options, userId, videoUrl: url }), null);
      assert.ok(reads.length >= 4);
      assert.ok(reads.every(item => !item.signed));
      assert.equal(writes.length, 0);
    }
  });

  await t.test('public renders keep their existing storage settings', async () => {
    reads.length = 0;
    writes.length = 0;
    assert.ok(await ensureJobPreviewVideo({ ...options, videoUrl: base + '/provider.mp4' }));
    assert.equal(writes.length, 1);
    assert.equal(writes[0].acl, 'public-read');
    assert.match(writes[0].cache ?? '', /^public,/);
    assert.ok(reads.every(item => !item.signed));
  });

  await t.test('an unavailable owned object stays unavailable after a signed retry', async () => {
    const missing = canonical.replace('original.mp4', 'unavailable.mp4');
    reads.length = 0;
    writes.length = 0;
    assert.equal(await detectVideoDimensions(missing, { userId: 'owner' }), null);
    assert.equal(await ensureJobThumbnail({ ...options, videoUrl: missing }), null);
    assert.ok(reads.some(item => item.signed));
    assert.equal(writes.length, 0);
  });

  await t.test('private reads preserve existing frames and cannot exceed the byte limit', async () => {
    writes.length = 0;
    const start = canonical.replace('original.mp4', 'first.jpg');
    const result = await ensureJobKeyframes({ ...options, existingKeyframeUrls: { start } });
    assert.equal(result?.start, start);
    assert.ok(result?.middle && result.end);
    assert.equal(writes.length, 2);
    assert.ok(writes.every(item => item.acl === undefined && item.cache === 'private, no-store'));
    assert.equal(await readVideoDerivativeSource({ url: canonical, userId: 'owner', maxBytes: 100, signal: AbortSignal.timeout(5000) }), null);
  });
});
