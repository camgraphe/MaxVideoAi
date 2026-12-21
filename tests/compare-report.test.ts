import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { NextIntlClientProvider } from 'next-intl';
import React, { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComparePricingQuickSection } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_components/ComparePricingQuickSection';
import { CompareSamePromptSection } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_components/CompareSamePromptSection';
import { CATALOG_BY_SLUG } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-config';
import type { ComparePricingDisplay } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-types';

function render(children: React.ReactElement, locale = 'fr') {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'React');
  Object.defineProperty(globalThis, 'React', { value: React, configurable: true });
  try {
    const tree = h(NextIntlClientProvider, { children, locale, messages: {}, timeZone: 'UTC' });
    return new JSDOM(renderToStaticMarkup(tree)).window.document;
  } finally {
    if (prior) Object.defineProperty(globalThis, 'React', prior);
    else Reflect.deleteProperty(globalThis, 'React');
  }
}

const left = CATALOG_BY_SLUG.get('veo-3-1-fast')!;
const right = CATALOG_BY_SLUG.get('veo-3-1-lite')!;
const priceSnapshotAt = '2026-11-03T00:00:00Z';
const display: ComparePricingDisplay = {
  prices: [], headline: 'Fallback', subline: null,
  scenario: { mode: 't2v', modelId: left.modelSlug, durationSec: 4, audio: true, resolution: '720p', amountCents: 52 },
  priceRows: [
    { resolution: '4K', totalPrice: '$1.56', unitPrice: '$0.39/s' },
    { resolution: '720p', totalPrice: '$0.52', unitPrice: '$0.13/s' },
  ],
};

test('comparison quotes line up by resolution, preserving the exact settings, totals and missing cells', () => {
  const rightPricingDisplay = {
    ...display,
    scenario: { ...display.scenario!, modelId: right.modelSlug, durationSec: 6, audio: false, amountCents: 27 },
    priceRows: [{ resolution: '720p', totalPrice: '$0.27', unitPrice: '$0.045/s' }],
  };
  for (const activeLocale of ['en', 'fr', 'es'] as const) {
    const doc = render(h(ComparePricingQuickSection, {
      activeLocale, priceSnapshotAt, left, right, leftPricingDisplay: display, rightPricingDisplay,
    }), activeLocale);
    assert.deepEqual([...doc.querySelectorAll('tbody th')].map(n => n.textContent), ['720p', '4K']);
    assert.deepEqual([...doc.querySelectorAll('td strong')].map(n => n.textContent), ['$0.52', '$0.27', '$1.56']);
    assert.equal(doc.querySelector('tbody tr:last-child td:last-child strong'), null);
    assert.match(doc.querySelector('thead th:first-child')!.textContent!, /4 s/);
    assert.match(doc.querySelector('thead th:last-child')!.textContent!, /6 s/);
    assert.match(doc.querySelector('tbody tr:first-child td:last-child')!.textContent!, /\$0\.045\/s/);
    assert.equal(doc.querySelector('input[name="compare-price-unit"]:checked')?.getAttribute('value'), 'clip');
    assert.equal(doc.querySelectorAll('input[name="compare-price-unit"]').length, 2);
    assert.equal(doc.querySelector('time')?.dateTime, priceSnapshotAt);
    assert.ok(doc.querySelector('#pricing a[href]'));
    doc.defaultView?.close();
  }
});

test('missing quotes and prelaunch labels do not turn into numeric prices', () => {
  for (const both of [true, false]) {
    const doc = render(h(ComparePricingQuickSection, {
      activeLocale: 'fr', priceSnapshotAt, left, right,
      leftPricingDisplay: { headline: 'Indisponible', prices: [], subline: null, quoteUnavailable: true },
      rightPricingDisplay: both ? { headline: 'Pré-lancement', prices: [], subline: null } : display,
    }));
    assert.equal(doc.querySelector('tbody td')?.getAttribute('rowspan'), both ? '1' : '2');
    assert.match(doc.querySelector('tbody')!.textContent!, /Indisponible/);
    assert.equal(doc.querySelectorAll('tbody strong').length, both ? 0 : 2);
    if (both) {
      assert.match(doc.querySelector('tbody')!.textContent!, /Pré-lancement/);
      assert.equal(doc.querySelector('.compare-price-unit'), null);
    }
    doc.defaultView?.close();
  }
});

test('each server-rendered example retains its exact prompt, anchor, source links and manual originals', () => {
  const clip = (id: string) => ({
    id, model: id, videoUrl: '/' + id + '.mp4', durationSec: 6, hasAudio: true, createdAt: null, aspectRatio: '9:16',
  });
  const doc = render(h(CompareSamePromptSection, {
    locale: 'fr', cases: ['a','b'].map(id => ({
      prompt: 'Take ' + id + '\nFollow the action.', promptHash: id.repeat(64), clips: [clip(id + '1'), clip(id + '2')],
    })),
  }));
  for (const id of ['a','b']) {
    const anchor = 'same-prompt-' + id.repeat(12);
    const example = doc.getElementById(anchor)!;
    assert.equal(example.querySelector('blockquote')?.textContent, 'Take ' + id + '\nFollow the action.');
    assert.ok(example.querySelector('a[href="#' + anchor + '"]'));
    assert.equal(example.querySelectorAll('.compare-transport button').length, 2);
    assert.equal(example.querySelectorAll('video[controls][preload="none"]:not([autoplay]):not([poster])').length, 2);
    for (const number of [1, 2]) {
      assert.ok(example.querySelector('a[href="/video/' + id + number + '"]'));
      assert.ok(example.querySelector('video[src="/' + id + number + '.mp4"]'));
    }
  }
  doc.defaultView?.close();
  assert.equal(CompareSamePromptSection({ locale: 'fr', cases: [] }), null);
});
