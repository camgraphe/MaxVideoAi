import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { createEnginesGetHandler } from '../frontend/app/api/engines/_lib/engines-get-handler';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { ENV } from '../frontend/src/lib/env';
import { applyBytePlusSeedanceRuntimeOptions } from '../frontend/src/server/video-providers/byteplus-modelark';
import { SEEDANCE_26_MODES } from '../frontend/lib/seedance-model-variants';
import type { EngineCaps } from '../frontend/types/engines';

const request = new NextRequest('https://maxvideoai.com/api/engines');
const id = 'seedance-2-6';

for (const state of ['available', 'admin-only', 'no-key', 'restricted', 'disabled'] as const) {
  test(`Seedance 2.6 workspace exposes actual mode availability (${state}) without purchase metadata`, async t => {
    const saved = { ...ENV };
    t.after(() => { Object.assign(ENV, saved); });
    const modes = state === 'restricted' ? ['i2v', 'extend'] : [...SEEDANCE_26_MODES];
    Object.assign(ENV, {
      SEEDANCE_2_6_PROVIDER: 'byteplus_modelark',
      SEEDANCE_2_6_BYTEPLUS_MODES: modes.join(','),
      SEEDANCE_2_6_BYTEPLUS_ENABLED: String(state !== 'disabled'),
      SEEDANCE_2_6_BYTEPLUS_ADMIN_ONLY: String(state === 'admin-only'),
    });
    const entry = getFalEngineById(id)!;
    const base = getBaseEngines().find(engine => engine.id === id) ?? {
      ...entry.engine, modeCaps: Object.fromEntries(entry.modes.map(item => [item.mode, item.ui])),
    };
    const configured = applyBytePlusSeedanceRuntimeOptions(base);
    const handler = createEnginesGetHandler({
      getPublicConfiguredEnginesByCategory: async () => [configured],
      resolveLaunchCanaryRequestContext: async () => null,
      loadAppEngineScoreMap: async () => ({}),
      loadAppEngineScoreReviewMap: async () => ({}),
      getGenerationEnvironment: () => ({ bytePlusEnabled: true, bytePlusApiKey: state === 'no-key' ? undefined : 'fixture-only' }),
    });
    const data = await (await handler(request)).json() as { engines: EngineCaps[]; degraded?: boolean };
    assert.ok(!data.degraded);
    const [engine] = data.engines;
    assert.equal(engine.id, id);
    assert.deepEqual(engine.modes, modes);
    assert.deepEqual(Object.keys(engine.modeAvailability ?? {}), modes);
    for (const mode of engine.modes) {
      const expected = state === 'available' || state === 'restricted';
      assert.equal(engine.modeAvailability?.[mode]?.available, expected);
      assert.equal(engine.modeAvailability?.[mode]?.reason, expected ? 'available' : 'unavailable');
      assert.deepEqual(engine.modeCaps?.[mode]?.resolution, ['720p', '1080p', '4k']);
    }
    if (engine.modes.includes('v2v')) {
      assert.equal(engine.modeAvailability?.v2v?.inheritsSourceVideo, true);
      assert.equal(engine.modeCaps?.v2v?.durationPolicy, 'source_video');
    }
    assert.ok(engine.inputSchema?.optional?.some(field => field.id === 'end_image_url'));
    assert.doesNotMatch(JSON.stringify(engine), /fixture-only|"(pricingDetails|providerMeta|vendorAccountId|endpoint)"|provider_admin_only/);
  });
}
