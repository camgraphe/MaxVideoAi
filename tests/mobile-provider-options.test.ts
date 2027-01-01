import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFalGenerationRequest } from '../frontend/src/lib/fal-request-body';
import { resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';

for (const mode of ['t2v', 'i2v'] as const) {
  test('Hailuo 02 ' + mode + ' maps the selected optimizer to the provider boolean', () => {
    for (const [selection, expected] of [['on', true], ['off', false], [true, true], [false, false]] as const) {
      const extraInputValues = { prompt_optimizer: selection };
      const { requestBody } = buildFalGenerationRequest({
        engineId: 'minimax-hailuo-02-text',
        mode, prompt: 'A sailboat.', durationSec: 6, resolution: '768P',
        ...(mode === 'i2v' ? { imageUrl: 'https://example.test/qa.png' } : {}),
        extraInputValues,
      }, 'fal-ai/minimax/hailuo-02/standard/' + (mode === 'i2v' ? 'image' : 'text') + '-to-video');
      assert.equal(requestBody.prompt_optimizer, expected);
      assert.equal(extraInputValues.prompt_optimizer, selection);
    }
    const { requestBody } = buildFalGenerationRequest({
      engineId: 'minimax-hailuo-02-text', mode, prompt: 'A sailboat.', durationSec: 6, resolution: '768P',
    }, 'unused');
    assert.equal(requestBody.prompt_optimizer, undefined);
  });
}

for (const modelId of ['kling-v4', 'kling-v4-flash']) {
  test(modelId + ' refuses an explicitly empty ref2v request and still accepts a video-only source', () => {
    const input = {
      modelId, mode: 'ref2v', durationSec: 5, resolution: '720p', aspectRatio: '16:9', audio: true,
      referenceImageCount: 0, hasVideoInput: false,
    };
    assert.equal(resolvePublicModelScenario(input) === null, true);
    assert.ok(resolvePublicModelScenario({ ...input, referenceImageCount: 1 }));
    assert.ok(resolvePublicModelScenario({ ...input, hasVideoInput: true, inputVideoDurationSec: 4.132 }));
  });
}
