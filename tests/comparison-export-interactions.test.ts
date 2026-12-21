import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { buildComparisonExport, publicComparisonUrl } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-export';
import { CompareScoreActions } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_components/CompareScoreActions.client';
import { CompareInteractionTracking } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_components/CompareInteractionTracking.client';

const input: Parameters<typeof buildComparisonExport>[0] = {
  locale: 'en', path: 'http://localhost:8770/fr/comparatif/model-a-vs-model-b?order=model-b&utm_source=private#pricing',
  leftName: 'Model A', rightName: 'Model B', metrics: [], leftUpdated: '2026-09-01', rightUpdated: null,
  specRows: [{ label: 'References', left: 'Supported (up to 10 reference images)', right: 'Not supported', sublines: ['Only in reference mode'] }],
  leftPricing: { headline: '$0.135/s', subline: null, prices: [13.5], scenario: { modelId: 'gemini-omni-flash', mode: 't2v', durationSec: 8, resolution: '720p', aspectRatio: '16:9', audio: true, amountCents: 108 }, priceRows: [{ resolution: '720p', unitPrice: '$0.135/s', totalPrice: '$1.08' }] },
  rightPricing: { headline: '$999', subline: null, prices: [], quoteUnavailable: true },
  priceSnapshotAt: '2026-10-18T12:00:00.000Z', sources: [{ name: 'Model A', urls: ['https://fal.ai/models/example'] }],
  labels: { pending: 'Data pending', supported: 'Supported', notSupported: 'Not supported', na: 'N/A' },
};

test('copy is self-contained and never leaks the preview origin or visit parameters', () => {
  const output = buildComparisonExport(input);
  assert.equal(publicComparisonUrl(input.path), 'https://maxvideoai.com/fr/comparatif/model-a-vs-model-b#scores');
  assert.doesNotMatch(output, /localhost|utm_source|order=|\$999/);
  for (const fact of ['up to 10 reference images', 'Only in reference mode', 'Not supported', '720p', '8 s', '16:9', 'audio on', '$1.08', '$0.135/s', 'USD', '2026-09-01', '2026-10-18T12:00:00.000Z', 'https://fal.ai/models/example']) assert.ok(output.includes(fact), fact);
  assert.match(output, /Check the price in the app before generating/);
  assert.match(output, /Score records last updated: Model A: 2026-09-01\./);
  assert.doesNotMatch(output, /date unavailable|Data pending|N\/A/);
  assert.doesNotMatch(output, /Same prompt, two renders/);
});

test('copy labels a scoped launch grade separately from the benchmark notes', () => {
  const output = buildComparisonExport({ ...input, locale: 'fr', leftName: 'HappyWan', rightName: 'Seedance 2.5',
    rightUpdated: '2026-08-08', editorialReviews: [{ modelName: 'HappyWan', score: 9.3, date: '2026-12-07' }] });
  assert.match(output, /Note éditoriale de lancement\nHappyWan · 9,3\/10 · 7 déc\. 2026/);
  assert.match(output, /Critères et sources des notes/);
  assert.match(output, /Seedance 2\.5: 2026-08-08/);
});

test('copy binds the first same-prompt example to a public anchor and the two original sources', () => {
  const output = buildComparisonExport({
    ...input,
    locale: 'fr',
    samePromptCase: {
      promptHash: '42'.repeat(32),
      prompt: 'A presenter opens the box.\nUse a slow push in.',
      clips: [
        { id: 'first', model: 'Model A', videoUrl: 'https://media.maxvideoai.com/first.mp4', durationSec: 8,
          width: 1280, height: 720, hasAudio: true, createdAt: '2026-10-20T12:00:00Z' },
        { id: 'second', model: 'Model B', videoUrl: 'https://media.maxvideoai.com/second.mp4', durationSec: 6,
          requestedResolution: '480p', hasAudio: null, createdAt: null },
      ],
    },
  });
  for (const fact of [
    'Même prompt, deux rendus', '2026-10-20', '1280 × 720 px', '480p demandé',
    '> A presenter opens the box.\n> Use a slow push in.',
    'https://maxvideoai.com/fr/comparatif/model-a-vs-model-b#same-prompt-424242424242',
    'https://maxvideoai.com/video/first', 'https://maxvideoai.com/video/second',
  ]) assert.ok(output.includes(fact), fact);
  assert.doesNotMatch(output, /localhost|\.mp4|Sans audio/);
});

