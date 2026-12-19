import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import records from '../frontend/content/academy/media.json';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { academyCopy } from '../frontend/lib/academy/copy';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { academyQuestions, questionHeadings } from '../frontend/lib/academy/questions';
import { academyReferences } from '../frontend/lib/academy/references';
import { buildAcademyMarkdown } from '../frontend/lib/academy/markdown';
import { CANONICAL_PRODUCTION_ORIGIN } from '../frontend/lib/siteOrigin';
import { CommonQuestions } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/CommonQuestions';
import { AcademyIndex } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/AcademyIndex.client';
import { Lesson } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/Lesson';
import { LessonMedia } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/LessonMedia';
import { lessonCard } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/cards';
import type { LessonVideo } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const render = (element: React.ReactElement) => JSDOM.fragment(renderToStaticMarkup(element));
const movie: LessonVideo = { directory: '/academy-media/12', ...records['12'] };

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

  test(`${locale} the user guide starts with the same navigable chapters as the articles`, () => {
    const page = render(React.createElement(AcademyIndex, { locale, lessons: lessons.map(lessonCard), featuredId: lesson.id }));
    const sidebar = page.querySelector('nav.academy-sidebar')!;
    assert.equal(page.querySelector('h1')?.textContent, academyCopy[locale].heading);
    assert.equal(page.querySelector('.academy-toggle')?.getAttribute('aria-controls'), sidebar.id);
    assert.equal(sidebar.querySelector('[aria-current="page"]')?.getAttribute('href'), '#academy-results');
    assert.equal(sidebar.querySelectorAll('details[open]').length, 1);
    assert.ok(sidebar.querySelector('details[open] summary [data-mark="start"]'));
    const topics = [...new Set(lessons.map(item => item.group))];
    assert.deepEqual(Array.from(sidebar.querySelectorAll('summary .guide-mark'), mark => mark.getAttribute('data-mark')), topics);
    for (const topic of topics) {
      const chapter = sidebar.querySelector(`a[href="#${topic}"]`)?.closest('details');
      assert.ok(chapter && page.getElementById(topic));
      assert.equal(chapter.querySelector('summary')?.textContent, academyCopy[locale].groups[topic]);
      assert.deepEqual(Array.from(chapter.querySelectorAll('li a'), a => a.getAttribute('href')),
        lessons.filter(item => item.group === topic).map(item => localize(academyPath(item))));
    }
  });

  test(`${locale} articles are useful without hydration or published media`, () => {
    for (const item of lessons) {
      const page = render(React.createElement(Lesson, { locale, lesson: item, lessons, video: null }));
      assert.equal(page.querySelector('h1')?.textContent, item.title);
      assert.equal(page.querySelector('.academy-overview p')?.textContent, item.summary);
      assert.equal(page.querySelectorAll('.academy-steps > li').length, item.steps.length);
      assert.equal(page.querySelectorAll('.academy-sidebar li a').length, lessons.length);
      assert.equal(page.querySelector('.academy-sidebar [aria-current="page"]')?.getAttribute('href'), localize(academyPath(item)));
      assert.equal(page.querySelectorAll('.academy-outline li').length, item.steps.length);
      for (const [i, step] of item.steps.entries()) {
        const node = page.getElementById('step-' + (i + 1));
        assert.ok(node?.textContent?.includes(step.body), item.slug);
        for (const [label, value] of step.choices ?? []) {
          assert.ok(node?.textContent?.includes(label) && node.textContent.includes(value));
        }
      }
      assert.equal(page.querySelector('#academy-prompt')?.textContent, item.example);
      if (item.exchange) {
        assert.equal(item.exampleType, 'example');
        const dialog = page.querySelector('.academy-dialogue')!;
        assert.ok(dialog.textContent?.includes(item.exchange.reply));
        assert.equal(dialog.querySelector('#academy-followup')?.textContent, item.exchange.followup);
        assert.equal(dialog.querySelectorAll('.academy-copy').length, 2);
        assert.equal(dialog.querySelector('[data-answer] button'), null);
        const md = buildAcademyMarkdown(locale, [item]);
        assert.ok(md.includes(item.exchange.reply) && md.includes(item.exchange.followup));
      }
      assert.equal(page.querySelector('.academy-note p')?.textContent, item.caution);
      assert.equal(page.querySelector('video, track, .academy-chapter'), null);
      const destination = item.href.startsWith('/app') || item.href === '/billing' ? item.href : localize(item.href);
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
        const original = 'https://media.maxvideoai.com/marketing-media/423f6048-9fed-42e6-91f0-643c3322ab05/94927f253522cb903bebbcaaaecaebed3d6de27e235ed1948d8323cd7bbe3b5c.jpg';
        assert.equal(page.querySelector('.academy-references a')?.getAttribute('href'), original);
        const src = page.querySelector('.academy-references img')?.getAttribute('src') ?? '';
        assert.ok(decodeURIComponent(src).includes('/academy-media/10/before.webp'));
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
    assert.equal(page.querySelectorAll('.academy-transcript a[href$="#watch"]').length, movie.chapters.length);
    assert.equal(page.querySelectorAll('.academy-steps a[href$="#watch"]').length, lesson.steps.length);
    const publicRecord = { ...movie, uploadedAt: '2025-01-02T03:04:05Z', directory: 'https://media.maxvideoai.com/academy-media/v1/12' };
    const published = render(React.createElement(LessonMedia, { lesson, locale, video: publicRecord }));
    assert.equal(published.querySelector('video')?.getAttribute('crossorigin'), 'anonymous');
    assert.ok(published.querySelector('track[default]')?.getAttribute('src')?.startsWith(publicRecord.directory + '/'));
  });
}

