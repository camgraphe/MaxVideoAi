import assert from 'node:assert/strict';
import test from 'node:test';
import { getHappyWanGalleryReviewOrigin, mergeHappyWanGalleryReview } from '../frontend/server/happywan-gallery-review';
import { streamHappyWanGalleryReviewMedia } from '../frontend/server/happywan-gallery-review-stream';
import { quoteCurrentExamplePrice } from '../frontend/server/current-example-price';
import { paginateGalleryVideos } from '../frontend/server/videos-examples';
import type { GalleryVideo } from '../frontend/server/videos-normalization';
import { shouldHandleLocale } from '../frontend/lib/middleware/routing-locale';
import { HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX, isHappyWanGalleryReviewWatchPath } from '../frontend/lib/happywan-gallery-review-paths';
import { buildGalleryOpening } from '../frontend/components/examples/examples-discovery-layout';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { projectExampleWatchDetail } from '../frontend/server/example-watch-detail';
import { buildExampleRecreationSnapshot, getWorkspaceExampleSourceHref } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-example-recreation';

const approvedOrigin = 'https://maxvideoai-fixture-camgraphes-projects.vercel.app';
const unrelatedDb = 'postgresql://fixture:fixture@unrelated-pooler.example.com/neondb?sslmode=require';
const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'codex/happywan-launch', VERCEL_URL: new URL(approvedOrigin).host,
  MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY: 'A'.repeat(43) + '=', DATABASE_URL: unrelatedDb };

test('a similarly configured deployment cannot read review media using another database', () => {
  assert.equal(getHappyWanGalleryReviewOrigin(env), null);
});

test('the protected watch path bypasses marketing locale rewrites', () => {
  const id = 'hwr_' + '1'.repeat(32);
  const path = `/video/${id}`;
  assert.equal(isHappyWanGalleryReviewWatchPath(path), true);
  for (const other of ['/video/ltx-example', `/video/review/happywan/${id}`, `/video/${id}/extra`, `/video/${id}?x=1`]) {
    assert.equal(isHappyWanGalleryReviewWatchPath(other), false);
  }
  assert.equal(shouldHandleLocale(path), false);
  assert.equal(shouldHandleLocale('/review/another-project'), true);
});

test('the Train stays first when the collection could fill the automatic opening', () => {
  const films = [
    { id: 'train', href: '/video/train', aspectRatio: '21:9' },
    { id: 'confirmed', href: '/video/confirmed', aspectRatio: '16:9' },
    { id: 'portrait', href: '/video/portrait', aspectRatio: '9:16' },
    { id: 'review', href: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + 'hwr_' + '1'.repeat(32), aspectRatio: '16:9' },
    { id: 'later', href: '/video/later', aspectRatio: '16:9' },
  ];
  assert.deepEqual(buildGalleryOpening(films, true), { opening: [], rest: films });
});

test('the public film keeps its identity and gets one loop, while private siblings remain non-indexable', () => {
  const publicVideo = { id: 'public-copy', engineId: 'happywan', visibility: 'public' } as const;
  const privateVideo = { id: 'hwr_' + '1'.repeat(32), engineId: 'happywan', visibility: 'private', indexable: false } as const;
  const loop = '/api/preview-media/happywan/gallery/hwr_' + '2'.repeat(32) + '/loop';
  const result = mergeHappyWanGalleryReview([publicVideo], [
    { video: { ...privateVideo, previewVideoUrl: loop }, matchingPublicId: publicVideo.id },
    { video: privateVideo, matchingPublicId: null },
    { video: privateVideo, matchingPublicId: null },
  ]);
  assert.deepEqual(result, [{ ...publicVideo, previewVideoUrl: loop }, privateVideo]);
});

test('review membership beyond page one is preserved, including clips whose public copy is outside the feed', () => {
  const review = Array.from({ length: 31 }, (_, i) => ({
    video: { id: 'review-' + i } as GalleryVideo,
    matchingPublicId: i === 30 ? 'copy-in-another-feed' : null,
  }));
  const items = mergeHappyWanGalleryReview([], review);
  const first = paginateGalleryVideos(items, 24, 0);
  const second = paginateGalleryVideos(items, 24, 24);
  assert.equal(first.total, 31);
  assert.equal(first.hasMore, true);
  assert.equal(second.hasMore, false);
  assert.deepEqual([...first.items, ...second.items].map(video => video.id), review.map(clip => clip.video.id));
});

