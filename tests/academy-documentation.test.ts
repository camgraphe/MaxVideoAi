import './helpers/server-view-styles';
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { DocsTocNav } from '../frontend/app/(localized)/[locale]/(marketing)/docs/_components/DocsTocNav';
import { docsResults } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/documentation';
import { DOCS_SECTION_ORDER } from '../frontend/app/(localized)/[locale]/(marketing)/docs/_lib/docs-index-data';

(globalThis as typeof globalThis & { React: typeof React }).React = React;

for (const locale of locales) {
  const localize = (path: string) => localizePathFromEnglish(locale, path);
  test(locale + ' docs, policy and getting started keep their own paths and expose every eligible guide before hydration', () => {
    const guides = academyLessons(locale).map(lesson => localize(academyPath(lesson)));
    for (const article of [undefined, 'start', 'safety'] as const) {
      const tree = JSDOM.fragment(renderToStaticMarkup(React.createElement(DocsTocNav, { locale, article, children: 'body' })));
      const sidebar = tree.querySelector('.academy-sidebar')!;
      const paths = Array.from(sidebar.querySelectorAll('a'), e => e.getAttribute('href'));
      assert.deepEqual(paths.filter(path => path?.includes('/academy/') && !path.includes('/download/')), guides);
      for (const path of ['/docs', '/docs/get-started', '/docs/brand-safety', '/academy']) {
        assert.ok(paths.includes(localize(path)), path);
      }
      for (const id of [...DOCS_SECTION_ORDER, 'library']) {
        assert.ok(paths.includes((article ? localize('/docs') : '') + '#' + id), id);
      }
      if (article) {
        const path = article === 'start' ? '/docs/get-started' : '/docs/brand-safety';
        assert.equal(sidebar.querySelector('[aria-current="page"]')?.getAttribute('href'), localize(path));
      }
      assert.equal(sidebar.querySelector('video,iframe,audio'), null);
    }
  });
  test(locale + ' policy links remain searchable from the user guide', () => {
    const query = { en: 'refund', fr: 'remboursement', es: 'reembolso' }[locale];
    assert.deepEqual(docsResults(locale, query).map(item => item.href), ['/docs#refunds']);
    assert.equal(docsResults(locale, 'unknown-test-zz').length, 0);
  });
}
