import './helpers/server-view-styles';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { McpPageView } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_components/McpPageView';
import { getMcpPageCopy } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_lib/mcp-page-copy';
import { getMcpCompatibilityEvidence } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_lib/mcp-compatibility';
import { getMcpHostProof } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_lib/mcp-host-proof';
import { IntegrationPageView } from '../frontend/app/(localized)/[locale]/(marketing)/integrations/_components/IntegrationPageView';
import { getIntegrationCopy } from '../frontend/app/(localized)/[locale]/(marketing)/integrations/_lib/integration-copy';
import { getMcpClientActionConfig } from '../frontend/lib/mcp-integration-registry';
import films from '../frontend/components/marketing/mcp/showcase/film-sources.json';
import { getShowcaseProps } from '../frontend/components/marketing/mcp/showcase/copy';
import { liveGuide } from '../frontend/components/marketing/mcp/showcase/Showcase';
import { resolveLessonVideo } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/media';
import records from '../frontend/content/academy/media.json';
import releases from '../frontend/content/academy/published.json';
import { lessonPoster } from '../frontend/lib/academy/catalog';
import { whenNear } from '../frontend/components/marketing/mcp/showcase/when-near';
import { connectionDuration, posterFor, sourceFor, Tracks } from '../frontend/components/marketing/mcp/showcase/media';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const live = {
  renderPublicPage: true,
  connectionAvailable: true,
  indexable: true,
  showTrialClaim: false,
  showPaidGenerationClaim: true,
  showReferenceClaim: true,
};
const compatibility = getMcpCompatibilityEvidence();
const locales = ['en', 'fr', 'es'] as const;
const initialPages = process.env.MAXVIDEOAI_PUBLIC_PAGES;
test.before(() => {
  process.env.MAXVIDEOAI_PUBLIC_PAGES = 'v3';
});
test.after(() => {
  if (initialPages === undefined) delete process.env.MAXVIDEOAI_PUBLIC_PAGES;
  else process.env.MAXVIDEOAI_PUBLIC_PAGES = initialPages;
});