test('actual clipboard writes, success/failure events and consent/admin exclusions', async () => {
  const dom = new JSDOM('<main id="comparison-detail" data-model-left="gemini-omni-flash" data-model-right="veo-3-1"><div id="root"></div></main>', { url: 'http://localhost:8770/?secret=visitor' });
  let clipboard = '';
  let reject = false;
  const browserNavigator = { clipboard: { writeText: async (value: string) => { if (reject) throw new Error('denied'); clipboard = value; } } };
  const globals = { React, window: dom.window, document: dom.window.document, navigator: browserNavigator, CustomEvent: dom.window.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const root = createRoot(dom.window.document.getElementById('root')!);
  const events: Array<{ event: string; payload: Record<string, unknown> }> = [];
  dom.window.addEventListener('mvai:analytics', event => events.push((event as CustomEvent).detail));
  const click = async (index: number) => act(async () => { (dom.window.document.querySelectorAll('button')[index] as HTMLButtonElement).click(); });
  const markdown = buildComparisonExport(input);
  try {
    await act(async () => root.render(React.createElement(CompareScoreActions, { locale: 'en', markdown, canonicalUrl: publicComparisonUrl(input.path) })));
    await click(0);
    assert.equal(clipboard, markdown);
    assert.equal(events.length, 0, 'no analytics without consent, but copy still works');
    dom.window.localStorage.setItem('mv-consent-analytics', 'granted');
    await click(1);
    assert.equal(clipboard, publicComparisonUrl(input.path));
    assert.equal(events.length, 1);
    assert.equal(events[0].payload.action, 'copy_link');
    assert.equal(events[0].payload.model_left, 'gemini-omni-flash');
    assert.equal(events[0].payload.model_right, 'veo-3-1');
    reject = true;
    await click(0);
    assert.match(dom.window.document.querySelector('[role=status]')!.textContent!, /Could not copy/);
    assert.equal(events.length, 1, 'clipboard rejection is not a copy success');
    reject = false;
    dom.window.sessionStorage.setItem('mvai.analytics-excluded-admin.v1', '1');
    await click(0);
    assert.equal(clipboard, markdown);
    assert.equal(events.length, 1, 'admin activity is excluded');
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
  }
});

test('only opening a scoped disclosure is measured and listener is cleaned up', async () => {
  const dom = new JSDOM('<main id="comparison-detail"><details data-comparison-section="specifications"><summary>Specs</summary></details><div id="root"></div></main>');
  // Storage and location need an explicit origin.
  dom.reconfigure({ url: 'https://maxvideoai.com/ai-video-engines/a-vs-b' });
  const globals = { React, window: dom.window, document: dom.window.document, HTMLDetailsElement: dom.window.HTMLDetailsElement, CustomEvent: dom.window.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const root = createRoot(dom.window.document.getElementById('root')!);
  let count = 0;
  dom.window.localStorage.setItem('mv-consent-analytics', 'granted');
  dom.window.addEventListener('mvai:analytics', () => count++);
  const detail = dom.window.document.querySelector('details')!;
  try {
    await act(async () => root.render(React.createElement(CompareInteractionTracking, { locale: 'en' })));
    detail.open = true;
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(count, 1);
    detail.open = false;
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(count, 1);
    await act(async () => root.unmount());
    detail.open = true;
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(count, 1);
  } finally {
    dom.window.close();
    for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
  }
});

test('every selectable comparison model survives the privacy allowlist; unknown values do not', async () => {
  const { default: catalog } = await import('../frontend/config/engine-catalog.json');
  const { projectAllowedAnalyticsPayload } = await import('../frontend/lib/analytics/journey');
  for (const entry of catalog.filter(item => item.surfaces.compare.includeInHub)) {
    const payload = projectAllowedAnalyticsPayload('comparison_interaction', { action: 'model_change', engine: entry.modelSlug, model_left: entry.modelSlug, model_right: entry.modelSlug });
    assert.equal(payload?.model_left, entry.modelSlug);
    assert.equal(payload?.model_right, entry.modelSlug);
    assert.equal(payload?.engine, entry.modelSlug);
  }
  assert.deepEqual(projectAllowedAnalyticsPayload('comparison_interaction', { engine: 'private-user-prompt', model_left: 'private-user-prompt', email: 'private@example.test' }), {});
});
