import assert from 'node:assert/strict';
import { createCipheriv, createHash } from 'node:crypto';
import test from 'node:test';
import { GET, HEAD } from '../frontend/app/api/preview-media/happywan/soft-capture/[asset]/route';
import modeMedia from '../frontend/config/model-cinematic-happywan-demos.json';

const prefix = '/api/preview-media/happywan/soft-capture/';
const previewEnv = {
  VERCEL_ENV: 'preview',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW: '1',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64_TAIL: '',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_VIDEO_URL: 'https://storage.example.fal.media/files/soft-capture.mp4',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64: Buffer.from('RIFF\x04\x00\x00\x00WEBP', 'binary').toString('base64'),
  MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY: Buffer.alloc(32, 1).toString('base64'),
  S3_BUCKET: 'happywan-preview-fixture',
  S3_REGION: 'eu-west-1',
  S3_ACCESS_KEY_ID: 'fixture-storage-key',
  S3_SECRET_ACCESS_KEY: 'fixture-storage-secret',
};
const context = (asset: string) => ({ params: Promise.resolve({ asset }) });
const requestFor = (asset: string, range?: string) =>
  new Request('https://review.vercel.app' + prefix + asset, { headers: range ? { Range: range } : {} });

async function withEnv<T>(env: Partial<typeof previewEnv>, run: () => Promise<T>) {
  const keys = Object.keys(previewEnv) as (keyof typeof previewEnv)[];
  const saved = keys.map(key => [key, process.env[key]] as const);
  Object.assign(process.env, previewEnv, env);
  try {
    return await run();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('the HappyWan review assets are unavailable in production or with the review gate disabled', async () => {
  for (const env of [{ VERCEL_ENV: 'production' }, { MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW: '0' }]) {
    await withEnv(env, async () => {
      for (const asset of ['video', 'poster']) {
        assert.equal((await GET(requestFor(asset), context(asset))).status, 404);
        assert.equal((await HEAD(requestFor(asset), context(asset))).status, 404);
      }
    });
  }
});

test('the protected review serves the poster without exposing the configured source', async () => {
  await withEnv({}, async () => {
    const response = await GET(requestFor('poster'), context('poster'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/webp');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'), previewEnv.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64);
    assert.equal((await GET(requestFor('other'), context('other'))).status, 404);
  });
});

test('only registered reviewed MP4s get the larger protected mode envelope', async (t) => {
  const plain = Buffer.alloc(4_000_000, 7);
  const reviewed = createHash('sha256').update(plain).digest('hex') + '.mp4';
  const cases = [
    { id: 'large-reviewed', name: reviewed, size: plain.length, reviewed: true },
    { id: 'large-pending', name: '1'.repeat(64) + '.mp4', size: plain.length, reviewed: false },
    { id: 'too-large-reviewed', name: '2'.repeat(64) + '.mp4', size: plain.length + 1, reviewed: true },
    { id: 'unlisted-reviewed', name: '3'.repeat(64) + '.mp4', reviewed: true },
    { id: 'wrong-type-reviewed', name: '4'.repeat(64) + '.webp', size: plain.length, reviewed: true },
  ];
  const sizes: Record<string, number> = modeMedia.previewSizes;
  const demos: Record<string, unknown> = modeMedia.models.happywan;
  const assets: Record<string, unknown> = modeMedia.assets;
  const unrelated = '5'.repeat(64) + '.mp4';
  const originalHash = '6'.repeat(64);
  const original = originalHash + '.mp4';
  sizes[unrelated] = plain.length;
  sizes[original] = plain.length;
  for (const fixture of cases) {
    if (fixture.size) sizes[fixture.name] = fixture.size;
    demos[fixture.id] = { sources: ['source-first-frame'], result: fixture.id, prompt: 'Continue the shot.', reviewed: fixture.reviewed };
    assets[fixture.id] = { kind: 'video', src: '/api/preview-media/happywan/modes/' + fixture.name, originalSha256: originalHash };
  }
  t.after(() => {
    delete sizes[unrelated];
    delete sizes[original];
    for (const fixture of cases) {
      delete sizes[fixture.name];
      delete demos[fixture.id];
      delete assets[fixture.id];
    }
  });

  function seal(bytes: Buffer) {
    const nonce = Buffer.alloc(12, 9);
    const key = Buffer.from(previewEnv.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY, 'base64');
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(reviewed));
    const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
  }
  let stored = seal(plain);
  const fetcher = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new URL(url).pathname, `/editorial/previews/happywan-modes/encrypted/${reviewed}.enc`);
    assert.equal(options.redirect, 'error');
    return new Response(options.method === 'HEAD' ? null : Uint8Array.from(stored), {
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(stored.length) },
    });
  });
  await withEnv({}, async () => {
    const { GET: getModeMedia, HEAD: headModeMedia } = await import('../frontend/app/api/preview-media/happywan/modes/[asset]/route');
    for (const name of [unrelated, original, ...cases.slice(1).map(fixture => fixture.name)]) {
      assert.equal((await headModeMedia(requestFor(name), context(name))).status, 404, name);
    }
    await withEnv({ VERCEL_ENV: 'production' }, async () => {
      assert.equal((await headModeMedia(requestFor(reviewed), context(reviewed))).status, 404);
    });
    assert.equal(fetcher.mock.callCount(), 0);

    const head = await headModeMedia(requestFor(reviewed), context(reviewed));
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(plain.length));
    assert.equal(head.headers.get('cache-control'), 'private, no-store');
    assert.equal(head.headers.get('x-robots-tag'), 'noindex, nofollow');
    const partial = await getModeMedia(requestFor(reviewed, 'bytes=-4'), context(reviewed));
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get('content-range'), 'bytes 3999996-3999999/4000000');
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()), plain.subarray(-4));

    stored[12] ^= 1;
    assert.equal((await getModeMedia(requestFor(reviewed, 'bytes=0-3'), context(reviewed))).status, 502);
    stored = seal(Buffer.alloc(plain.length, 6));
    assert.equal((await getModeMedia(requestFor(reviewed, 'bytes=0-3'), context(reviewed))).status, 502);
    stored = stored.subarray(0, -1);
    assert.equal((await getModeMedia(requestFor(reviewed, 'bytes=0-3'), context(reviewed))).status, 502);
  });
});

