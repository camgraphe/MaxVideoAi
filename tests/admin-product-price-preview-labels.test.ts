import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { buildDynamicToolProductPreviews } from '../frontend/server/pricing-admin/billing-product-dynamic-preview';
import { AdminPricingChangePreviewDialog } from '../frontend/components/admin-system/pricing/AdminPricingChangePreviewDialog';
import type { PricingChangePreview } from '../frontend/lib/admin/pricing-change-contract';

const frontendRequire = createRequire(resolve('frontend/package.json'));
const React = frontendRequire('react');
Object.assign(globalThis, { React });
const { renderToStaticMarkup } = frontendRequire('react-dom/server');
const provenance = { source: 'database' as const, matchedBy: 'global' as const,
  sourceRuleId: 'default', compatibilityProfile: 'fixed-product-current' };

test('dynamic processing references carry readable duration and resolution labels alongside stable audit identities', () => {
  const rows = buildDynamicToolProductPreviews({ productKey: 'upscale-video-topaz', surface: 'upscale',
    label: 'Upscale Video Topaz', currency: 'USD', unitKind: 'run', unitPriceCents: 80,
    active: true, metadata: null });
  const tenSeconds = rows.find(row => row.scenarioId.endsWith(':10s:1080p:720p-source:30fps'))!;
  assert.ok(tenSeconds);
  assert.equal((tenSeconds as typeof tenSeconds & { scenarioLabel?: string }).scenarioLabel, '10 s · 720p → 1080p · 30 fps');
  assert.equal(tenSeconds.totalCents, 80);
});

test('factor-only FlashVSR references name and price the actual provider processing factor', () => {
  const rows = buildDynamicToolProductPreviews({ productKey: 'upscale-video-flashvsr', surface: 'upscale',
    label: 'FlashVSR Video Upscale', currency: 'USD', unitKind: 'run', unitPriceCents: 80,
    active: true, metadata: null });
  const tenSeconds = rows.find(row => row.scenarioId.endsWith(':10s:2x:720p-source:30fps'))!;
  assert.equal(tenSeconds.scenarioLabel, '10 s · 720p source · 2× · 30 fps');
  assert.equal(tenSeconds.totalCents, 222);
  const fourTimes = rows.find(row => row.scenarioId.endsWith(':10s:4x:720p-source:30fps'))!;
  assert.equal(fourTimes.totalCents, 885);
  assert.match(fourTimes.scenarioLabel, /4×/);
});

test('price review leads with readable scenarios and accurate changed count while audit details stay collapsed', () => {
  const preview = { previewFingerprint: 'fixture', operation: 'update', domain: 'billing_product',
    targetId: 'upscale-video-topaz', currentState: { label: 'Upscale Video Topaz', currency: 'USD' },
    proposedState: { label: 'Upscale Video Topaz', currency: 'USD' }, affectedScenarioIds: ['minimum', 'processing'],
    affectedSurfaces: ['upscale'], warnings: [], rows: [
      { scenarioId: 'billing-product:upscale-video-topaz', scenarioLabel: 'Minimum per run', engineId: 'upscale-video-topaz',
        surface: 'upscale', currentTotalCents: 80, proposedTotalCents: 60, deltaCents: -20, deltaPercent: -0.25,
        currentProvenance: provenance, proposedProvenance: provenance, compatibilityProfile: 'fixed-product-current' },
      { scenarioId: 'billing-product:upscale-video-topaz:10s:1080p:720p-source:30fps', scenarioLabel: '10 s · 720p → 1080p · 30 fps',
        engineId: 'upscale-video-topaz', surface: 'upscale', currentTotalCents: 80, proposedTotalCents: 80, deltaCents: 0, deltaPercent: 0,
        currentProvenance: provenance, proposedProvenance: provenance, compatibilityProfile: 'fixed-product-current' },
    ] } as unknown as PricingChangePreview;
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(AdminPricingChangePreviewDialog,
    { preview, busy: false, onCancel() {}, onConfirm() {} })));
  const document = dom.window.document;
  assert.match(document.querySelector('h2')!.textContent!, /Upscale Video Topaz/);
  assert.match(document.querySelector('header')!.textContent!, /2 scénarios · 1 prix modifié/);
  const priceTable = document.querySelector('table')!;
  assert.equal(priceTable.querySelectorAll('thead th').length, 4);
  assert.match(priceTable.textContent!, /Minimum par exécution/);
  assert.match(priceTable.textContent!, /10 s · 720p → 1080p · 30 fps/);
  assert.doesNotMatch(priceTable.textContent!, /billing-product:|fixed-product-current/);
  const details = document.querySelector('details')!;
  assert.ok(details);
  assert.equal(details.open, false);
  assert.match(details.textContent!, /billing-product:upscale-video-topaz:10s:1080p:720p-source:30fps/);
  assert.match(details.textContent!, /fixed-product-current/);
  assert.match(document.querySelector('footer')!.textContent!, /Annuler.*Confirmer et appliquer maintenant/);
  dom.window.close();
});

test('Audio ×3 review orders durations naturally and never rewrites the preview or targets the global rule', () => {
  const rows = [10, 120, 3].map(seconds => ({
    scenarioId: `admin-audio:ambience_only:1:${seconds}`, scenarioLabel: `Ambiance · Stable Audio 3 Medium · ${seconds} s`,
    engineId: 'audio-generation', surface: 'audio', currentTotalCents: 5, proposedTotalCents: 15,
    deltaCents: 10, deltaPercent: 2, currentProvenance: provenance,
    proposedProvenance: { ...provenance, matchedBy: 'engine', sourceRuleId: 'admin-audio-generation' },
    compatibilityProfile: 'audio-tripled-rounded',
  }));
  const preview = { previewFingerprint: 'fixture', operation: 'create', domain: 'policy_rule',
    targetId: 'admin-audio-generation', currentState: null, proposedState: {
      engineId: 'audio-generation', marginPercent: 2, marginFlatCents: 0, currency: 'USD',
      compatibilityProfile: 'audio-tripled-rounded',
    }, affectedScenarioIds: rows.map(row => row.scenarioId), affectedSurfaces: ['audio'], warnings: [], rows };
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(AdminPricingChangePreviewDialog,
    { preview, busy: false, onCancel() {}, onConfirm() {} })));
  const document = dom.window.document;
  assert.match(document.querySelector('h2')!.textContent!, /Règle générale audio/);
  assert.match(document.body.textContent!, /Coût total des pistes ×3.*0,05 \$ supérieurs/);
  const names = Array.from(document.querySelectorAll('tbody tr td:first-child'), td => td.textContent);
  assert.deepEqual(names, [3, 10, 120].map(seconds => `Ambiance · Stable Audio 3 Medium · ${seconds} s`));
  assert.deepEqual(rows.map(row => row.scenarioId), preview.affectedScenarioIds);
  assert.match(document.querySelector('details')!.textContent!, /admin-audio:ambience_only:1:10/);
  dom.window.close();
});
