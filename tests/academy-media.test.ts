import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { createRequire } from 'node:module';
import { academyLessons, lessonPoster } from '../frontend/lib/academy/catalog';
import { screenPath, screenSources, type ScreenIndex } from '../frontend/lib/academy/screens';
import { resolveLessonVideo, completeLessonMedia, type LessonMedia } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';
import { screenCaption, screenCopy } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/screen-copy';
import { lessonSchemas } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/seo';
import english from '../frontend/content/academy/en.json';
import records from '../frontend/content/academy/media.json';
import releases from '../frontend/content/academy/published.json';
import { resolvePublicVideoRendition } from '../frontend/lib/public-video-renditions';
import screens from '../frontend/content/academy/screens.json';

const media: LessonMedia = {
  width: 1920, height: 1080, duration: 35.25, chapters: [0, 5, 12, 21, 28],
  transcripts: {
    en: ['Start', 'Prepare', 'Add', 'Generate', 'Check'],
    fr: ['Début', 'Préparer', 'Ajouter', 'Générer', 'Vérifier'],
    es: ['Inicio', 'Preparar', 'Añadir', 'Generar', 'Revisar'],
  },
};
const release = { edition: 'v1', uploadedAt: '2025-01-02T03:04:05Z' };
const ready = () => true;
const lesson = academyLessons('fr').find(item => item.id === '12')!;

test('a player requires a complete media record and an explicit, valid mode', () => {
  assert.ok(completeLessonMedia(media));
  for (const invalid of [
    undefined,
    { ...media, duration: NaN },
    { ...media, chapters: [0, 5, 12, 21, 28, 31] },
    { ...media, chapters: [0, 5, 5, 20, 30] },
    { ...media, chapters: [1, 2, 3, 4, 5] },
    { ...media, chapters: [0, 3, 5, 8, 39] },
    { ...media, transcripts: { ...media.transcripts, es: [] } },
    { ...media, transcripts: { ...media.transcripts, en: ['a', 'b', '  ', 'd', 'e'] } },
  ]) assert.equal(resolveLessonVideo('12', invalid, release, 'published', false, ready), null);
  for (const invalid of [
    undefined, { ...release, edition: '../private' }, { ...release, uploadedAt: '2099-01-01T12:00:00Z' },
    { ...release, uploadedAt: '2025-02-30T00:01:02Z' }, { ...release, uploadedAt: '2025-01-02' }, { ...release, uploadedAt: 'bad-date' },
  ]) assert.equal(resolveLessonVideo('12', media, invalid, 'published', false, ready), null);
  assert.equal(resolveLessonVideo('12', media, release, undefined, true, ready), null);
  assert.equal(resolveLessonVideo('12', media, release, 'local', false, ready), null);
  assert.equal(resolveLessonVideo('12', media, release, 'local', true, () => false), null);
  assert.equal(resolveLessonVideo('../../', media, release, 'published', false, ready), null);
});

test('preview films do not create a public VideoObject, published films use the immutable original and actual date', () => {
  const preview = resolveLessonVideo('12', media, release, 'local', true, ready);
  assert.equal(preview?.directory, '/academy-media/12');
  assert.doesNotMatch(JSON.stringify(lessonSchemas('fr', lesson, preview)), /VideoObject|uploadDate|contentUrl/);
  const movie = resolveLessonVideo('12', media, release, 'published', false, () => assert.fail('avoid local files'));
  const [, article] = JSON.parse(JSON.stringify(lessonSchemas('fr', lesson, movie)));
  assert.equal(article.inLanguage, 'fr');
  assert.equal(article.video['@type'], 'VideoObject');
  assert.equal(article.video.contentUrl, 'https://media.maxvideoai.com/academy-media/v1/12/film.mp4');
  assert.equal(article.video.uploadDate, release.uploadedAt);
  assert.equal(article.video.duration, 'PT35.25S');
  assert.equal(article.video.inLanguage, 'en');
  assert.equal(article.video.transcript, media.transcripts.en.join(' '));
});

