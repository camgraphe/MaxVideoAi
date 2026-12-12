import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import films from '../frontend/config/magi-2-reviewed-films.json';
import identities from '../frontend/config/magi-2-public-watch-identities.json';
import { getMagiDisplayCut, magiReviewPricingContext } from '../frontend/server/magi-2-publications';
import { mapGalleryVideoRow, type VideoRow } from '../frontend/server/videos-normalization';
import { getPublicWatchIdentity, resolvePublicWatchAlias } from '../frontend/lib/public-watch-identities';
import { getPartnerBrandMark, getPartnerByEngineId } from '../frontend/src/lib/brand-partners';
import { getBaseEngines } from '../frontend/src/lib/engines';
import type { ExampleGalleryVideo } from '../frontend/components/examples/examples-gallery-types';
import { getMagi2Films, getMagi2CapabilityDemo } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-magi-2-films';
import { buildCinematicGalleryItems } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-gallery';

const model = 'magi-2';
const entries = Object.values(films);
const modes = { departure: 'i2v', coffee: 't2v', cinema: 'i2v', atelier: 't2v', driver: 't2v', 'santa-cruz': 't2v', greenhouse: 'fl2v', watch: 'ref2v', vesper: 'v2v' };
const engine = getBaseEngines().find(item => item.id === model);
function row(key: keyof typeof films): VideoRow {
  const film = films[key];
  return {
    job_id: film.id, user_id: null, engine_id: model, engine_label: 'MAGI-2',
    duration_sec: Math.floor(film.duration), prompt: 'A reviewed shot', thumb_url: 'https://media.example/cover.jpg',
    video_url: 'https://videohub-uploads-us.s3.amazonaws.com/marketing-media/' + film.copyId + '/' + film.sha256 + '.mp4',
    preview_video_url: null, keyframe_urls: null, generation_mode: modes[key], requested_resolution: '1080p',
    aspect_ratio: key === 'coffee' ? '9:16' : '16:9', has_audio: true, can_upscale: false, created_at: '2026-12-11T12:00:00Z',
    visibility: 'public', indexable: true, featured: false, featured_order: null, final_price_cents: 96,
    currency: 'USD', settings_snapshot: null,
  };
}

const cards = Object.keys(films).map(key => {
  const video = mapGalleryVideoRow(row(key as keyof typeof films));
  return { id: video.id, videoUrl: video.videoUrl, engineIconId: model, hasAudio: true,
    promptFull: video.prompt, rawPosterUrl: video.thumbUrl } as ExampleGalleryVideo;
});

test('Coffee links to its one public watch page and retains the localized return path', () => {
  const id = films.coffee.id;
  const item = { id, title: '', posterUrl: '', alt: '', aspectRatio: '9:16', category: 'portrait',
    audioBadgeLabel: null, durationLabel: '10 s', recreateHref: null, recreateLabel: null, tags: [] };
  for (const path of ['/models/magi-2', '/fr/modeles/magi-2', '/es/modelos/magi-2']) {
    const suffix = '?from=' + encodeURIComponent(path);
    const [card] = buildCinematicGalleryItems([{ ...item, href: '/video/' + id + suffix }], model);
    assert.equal(card.href, '/video/magi-2-coffee' + suffix);
    assert.equal(card.title, 'Coffee?');
  }
  const href = '/video/' + id + '-other';
  assert.equal(buildCinematicGalleryItems([{ ...item, href }], model)[0].href, href);
});

