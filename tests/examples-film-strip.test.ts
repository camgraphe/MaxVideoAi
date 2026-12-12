import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { buildExamplesNextStepLinks } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-copy';
import { getMcpInternalLink } from '../frontend/lib/mcp-internal-links';

(globalThis as typeof globalThis & { React: typeof React }).React = React;

test('illustrated resource links keep every localized destination and add only lazy public posters', async () => {
  const require = createRequire(import.meta.url);
  const previous = require.extensions['.css'];
  require.extensions['.css'] = () => {};
  try {
    const { ExamplesFilmStrip, ExamplesGalleryResources } = await import('../frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-film-strip');
    const frontend = createRequire(resolve('frontend/package.json'));
    const { ImageConfigContext } = frontend('next/dist/shared/lib/image-config-context.shared-runtime');
    const { imageConfigDefault } = frontend('next/dist/shared/lib/image-config');
    const value = { ...imageConfigDefault, ...frontend('./next.config.js').images };
    for (const locale of ['en', 'fr', 'es'] as const) {
      for (const familySlug of ['', 'magi', 'seedance', 'kling', 'ltx']) {
        const links = buildExamplesNextStepLinks({
          locale, appLocale: locale, familySlug, isKlingLanding: familySlug === 'kling',
          isLtxLanding: familySlug === 'ltx', isSeedanceLanding: familySlug === 'seedance', isVeoLanding: false,
          pricingPath: locale === 'en' ? '/pricing' : locale === 'fr' ? '/fr/tarifs' : '/es/precios',
        });
        const dom = new JSDOM(renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, { value },
          React.createElement(ExamplesGalleryResources, { locale, links }))));
        try {
          const doc = dom.window.document;
          const assistant = getMcpInternalLink(locale, 'examples');
          const expected = [...links.map(item => item.href), ...(assistant ? [assistant.href] : [])];
          assert.deepEqual([...doc.links].map(el => el.getAttribute('href')).sort(), expected.sort(), locale + '/' + familySlug);
          assert.equal(doc.querySelector('h1, video, [fetchpriority="high"], link[rel="preload"]'), null);
          const posters = [...doc.querySelectorAll<HTMLImageElement>('img[data-nimg="fill"]')];
          assert.equal(posters.length, links.filter(item => item.modelSlug).length);
          for (const image of posters) {
            assert.equal(image.getAttribute('loading'), 'lazy');
            assert.equal(image.getAttribute('fetchpriority'), 'low');
            assert.ok(image.getAttribute('sizes'));
            const publicPath = new URL(image.src, 'https://maxvideoai.com').searchParams.get('url');
            assert.ok(publicPath?.startsWith('/hero/') || publicPath?.startsWith('/assets/model-examples/minimax-h3/'));
            assert.ok(existsSync(join('frontend/public', publicPath!)));
          }
        } finally { dom.window.close(); }
      }
    }

    const models = [
      { slug: 'magi-2', label: 'MAGI-2', href: '/models/magi-2', poster: 'https://media.maxvideoai.com/still.webp' },
      { slug: 'private-test', label: 'Private', href: '/models/private-test', poster: 'https://media.maxvideoai.com/private.webp?signature=secret' },
      { slug: 'unknown-test', label: 'Unknown', href: '/models/unknown-test', poster: 'https://unknown.example/still.jpg' },
    ];
    const html = renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, { value },
      React.createElement(ExamplesFilmStrip, { models })));
    assert.match(html, /still\.webp/);
    assert.doesNotMatch(html, /secret|private\.webp|unknown\.example/);
  } finally {
    if (previous) require.extensions['.css'] = previous;
    else delete require.extensions['.css'];
  }
});
