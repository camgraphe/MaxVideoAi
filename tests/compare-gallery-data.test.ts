import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { selectCompareGalleryVideos } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-gallery-data';
import type { GalleryVideo } from '../frontend/server/videos';
import { HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX } from '../frontend/lib/happywan-gallery-review-paths';

const sample = (id: string, overrides: Partial<GalleryVideo> = {}): GalleryVideo => ({
  id, engineId: 'minimax-h3', engineLabel: 'MiniMax H3', visibility: 'public',
  videoUrl: `https://media.example/${id}.mp4`, thumbUrl: `https://media.example/${id}.jpg`,
  previewVideoUrl: `https://media.example/${id}-preview.mp4`, durationSec: 12,
  aspectRatio: '16:9', hasAudio: true, userId: 'never-expose', prompt: 'private-field',
  promptExcerpt: '', createdAt: '2026-09-15', indexable: true, ...overrides,
} as GalleryVideo);

test('comparison gallery excludes sibling models, ineligible videos and unusable media', () => {
  const result = selectCompareGalleryVideos([
    sample('sibling', {engineId: 'minimax-h3-max'}), sample('private', {visibility: 'private'}),
    sample('not-publicly-playable', {indexable: false}),
    sample('no-poster', {thumbUrl: null}), sample('no-video', {videoUrl: null}), sample('valid'),
  ], 'minimax-h3', 'minimax-h3');
  assert.deepEqual(result.map(v=>v.id), ['valid']);
});

test('comparison gallery deduplicates before limiting to three actual model examples', () => {
  const result = selectCompareGalleryVideos([sample('a'), sample('a'), sample('b'), sample('c'), sample('d')], 'minimax-h3', 'minimax-h3');
  assert.deepEqual(result.map(v=>v.id), ['a','b','c']);
});

test('the optional score poster prefers a distinct eligible portrait without changing the opening three', () => {
  const videos = ['a', 'b', 'c', 'a', 'd', 'e'].map(id => sample(id));
  videos.splice(3, 0, sample('private', { visibility: 'private' }), sample('other', { engineId: 'other' }));
  const items = selectCompareGalleryVideos(videos, 'minimax-h3', 'minimax-h3', 4);
  videos.push(sample('hidden', { aspectRatio: '9:16', visibility: 'private' }), sample('portrait', { aspectRatio: '9:16' }));
  const withPortrait = selectCompareGalleryVideos(videos, 'minimax-h3', 'minimax-h3', 4);
  assert.deepEqual(withPortrait.map(item => item.id), ['a', 'b', 'c', 'portrait']);
  assert.deepEqual(items.map(item => item.id), ['a', 'b', 'c', 'd']);
});

test('comparison gallery preserves exact media identity and strips unrelated user fields', () => {
  const [item] = selectCompareGalleryVideos([sample('a clip')], 'minimax-h3', 'minimax-h3');
  assert.deepEqual(item, {
    id: 'a clip', href: '/video/a%20clip', engineLabel: 'MiniMax H3', poster: 'https://media.example/a clip.jpg',
    video: 'https://media.example/a clip.mp4', preview: 'https://media.example/a clip-preview.mp4', duration: 12,
  });
});

test('an upgraded comparison retains the original version of its example videos', () => {
  const [item] = selectCompareGalleryVideos([sample('historical-omni', {
    engineId: 'gemini-omni-flash', engineLabel: 'Gemini Omni Flash 1.1',
  })], 'gemini-omni-flash', 'gemini-omni-flash');
  assert.equal(item.engineLabel, 'Gemini Omni Flash 1.1');
});

test('a protected comparison result carries the existing poster and original for the shared reader', () => {
  const id = 'hwr_' + '1'.repeat(32);
  const media = HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + id;
  const [item] = selectCompareGalleryVideos([sample(id, {
    engineId: 'happywan', engineLabel: 'HappyWan', durationSec: 34, visibility: 'private', indexable: false,
    promptExcerpt: 'One Hand Free', previewReviewHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + id,
    thumbUrl: media + '/poster', videoUrl: media + '/original', previewVideoUrl: media + '/loop',
    outputWidth: 1280, outputHeight: 720,
  })], 'happywan', 'happywan');
  assert.equal(item.href, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + id);
  assert.equal(item.preview, media + '/loop');
  assert.equal(item.video, media + '/original');
  assert.equal(item.poster, media + '/poster');
  assert.equal('review' in item, false, 'detail is loaded by the shared reader from the exact selected ID');
  assert.doesNotMatch(JSON.stringify(item), /never-expose|private-field/);
});

test('comparison gallery does not substitute another model when no examples exist', () => {
  assert.deepEqual(selectCompareGalleryVideos([sample('a')], 'wan-3', 'wan-3'), []);
});

test('comparison media remains optional, prelaunch-gated and reader-owned', () => {
  const root = 'frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/';
  const loader=readFileSync(root+'_lib/compare-gallery-loader.ts','utf8');
  assert.ok(loader.indexOf('if (isPrelaunch) return []') < loader.indexOf('await listWatchablePlaylistVideos'));
  assert.match(loader, /catch\s*\{[\s\S]*return \[\]/);
  const card=readFileSync(root+'_components/CompareGalleryCard.client.tsx','utf8');
  assert.match(card, /useExampleCardPlayback/);
  assert.match(card, /visible && intent/);
  assert.match(card, /preload="none"/);
  assert.doesNotMatch(card, /autoPlay|priority[=\s]/);
  assert.match(card, /href=\{item\.href\}/);
  const galleries = readFileSync(root + '_components/CompareModelGalleries.tsx', 'utf8');
  assert.match(galleries, /<CompareGalleryReader\b/);
  const reader = readFileSync(root + '_components/CompareGalleryReader.client.tsx', 'utf8');
  assert.match(reader, /dynamic\(\(\) => import\('@\/components\/examples\/ExampleReader\.client'\)/);
  assert.match(reader, /useGalleryReader\(videos, \{ keepPageUrl: true \}\)/);
  assert.doesNotMatch(reader, /review=\{selected\.review\}/);
  const content=readFileSync(root+'_components/CompareDetailContent.tsx','utf8');
  assert.ok(content.indexOf('<CompareEngineHeroCards') < content.indexOf('<CompareModelGalleries'));
  assert.ok(content.indexOf('<CompareModelGalleries') < content.indexOf('<CompareScorecardSection'));
});

test('model and comparison capability descriptions share exact localized limits', async () => {
  const {localizeCapabilityDetail} = await import('../frontend/lib/marketing/spec-capability-copy');
  const {localizeSpecDetailValue} = await import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-values');
  const labels={pending:'À confirmer',supported:'Pris en charge',notSupported:'Non pris en charge'};
  assert.equal(localizeSpecDetailValue('Up to 9 image references','fr',labels), 'Jusqu’à 9 images de référence');
  assert.equal(localizeSpecDetailValue('Up to 10 video references','fr',labels), 'Jusqu’à 10 vidéos de référence');
  assert.equal(localizeSpecDetailValue('Up to 10 video references','es',labels), 'Hasta 10 videos de referencia');
  assert.equal(localizeSpecDetailValue('Native stereo audio','es',labels), 'Audio estéreo nativo');
  assert.equal(localizeSpecDetailValue('New unverified capability','fr',labels), 'New unverified capability');
  assert.equal(localizeCapabilityDetail('Up to 3 clips, 15s total','es'), 'Hasta 3 clips, 15 s en total');
  const model=readFileSync('frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-spec-status.ts','utf8');
  assert.match(model, /from '@\/lib\/marketing\/spec-capability-copy'/);
});
