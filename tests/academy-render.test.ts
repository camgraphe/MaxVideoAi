import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { locales } from '../frontend/i18n/locales';
import frames from '../frontend/config/model-cinematic-start-frames.json';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { AcademyIndex } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/AcademyIndex.client';
import { Lesson } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/Lesson';
import { LessonMedia } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/LessonMedia';
import { lessonCard } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/cards';
import type { LessonVideo } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const render = (element: React.ReactElement) => JSDOM.fragment(renderToStaticMarkup(element));
const transcript = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
const movie: LessonVideo = {
  directory: '/academy-media/12', duration: 35, width: 1920, height: 1080,
  chapters: [0, 5, 15, 20, 28],
  transcripts: { en: transcript, fr: transcript, es: transcript },
};

for (const locale of locales) {
  const lessons = academyLessons(locale);
  const lesson = lessons.find(item => item.id === '12')!;
  const localize = (path: string) => localizePathFromEnglish(locale, path);

  test(`${locale} directory publishes one crawlable lesson link per card without preloading videos`, () => {
    const page = render(React.createElement(AcademyIndex, { locale, lessons: lessons.map(lessonCard), featuredId: lesson.id }));
    const urls = Array.from(page.querySelectorAll('a.academy-card'), link => link.getAttribute('href'));
    assert.equal(urls.length, lessons.length);
    assert.equal(page.querySelector('.academy-download[download]')?.getAttribute('href'), '/academy/download/' + locale + '.md');
    const tracked = page.querySelectorAll<HTMLElement>('[data-analytics-event]');
    assert.equal(tracked.length, 1);
    assert.ok(tracked[0].matches('.academy-download'));
    assert.deepEqual({ ...tracked[0].dataset }, {
      analyticsEvent: 'cta_click', analyticsCtaName: 'academy_download_markdown', analyticsCtaLocation: 'academy_directory',
    });
    assert.deepEqual(urls, lessons.map(item => localize(academyPath(item))));
    assert.equal(page.querySelector('a.academy-feature')?.getAttribute('href'), localize(academyPath(lesson)));
    assert.equal(page.querySelector('video'), null);
    assert.equal(page.querySelector('.academy-feature img')?.hasAttribute('loading'), false);
  });

  test(`${locale} articles are useful without hydration or published media`, () => {
    for (const item of lessons) {
      const page = render(React.createElement(Lesson, { locale, lesson: item, lessons, video: null }));
      assert.equal(page.querySelector('h1')?.textContent, item.title);
      assert.equal(page.querySelector('.academy-overview p')?.textContent, item.summary);
      assert.equal(page.querySelectorAll('.academy-steps > li').length, 3);
      assert.equal(page.querySelector('#academy-prompt')?.textContent, item.example);
      assert.equal(page.querySelector('.academy-note p')?.textContent, item.caution);
      assert.equal(page.querySelector('video, track, .academy-chapter'), null);
      const destination = item.href.startsWith('/app') ? item.href : localize(item.href);
      assert.equal(page.querySelector('.academy-cta')?.getAttribute('href'), destination, item.slug);
      const tracked = page.querySelectorAll<HTMLElement>('[data-analytics-event]');
      assert.equal(tracked.length, item.href.startsWith('/app') ? 1 : 0);
      if (tracked.length) {
        assert.ok(tracked[0].matches('.academy-cta'));
        assert.deepEqual({ ...tracked[0].dataset }, {
          analyticsEvent: 'cta_click', analyticsCtaName: 'open_workspace', analyticsCtaLocation: 'academy_lesson',
        });
      }
      assert.equal(page.querySelector('.academy-trail a')?.getAttribute('href'), localize('/academy'));
      assert.equal(page.querySelector('.academy-end a')?.getAttribute('href'), localize('/docs'));
      if (item.id === '10') {
        const original = frames.find(frame => frame.id === 'after-the-beat')!;
        assert.equal(page.querySelector('.academy-references a')?.getAttribute('href'), original.original.url);
        const src = page.querySelector('.academy-references img')?.getAttribute('src') ?? '';
        assert.ok(decodeURIComponent(src).includes(original.display.url));
      }
      for (const image of page.querySelectorAll('img')) {
        assert.doesNotMatch(image.src, /step-\d\.webp/);
      }
    }
  });

  test(`${locale} reader supports explicit playback, translated transcript, captions and chapter links`, () => {
    const page = render(React.createElement(Lesson, { locale, lesson, lessons, video: movie }));
    const player = page.querySelector('video')!;
    assert.equal(player.getAttribute('preload'), 'none');
    assert.equal(player.hasAttribute('autoplay'), false);
    assert.ok(player.controls && player.playsInline);
    assert.equal(player.getAttribute('poster'), '/academy-media/12/poster.webp');
    assert.equal(player.getAttribute('src'), '/academy-media/12/film.mp4');
    assert.equal(player.querySelectorAll('track').length, 3);
    assert.equal(player.querySelector('track[default]')?.getAttribute('srclang'), locale);
    assert.equal(page.querySelectorAll('.academy-transcript a[href="#watch"]').length, 5);
    assert.equal(page.querySelectorAll('.academy-steps a[href="#watch"]').length, 3);
    const publicRecord = { ...movie, uploadedAt: '2025-01-02T03:04:05Z', directory: 'https://media.maxvideoai.com/academy-media/v1/12' };
    const published = render(React.createElement(LessonMedia, { lesson, locale, video: publicRecord }));
    assert.equal(published.querySelector('video')?.getAttribute('crossorigin'), 'anonymous');
    assert.ok(published.querySelector('track[default]')?.getAttribute('src')?.startsWith(publicRecord.directory + '/'));
  });
}
