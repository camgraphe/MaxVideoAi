import assert from 'node:assert/strict';
import test from 'node:test';
import { getImageProps } from 'next/image';
import { angleEstimateUsd, ANGLE_GUEST_EXAMPLE_SOURCE_URL } from '../frontend/src/components/tools/angle/_lib/angle-workspace-helpers';
import { ANGLE_SHOTS, angleExample, sameAngle } from '../frontend/src/components/tools/angle/_lib/angle-shot-presets';
import { ANGLE_ORBIT_VIEW_IDS } from '../frontend/src/components/tools/angle/landing/angle-orbit-state';
import { ANGLE_ORBIT_ASSETS } from '../frontend/src/components/tools/angle/landing/angle-landing-assets';
import { angleDisplaySource } from '../frontend/src/components/tools/angle/_lib/angle-source-image';
import { applyCinemaSafeParams } from '../frontend/src/lib/tools-angle';
import { mountAngle } from './helpers/tool-selection-fixture';

test('Angle shot presets project real camera positions without changing the user source or requesting generation', async () => {
  const f = await mountAngle({userId: null});
  try {
    assert.equal(f.w.settings.sourceImage.url, ANGLE_GUEST_EXAMPLE_SOURCE_URL);
    assert.equal(ANGLE_GUEST_EXAMPLE_SOURCE_URL, ANGLE_ORBIT_ASSETS.hero.front);
    const preview = getImageProps({ src: ANGLE_GUEST_EXAMPLE_SOURCE_URL, width: 320, height: 240, alt: '' }).props.src;
    assert.notEqual(preview, ANGLE_GUEST_EXAMPLE_SOURCE_URL);
    assert.equal(angleDisplaySource(f.w.settings.sourceImage, {}), preview);
    for (const id of ANGLE_ORBIT_VIEW_IDS) {
      const preset = ANGLE_SHOTS[id];
      await f.act(async () => f.w.outputs.onChooseShot(preset));
      assert.equal(sameAngle(f.w.settings.params, id), true);
      assert.equal(angleExample(f.w.settings.params), id);
      assert.equal(applyCinemaSafeParams(preset, true).safeApplied, false);
      assert.equal(f.w.settings.sourceImage.url, ANGLE_GUEST_EXAMPLE_SOURCE_URL);
      assert.equal(f.w.requests.length, 0);
    }
    await f.act(async () => f.w.settings.onParamsChange({ rotation: 12, tilt: -30, zoom: 5 }));
    assert.equal(f.w.settings.params.tilt, -15);
    assert.equal(f.w.settings.params.zoom, 3);
    assert.equal(f.w.settings.engineId, 'qwen-multiple-angles');
    await f.act(async () => f.w.settings.onEngineIdChange('flux-multiple-angles'));
    assert.equal(f.w.settings.params.tilt, 0);
    assert.equal(f.w.settings.engineId, 'flux-multiple-angles');
  } finally { await f.close(); }
});

test('Angle prices distinguish four images from one four-view run and never reuse stale amounts', () => {
  const key = 'angle-flux-multi';
  const unit = { productKey: key, unitKind: 'image', unitPriceCents: 8, currency: 'USD' } as const;
  assert.equal(angleEstimateUsd(unit, key, true), 0.32);
  assert.equal(angleEstimateUsd({ ...unit, unitKind: 'run' }, key, true), 0.08);
  assert.equal(angleEstimateUsd(undefined, key, true), null);
  assert.equal(angleEstimateUsd({ ...unit, unitPriceCents: -1 }, key, true), null);
  assert.equal(angleEstimateUsd({ ...unit, currency: 'EUR' }, key, true), null);
  assert.equal(angleEstimateUsd(unit, 'angle-qwen-multi', true), null);
  assert.equal(angleEstimateUsd(unit, 'angle-flux-single', false), null);
});

test('a private Angle texture is unavailable until an account display grant is active', () => {
  const asset = { url: 'https://storage.test/original.png', readAccessOwnerId: 'owner' };
  assert.equal(angleDisplaySource(asset, {}), undefined);
  assert.equal(angleDisplaySource(asset, { accessUrl: 'signed:original' }), 'signed:original');
  assert.equal(angleDisplaySource(asset, { thumbnailAccessUrl: 'signed:thumbnail' }), 'signed:thumbnail');
});
