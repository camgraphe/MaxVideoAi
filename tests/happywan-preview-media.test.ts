import assert from 'node:assert/strict';
import test from 'node:test';
import { GET, HEAD } from '../frontend/app/api/preview-media/happywan/soft-capture/[asset]/route';
import { GET as getModeMedia } from '../frontend/app/api/preview-media/happywan/modes/[asset]/route';
import modeMedia from '../frontend/config/model-cinematic-happywan-demos.json';

const prefix = '/api/preview-media/happywan/soft-capture/';
const previewEnv = {
  VERCEL_ENV: 'preview',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW: '1',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64_TAIL: '',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_VIDEO_URL: 'https://storage.example.fal.media/files/soft-capture.mp4',
  MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64: Buffer.from('RIFF\x04\x00\x00\x00WEBP', 'binary').toString('base64'),
  MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY: Buffer.alloc(32, 1).toString('base64'),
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

test('the capability demonstrations admit only registered Preview assets and single byte ranges', async (t) => {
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
