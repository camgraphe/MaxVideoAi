import assert from 'node:assert/strict';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import test from 'node:test';

import { PricingDecisionPanel } from '../frontend/app/(core)/admin/pricing/_components/PricingDecisionPanel.client';
import { buildProviderCostComparisonRows } from '../frontend/server/pricing-admin/provider-cost-comparison';

// The test transpiler uses the classic JSX transform for shared admin surfaces.
(globalThis as typeof globalThis & { React: typeof React }).React = React;

test('admin comparison labels unknown supplier facts and canonical customer totals separately', async () => {
  const module = await import('../frontend/app/(core)/admin/pricing/_components/ProviderPriceComparisonTable')
    .catch(() => null);
  assert.ok(module?.ProviderPriceComparisonTable, 'comparison table must be available');
  const rows = buildProviderCostComparisonRows([{
    scenarioId: 'seedance-2-5:1080p', brandId: 'bytedance', engineId: 'seedance-2-5',
    executionProvider: 'byteplus_modelark', mediaType: 'video', mode: 't2v',
    resolution: '1080p', durationSec: 5, step: 'normal', billingInputType: 'no_video_input',
    videoTokens: 100_000, tokenEvidence: 'scenario_estimate',
    customerQuote: { totalCents: 200, currency: 'USD', source: 'database',
      ruleId: 'db-current', pricingMode: 'legacy_margin_rule' },
  }], '2026-09-29T12:00:00Z');
  const html = renderToStaticMarkup(createElement(module.ProviderPriceComparisonTable, {
    rows, disabled: false, onInspect: () => {},
  })) + renderToStaticMarkup(createElement(PricingDecisionPanel,{row:rows[0],disabled:false,onInspect:()=>{},enabled:false}));

  assert.match(html, /ByteDance/i);
  assert.match(html, /BytePlus/i);
  assert.match(html, /Tarif public fournisseur/i);
  assert.match(html, /Estimation au tarif public/i);
  assert.match(html, /Contrat non confirmé/i);
  assert.match(html, /Aucune facture observée/i);
  assert.match(html, /Total client/i);
  assert.match(html, /\$2\.00/);
  assert.match(html, /db-current/);
  assert.match(html, /Voir la règle/i);
  assert.doesNotMatch(html, /Supplier subtotal|Sous-total fournisseur/);
});

test('missing supplier usage shows an explanation rather than a zero or green margin', async () => {
  const module = await import('../frontend/app/(core)/admin/pricing/_components/ProviderPriceComparisonTable')
    .catch(() => null);
  assert.ok(module?.ProviderPriceComparisonTable);
  const rows = buildProviderCostComparisonRows([{
    scenarioId: 'seedream:2K', brandId: 'bytedance', engineId: 'seedream',
    executionProvider: 'byteplus_modelark', mediaType: 'image', mode: 't2i',
    resolution: '2K', step: 'normal', customerQuote: null,
  }], '2026-09-29T12:00:00Z');
  const html = renderToStaticMarkup(createElement(module.ProviderPriceComparisonTable, {
    rows, disabled: false, onInspect: () => {},
  })) + renderToStaticMarkup(createElement(PricingDecisionPanel,{row:rows[0],disabled:false,onInspect:()=>{},enabled:false}));
  assert.match(html, /Données manquantes/i);
  assert.match(html, /Dimensions de sortie ou nombre d’images en entrée manquants/i);
  assert.match(html, /Devis client indisponible/i);
  assert.doesNotMatch(html, /\$0\.00/);
});

