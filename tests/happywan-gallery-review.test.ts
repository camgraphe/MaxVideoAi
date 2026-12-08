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
