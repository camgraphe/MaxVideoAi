import assert from 'node:assert/strict';
import test from 'node:test';
import { ImageConfigContext } from 'next/dist/shared/lib/image-config-context.shared-runtime';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import optimizer from '../frontend/config/image-optimizer.json';
import { JSDOM } from 'jsdom';
import React, { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { CompareModelGalleries } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_components/CompareModelGalleries';
import { CATALOG_BY_SLUG } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-config';

const left = CATALOG_BY_SLUG.get('kling-v4')!;
const right = CATALOG_BY_SLUG.get('seedance-2-5')!;
function clip(id: string, engineLabel: string) {
  return { id, engineLabel, duration: 12, href: '/video/' + id, poster: '/' + id + '.jpg', video: '/' + id + '.mp4', preview: null };
}

test('the comparison opening renders native localized links and only two selected covers without hydrating', () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'React');
  Object.defineProperty(globalThis, 'React', { value: React, configurable: true });
  try {
    for (const [locale, prefix] of [['fr', '/fr/modeles'], ['en', '/models'], ['es', '/es/modelos']] as const) {
      for (const complete of [true, false]) {
        const galleries = {
          left: [clip('a', left.marketingName), clip('b', left.marketingName)],
          right: complete ? [clip('c', right.marketingName)] : [],
        };
        const signed = 'https://media.maxvideoai.com/example.jpg?X-Amz-Signature=fixture';
        if (complete) galleries.right[0].poster = signed;
        const content = h(CompareModelGalleries, {
          locale, left, right, galleries, hero: complete ? h('h1', null, 'Kling 4.0 vs Seedance 2.5') : undefined,
          hasSamePrompt: locale === 'fr', comparisonMetrics: [], launchEditorialReviews: [],
        });
        const tree = h(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC', children: content });
        const html = renderToStaticMarkup(h(ImageConfigContext.Provider, { value: { ...imageConfigDefault, ...optimizer } }, tree));
        const doc = new JSDOM(html).window.document;
        const hrefs = [...doc.querySelectorAll('a')].map(a => a.getAttribute('href'));
        assert.deepEqual(hrefs.filter(href => href?.startsWith('/video/')), [...galleries.left, ...galleries.right].map(item => item.href));
        assert.equal(doc.querySelectorAll('.compare-duel-cover img').length, complete ? 2 : 0);
        assert.equal(doc.querySelectorAll('.compare-gallery-video[aria-current="true"]').length, complete ? 2 : 0);
        assert.equal(doc.querySelectorAll('video').length, 0);
        if (complete) {
          assert.equal(doc.querySelector('.compare-duel-cover--right img')?.getAttribute('src'), signed);
          assert.equal(doc.querySelector('a[href="/video/c"] img')?.getAttribute('src'), signed);
        }
        assert.equal(hrefs.includes('#same-prompt'), complete && locale === 'fr');
        for (const entry of [left, right]) assert.equal(hrefs.includes(prefix + '/' + entry.modelSlug), complete);
        assert.equal(doc.querySelectorAll('.compare-gallery-link').length, complete ? 4 : 2);
        doc.defaultView?.close();
      }
    }
  } finally {
    if (prior) Object.defineProperty(globalThis, 'React', prior);
    else Reflect.deleteProperty(globalThis, 'React');
  }
});
