import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesAcceptedToolQuote } from '../frontend/src/lib/toolbox/quote';
import {
  buildBackgroundRemovalPricingPreview,
  estimateBackgroundRemovalCostUsd,
  validateBackgroundRemovalDuration,
} from '../frontend/src/lib/tools-background-removal.ts';

test('background removal dynamic pricing applies the configured price rule', () => {
  assert.equal(estimateBackgroundRemovalCostUsd(10), 1);
  assert.equal(estimateBackgroundRemovalCostUsd(10.1), 1.1);
  assert.equal(estimateBackgroundRemovalCostUsd(60, 'mov_proresks'), 6);

  const preview = buildBackgroundRemovalPricingPreview({
    unitPriceCents: 5,
    currency: 'usd',
    durationSec: 10,
  });
  assert.equal(preview.ready, true);
  assert.equal(preview.currency, 'USD');
  assert.equal(preview.totalCents, 100);
  assert.equal(preview.estimate?.durationSec, 10);
  assert.equal(preview.estimate?.estimatedCostUsd, 1);
  assert.equal(matchesAcceptedToolQuote({ totalCents: 9, currency: 'USD' }, {
    totalCents: preview.totalCents, currency: preview.currency,
  }), false);

  const staleProResPreview = buildBackgroundRemovalPricingPreview({
    unitPriceCents: 5,
    currency: 'usd',
    durationSec: 60,
    outputCodec: 'mov_proresks',
  });
  assert.equal(staleProResPreview.ready, true);
  assert.equal(staleProResPreview.totalCents, 600);
  assert.equal(staleProResPreview.estimate?.estimatedCostUsd, 6);
  assert.equal(staleProResPreview.estimate?.priceMultiplier, 2);
});

test('queued video costs ten cents per started second including fractional input', () => {
  for (let second = 1; second <= 60; second++) {
    for (const durationSec of [second - 0.8, second]) {
      assert.equal(buildBackgroundRemovalPricingPreview({ unitPriceCents: 5, durationSec }).totalCents, second * 10);
    }
  }
  assert.equal(buildBackgroundRemovalPricingPreview({ unitPriceCents: 25, durationSec: 1 }).totalCents, 25);
  assert.equal(buildBackgroundRemovalPricingPreview({ unitPriceCents: 5, durationSec: 1, priceMultiplier: 2.01 }).totalCents, 11);
});

test('background removal duration validation blocks missing and oversized videos', () => {
  assert.match(validateBackgroundRemovalDuration(null) ?? '', /metadata is required/);
  assert.equal(validateBackgroundRemovalDuration(30), null);
  assert.match(validateBackgroundRemovalDuration(61) ?? '', /up to 60 seconds/);
});