test('review films do not receive a fallback text-to-video price', async () => {
  const clip = { engineId: 'happywan', durationSec: 25, visibility: 'private',
    previewReviewHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + 'hwr_' + '1'.repeat(32) } as GalleryVideo;
  let quoteAttempted = false;
  assert.deepEqual(await quoteCurrentExamplePrice(clip, { quote: async () => {
    quoteAttempted = true;
    throw new Error('Review titles do not identify a quotable recipe');
  } }), { kind: 'unavailable', modelId: 'happywan' });
  assert.equal(quoteAttempted, false);
});

const reviewId = 'hwr_' + '7'.repeat(32);
const reviewMedia = `/api/preview-media/happywan/gallery/${reviewId}`;
const reviewVideo: GalleryVideo = {
  id: reviewId, userId: 'private-test-owner', engineId: 'happywan', engineLabel: 'HappyWan', durationSec: 12,
  prompt: 'A brass inspection booth, with a scratched nickel and a crumpled paper note.', promptExcerpt: 'One Good Note',
  visibility: 'private', indexable: false, canUpscale: false, hasAudio: true, aspectRatio: '16:9', outputWidth: 1280, outputHeight: 720,
  createdAt: '2026-12-08T00:26:28.000Z', videoUrl: `${reviewMedia}/original`, thumbUrl: `${reviewMedia}/poster`,
  generationMode: 't2v', requestedResolution: '720p', finalPriceCents: 192, currency: 'USD',
};
const recordedText = { schemaVersion: 1, engineId: 'happywan', surface: 'video', inputMode: 't2v', prompt: reviewVideo.prompt,
  core: { durationSec: 12, resolution: '720p', aspectRatio: '16:9', audio: true } };
const reviewProjection = { watchHref: `/video/${reviewId}`, references: [], details: [], controls: [], textOnly: true };

test('the authorized reader uses the exact text recipe and only creates a text draft', async () => {
  const engines = getBaseEngines();
  const video = { ...reviewVideo, settingsSnapshot: { ...recordedText, privateProof: 'retained-provider-receipt' } };
  const detail = await projectExampleWatchDetail(video, null, async context => {
    assert.equal(context.mode, 't2v');
    assert.equal(context.referenceImageCount, 0);
    return { totalCents: 192, currency: 'USD' };
  }, engines, undefined, reviewProjection);
  assert.ok(detail?.recreateHref);
  assert.equal(detail.privatePreview, true);
  assert.equal(detail.watchHref, reviewProjection.watchHref);
  assert.equal(detail.title, reviewVideo.promptExcerpt);
  assert.equal(detail.prompt, reviewVideo.prompt);
  assert.equal(detail.requestedResolution, '720p');
  assert.equal(detail.analyticsPath, null);
  assert.deepEqual(detail.historicalCost, { amountCents: 192, currency: 'USD' });
  assert.deepEqual(detail.scenario, { durationSec: 12, resolution: '720p', aspectRatio: '16:9', audio: true, mode: 't2v' });
  assert.ok(detail.quotes.some(quote => quote.engineId === 'happywan' && quote.amountCents === 192 && !quote.changed.length));
  for (const href of [detail.recreateHref, ...detail.quotes.map(quote => quote.href)]) {
    const url = new URL(href, approvedOrigin);
    assert.equal(url.searchParams.get('from'), reviewId);
    assert.equal(url.searchParams.get('remix'), '1');
    assert.equal(url.searchParams.get('mode'), 't2v');
    assert.equal(getWorkspaceExampleSourceHref(reviewId, url.searchParams.toString()), `/api/videos/${reviewId}?remix=1&mode=t2v`);
    const draft = buildExampleRecreationSnapshot({ ...reviewVideo, outputWidth: 1280, outputHeight: 720 }, url.searchParams.toString(), engines) as {
      prompt: string; refs: { inputs: unknown[]; elements: unknown[] }; inputMode: string; meta: { source: string };
    };
    assert.equal(draft.prompt, reviewVideo.prompt);
    assert.equal(draft.inputMode, 't2v');
    assert.deepEqual(draft.refs, { inputs: [], elements: [] });
    assert.deepEqual(draft.meta, { source: 'example-comparison' });
    assert.ok(!href.includes(reviewVideo.prompt));
  }
  assert.doesNotMatch(JSON.stringify(detail), /private-test-owner|retained-provider-receipt/);
  assert.equal(getWorkspaceExampleSourceHref(reviewId, 'remix=1&mode=t2v'), `/api/videos/${reviewId}`);
  assert.equal(getWorkspaceExampleSourceHref('public-id', 'remix=1&mode=t2v'), '/api/videos/public-id');
});