test('the four refreshed tool posters use fresh URLs and fit their original transfer sizes', () => {
  for (const id of ['07', '08', '19', '33']) {
    const first = `/academy-media/guides-20261220-${id}/poster.webp`;
    const current = lessonPoster(id);
    assert.notEqual(current, first);
    const originalBytes = statSync('frontend/public' + first).size;
    const deliveredBytes = statSync('frontend/public' + current).size;
    assert.ok(deliveredBytes <= originalBytes, `Guide ${id} poster grew from ${originalBytes} to ${deliveredBytes} bytes`);
  }
});

test('prepared clips and published screen captures carry only reviewed public fields', async () => {
  const sharp = createRequire(new URL('../frontend/package.json', import.meta.url))('sharp');
  const indices = Object.keys(screens).sort();
  assert.deepEqual(indices, english.map(item => item.id));
  for (const id of indices) {
    const poster = await sharp('frontend/public' + lessonPoster(id)).metadata();
    assert.deepEqual([poster.format, poster.width, poster.height], ['webp', 1280, 720], id);
  }
  for (const [id, record] of Object.entries(records)) {
    assert.match(id, /^\d{2}$/);
    assert.ok(completeLessonMedia(record as LessonMedia), id);
  }
  for (const [id, images] of Object.entries(screens as ScreenIndex)) {
    assert.match(id, /^\d{2}$/);
    const steps = english.find(entry => entry.id === id)!.steps;
    // These local assets are archived captures from the previous release.
    // The new guide uses its own immutable visuals and can change step count.
    if (!records[id as keyof typeof records]) assert.fail(id);
    const record = (records as Record<string, LessonMedia>)[id];
    if (!record.chapterLabels) {
      assert.equal(images.length, steps.length);
      assert.equal(record.chapters.length, steps.length + 2, id);
    }
    else assert.equal(record.chapterLabels.en.length, record.chapters.length, id);
    for (const [index, screen] of images.entries()) {
      assert.ok(Object.keys(screen).every(field => ['source', 'label', 'width', 'height', 'focus', 'inline'].includes(field)));
      assert.ok(screenSources.includes(screen.source));
      if (screen.inline) {
        const crop = await sharp('frontend/public/academy-media/' + id + '/control-' + (index + 1) + '.webp').metadata();
        assert.equal(crop.format, 'webp');
        assert.ok(Math.abs(crop.width - 4 * crop.height) < 4);
        assert.ok(!crop.exif && !crop.xmp && !crop.iptc);
      }
      assert.doesNotMatch(screen.label ?? '', /[$€£@]|https?:|www\./i);
      assert.equal(screen.focus.length, 4);
      const [x, y, w, h] = screen.focus;
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 100.001 && y + h <= 100.001);
      const encoded = await sharp('frontend/public' + screenPath(id, index + 1)).metadata();
      assert.deepEqual([encoded.format, encoded.width, encoded.height], ['webp', screen.width, screen.height], id);
      assert.ok(!encoded.exif && !encoded.xmp && !encoded.iptc, id);
    }
  }
});

test('screen notes distinguish quoted costs, Milo drafts and navigation in the archived picker', () => {
  const shot = (id: string, step: number) => (screens as ScreenIndex)[id][step - 1];
  assert.equal(screenCaption('fr', '03', 3, shot('03', 3), false), screenCopy.fr.price);
  assert.equal(screenCaption('en', '31', 3, shot('31', 3), false), screenCopy.en.draft);
  assert.equal(screenCaption('es', '36', 3, shot('36', 3), true), screenCopy.es.pan);
  assert.equal(screenCaption('fr', '36', 3, shot('36', 3), false), null);
});

test('every published guide has two active profiles for its exact edition and keeps its original for search', () => {
  for (const [id, release] of Object.entries(releases)) {
    const lesson = academyLessons('en').find(item => item.id === id);
    assert.ok(lesson, id);
    const video = resolveLessonVideo(id, records[id as keyof typeof records], release, 'published', false, () => false);
    assert.ok(video, id);
    const source = video.directory + '/film.mp4';
    const [, article] = JSON.parse(JSON.stringify(lessonSchemas('en', lesson, video)));
    assert.equal(article.video.contentUrl, source);
    for (const profile of ['mobile', 'desktop'] as const) {
      const delivery = resolvePublicVideoRendition(source, profile);
      assert.equal(delivery.profile, profile, id);
      assert.equal(delivery.assetId, 'academy-' + id);
      assert.ok(delivery.src.startsWith(video.directory + '/renditions/'));
    }
  }
});
