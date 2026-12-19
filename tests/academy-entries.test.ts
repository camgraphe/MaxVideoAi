import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { articleGuides } from '../frontend/lib/academy/reading';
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
      const links = Array.from(fragment.querySelectorAll('li a'), a => a.getAttribute('href'));
      const expected = ids.flatMap(id => allowed.filter(lesson => lesson.id === id)
        .map(lesson => localizePathFromEnglish(locale, academyPath(lesson))));
      assert.deepEqual(links, expected);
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