test('private review keeps actual media inputs and does not synthesize a quote for a different workflow', async () => {
  const reference = { key: 'reference-0', label: 'Source video', alt: 'Source video', kind: 'video' as const, url: `${reviewMedia}/reference-0` };
  const options = { ...reviewProjection, references: [reference], textOnly: false };
  for (const settings of [
    { ...recordedText, inputMode: 'v2v', core: { ...recordedText.core, durationSec: null } },
    { ...recordedText, core: { ...recordedText.core, durationSec: 25 } },
  ]) {
    let quoteAttempted = false;
    const detail = await projectExampleWatchDetail({ ...reviewVideo, finalPriceCents: null,
      settingsSnapshot: { ...settings, refs: { videoUrls: ['https://private.example/exact-source.mp4'] } } },
    null, async () => { quoteAttempted = true; return { totalCents: 200, currency: 'USD' }; }, getBaseEngines(), undefined,
    settings.inputMode === 't2v' ? { ...options, textOnly: true } : options);
    assert.ok(detail);
    assert.deepEqual(detail.references, [reference]);
    assert.equal(detail.scenario, null);
    assert.equal(detail.historicalCost, null);
    assert.equal(detail.recreateHref, null);
    assert.deepEqual(detail.quotes, []);
    assert.equal(quoteAttempted, false);
    assert.doesNotMatch(JSON.stringify(detail), /private\.example/);
  }
});

test('protected review streams matched S3 ranges without disclosing the access grant or upstream headers', async () => {
  const grant = 'https://fixture.s3.amazonaws.com/secret-object?X-Amz-Signature=private';
  const range = new Request(`${approvedOrigin}/private`, { headers: { Range: 'bytes=0-3' } });
  const result = await streamHappyWanGalleryReviewMedia(range, 'GET', { key: 'allowed', kind: 'original', size: 600_000 }, {
    sign: async (key, method) => { assert.equal(key, 'allowed'); assert.equal(method, 'GET'); return grant; },
    fetch: async (url, init) => {
      assert.equal(url, grant);
      assert.equal(init?.redirect, 'error');
      assert.equal(new Headers(init?.headers).get('range'), 'bytes=0-3');
      return new Response('1234', { status: 206, headers: { 'content-type': 'video/mp4', 'content-length': '4',
        'content-range': 'bytes 0-3/600000', 'set-cookie': 'secret=1', Location: grant } });
    },
  });
  assert.equal(result.status, 206);
  assert.equal(await result.text(), '1234');
  assert.equal(result.headers.get('location'), null);
  assert.equal(result.headers.get('set-cookie'), null);
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  assert.equal(result.headers.get('x-robots-tag'), 'noindex, nofollow');
  const wrong = await streamHappyWanGalleryReviewMedia(range, 'GET', { key: 'allowed', kind: 'original', size: 600_000 }, {
    sign: async () => grant,
    fetch: async () => new Response('1234', { status: 206, headers: { 'content-type': 'video/mp4', 'content-length': '4',
      'content-range': 'bytes 4-7/600000' } }),
  });
  assert.equal(wrong.status, 502);
});

test('a linked reference can only stream its recorded format and length', async () => {
  const request = new Request(`${approvedOrigin}${reviewMedia}/reference-2`, { headers: { Range: 'bytes=0-3' } });
  const reference = { key: 'allowed-audio', kind: 'reference' as const, size: 600_000, mime: 'audio/wav' };
  const transport = {
    sign: async (key: string) => {
      assert.equal(key, 'allowed-audio');
      return 'https://fixture.s3.amazonaws.com/only-source?signature=secret';
    },
    fetch: async () => new Response('RIFF', { status: 206, headers: { 'content-type': 'audio/wav', 'content-length': '4', 'content-range': 'bytes 0-3/600000' } }),
  };
  const response = await streamHappyWanGalleryReviewMedia(request, 'GET', reference, transport);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-type'), 'audio/wav');
  assert.equal(response.headers.get('location'), null);
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(await response.text(), 'RIFF');
  assert.equal((await streamHappyWanGalleryReviewMedia(request, 'GET', { ...reference, size: 5 }, transport)).status, 502);
  assert.equal((await streamHappyWanGalleryReviewMedia(request, 'GET', { ...reference, mime: 'image/png' }, transport)).status, 502);
});
