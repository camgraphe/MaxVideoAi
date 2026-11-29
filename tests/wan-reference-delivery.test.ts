import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { AlibabaVideoPayload } from '../frontend/src/server/video-providers/alibaba-model-studio/types';

const mediaBase = 'https://offline-wan-fixture.s3.eu-west-1.amazonaws.com';
Object.assign(process.env, {
  S3_BUCKET: 'offline-wan-fixture', S3_REGION: 'eu-west-1', S3_PUBLIC_BASE_URL: mediaBase,
  S3_ACCESS_KEY_ID: 'offline-wan', S3_SECRET_ACCESS_KEY: 'offline-wan',
  MCP_ACQUISITION_SIGNING_SECRET: 'offline-wan-reference-test-secret-at-least-32-bytes',
  VERCEL_ENV: 'preview', VERCEL_URL: 'wan-offline.example.test',
});
const modules = Promise.all([
  import('../frontend/src/server/video-providers/alibaba-model-studio/media-access'),
  import('../frontend/src/server/video-providers/videorouter/wan-reference-link'),
  import('../frontend/src/server/video-providers/videorouter/wan-reference-delivery'),
  import('../frontend/server/provider-media-diagnostics'),
  import('../frontend/server/storage-read'),
]);
const userId = 'offline-owner';
const key = 'media-assets/offline-owner/reference.jpg';
const attemptId = 178;
const now = Date.UTC(2026, 10, 30);
const owned = { key, userId, attemptId, reference: 1 };

test('the Wan transport grants only owned image inputs, preserving non-image, foreign storage and external behavior', async () => {
  const [{ createWanMediaTransport }, { WAN_REFERENCE_PATH }, , { sanitizeProviderMediaDiagnostics }] = await modules;
  const source = mediaBase + '/' + key;
  const payload: AlibabaVideoPayload = {
    model: 'wan3.0-video-prime',
    input: { media: [
      { type: 'first_frame', url: source }, { type: 'reference_image', url: source },
      { type: 'reference_image', url: 'https://external.example.test/ref.jpg' },
      { type: 'last_frame', url: mediaBase + '/media-assets/offline-owner/last.jpg' },
      { type: 'reference_video', url: source }, { type: 'file', url: source },
    ] }, parameters: { resolution: '720P', duration: 4, watermark: false },
  };
  const queries: unknown[][] = [];
  const deps = { queryFn: async (_sql: string, params: unknown[]) => { queries.push(params); return []; } };
  const transport = await createWanMediaTransport({ payload, userId, attemptId }, deps);
  const urls = transport.payload.input.media!.map(item => item.url);
  const first = new URL(urls[0]);
  assert.equal(first.origin, 'https://wan-offline.example.test');
  assert.equal(first.pathname, WAN_REFERENCE_PATH);
  assert.doesNotMatch(first.href, /offline-owner|reference\.jpg/);
  assert.equal(first.href, urls[1]);
  assert.equal(urls[2], 'https://external.example.test/ref.jpg');
  assert.notEqual(urls[3], first.href);
  assert.ok(new URL(urls[4]).searchParams.has('X-Amz-Signature'));
  assert.equal(urls[5], source);
  assert.equal(payload.input.media![0].url, source);
  assert.deepEqual(queries, [[attemptId, 2]]);
  assert.equal(transport.sanitize(first.href), source);
  const token = first.searchParams.get('token')!;
  for (const text of [first.href, encodeURIComponent(first.href), encodeURIComponent(encodeURIComponent(first.href)), token]) {
    assert.ok(!String(sanitizeProviderMediaDiagnostics('failed reading ' + text)).includes(token));
  }
  const nestedByUrl = sanitizeProviderMediaDiagnostics({ [first.href]: { [token]: 'invalid media' } });
  assert.ok(!JSON.stringify(nestedByUrl).includes(token));
  await assert.rejects(createWanMediaTransport({ payload, userId: 'other', attemptId }, deps), /Reference media could not be read/);
  assert.deepEqual(queries, [[attemptId, 2]]);
  const direct = await createWanMediaTransport({ payload, userId }, deps);
  assert.ok(new URL(direct.payload.input.media![0].url).searchParams.has('X-Amz-Signature'));
});

test('one capability produces AWS signatures for the requested method, restricted to its own key and remaining lifetime', async () => {
  const [, { createWanReferenceLink }, { deliverWanReference }, , { createSignedDownloadUrl }] = await modules;
  const link = createWanReferenceLink(owned, 60, now);
  const accessed = now + 28_500;
  const observations: unknown[] = [];
  const deps = { now: () => accessed, observe: async (id: number, event: unknown) => { observations.push([id, event]); } };
  const targets = [];
  for (const method of ['HEAD', 'GET'] as const) {
    const response = await deliverWanReference(new Request(link, { method, headers: method === 'GET' ? { Range: 'bytes=1-3' } : {} }), deps);
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.body, null);
    const target = response.headers.get('Location');
    assert.equal(target, await createSignedDownloadUrl(key, { method, expiresInSeconds: 31, signingDate: new Date(accessed) }));
    targets.push(target);
  }
  assert.notEqual(targets[0], targets[1]);
  assert.deepEqual(observations, ['HEAD', 'GET'].map(method => [attemptId,
    { reference: 1, method, range: method === 'GET', status: 307, observedAt: new Date(accessed).toISOString() }]));
});

