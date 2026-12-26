import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import studies from '../frontend/content/academy/studies.json';
import { academyStudyLink, studioGuide } from '../frontend/lib/academy/entry-links';
import { articleGuides, lessonReading } from '../frontend/lib/academy/reading';
import { AcademyGuides } from '../frontend/components/marketing/AcademyGuides';
import { BLOG_SLUGS_BY_CANONICAL, resolveBlogCanonicalSlug } from '../frontend/config/blog-slugs';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
for (const locale of locales) {
  test(locale + ' cross-links use active localized lessons, with no tracking parameters or autoplay', () => {
    const allowed = academyLessons(locale);
    function verify(element: React.ReactElement, ids: string[]) {
      const fragment = JSDOM.fragment(renderToStaticMarkup(element));
      assert.equal(fragment.querySelector('video'), null);
      const article = fragment.querySelector('[data-academy-guides="article"]');
      if (article) {
        assert.ok(article.classList.contains('max-w-5xl'), 'Preserve the guide width on standard posts');
        assert.ok(article.classList.contains('[.editorial-blog-page_&]:w-auto'), 'Fit inside the editorial column’s horizontal margins');
      }
      const links = Array.from(fragment.querySelectorAll('li a'), a => a.getAttribute('href'));
      const expected = ids.flatMap(id => allowed.filter(lesson => lesson.id === id)
        .map(lesson => localizePathFromEnglish(locale, academyPath(lesson))));
      assert.deepEqual(links, expected);
      const thumbnails = fragment.querySelectorAll('li a img');
      assert.equal(thumbnails.length, expected.length);
      for (const thumbnail of thumbnails) {
        assert.equal(thumbnail.getAttribute('loading'), 'lazy');
        assert.equal(thumbnail.getAttribute('alt'), '');
        assert.equal(thumbnail.getAttribute('aria-hidden'), 'true');
        const src = new URL(thumbnail.getAttribute('src')!, 'https://maxvideoai.com');
        assert.equal(src.pathname, '/_next/image');
        const width = Number(src.searchParams.get('w'));
        assert.ok(width >= 80 && width <= 256, 'Keep guide thumbnails small on existing pages');
      }
      assert.equal(new Set(links).size, links.length);
      assert.equal(fragment.querySelector('[data-analytics-event]'), null);
    }
    for (const [slug, ids] of Object.entries(articleGuides)) {
      const localized = BLOG_SLUGS_BY_CANONICAL[slug as keyof typeof BLOG_SLUGS_BY_CANONICAL][locale];
      assert.equal(resolveBlogCanonicalSlug(locale, localized), slug);
      verify(React.createElement(AcademyGuides, { locale, source: 'article', slug }), ids);
    }
    for (const slug of ['constructor', 'unrelated']) {
      assert.equal(renderToStaticMarkup(React.createElement(AcademyGuides, { locale, source: 'article', slug })), '');
    }
    verify(React.createElement(AcademyGuides, { locale, source: 'docs' }), ['12', '35', '48']);
    verify(React.createElement(AcademyGuides, { locale, source: 'gallery' }), ['12', '17', '16']);
    verify(React.createElement(AcademyGuides, { locale, source: 'comparison' }), ['02', '03']);
    verify(React.createElement(AcademyGuides, { locale, source: 'gallery', family: 'HappyWan' }), ['12', '16', '24']);
    verify(React.createElement(AcademyGuides, { locale, source: 'gallery', family: 'magi' }), ['11', '13', '14']);
    verify(React.createElement(AcademyGuides, { locale, source: 'gallery', family: 'seedance' }), ['10', '15', '17']);
    for (const [model, ids] of Object.entries({ 'magi-2': ['02', '13', '35'], 'wan-3': ['13', '17', '18'], 'happywan-prime': ['24', '16', '18'] })) {
      for (const models of [['happywan', model], [model, 'happywan']]) {
        verify(React.createElement(AcademyGuides, { locale, source: 'comparison', models }), ids);
      }
    }
    verify(React.createElement(AcademyGuides, { locale, source: 'account' }), ['41', '42', '43']);
  });
}

for (const locale of locales) {
  test(locale + ' each source leads back to exactly its active case study', () => {
    const allowed = academyLessons(locale);
    const paths = new Set<string>();
    for (const [id, source] of Object.entries(studies)) {
      const [path, fragment] = source.path.split('#');
      assert.ok(!paths.has(path), 'a second film on the same page needs a distinct lookup key');
      paths.add(path);
      const lesson = allowed.find(item => item.id === id);
      assert.ok(lesson);
      const link = academyStudyLink(locale, path);
      assert.ok(link);
      assert.equal(link.href, localizePathFromEnglish(locale, academyPath(lesson)) + '#case-study');
      assert.equal(link.title, source[locale].title);
      if (fragment) assert.equal(fragment, 'capability-' + link.mode);
      else assert.equal(link.mode, undefined);
    }
    for (const path of ['/models/other', '/video/unknown', '/video/happywan-soft-capture-extra', 'constructor']) {
      assert.equal(academyStudyLink(locale, path), null);
    }
  });

  test(locale + ' Studio and Academy point to each other on both public layouts', () => {
    const allowed = academyLessons(locale);
    const before = process.env.MAXVIDEOAI_PUBLIC_PAGES;
    try {
      for (const version of ['v3', 'default']) {
        process.env.MAXVIDEOAI_PUBLIC_PAGES = version;
        const sections = { '32': 'ideas', '35': 'change-a-shot', '46': 'website-to-video', '47': 'music-video', '48': 'workflow' };
        for (const id of ['32', '35', '46', '47', '48'] as const) {
          const lesson = allowed.find(item => item.id === id);
          assert.ok(lesson);
          const guide = studioGuide(locale, id);
          assert.equal(guide?.href, localizePathFromEnglish(locale, academyPath(lesson)));
          assert.equal(guide?.title, lesson.shortTitle ?? lesson.title);
          const anchor = version === 'v3' || id === '48' ? '#' + sections[id] : '';
          const target = localizePathFromEnglish(locale, '/studio') + anchor;
          assert.ok(lessonReading(locale, lesson).some(item => item.href === target), target);
        }
      }
    } finally {
      if (before === undefined) delete process.env.MAXVIDEOAI_PUBLIC_PAGES;
      else process.env.MAXVIDEOAI_PUBLIC_PAGES = before;
    }
  });
}