test('the model and family use the same legible mark in either theme', () => {
  const brand = getPartnerByEngineId(model);
  assert.equal(brand?.id, 'magi');
  assert.equal(brand?.policy.logoAllowed, true);
  const mark = getPartnerBrandMark({ id: model });
  assert.deepEqual(mark, getPartnerBrandMark({ brandId: 'magi' }));
  assert.ok(mark && brand?.wordmark);
  for (const asset of [mark.light, mark.dark, brand.wordmark.light]) {
    const svg = readFileSync('frontend/public' + asset.src, 'utf8');
    assert.match(svg, /<svg/);
    assert.doesNotMatch(svg, /<script|href="https?:/);
  }
  assert.notEqual(mark.light.src, mark.dark.src);
});

test('one watch URL per reviewed job and one copy per original, including the edited cut', () => {
  assert.equal(entries.length, 9);
  assert.equal(new Set(entries.map(film => film.copyId)).size, 9);
  assert.equal(new Set(identities.map(item => item.slug)).size, 9);
  assert.deepEqual(entries.map(film => film.id).sort(), identities.map(item => item.id).sort());
  for (const film of entries) {
    const alias = getPublicWatchIdentity(film.id);
    assert.ok(alias?.title && alias.slug.startsWith('magi-2-'));
    assert.equal(resolvePublicWatchAlias(alias.slug), film.id);
  }
});

test('only an exact public Vesper copy receives the editorial cut, leaving the private receipt alone', () => {
  const original = row('vesper');
  const publicVideo = mapGalleryVideoRow(original);
  assert.equal(publicVideo.marketingOriginalUrl, original.video_url);
  assert.match(publicVideo.videoUrl!, /^https:\/\/media\.maxvideoai\.com\/editorial\/public\/model-examples\/magi-2\/[a-f0-9]{64}\.mp4$/);
  assert.equal(publicVideo.finalPriceCents, undefined);
  const privateVideo = mapGalleryVideoRow({ ...original, visibility: 'private' });
  assert.ok(privateVideo.videoUrl?.endsWith(films.vesper.sha256 + '.mp4'));
  assert.equal(privateVideo.finalPriceCents, 96);
  assert.equal(privateVideo.marketingOriginalUrl, undefined);
  assert.equal(magiReviewPricingContext(privateVideo, engine), null);
  assert.equal(getMagiDisplayCut(model, films.vesper.id, original.video_url!.replace(films.vesper.copyId, films.driver.copyId)), undefined);
  assert.equal(getMagiDisplayCut(model, films.vesper.id, original.video_url! + '?stale=true'), undefined);
  assert.equal(getMagiDisplayCut(model, films.driver.id, original.video_url!), undefined);
});

test('all reviewed clips are priced in the recorded mode at the requested length without encoder padding', () => {
  assert.ok(engine);
  for (const key of Object.keys(films) as Array<keyof typeof films>) {
    const video = mapGalleryVideoRow(row(key));
    const quote = magiReviewPricingContext(video, engine);
    assert.equal(quote?.mode, modes[key]);
    assert.equal(quote?.durationSec, video.durationSec);
    assert.equal(quote?.resolution, '1080p');
    assert.equal(quote?.aspectRatio, key === 'coffee' ? '9:16' : '16:9');
    assert.equal(magiReviewPricingContext({ ...video, durationSec: 5 }, engine), null);
    assert.equal(magiReviewPricingContext({ ...video, indexable: false }, engine), null);
  }
});

test('four demos and two editorial scenes depend on the authorized gallery and never repeat as a carousel', () => {
  const selection = getMagi2Films('fr', cards);
  assert.ok(selection.hero?.video && selection.promptFilm?.video);
  assert.equal(selection.promptFilm.chapters.length, 4);
  assert.equal(new Set(selection.inlineFilmIds).size, 7);
  assert.deepEqual(selection.galleryPair, [films.coffee.id, films.departure.id]);
  assert.equal(getMagi2Films('en', cards.filter(card => card.id !== films.departure.id)).galleryPair, undefined);
  assert.deepEqual(entries.filter(film => !selection.inlineFilmIds.includes(film.id)).map(film => film.id),
    [films.coffee.id, films.departure.id], 'Only the two original shorts belong in the model gallery.');
  const sources = new Set([selection.hero.video.src, selection.promptFilm.video.src]);
  for (const [mode, count] of [['create', 0], ['frames', 2], ['references', 2], ['modify', 1]] as const) {
    const demo = getMagi2CapabilityDemo(mode, cards);
    assert.ok(demo);
    assert.equal(demo.sources.length, count);
    assert.ok(demo.sources.every(asset => asset.src.startsWith('https://media.maxvideoai.com/marketing-media/')));
    sources.add(demo.result.src);
    assert.equal(getMagi2CapabilityDemo(mode, []), null);
    assert.equal(getMagi2CapabilityDemo(mode, cards.map(item => ({ ...item, videoUrl: 'https://example.com/other.mp4' }))), null);
  }
  assert.equal(sources.size, 6);
  assert.ok([...sources].every(src => src.startsWith('https://')));
  const removed = getMagi2Films('en', []);
  assert.equal(removed.hero, undefined);
  assert.equal(removed.promptFilm, undefined);
  assert.deepEqual(removed.inlineFilmIds, []);
});
