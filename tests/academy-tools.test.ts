import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { academyReviewDay } from '../frontend/config/review-days';
import { academyAction, academyLessons } from '../frontend/lib/academy/catalog';
import { detailUrl, stepImage, stepVisuals } from '../frontend/lib/academy/visuals';
import { lessonReading } from '../frontend/lib/academy/reading';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { publicPageDate } from '../frontend/lib/seo/public-dates';

const illustrated = new Set(['07', '08', '09', '19', '20', '21', '22', '23', '25', '26', '33']);

for (const locale of locales) {
  const lessons = academyLessons(locale);

  test(locale + ' revised tool steps use translated images without replacing earlier comparison media', () => {
    for (const lesson of lessons.filter(item => illustrated.has(item.id))) {
      for (let step = 1; step <= lesson.steps.length; step++) {
        const [view] = stepVisuals(lesson.id, step, locale);
        assert.equal(view?.type, 'capture', lesson.slug);
        assert.ok(view.items.length > 0);
        for (const item of view.items) {
          assert.ok(item.file.startsWith('guides-20261225/' + lesson.id + '/medias/'), item.file);
          assert.ok(item.file.endsWith('-' + locale + '.webp'), item.file);
        }
        assert.equal(stepImage(lesson.id, step, locale), detailUrl(view.items[0].file));
      }
    }
    const examples = stepVisuals('19', 3, locale);
    const clip = examples.find(item => item.type === 'study');
    assert.ok(clip && clip.movie.endsWith('/19/medias/edges.mp4'));
    assert.equal(detailUrl('20/medias/sample.mp4'), 'https://media.maxvideoai.com/academy-media/guides-20261220/20/medias/sample.mp4');
  });

  test(locale + ' shared tool links carry one language and retain the intended media and section', () => {
    const link = academyAction(locale, '/app/tools/background-removal?kind=image&lang=fr#export');
    assert.equal(link, '/app/tools/background-removal?kind=image&lang=' + locale + '#export');
    assert.equal(academyAction(locale, '/app/tools/storyboard'), '/app/tools/storyboard?lang=' + locale);
    assert.equal(academyAction(locale, '/app/library?section=characters'), '/app/library?section=characters');
  });

  test(locale + ' guide and example links distinguish stills, video and the storyboard handoff', () => {
    for (const [id, action, page] of [
      ['08', '/app/tools/background-removal?kind=image', '/tools/background-removal'],
      ['19', '/app/tools/background-removal', '/tools/background-removal'],
      ['33', '/app/tools/storyboard', '/tools/storyboard'],
    ]) {
      const lesson = lessons.find(entry => entry.id === id);
      if (!lesson) continue; // Creator tool gates can hide the entire lesson.
      assert.equal(lesson.href, action);
      assert.ok(lessonReading(locale, lesson).some(row => row.href === localizePathFromEnglish(locale, page)));
      assert.equal(publicPageDate('/academy/' + lesson.slug, locale), academyReviewDay(lesson.slug));
    }
    const storyboard = lessons.find(lesson => lesson.id === '33');
    assert.ok(storyboard);
    assert.deepEqual(lessonReading(locale, storyboard).map(item => item.href), [
      localizePathFromEnglish(locale, '/blog/storyboard-to-video-ai'),
      localizePathFromEnglish(locale, '/tools/storyboard'),
    ]);
    const priceHelp = storyboard.help.find(([key]) => key === 'create-price');
    assert.ok(priceHelp);
    const unavailable = { en: 'Price unavailable', fr: 'Prix indisponible', es: 'Precio no disponible' };
    assert.ok(priceHelp[1].includes(unavailable[locale]));
    assert.ok(priceHelp[2].includes('HappyWan') && priceHelp[2].includes('Storyboard Maker'));
    const character = lessons.find(lesson => lesson.id === '24');
    assert.ok(character);
    assert.equal(character.steps[0].link?.[0], localizePathFromEnglish(locale, '/tools/recast'));
    assert.equal(lessonReading(locale, character).filter(item => item.href.includes('/blog/')).length, 2);
    assert.ok(academyReviewDay('storyboard') > academyReviewDay('text-to-video'));
  });
}

test('published instructions distinguish the two quotes, alpha export and transfer to Create', () => {
  const en = academyLessons('en');
  const copy = (id: string) => JSON.stringify(en.find(item => item.id === id));
  if (en.some(item => item.id === '19')) {
    assert.match(copy('19'), /WebM VP9 · Transparent/);
    assert.match(copy('19'), /\$0\.20/);
    assert.match(copy('08'), /PNG/);
    assert.match(copy('08'), /\$0\.05/);
  }
  assert.match(copy('33'), /Export to Create/);
  assert.match(copy('33'), /2\.5 to 3\.5 seconds/);
  assert.match(copy('33'), /3 × 15 s/);
});
