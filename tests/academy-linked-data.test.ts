import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { academyQuestions } from '../frontend/lib/academy/questions';
import { academyCopy } from '../frontend/lib/academy/copy';
import { filmStudy } from '../frontend/lib/academy/studies';
import { lessonReading } from '../frontend/lib/academy/reading';
import { buildAcademyMarkdown } from '../frontend/lib/academy/markdown';
import { getLocalizedUrl, SITE_BASE_URL } from '../frontend/lib/metadataUrls';
import { directorySchemas, lessonSchemas } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/seo';
import { chapterTime } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/time-link';
import { resolveLessonVideo, type LessonMedia } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';
import media from '../frontend/content/academy/media.json';

for (const locale of locales) {
  const available = academyLessons(locale);
  const local = (path: string) => getLocalizedUrl(locale, path);
  const index = local(academyPath());
  test(locale + ' one public document, stable answer links and one matching entry per visible section', () => {
    const [, directory] = JSON.parse(JSON.stringify(directorySchemas(locale, available)));
    assert.equal(directory['@id'], index);
    const questions = academyQuestions(locale, available);
    assert.equal(new Set(questions.map(q => q.anchor)).size, questions.length);
    assert.deepEqual(directory.hasPart, questions.map(q => ({
      '@type': 'WebPageElement', '@id': index + '#' + q.anchor,
      name: q.question, url: index + '#' + q.anchor, text: q.answer,
    })));
    const text = buildAcademyMarkdown(locale, available);
    for (const lesson of available) {
      const [, article] = JSON.parse(JSON.stringify(lessonSchemas(locale, lesson, null)));
      const url = local(academyPath(lesson));
      assert.equal(article['@id'], url + '#article');
      assert.equal(article.articleSection, academyCopy[locale].groups[lesson.group]);
      assert.equal(article.isPartOf['@id'], index);
      assert.equal(article.mainEntityOfPage.url, url);
      assert.equal(article.publisher['@id'], directory.publisher['@id']);
      const reading = lessonReading(locale, lesson);
      assert.ok(reading.length > 0 && reading.length <= 2, lesson.slug);
      const urls = article.mainEntityOfPage.relatedLink as string[];
      assert.equal(new Set(urls).size, urls.length);
      for (const ref of reading) {
        assert.match(ref.href, /^\/(?!\/)/);
        assert.doesNotMatch(ref.href, /\?|\/billing|\/app\//);
        assert.ok(urls.includes(SITE_BASE_URL + ref.href));
        assert.ok(text.includes(ref.href + ')'));
      }
      const study = filmStudy(lesson.id, locale);
      assert.equal(article.hasPart.length, lesson.steps.length + Number(!!study));
      if (study) {
        const part = article.hasPart.at(-1)!;
        assert.equal(part.url, url + '#case-study');
        assert.equal(part.text, study.text);
        assert.equal(article.citation, SITE_BASE_URL + study.source);
        assert.ok(text.includes(part.url) && text.includes(article.citation));
        assert.deepEqual(part.image, study.frames.map(frame => SITE_BASE_URL + frame.src));
      } else {
        assert.equal(article.citation, undefined);
      }
      lesson.steps.forEach((s, i) => {
        const part = article.hasPart[i];
        assert.equal(part.name, s.title);
        assert.equal(part.position, i + 1);
        assert.equal(part['@id'], url + '#step-' + (i + 1));
        assert.equal(part.url, part['@id']);
        assert.deepEqual(part.text, [s.body, ...(s.choices ?? []).flat(), s.sample, s.more].filter(Boolean).join('\n'));
        assert.ok(text.includes(part.url));
        assert.equal(part.image, SITE_BASE_URL + '/academy-media/' + lesson.id + '/step-' + (i+1) + '.webp');
      });
    }
  });

  test(locale + ' public Clip URLs match the clock and land inside the corresponding released film', () => {
    for (const lesson of available) {
      const record = (media as Record<string, LessonMedia>)[lesson.id];
      const video = resolveLessonVideo(lesson.id, record, {
        uploadedAt: '2025-01-01T10:00:00Z', edition: 'test',
      }, 'published', false, () => false)!;
      const [, article] = JSON.parse(JSON.stringify(lessonSchemas(locale, lesson, video)));
      const clips = article.video.hasPart;
      assert.equal(new Set(clips.map((clip: { url: string }) => clip.url)).size, record.chapters.length);
      record.chapters.forEach((time, i) => {
        const clip = clips[i];
        assert.equal(clip['@type'], 'Clip');
        if (lesson.steps[i-1]) assert.equal(clip.name, lesson.steps[i-1].title);
        assert.equal(clip.startOffset, Math.floor(time));
        assert.equal(clip.endOffset, Math.floor(record.chapters[i+1] ?? record.duration));
        const address = new URL(clip.url);
        assert.equal(address.origin + address.pathname, local(academyPath(lesson)));
        assert.equal(address.hash, '#watch');
        assert.equal(chapterTime(address.search, record.duration), clip.startOffset);
        assert.ok(clip.endOffset > clip.startOffset);
      });
    }
  });
}

test('invalid or ambiguous chapter links do not start a seek', () => {
  for (const query of ['', '?t', '?t=-1', '?t=11.2', '?t=10&t=12', '?t=NaN', '?t=55', '?t=2s', '?t=0xE', '?t=03']) {
    assert.equal(chapterTime(query, 55), null);
  }
  assert.equal(chapterTime('?t=0', 55), 0);
  assert.equal(chapterTime('?source=article&t=54', 55), 54);
});
