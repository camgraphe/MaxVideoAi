import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import type { ExampleWatchDetail } from '../frontend/lib/example-watch-detail';

test('reader shows current original-model prices without historical charges and recovers a blocked prompt copy', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/video/example', pretendToBeVisual: true });
  let blocked = false;
  const copied: string[] = [];
  Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async (text: string) => {
    if (blocked) throw new Error('Clipboard denied');
    copied.push(text);
  } } });
  Object.defineProperty(dom.window.document, 'execCommand', { value: () => false });
  dom.window.HTMLMediaElement.prototype.pause = () => {};
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, React, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const settings = { durationSec: 8, resolution: '1080p', aspectRatio: '16:9', audio: true };
  const detail = {
    id: 'example', title: 'Mountain observatory video example', prompt: 'Full unabridged prompt for the mountain observatory.',
    videoUrl: 'https://media.maxvideoai.com/example.mp4', posterUrl: null, engineLabel: 'Kling',
    watchHref: '/video/example', modelHref: '/models/kling-3-turbo-pro', recreateHref: '/app?from=example',
    aspectRatio: '16:9', durationSec: 8, hasAudio: true, historicalCost: { amountCents: 139, currency: 'USD' },
    scenario: settings, quotes: [
      { engineId: 'kling-3-turbo-pro', label: 'Kling', amountCents: 146, currency: 'USD', href: '/app?recreate=first', original: true, settings, changed: [] },
      { engineId: 'ltx-2-5-fast', label: 'LTX', amountCents: 136, currency: 'USD', href: '/app?recreate=second', original: false, settings: { ...settings, resolution: '720p' }, changed: ['resolution'] },
      { engineId: 'gemini-omni-flash-1-1', label: 'Gemini', amountCents: 159, currency: 'USD', href: '/app?recreate=third', original: false, settings, changed: [] },
    ], references: [], context: { intro: 'Video description', visualContext: null, negativePrompt: null, createdAt: '', details: [], controls: [], highlights: [], notes: [], engineDescription: '', engineBadges: [], compareLinks: [], keyframes: null },
  } as ExampleWatchDetail;
  const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    const { ExampleReaderContent } = await import('../frontend/components/examples/ExampleReaderContent');
    const { readerCopy } = await import('../frontend/components/examples/example-reader-copy');
    await act(async () => root.render(React.createElement(ExampleReaderContent, { detail, copy: readerCopy('en'), locale: 'en', headingLevel: 'h1' })));
    const doc = dom.window.document;
    assert.equal(doc.querySelector('h1')?.textContent, detail.title, 'the complete watch H1 survives presentation changes');
    assert.ok(![...doc.links].some(link => link.textContent === readerCopy('en').watch));
    assert.ok(doc.body.textContent?.includes('Current model estimate'));
    assert.ok(!doc.body.textContent?.includes('$1.39'), 'historical paid price cannot be shown on the public reader');
    assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes('$1.46'));
    assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes('Text to video · No references'));
    assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes('8 s · 1080p · 16:9'));
    const quotes = [...doc.querySelectorAll('article')];
    assert.equal(quotes.length, 3);
    assert.deepEqual(quotes.map(quote => quote.querySelector('a')?.getAttribute('href')), detail.quotes.map(quote => quote.href));
    assert.ok(quotes[0].textContent?.includes('$1.46') && !quotes[0].textContent?.includes('$1.39'));
    assert.ok(quotes[1].textContent?.includes('720p') && quotes[1].textContent?.includes('Adapted video settings'));
    assert.ok(quotes[0].textContent?.includes('Matches original video settings'));
    const comparison = doc.querySelector('.video-reader-comparison')!;
    assert.ok(comparison.textContent?.includes('one new video with the settings shown'));
    assert.ok(comparison.textContent?.includes('open this prompt in the app'));
    assert.ok(comparison.textContent?.includes('reference images and videos are not included'));
    assert.ok(comparison.querySelector('.video-reader-comparisonNote'), 'adaptations are explained when a proposal differs');
    assert.ok(quotes.every(quote => quote.querySelector('a')?.textContent?.includes('Use this model')));
    const copy = [...doc.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Copy prompt'));
    assert.ok(copy, 'prompt copy is an explicit control');
    await act(async () => copy.click());
    assert.deepEqual(copied, [detail.prompt]);
    blocked = true;
    copy.focus();
    await act(async () => copy.click());
    const fallback = doc.querySelector<HTMLTextAreaElement>('textarea[readonly]');
    assert.equal(fallback?.value, detail.prompt, 'the full prompt remains copyable if browser clipboard APIs fail');
    assert.equal(doc.activeElement, copy, 'clipboard fallback returns keyboard focus to the copy action');
    for (const locale of ['fr', 'es'] as const) {
      await act(async () => root.render(React.createElement(ExampleReaderContent, { detail, copy: readerCopy(locale), locale, headingLevel: 'h1' })));
      const oldPrice = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(1.39);
      assert.ok(!doc.body.textContent?.includes(oldPrice), `${locale}: hide the stored charge`);
      assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes(readerCopy(locale).currentPrice));
      assert.equal(doc.querySelector('.video-reader-modelLink')?.getAttribute('href'), locale === 'fr' ? '/fr/modeles/kling-3-turbo-pro' : '/es/modelos/kling-3-turbo-pro');
      assert.equal(doc.querySelector('a[href^="/app/studio?"]')?.getAttribute('href'), `/app/studio?example=example&lang=${locale}`);
      assert.equal(doc.querySelector('#example-reader-prompt')?.textContent, detail.prompt);
    }
    await act(async () => root.render(React.createElement(ExampleReaderContent, { detail: { ...detail, quotes: [] }, copy: readerCopy('en'), locale: 'en', headingLevel: 'h1' })));
    assert.equal(doc.querySelector('.video-reader-recorded'), null, 'an unavailable current quote must never fall back to the stored charge');
    assert.ok(!doc.body.textContent?.includes('$1.39'));
    const matching = { ...detail, quotes: detail.quotes.map(quote => ({ ...quote, settings, changed: [] })) };
    await act(async () => root.render(React.createElement(ExampleReaderContent, { detail: matching, copy: readerCopy('en'), locale: 'en', headingLevel: 'h1' })));
    assert.equal(doc.querySelector('.video-reader-comparisonNote'), null, 'identical proposals do not display an irrelevant adaptations explanation');
    assert.ok(doc.body.textContent?.includes(readerCopy('en').identical));
    for (const locale of ['en', 'fr', 'es'] as const) {
      const copy = readerCopy(locale);
      const proposal = { ...matching, textOnlyProposal: true } satisfies ExampleWatchDetail;
      await act(async () => root.render(React.createElement(ExampleReaderContent, { detail: proposal, copy, locale, headingLevel: 'h1' })));
      assert.equal(doc.querySelector('.video-reader-comparisonNote')?.textContent, copy.proposedNote);
      assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes(copy.proposed));
      assert.ok([...doc.querySelectorAll('article')].every(quote => quote.textContent?.includes(copy.proposed)));
      assert.ok(!doc.body.textContent?.includes(copy.identical), 'a text-only proposal omits the original inputs');
      assert.ok(doc.querySelector('a[href="/app?recreate=first"]'));
    }
    const adapted = { ...matching, quotes: matching.quotes.map(quote => quote.original ? { ...quote, settings: { ...settings, durationSec: 10, resolution: '720p' }, changed: ['durationSec', 'resolution'] as const } : quote) } as ExampleWatchDetail;
    await act(async () => root.render(React.createElement(ExampleReaderContent, { detail: adapted, copy: readerCopy('en'), locale: 'en', headingLevel: 'h1' })));
    assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes('10 s · 720p · 16:9'), 'headline identifies the priced proposal rather than the original render settings');
    assert.ok(doc.querySelector('.video-reader-recorded')?.textContent?.includes('Adapted video settings'));
    await act(async () => root.render(React.createElement(ExampleReaderContent, { detail: { ...matching, scenario: null }, copy: readerCopy('en'), locale: 'en', headingLevel: 'h1' })));
    assert.equal(doc.querySelector('.video-reader-comparisonNote')?.textContent, readerCopy('en').proposedNote);
    assert.ok([...doc.querySelectorAll('article')].every(quote => quote.textContent?.includes('Suggested video settings')), 'unknown originals must not claim matching settings');

    const privateDetail = { ...detail, context: { ...detail.context, promptBreakdown: "Hidden note" }, privatePreview: true, watchHref: '/video/hwr_' + '1'.repeat(32) } satisfies ExampleWatchDetail;
    const privateCopy = readerCopy('fr');
    await act(async () => root.render(React.createElement(ExampleReaderContent, { detail: privateDetail, copy: privateCopy, locale: 'fr' })));
    assert.doesNotMatch(doc.body.textContent ?? '', /Hidden note/);
    const watchLink = [...doc.links].find(link => link.textContent === privateCopy.watch);
    assert.equal(watchLink?.getAttribute('href'), privateDetail.watchHref);
    assert.equal(doc.querySelector('#example-reader-prompt')?.textContent, privateDetail.prompt);
    assert.ok(doc.querySelector('.video-reader-renderDetails')?.textContent?.includes(settings.resolution));
    assert.equal(doc.querySelector('#example-reader-comparison-title')?.textContent, privateCopy.compare);
    assert.equal(doc.querySelectorAll('.video-reader-comparison article').length, privateDetail.quotes.length);
    assert.equal(doc.querySelector('.video-reader-creationActions a')?.getAttribute('href'), privateDetail.recreateHref);
    assert.equal(doc.querySelector('[data-analytics-event="cta_click"]'), null);
    assert.equal(doc.querySelector('a[href^="/app/studio?"]'), null);

    const sources = (['image', 'video', 'audio'] as const).map((kind, index) => ({
      kind,
      key: kind, label: kind, alt: kind, url: `/api/preview-media/${index}`,
    }));
    await act(async () => root.render(React.createElement(ExampleReaderContent, {
      detail: { ...privateDetail, scenario: null, requestedResolution: '480p', references: sources }, copy: privateCopy, locale: 'fr',
    })));
    assert.ok(doc.querySelector('.video-reader-renderDetails')?.textContent?.includes('480p'));
    const inputMedia = doc.querySelector('.video-reader-references');
    assert.equal(inputMedia?.querySelector('h3')?.textContent, privateCopy.mediaSources);
    assert.deepEqual([...inputMedia!.querySelectorAll('a')].map(link => link.getAttribute('href')), sources.map(source => source.url));
    assert.equal(inputMedia?.querySelectorAll('img').length, 1, 'display a poster only for an image input');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
