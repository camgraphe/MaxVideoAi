import assert from 'node:assert/strict';
import test from 'node:test';
import { locales, localeLabels } from '../frontend/i18n/locales';
import { academyAction, academyLessons, academyPath, academyReviewed } from '../frontend/lib/academy/catalog';
import { academyCopy } from '../frontend/lib/academy/copy';
import { buildAcademyMarkdown } from '../frontend/lib/academy/markdown';
import { CANONICAL_PRODUCTION_ORIGIN } from '../frontend/lib/siteOrigin';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { getLocalizedUrl } from '../frontend/lib/metadataUrls';
import { GET, generateStaticParams } from '../frontend/app/academy/download/[file]/route';

function fetchGuide(file: string) {
  return GET(new Request('https://example.test/academy/download/' + file), { params: Promise.resolve({ file }) });
}

for (const locale of locales) {
  test(`${locale} Markdown is a non-indexable, portable copy of every available lesson`, async () => {
    const response = await fetchGuide(locale + '.md');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=UTF-8');
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="maxvideoai-academy-${locale}.md"`);
    assert.equal(response.headers.get('Content-Language'), locale);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, follow');
    assert.equal(response.headers.get('Link'), `<${getLocalizedUrl(locale, academyPath())}>; rel="canonical"`);

    const text = await response.text();
    const lessons = academyLessons(locale);
    assert.ok(text.startsWith('# ' + academyCopy[locale].guideName + ' · ' + localeLabels[locale]));
    assert.ok(text.includes(academyReviewed));
    assert.equal((text.match(/^### /gm) ?? []).length, lessons.length);
    assert.doesNotMatch(text, /file:\/|http:\/\/|localhost|127\.0\.0\.1|\/Users\/|\.mp4\b|\.vtt\b/i);
    for (const lesson of lessons) {
      const expected = CANONICAL_PRODUCTION_ORIGIN + localizePathFromEnglish(locale, academyPath(lesson));
      assert.ok(text.includes('](' + expected + ')'), expected);
      for (let n = 1; n <= lesson.steps.length; n++) assert.ok(text.includes('](' + expected + '#step-' + n + ')'));
      for (const [key] of lesson.help) assert.ok(text.includes('](' + expected + '#help-' + key + ')'));
      if (lesson.id === '48') assert.ok(text.includes('](' + expected + '#planner)'));
      assert.ok(text.includes('](' + CANONICAL_PRODUCTION_ORIGIN + academyAction(locale, lesson.href) + ')'));
      for (const phrase of [lesson.answer, lesson.helpTitle, ...lesson.help.flatMap(([, title, body]) => [title, body]),
        ...lesson.steps.flatMap(step => [step.body, step.more ?? '', ...(step.choices ?? []).flat()])]) {
        assert.ok(text.includes(phrase.replaceAll('](/', '](https://maxvideoai.com/')), lesson.id + ': ' + phrase);
      }
    }
    assert.doesNotMatch(text, /\]\(\/|\/academy\/first-video|\bundefined\b/);
    assert.match(text, /\n\s*> One! Lift that knee/);
    assert.match(text, /https:\/\/maxvideoai.com\/app\/studio\?panel=credits/);
    if (lessons.some(item => item.id === '40')) assert.match(text, /https:\/\/maxvideoai.com\/jobs/);
    if (lessons.some(item => item.id === '39')) assert.match(text, /https:\/\/maxvideoai.com\/media\/mcp\/guide-redesign\/eclipse-shot-list.md/);
  });
}

test('Markdown preserves literal punctuation and omits hidden links from steps, answers and troubleshooting', () => {
  const available = academyLessons('en');
  const text = '$0.64 · $1 · $$ · $&';
  const single = [{ ...available[0], answer: text + ' [Watch](/academy/animate-photo)' }];
  const output = buildAcademyMarkdown('en', single);
  assert.ok(output.includes(text + ' Watch'));
  assert.ok(available.slice(1).every(item => !output.includes('/academy/' + item.slug + ')')));
});

test('only the three approved language files can be downloaded', async () => {
  assert.deepEqual(generateStaticParams(), locales.map(lang => ({ file: lang + '.md' })));
  for (const file of ['en', 'fr.txt', 'de.md', 'en.md%00', 'nested/en.md', 'en.md.gz']) {
    const response = await fetchGuide(file);
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '');
  }
});