test('the capability demonstrations admit only registered Preview assets and single byte ranges', async (t) => {
  const { GET: getModeMedia } = await import('../frontend/app/api/preview-media/happywan/modes/[asset]/route');
  const fetcher = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Rejected media must never access storage'); });
  const known = Object.keys(modeMedia.previewSizes).find(asset => asset.endsWith('.mp4'))!;
  await withEnv({ VERCEL_ENV: 'production' }, async () => {
    assert.equal((await getModeMedia(requestFor(known), context(known))).status, 404);
  });
  await withEnv({ MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY: '' }, async () => {
    assert.equal((await getModeMedia(requestFor(known), context(known))).status, 404);
  });
  await withEnv({}, async () => {
    const unknown = '0'.repeat(64) + '.mp4';
    assert.equal((await getModeMedia(requestFor(unknown), context(unknown))).status, 404);
    const badRange = await getModeMedia(requestFor(known, 'bytes=0-1,4-5'), context(known));
    assert.equal(badRange.status, 416);
    assert.match(badRange.headers.get('content-range')!, /^bytes \*\/\d+$/);
  });
  assert.equal(fetcher.mock.callCount(), 0);
});

test('large review posters can be split across environment variables and a truncated RIFF is rejected', async () => {
  const full = previewEnv.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64;
  const first = full.slice(0, -4);
  await withEnv({ MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64: first }, async () => {
    assert.equal((await GET(requestFor('poster'), context('poster'))).status, 404);
  });
  await withEnv({
    MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64: first,
    MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64_TAIL: full.slice(-4),
  }, async () => {
    const response = await GET(requestFor('poster'), context('poster'));
    assert.equal(response.status, 200);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'), full);
  });
});

test('video preview forwards the player byte range and streams the validated MP4 response', async (t) => {
  const body = Uint8Array.of(0, 1, 2, 3);
  const fetcher = t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    assert.equal(options.redirect, 'error');
    assert.equal(new Headers(options.headers).get('range'), 'bytes=0-3');
    return new Response(body, {
      status: 206,
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': '4', 'Content-Range': 'bytes 0-3/45212343' },
    });
  });
  await withEnv({}, async () => {
    const response = await GET(requestFor('video', 'bytes=0-3'), context('video'));
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes 0-3/45212343');
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), body);
    assert.equal(fetcher.mock.callCount(), 1);
  });
});

test('an incorrect source, invalid range, or mismatched upstream type fails closed', async (t) => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => new Response(null, {
    headers: { 'Content-Type': 'text/html', 'Content-Length': '45212343' },
  }));
  await withEnv({ MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_VIDEO_URL: 'https://fal.media.example.org/video.mp4' }, async () => {
    assert.equal((await GET(requestFor('video'), context('video'))).status, 404);
    assert.equal(fetcher.mock.callCount(), 0);
  });
  await withEnv({}, async () => {
    assert.equal((await GET(requestFor('video', 'bytes=0-1,4-5'), context('video'))).status, 416);
    assert.equal(fetcher.mock.callCount(), 0);
    assert.equal((await GET(requestFor('video'), context('video'))).status, 502);
    assert.equal(fetcher.mock.callCount(), 1);
  });
});