test('a redirect-following HTTP consumer can probe HEAD, GET and byte ranges without transferring media through the app', async t => {
  const [, { createWanReferenceLink }, { deliverWanReference }] = await modules;
  const link = new URL(createWanReferenceLink(owned, 60, now));
  const forwarded: string[] = [];
  const storage = createServer((req, res) => {
    if (req.url !== '/signed/' + req.method) { res.writeHead(403).end(); return; }
    forwarded.push([req.method, req.headers.range].filter(Boolean).join(' '));
    const partial = req.headers.range === 'bytes=1-3';
    res.writeHead(partial ? 206 : 200, {
      'Accept-Ranges': 'bytes', 'Content-Type': 'application/octet-stream', 'Content-Length': partial ? 3 : 5,
      ...(partial ? { 'Content-Range': 'bytes 1-3/5' } : {}),
    });
    res.end(req.method === 'HEAD' ? undefined : partial ? '123' : '01234');
  });
  await new Promise<void>(resolve => storage.listen(0, '127.0.0.1', resolve));
  t.after(() => storage.close());
  const storageOrigin = 'http://127.0.0.1:' + (storage.address() as AddressInfo).port;
  const app = createServer(async (req, res) => {
    const request = new Request(new URL(req.url!, link.origin), { method: req.method,
      headers: req.headers.range ? { Range: req.headers.range } : {} });
    const response = await deliverWanReference(request, { now: () => now,
      sign: async (_key, opts) => storageOrigin + '/signed/' + opts.method, observe: async () => {} });
    res.writeHead(response.status, Object.fromEntries(response.headers)).end();
  });
  await new Promise<void>(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const local = 'http://127.0.0.1:' + (app.address() as AddressInfo).port + link.pathname + link.search;
  const head = await fetch(local, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '5');
  assert.equal(await head.text(), '');
  const full = await fetch(local);
  assert.equal(full.status, 200);
  assert.equal(await full.text(), '01234');
  const partial = await fetch(local, { headers: { Range: 'bytes=1-3' } });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get('content-range'), 'bytes 1-3/5');
  assert.equal(await partial.text(), '123');
  assert.deepEqual(forwarded, ['HEAD', 'GET', 'GET bytes=1-3']);
});

test('invalid, expired, unauthenticated or cross-origin capabilities never redirect', async () => {
  const [, { createWanReferenceLink }, { deliverWanReference }] = await modules;
  const link = new URL(createWanReferenceLink(owned, 10, now));
  const token = link.searchParams.get('token')!;
  const observations: number[] = [];
  const deps = { now: () => now, observe: async (_id: number, event: { status: number }) => { observations.push(event.status); } };
  let signs = 0;
  const sign = async () => { signs++; return 'https://storage.example.test/signed'; };
  for (const request of [
    new Request(link.origin + link.pathname), new Request(link.href + '&extra=1'),
    new Request(link.href.replace(token, token.slice(0, -4) + 'xxxx')), new Request(link.href.replace('wan-offline.', 'other.')),
    new Request(link.href.replace('https:', 'http:')), new Request(link.href, { method: 'POST' }),
  ]) assert.equal((await deliverWanReference(request, { ...deps, sign })).status, 404);
  assert.equal((await deliverWanReference(new Request(link), { ...deps, sign, now: () => now + 10_000 })).status, 404);
  assert.equal((await deliverWanReference(new Request(link), { ...deps, sign, now: () => now + 311_000 })).status, 404);
  assert.equal(signs, 0);
  assert.deepEqual(observations, [404]);
  assert.throws(() => createWanReferenceLink({ ...owned, userId: 'other' }, 10, now), /MEDIA_NOT_AVAILABLE/);
  assert.throws(() => createWanReferenceLink(owned, 3601, now), /MEDIA_NOT_AVAILABLE/);
  const failed = await deliverWanReference(new Request(link), { ...deps, sign: async () => { throw new Error(token); } });
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.has('Location'), false);
  assert.equal(await failed.text(), '');
  const slow = await deliverWanReference(new Request(link), { ...deps, sign, now: (() => {
    let read = 0; return () => (++read > 2 ? now + 10_000 : now);
  })() });
  assert.equal(slow.status, 404);
  assert.equal(slow.headers.has('Location'), false);
});
