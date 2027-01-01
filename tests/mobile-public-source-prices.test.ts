import test from 'node:test';
import assert from 'node:assert/strict';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { buildManualTariffCoverageScenario } from '../frontend/lib/pricing-audit/manual-tariff-coverage';
import {
  quotePublicModelScenario,
  resolvePublicModelScenario as resolve,
} from '../frontend/server/pricing/quote-public-model-scenario';
import type { PricingSnapshot } from '@maxvideoai/pricing';

const flash = {
  modelId: 'kling-v4-flash',
  mode: 'ref2v',
  durationSec: 5,
  resolution: '720p',
  aspectRatio: '16:9',
  audio: true,
};
const projection = async () => ({ totalCents: 21, currency: 'USD' }) as PricingSnapshot;
test('Kling Flash reference estimates choose the actual media class and preserve sub-second timing', async () => {
  const image = { ...flash, referenceImageCount: 1, hasVideoInput: false };
  const imageScenario = resolve(image);
  assert.equal(imageScenario?.selector.billingInputType, 'no_video_input');
  assert.equal(imageScenario?.context.inputVideoDurationSec, undefined);
  for (const referenceImageCount of [0, 1, 3])
    for (const seconds of [3, 4.132, 19.5, 20]) {
      const input = { ...flash, hasVideoInput: true, referenceImageCount, inputVideoDurationSec: seconds };
      const scenario = resolve(input);
      assert.equal(scenario?.selector.billingInputType, 'video_input');
      assert.equal(scenario?.context.inputVideoDurationSec, seconds);
      const quote = await quotePublicModelScenario(input, projection);
      assert.ok(quote.status === 'exact' && quote.scenarioLabel.includes(seconds + 's input'));
    }
  for (const invalid of [
    { ...image, hasVideoInput: true },
    { ...image, hasVideoInput: undefined },
    { ...image, inputVideoDurationSec: 3 },
    { ...image, resolution: '1080p' },
    { ...image, referenceImageCount: 11 },
    { ...image, hasVideoInput: true, inputVideoDurationSec: 2.999 },
    { ...image, hasVideoInput: true, inputVideoDurationSec: 20.001 },
    { ...image, inheritedDurationSec: 5 },
    { ...image, mode: 't2v', hasVideoInput: true, inputVideoDurationSec: 3 },
  ])
    assert.equal(resolve(invalid), null, JSON.stringify(invalid));
});
test('LTX 2.3 public extension and audio estimates keep the requested length and select the canonical billing bracket', async () => {
  const modelId = 'ltx-2-3';
  const engine = getFalEngineById(modelId)!.engine;
  for (const resolution of ['1080p', '1440p', '4k']) {
    for (const mode of ['extend', 'a2v'] as const) {
      for (let durationSec = mode === 'extend' ? 1 : 2; durationSec <= 20; durationSec++) {
        const input = {
          modelId,
          mode,
          resolution,
          durationSec,
          audio: true,
          ...(mode === 'extend'
            ? { hasVideoInput: true }
            : { inputAudioDurationSec: durationSec > 2 ? durationSec - 0.18 : durationSec }),
        };
        const actual = resolve(input);
        assert.ok(actual, JSON.stringify(input));
        const canonical = buildManualTariffCoverageScenario(
          {
            engine,
            mode,
            resolution,
            durationSec,
            inputAudioDurationSec: input.inputAudioDurationSec,
            addons: { audio: true },
          },
          'qa',
        );
        assert.deepEqual(actual.selector, canonical.selector);
        assert.equal(actual.context.durationSec, durationSec);
        assert.equal(actual.context.inputAudioDurationSec, input.inputAudioDurationSec);
        const quote = await quotePublicModelScenario(input, projection);
        assert.ok(
          quote.status === 'exact' &&
            quote.scenarioLabel.includes((input.inputAudioDurationSec ?? durationSec) + 's'),
        );
      }
    }
  }
});
test('unsupported LTX source lengths, conflicting input facts and unrelated modes never obtain an estimate', () => {
  const base = { modelId: 'ltx-2-3', mode: 'a2v', resolution: '1080p', durationSec: 6 };
  assert.ok(resolve(base)); // Legacy estimate before a source is chosen.
  for (const patch of [
    { durationSec: 1 },
    { durationSec: 21 },
    { mode: 'extend', durationSec: 21 },
    { mode: 'extend', durationSec: 0 },
    { durationSec: 5, mode: 't2v' },
    { durationSec: 11, mode: 'i2v' },
    { durationSec: 2, inputAudioDurationSec: 1.9 },
    { inputAudioDurationSec: 6.1 },
    { inputAudioDurationSec: 4 },
    { inputAudioDurationSec: NaN },
    { mode: 'extend', inputAudioDurationSec: 6 },
    { mode: 'extend', resolution: '720p' },
    { durationSec: 5, resolution: '4k', hasVideoInput: true, inputAudioDurationSec: 5 },
  ])
    assert.equal(resolve({ ...base, ...patch }), null, JSON.stringify(patch));
});
