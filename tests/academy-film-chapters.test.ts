import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { getLocalizedUrl } from '../frontend/lib/metadataUrls';
import { chapterLink, chapterTime } from '../frontend/lib/academy/time-link';
import { chapterNames, stepTimes } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/chapters';
import { completeLessonMedia, resolveLessonVideo, type LessonMedia } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';
import { keyMoments, lessonSchemas } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/seo';
import records from '../frontend/content/academy/media.json';
import releases from '../frontend/content/academy/published.json';
import sources from '../frontend/config/public-video-sources.json';

// Test an optional metadata upgrade on each unchanged registered original.
// No generated URL or upload timestamp. A new film must never inherit these records.
for (const lesson of academyLessons('en')) {
  const id = lesson.id;
  const old = (records as Record<string, LessonMedia>)[id];
  const release = releases[id as keyof typeof releases];
  test(id + ' has stable Clip links when the written steps change', () => {
    const labels = Object.fromEntries(locales.map(locale => {
      const current = academyLessons(locale).find(item => item.id === id)!;
      return [locale, chapterNames(locale, current, old)];
    })) as NonNullable<LessonMedia['chapterLabels']>;
    const sha = sources.sources.find(source => source.assetId === 'academy-' + id)?.sha256;
    const record = { ...old, chapterLabels: labels, sourceSha256: old.sourceSha256 ?? sha };
    if (!release && !record.sourceSha256) return;
    assert.ok(completeLessonMedia(record));
    const local = resolveLessonVideo(id, record, undefined, 'local', true, () => true)!;
    assert.ok(local && !local.uploadedAt);
    assert.equal(resolveLessonVideo(id, record, undefined, 'published', false, () => false), null);
    const resolved = resolveLessonVideo(id, record, release, 'published', false, () => false);
    if (release) assert.ok(resolved);
    for (const locale of locales) {
      const current = academyLessons(locale).find(item => item.id === id)!;
      assert.ok(stepTimes(locale, current, old), locale + '/' + current.slug + ' lost its chapter links');
      const shorter = { ...current, steps: current.steps.slice(0, 1) };
      const url = getLocalizedUrl(locale, academyPath(current));
      const clips = keyMoments(locale, shorter, url, local);
      assert.equal(clips.length, record.chapters.length);
      assert.equal(stepTimes(locale, shorter, local), undefined);
      assert.equal(new Set(clips.map(c => c.url)).size, clips.length);
      assert.equal('video' in lessonSchemas(locale, shorter, local)[1], false);
      if (resolved) {
        const article = JSON.parse(JSON.stringify(lessonSchemas(locale, shorter, resolved)[1]));
        assert.deepEqual(article.video.hasPart, clips);
        assert.equal(article.video.uploadDate, release.uploadedAt);
        assert.equal(article.video.transcript, record.transcripts.en.join(' '));
      }
      clips.forEach((clip, i) => {
        assert.equal(clip.name, labels[locale][i]);
        assert.equal(clip.url, url + chapterLink(record.chapters[i]));
        assert.equal(chapterTime(new URL(clip.url).search, record.duration), clip.startOffset);
        assert.equal(clip.endOffset, Math.floor(record.chapters[i+1] ?? record.duration));
        assert.ok(clip.startOffset < clip.endOffset);
      });
      if (!old.chapterLabels) {
        assert.deepEqual(stepTimes(locale, current, old), old.chapters);
        assert.deepEqual(stepTimes(locale, current, record), old.chapters);
        const renamed = { ...current, steps: [...current.steps].reverse() };
        assert.equal(stepTimes(locale, renamed, record), undefined);
      }
    }
    const other = sources.sources.find(s => s.sha256 !== record.sourceSha256)!;
    assert.equal(resolveLessonVideo(id, { ...record, sourceSha256: other.sha256 },
      release, 'published', false, () => false), null);
    assert.equal(completeLessonMedia({ ...record, sourceSha256: undefined }), false);
    assert.equal(completeLessonMedia({ ...record, chapterLabels: undefined }), false);
    assert.equal(completeLessonMedia({ ...record, chapterLabels: { ...labels, es: labels.es.slice(1) } }), false);
    assert.equal(completeLessonMedia({ ...record, chapterLabels: { ...labels, fr: labels.fr.map(() => '') } }), false);
    assert.equal(completeLessonMedia({ ...record, chapters: [0, 0.75, ...record.chapters.slice(2)] }), false);
    const last = Math.floor(record.duration);
    const tooLate = last === record.duration ? record.duration : last;
    assert.equal(completeLessonMedia({ ...record, chapters: [...record.chapters.slice(0, -1), tooLate] }), false);
  });
}