for (const locale of locales) {
  for (const hub of [true, false]) {
    test(
      'The ' + locale + (hub ? ' MCP' : ' ChatGPT') + ' guide renders its public entry points before hydration',
      () => {
        const view = hub
          ? React.createElement(McpPageView, {
              locale,
              compatibility,
              copy: getMcpPageCopy(locale),
              publication: live,
              hostProof: getMcpHostProof('claude', locale),
            })
          : React.createElement(IntegrationPageView, {
              locale,
              compatibility: compatibility.clients.chatgpt!,
              copy: getIntegrationCopy(locale, 'chatgpt'),
              publication: live,
            });
        const { window } = new JSDOM(renderToStaticMarkup(view));
        try {
          const { document } = window;
          const main = document.querySelector('.videoGuide');
          assert.ok(main);
          const tutorials = [...main.querySelectorAll('[data-academy-guides] a')].map(a => a.getAttribute('href'));
          const prefix = locale === 'en' ? '' : '/' + locale;
          const slugs = hub ? ['chatgpt', 'chatgpt-photo', 'claude', 'codex', 'mcp-quote'] : ['chatgpt', 'chatgpt-photo', 'mcp-quote'];
          assert.deepEqual(tutorials, slugs.map(slug => prefix + '/academy/' + slug));
          const install = getMcpClientActionConfig('chatgpt').deepLink;
          assert.ok(install);
          const { copy } = getShowcaseProps(locale, install);
          assert.equal(document.querySelectorAll('h1').length, 1);
          assert.equal(
            document.querySelector(
              'footer,.footlocal, [hreflang], [href*=".html"], [href*="localhost"], [href^="file:"]',
            ),
            null,
          );
          const ids = [...main.querySelectorAll('[id]')].map((e) => e.id);
          assert.equal(ids.length, new Set(ids).size);
          const targets = [...main.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!);
          for (const a of main.querySelectorAll('.localnav a[href^="#"]'))
            assert.ok(ids.includes(a.getAttribute('href')!.slice(1)), a.outerHTML);
          assert.ok(targets.includes('/billing?lang=' + locale));
          const resources = {
            en: ['/examples', '/ai-video-engines'],
            fr: ['/fr/galerie', '/fr/comparatif'],
            es: ['/es/galeria', '/es/comparativa'],
          };
          assert.deepEqual(
            [...main.querySelectorAll('.model-resources a')].map((a) => a.getAttribute('href')),
            resources[locale],
          );
          const localeLabels = [...main.querySelectorAll('a,button:not([data-cc])')].filter((a) =>
            /^(English|Español|Français)$/.test(a.textContent?.trim() || ''),
          );
          assert.equal(localeLabels.length, 0);

          assert.match(main.querySelector('#credits')!.textContent!, /10/);
          assert.equal(main.querySelectorAll('#the-hat-stays,#daylight-afterparty,#main-character').length, 0);
          if (hub) {
            assert.equal(main.querySelector('#backfilm')?.getAttribute('poster'), '/media/mcp/showcase/still-whale.jpg');
            assert.equal(main.querySelector('#jumpcut')?.getAttribute('poster'), '/media/mcp/showcase/demo-cut-jump.jpg');
            assert.equal(main.querySelectorAll('.deck video[poster]').length, 1);
            const deferred = main.querySelectorAll('.deck video[data-poster], #frame-comparison[data-poster]');
            assert.equal(deferred.length, 8);
            for (const video of deferred) {
              assert.equal(video.hasAttribute('poster'), false);
              assert.equal(video.getAttribute('preload'), 'none');
              assert.match(video.getAttribute('data-poster')!, /^\/media\/mcp\/showcase\//);
            }
            assert.equal(main.querySelector('#frame-comparison')?.getAttribute('data-mobile-poster'),
              '/media/mcp/showcase/fizz-pair-v.webp');
            assert.ok(targets.includes('#first-video'));
            assert.ok(main.querySelector('#integrations')!.textContent!.includes('https://api.maxvideoai.com/mcp'));
            for (const id of ['generate', 'edit', 'images', 'modify', 'audio', 'subtitles']) {
              assert.ok(main.querySelector('#choose-' + id));
              assert.ok(main.querySelector('#panel-' + id));
            }
            assert.ok(main.querySelector('#blender-codex #frame-comparison'));
            assert.ok(main.querySelector('#creative-examples [data-creation-film="follow-the-red"]'));
            assert.equal(main.querySelectorAll('#gala track').length, 3);
            assert.equal(main.querySelector('#gala track[default]')?.getAttribute('srclang'), locale);
          } else {
            assert.ok(targets.filter((href) => href === install).length >= 2);
            const connect = main.querySelector('.play-poster[data-film="36"]');
            assert.equal(connect?.querySelector('time')?.textContent, connectionDuration);
            assert.ok(connect?.getAttribute('aria-label')?.endsWith(' · ' + connectionDuration));
            assert.equal(main.querySelectorAll('#ans-connect [data-film="36"]').length, 2);
            const posters = main.querySelectorAll('[data-film="36"] img, #question-5 img');
            assert.equal(posters.length, 3);
            for (const poster of posters) {
              assert.ok(decodeURIComponent(poster.getAttribute('src')!).includes(lessonPoster('36')));
            }
            assert.equal(main.querySelectorAll('.list-prompt').length, 3);
            assert.deepEqual(
              [...main.querySelectorAll('[data-choose]')].map((b) => b.getAttribute('data-path')),
              ['music-video', 'product-video', 'animate-photo', 'subtitles', 'edit-video', 'youtube-video'],
            );
            assert.equal(main.querySelectorAll('.film-grid article').length, 8);
            for (const film of copy.ads) {
              const item = main.querySelector('.film-grid [data-film="' + film.id + '"]')?.closest('article');
              assert.ok(item?.textContent?.includes(film.price));
              assert.ok(sourceFor(film.id));
            }
            assert.ok(targets.includes(copy.fizz.article));
            assert.ok(main.querySelector('#fizz'));
            assert.equal(main.querySelectorAll('.still-answer').length, 6);
          }
        } finally {
          window.close();
        }
      },
    );
  }
}
test('An unavailable service falls back to the existing publication-aware pages', () => {
  for (const key of ['connectionAvailable', 'showPaidGenerationClaim', 'showReferenceClaim']) {
    assert.equal(liveGuide('en', { ...live, [key]: false }), null);
  }
  process.env.MAXVIDEOAI_PUBLIC_PAGES = 'legacy';
  try {
    assert.equal(liveGuide('en', live), null);
  } finally {
    process.env.MAXVIDEOAI_PUBLIC_PAGES = 'v3';
  }
});

test('Connect MaxVideoAI uses the published guide 36 film, duration, poster and subtitles together', () => {
  const guide = resolveLessonVideo('36', records['36'], releases['36'], 'published', false, () => false);
  assert.ok(guide);
  assert.equal(sourceFor('36'), guide.directory + '/film.mp4');
  assert.equal(posterFor('36'), lessonPoster('36'));
  assert.equal(connectionDuration, Math.floor(guide.duration / 60) + ':' + String(guide.duration % 60).padStart(2, '0'));
  assert.equal(sourceFor('37'), films['37']);
  for (const locale of locales) {
    const markup = renderToStaticMarkup(React.createElement(Tracks, { id: '36', locale }));
    const tracks = JSDOM.fragment('<video>' + markup + '</video>').querySelectorAll('track');
    assert.equal(tracks.length, locales.length);
    for (const [i, track] of tracks.entries()) {
      assert.equal(track.getAttribute('srclang'), locales[i]);
      assert.equal(track.getAttribute('src'), guide.directory + '/' + locales[i] + '.vtt');
      assert.equal(track.hasAttribute('default'), locale !== 'en' && locale === locales[i]);
    }
  }
});

test('The other showcase films retain their allowlisted media and same-origin subtitles', () => {
  for (const url of Object.values(films))
    assert.match(url, /^https:\/\/media\.maxvideoai\.com\/marketing\/assistant-films\/[a-f0-9]{64}\.mp4$/);
  assert.throws(() => sourceFor('__proto__'));
  const directory = resolve('frontend/public/media/mcp/showcase/captions');
  const scripts = readdirSync(directory).filter((f) => f.endsWith('-en.vtt'));
  assert.ok(scripts.length >= 13);
  for (const name of scripts) {
    const id = name.slice(0, -7);
    assert.ok(sourceFor(id));
    for (const lang of locales) {
      const text = readFileSync(resolve(directory, id + '-' + lang + '.vtt'), 'utf8');
      assert.match(text, /^WEBVTT/);
      assert.match(text, /-->/);
    }
  }
});

test('offscreen previews run once on approach or input and ignore queued callbacks after teardown', () => {
  const { window } = new JSDOM('<div><button></button></div>');
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  let notify: (visible: boolean) => void;
  let disconnects = 0;
  class Observer {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      notify = (isIntersecting) => callback([{ isIntersecting }]);
    }
    observe() {}
    disconnect() { disconnects++; }
  }
  try {
    Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, value: Observer });
    const deck = window.document.querySelector('div')!;
    for (const event of ['focusin', 'pointerdown', 'intersection', 'abort']) {
      const session = new window.AbortController();
      let calls = 0;
      whenNear(deck, session.signal, () => { calls++; });
      notify!(false);
      assert.equal(calls, 0);
      if (event === 'abort') session.abort();
      else if (event === 'intersection') notify!(true);
      else deck.firstElementChild!.dispatchEvent(new window.Event(event, { bubbles: true }));
      assert.equal(calls, event === 'abort' ? 0 : 1);
      notify!(true);
      session.abort();
      assert.equal(calls, event === 'abort' ? 0 : 1);
    }
    assert.equal(disconnects, 4);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'IntersectionObserver', previous);
    else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    window.close();
  }
});
