import assert from 'node:assert/strict';
import test from 'node:test';
import published from '../frontend/config/gallery-public-links.json';
import { directGalleryWatchHref, galleryWatchPath } from '../frontend/lib/examples/gallery-watch-path';
import { getPublicWatchIdentity } from '../frontend/lib/public-watch-identities';
import { buildVideoWatchPath, getVideoCanonicalRedirectPath } from '../frontend/lib/video-seo-canonical';
import type { GalleryVideo } from '../frontend/server/videos';
import { selectCompareGalleryVideos } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-gallery-data';
import { toGalleryCard } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-media';
import { buildPayAsYouGoShowcaseVideo } from '../frontend/app/(localized)/[locale]/(marketing)/pay-as-you-go-ai-video-generator/_lib/payg-video-showcase';
import { getPayAsYouGoContent } from '../frontend/app/(localized)/[locale]/(marketing)/pay-as-you-go-ai-video-generator/_content';

const snapshot = Object.entries(published.watchSlugs).filter(([id]) => !getPublicWatchIdentity(id));
const video = (id: string) => ({
  id, engineId: 'minimax-h3', engineLabel: 'MiniMax H3', visibility: 'public', indexable: true,
  videoUrl: 'https://media.example/film.mp4', thumbUrl: 'https://media.example/still.jpg',
  durationSec: 8, prompt: 'A moving shot', promptExcerpt: 'A moving shot',
} as GalleryVideo);

test('the comparison reader keeps the original playback ID but its public links skip watch redirects', () => {
  assert.ok(snapshot.length);
  for (const [id, slug] of snapshot) {
    const [item] = selectCompareGalleryVideos([video(id)], 'minimax-h3', 'minimax-h3');
    assert.equal(item.href, '/video/' + slug);
    assert.equal(item.id, id);
    assert.equal(item.video, video(id).videoUrl);
    assert.deepEqual(selectCompareGalleryVideos([{ ...video(id), visibility: 'private' }], 'minimax-h3', 'minimax-h3'), []);
  }
});

test('model and pay-as-you-go links point at the same final URL as the previous redirect', () => {
  assert.ok(snapshot.length);
  const copy = getPayAsYouGoContent('fr').showcase.runtime;
  for (const [id, slug] of snapshot) {
    const original = video(id);
    const model = toGalleryCard(original, undefined, undefined, undefined, original.engineId, '/fr/modeles/minimax-h3');
    assert.equal(model.href, '/video/' + slug);
    assert.equal(buildPayAsYouGoShowcaseVideo(original, 'fr', copy).href, model.href);
    assert.equal(new URL(model.recreateHref!, 'https://maxvideoai.com').searchParams.get('from'), id);
    assert.equal(toGalleryCard(original, undefined, undefined, undefined, 'image', '/models/image', '/app/image').href,
      '/app/image?job=' + encodeURIComponent(id));
  }
});

test('authored paths, fragments and unrelated parameters remain owned by the source', () => {
  const [id] = snapshot[0];
  const raw = buildVideoWatchPath(id);
  assert.equal(galleryWatchPath(id, 'editorial-scene'), '/video/editorial-scene');
  for (const href of ['/video/another-film', '/app/image?job=' + id, raw + '?from=/examples&lang=es', raw + '?from=/examples#prompt', raw + '?preview=1']) {
    assert.equal(directGalleryWatchHref(id, href), href);
  }
});

test('unlisted examples, named releases and the eligibility decision retain their previous behavior', () => {
  const unknown = video('not listed');
  assert.equal(toGalleryCard(unknown, undefined, undefined, undefined, 'minimax-h3', '/models/minimax-h3').href,
    '/video/not%20listed?from=%2Fmodels%2Fminimax-h3');
  assert.equal(buildPayAsYouGoShowcaseVideo(unknown, 'en', getPayAsYouGoContent('en').showcase.runtime).href,
    '/video/not%20listed?from=%2Fpay-as-you-go-ai-video-generator');
  const [id, canonicalSlug] = snapshot[0];
  assert.equal(buildVideoWatchPath(id), '/video/' + encodeURIComponent(id));
  assert.equal(getVideoCanonicalRedirectPath({ requestedIdentifier: id, videoId: id, canonicalSlug, isEligible: false }), null);
});
