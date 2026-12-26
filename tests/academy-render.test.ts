import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import records from '../frontend/content/academy/media.json';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath, lessonPlainText } from '../frontend/lib/academy/catalog';
import { academyCopy } from '../frontend/lib/academy/copy';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { academyQuestions, questionHeadings } from '../frontend/lib/academy/questions';
import { stepImage, stepVisuals, detailUrl } from '../frontend/lib/academy/visuals';
import { buildAcademyMarkdown } from '../frontend/lib/academy/markdown';
import { CommonQuestions } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/CommonQuestions';
import { AcademyIndex } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/AcademyIndex.client';
import { Lesson } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/Lesson';
import { LessonMedia } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/LessonMedia';
import { lessonCard } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/cards';
import { stepTimes } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/chapters';
import releases from '../frontend/content/academy/published.json';
import { resolveLessonVideo, type LessonVideo } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';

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
      const firstCapture = page.querySelector<HTMLImageElement>('#step-1 .academy-view img, #step-2 .academy-view img');
      const hints = page.querySelectorAll('.academy-document link[rel="preload"][as="image"]');
      const eligible = firstCapture && firstCapture.width <= 1920;
      assert.equal(hints.length, eligible ? 1 : 0, item.slug);
      if (eligible) {
        const height = firstCapture.closest('#step-1') ? 900 : 1100;
        assert.equal(hints[0].getAttribute('media'), `(min-width: 1041px) and (min-height: ${height}px)`);
        assert.equal(hints[0].getAttribute('href'), firstCapture.getAttribute('src'));
        assert.equal(hints[0].getAttribute('fetchpriority'), 'high');
      }
      for (const image of page.querySelectorAll('.academy-view img')) assert.equal(image.getAttribute('loading'), 'lazy');
      for (const [i, step] of item.steps.entries()) {
        const node = page.getElementById('step-' + (i + 1));
        assert.ok(node?.textContent?.includes(lessonPlainText(step.body)), item.slug);
        const firstImage = stepImage(item.id, i + 1, locale);
        if (firstImage) assert.ok(node?.querySelector('img[src="' + firstImage + '"],video[poster="' + firstImage + '"]'), item.slug);
        for (const asset of stepVisuals(item.id, i + 1, locale)) {
          if (asset.type !== 'capture') continue;
          for (const image of asset.items) {
            assert.ok(node?.querySelector('a[href="' + detailUrl(image.file) + '"]'), image.file);
          }
        }
        for (const [label, value] of step.choices ?? []) {
          assert.ok(node?.textContent?.includes(label) && node.textContent.includes(lessonPlainText(value)));
        }
      }
      for (const [key, question, answer] of item.help) {
        const panel = page.getElementById('help-' + key)!;
        assert.equal(panel.querySelector('summary')?.textContent, lessonPlainText(question));
        assert.equal(panel.querySelector('p')?.textContent, lessonPlainText(answer));
      }
      for (const anchor of ['check', 'example', 'academy-prompt', ...(item.id === '12' ? ['step-5', 'step-6'] : [])]) {
        assert.ok(page.getElementById(anchor));
      }
      assert.equal(page.querySelector('#watch, track, iframe, .academy-chapter'), null);
      for (const example of page.querySelectorAll('video, audio')) {
        assert.equal(example.getAttribute('preload'), 'none');
        assert.equal(example.hasAttribute('autoplay'), false);
        assert.equal(example.hasAttribute('controls'), true);
        assert.match(example.getAttribute('src') ?? '', /^https:\/\/media\.maxvideoai\.com\/academy-media\/[a-z\d-]+\/\d\d\/medias\//);
      }
      if (item.id === '43') assert.ok(page.querySelector('#step-1 > p + .academy-cta'));
      if (item.id === '40') assert.equal(page.querySelector('.academy-cta')?.getAttribute('href'), '/jobs');
      const appLink = item.href.startsWith('/app') || ['/billing', '/jobs'].includes(item.href);
      const destination = item.href.startsWith('/app/tools/')
        ? item.href + (item.href.includes('?') ? '&' : '?') + 'lang=' + locale
        : appLink ? item.href : localize(item.href);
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
      for (const image of page.querySelectorAll('img')) {
        assert.doesNotMatch(image.src, /step-\d\.webp/);
      }
    }
  });

  test(`${locale} reader supports explicit playback, translated transcript, captions and chapter links`, () => {
    const page = render(React.createElement(Lesson, { locale, lesson, lessons, video: movie }));
    const player = page.querySelector<HTMLVideoElement>('#watch video')!;
    assert.equal(player.getAttribute('preload'), 'none');
    assert.equal(player.hasAttribute('autoplay'), false);
    assert.ok(player.controls && player.playsInline);
    assert.equal(player.getAttribute('poster'), '/academy-media/guides-20261220-12/poster.webp');
    assert.equal(player.getAttribute('src'), '/academy-media/12/film.mp4');
    assert.equal(player.querySelectorAll('track').length, 3);
    assert.equal(player.querySelector('track[default]')?.getAttribute('srclang'), locale);
    assert.equal(page.querySelectorAll('.academy-transcript a[href$="#watch"]').length, movie.chapters.length);
    const exactSteps = stepTimes(locale, lesson, movie);
    assert.equal(page.querySelectorAll('.academy-steps a[href$="#watch"]').length, exactSteps ? lesson.steps.length : 0);
    const release = releases['12' as keyof typeof releases];
    const publicRecord = resolveLessonVideo('12', movie, release, 'published', false, () => false);
    if (!release) return;
    assert.ok(publicRecord);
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
    assert.equal(render(React.createElement(CommonQuestions, { locale, questions: [] })).childElementCount, 0);
  });
}