test('verified contract and invoice dates appear beside their distinct amounts', async () => {
  const module = await import('../frontend/app/(core)/admin/pricing/_components/ProviderPriceComparisonTable');
  const rows = buildProviderCostComparisonRows([{
    scenarioId: 'seedance-2-5:verified', brandId: 'bytedance', engineId: 'seedance-2-5',
    executionProvider: 'byteplus_modelark', mediaType: 'video', mode: 't2v',
    resolution: '1080p', durationSec: 5, step: 'normal', billingInputType: 'no_video_input',
    videoTokens: 100_000, tokenEvidence: 'provider_reported',
    confirmedEffectiveCost: { amountUsd: 0.49, source: 'contract:verified', confirmedAt: '2026-09-30T12:00:00Z' },
    observedInvoiceCost: { amountUsd: 0.51, source: 'invoice:settled', confirmedAt: '2026-10-01T12:00:00Z' },
    customerQuote: { totalCents: 200, currency: 'USD', source: 'database',
      ruleId: 'db-current', pricingMode: 'legacy_margin_rule' },
  }], '2026-10-02T12:00:00Z');
  const html = renderToStaticMarkup(createElement(module.ProviderPriceComparisonTable, {
    rows, disabled: false, onInspect: () => {},
  })) + renderToStaticMarkup(createElement(PricingDecisionPanel,{row:rows[0],disabled:false,onInspect:()=>{},enabled:false}));
  assert.match(html, /Confirmé le 2026-09-30/);
  assert.match(html, /Observée le 2026-10-01/);
  assert.match(html, /\$0\.49/);
  assert.match(html, /\$0\.51/);
});

test('family navigation accepts future supplier families from inventory data', async () => {
  const module = await import('../frontend/app/(core)/admin/pricing/_components/ProviderPriceComparisonTable');
  const rows = buildProviderCostComparisonRows([{
    scenarioId: 'runway-gen-4:720p', brandId: 'runway', engineId: 'runway-gen-4',
    executionProvider: 'fal', mediaType: 'video', mode: 't2v', resolution: '720p',
    durationSec: 5, step: 'normal', customerQuote: null,
  }], '2026-09-29T12:00:00Z');
  const html = renderToStaticMarkup(createElement(module.ProviderPriceComparisonTable, {
    rows, disabled: false, onInspect: () => {},
  })) + renderToStaticMarkup(createElement(PricingDecisionPanel,{row:rows[0],disabled:false,onInspect:()=>{},enabled:false}));
  assert.match(html, /Toutes les familles/);
  assert.match(html, /value="runway">Runway/);
  assert.match(html, /Runway Gen 4/);
  assert.doesNotMatch(html, /\$0\.00/);
});

test('comparison summary puts exact per-second prices and indicative margin beside the scenario', async () => {
  const { ProviderPriceComparisonTable } = await import('../frontend/app/(core)/admin/pricing/_components/ProviderPriceComparisonTable');
  const rows = buildProviderCostComparisonRows([{
    scenarioId: 'engineId=seedance-2-0-mini|mode=t2v|resolution=720p|durationSec=5|aspectRatio=16%3A9|audio=false',
    brandId: 'bytedance', engineId: 'seedance-2-0-mini', executionProvider: 'byteplus_modelark',
    mediaType: 'video', mode: 't2v', resolution: '720p', durationSec: 5, aspectRatio: '16:9',
    audio: false, step: 'normal', billingInputType: 'no_video_input', videoTokens: 108_000,
    tokenEvidence: 'scenario_estimate', customerQuote: { totalCents: 95, currency: 'USD',
      source: 'database', ruleId: 'current', pricingMode: 'legacy_margin_rule' },
  }], '2026-09-30T12:00:00Z');
  const dom = new JSDOM(renderToStaticMarkup(createElement(ProviderPriceComparisonTable, {
    rows, disabled: false, onInspect: () => {},
  })));
  const summary = dom.window.document.querySelector('section table')!;
  assert.match(summary.textContent!, /Coût \/s/);
  assert.match(summary.textContent!, /\$0\.0756/);
  assert.match(summary.textContent!, /Client \/s/);
  assert.match(summary.textContent!, /\$0\.19/);
  assert.match(summary.textContent!, /60\.2%/);
  assert.match(summary.textContent!, /Écart \/s[\s\S]*\$0\.1144/);
  assert.match(summary.textContent!, /Total client[\s\S]*\$0\.95/);
  assert.doesNotMatch(dom.window.document.body.textContent!, /Prévisualiser le tarif/);
  const panel=renderToStaticMarkup(createElement(PricingDecisionPanel,{row:rows[0],disabled:false,onInspect:()=>{}}));
  assert.match(panel,/Prévisualiser le tarif/);
  assert.doesNotMatch(dom.window.document.body.textContent!, /Edit customer price|Prepare this price/);
  dom.window.close();
});
