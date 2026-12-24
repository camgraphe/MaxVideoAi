import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { notifyCustomerPricingRefresh } from '../frontend/lib/customer-tariff-revision';
import { useStoryboardPricing } from '../frontend/src/components/tools/storyboard/_hooks/useStoryboardPricing';

test('storyboard generation and edit retain their displayed revision and refresh without submitting', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://local.test/app/tools/storyboard' });
  const globals = {
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    localStorage: dom.window.localStorage, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true,
  };
  const saved = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const previousFetch = globalThis.fetch;
  let revision = 7;
  let estimates = 0;
  const bodies: Array<Record<string, unknown>> = [];
  let releaseUltra!: () => void;
  const delayedUltra = new Promise<void>(resolve => { releaseUltra = resolve; });
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), '/api/images/estimate', 'refresh may only request an estimate, never generation');
    estimates += 1;
    const body = JSON.parse(String(init?.body));
    bodies.push(body);
    if (body.quality === 'high' && revision === 7) await delayedUltra;
    return Response.json({ ok: true, pricing: {
      totalCents: revision === 7 ? 123 : 145, currency: 'USD',
      meta: { pricingMode: 'manual_tariff', customerTariffRevision: revision },
    } });
  };
  let latest: ReturnType<typeof useStoryboardPricing> | undefined;
  let editing = false;
  const selectedImage = { url: 'https://media.example/frame.png', width: 1920, height: 1080 };
  function Fixture() {
    latest = useStoryboardPricing({ locale: 'en', storyboardOrientation: 'landscape', storyboardTier: 'hd',
      referenceImageCount: 3, layout: 'visual', selectedImage: editing ? selectedImage : null });
    return null;
  }
  const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    await act(async () => root.render(React.createElement(Fixture)));
    assert.equal(estimates, 5, 'three single-board tiers and one/two-shot prices');
    assert.equal(latest?.tierPriceLabels.ultra, '...');
    assert.equal(latest?.priceUnavailable, false);
    assert.equal(latest?.activePrice, '$1.23');
    assert.equal(latest?.editRate(1).priceLabel, '$1.23');
    assert.equal(latest?.editRate(2).priceLabel, '$1.23');
    await act(async () => releaseUltra());
    assert.equal(latest?.tierPriceLabels.ultra, '$1.23');
    assert.equal(latest?.editPricingSnapshot, null);
    assert.equal(latest?.generationPricingSnapshot?.meta?.customerTariffRevision, 7);
    editing = true;
    await act(async () => root.render(React.createElement(Fixture)));
    assert.equal(estimates, 6, 'an existing legacy board only needs its edit price');
    assert.ok(bodies.every(body => body.engineId === 'gpt-image-2-6-sunburst'));
    for (const body of bodies.filter(body => body.source === 'storyboard')) {
      assert.equal(body.referenceImageCount, 3);
      assert.deepEqual(body.metadata, { storyboard: { role: 'board' } });
    }
    assert.equal(latest?.generationPricingSnapshot?.meta?.customerTariffRevision, 7);
    assert.equal(latest?.editPricingSnapshot?.meta?.customerTariffRevision, 7);
    assert.equal(latest?.activePrice, '$1.23');
    assert.equal(latest?.editPriceLabel, '$1.23');

    revision = 8;
    await act(async () => notifyCustomerPricingRefresh('PRICING_REFRESH_REQUIRED'));
    assert.equal(estimates, 7, 'refresh only the visible saved board');
    assert.equal(latest?.editPricingSnapshot?.meta?.customerTariffRevision, 8);
    editing = false;
    await act(async () => root.render(React.createElement(Fixture)));
    assert.equal(estimates, 12);
    assert.equal(latest?.generationPricingSnapshot?.meta?.customerTariffRevision, 8);
    assert.equal(latest?.editPricingSnapshot, null);
    assert.equal(latest?.activePrice, '$1.45');
    assert.equal(latest?.editPriceLabel, '$1.45');
  } finally {
    globalThis.fetch = previousFetch;
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