for (const locale of locales) {
  test(locale + ' Academy answers link to all their steps in reading order, including without video', () => {
    const lessons = academyLessons(locale);
    const questions = academyQuestions(locale, lessons);
    assert.equal(questions.length, 17);
    const page = render(React.createElement(CommonQuestions, { locale, questions }));
    const directory = render(React.createElement(AcademyIndex, {
      locale, lessons: lessons.map(lessonCard), featuredId: '12', questionsLabel: questionHeadings[locale],
    }));
    assert.equal(directory.querySelector('a[href="#questions"]')?.textContent, questionHeadings[locale]);
    assert.equal(page.querySelector('#questions h2')?.textContent, questionHeadings[locale]);
    const entries = Array.from(page.querySelectorAll('details'));
    assert.equal(entries.length, questions.length);
    const markdown = buildAcademyMarkdown(locale, lessons);
    const guide = markdown.split('### ')[0];
    questions.forEach(({ question, answer, path }, index) => {
      const anchor = questions[index].anchor;
      assert.equal(entries[index].id, anchor);
      assert.equal(entries[index].querySelector('.academy-permalink')?.getAttribute('href'), '#' + anchor);
      assert.ok(guide.includes('/academy#' + anchor + ')'));
      const title = entries[index].querySelector('summary')?.textContent;
      if (locale === 'fr') {
        assert.ok(title && title.endsWith('\u202f?'));
        assert.equal(title.replace('\u202f?', ' ?'), question);
        assert.ok(!guide.includes(title), 'Keep the original plain-text punctuation in the download');
      } else {
        assert.equal(title, question);
      }
      assert.equal(entries[index].querySelector('p')?.textContent, answer);
      assert.ok(guide.includes(question) && guide.includes(answer));
      const links = Array.from(entries[index].querySelectorAll('li a'), el => el.getAttribute('href'));
      assert.deepEqual(links, path.map(lesson => localizePathFromEnglish(locale, academyPath(lesson))));
      const position = guide.indexOf(answer);
      let cursor = position + answer.length;
      for (const url of links) {
        const match = guide.indexOf(url + ')', cursor);
        assert.ok(match >= cursor);
        cursor = match + url!.length;
      }
    });
    assert.ok(questions.some(row => row.path.map(lesson => lesson.id).join(' ') === '48 33 16 35'));
    const hidden = lessons.filter(item => item.id !== '35');
    for (const question of questions.filter(row => row.path.some(lesson => lesson.id === '35'))) {
      assert.equal(academyQuestions(locale, hidden).some(row => row.question === question.question), false);
      assert.ok(!buildAcademyMarkdown(locale, hidden).includes(question.answer));
    }
    const assets = lessons.flatMap(item => academyReferences(item.id, locale));
    assert.equal(assets.length, 4);
    for (const image of assets) assert.ok(markdown.includes(new URL(image.href, CANONICAL_PRODUCTION_ORIGIN).href));
    assert.equal(render(React.createElement(CommonQuestions, { locale, questions: [] })).childElementCount, 0);
  });
}
