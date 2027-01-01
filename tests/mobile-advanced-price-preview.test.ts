import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import type { PricingSnapshot } from '@maxvideoai/pricing';
import { POST } from '../frontend/app/api/pricing/quote/route';
import { quotePublicModelScenario, resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';

const video = { modelId: 'seedance-2-5', mode: 't2v', resolution: '480p', durationSec: 4, aspectRatio: '16:9', audio: true };
const draft = { ...video, workflowStep: 'draft' as const };
const ref = { ...video, mode: 'ref2v', referenceImageCount: 0 };
const image = { modelId: 'gpt-image-2-6-flare', mode: 't2i', resolution: '1024x1024', durationSec: 1, quality: 'high' };
const web = { modelId: 'nano-banana-2-1', mode: 't2i', resolution: '1k', aspectRatio: '16:9', durationSec: 1 };
const priced = (stage?: string) => async () =>
  ({ totalCents: 77, currency: 'USD', meta: { workflowStep: stage } }) as PricingSnapshot;

test('Draft is only confirmed by an active stage price and never borrows the ordinary 480p total', async () => {
  assert.equal(resolvePublicModelScenario(draft)?.selector.workflowStep, 'draft');
  assert.equal(resolvePublicModelScenario(video)?.selector.workflowStep, undefined);
  assert.equal(resolvePublicModelScenario({ ...draft, resolution: '720p' }), null);
  assert.equal(resolvePublicModelScenario({ ...draft, modelId: 'seedance-2-5-flash' }), null);
  assert.deepEqual(await quotePublicModelScenario(draft, priced()), { status: 'unavailable' });
  assert.deepEqual(await quotePublicModelScenario(video, priced('draft')), { status: 'unavailable' });
  assert.equal((await quotePublicModelScenario(draft, priced('draft')) as { workflowStep?: string }).workflowStep, 'draft');
});

test('the public preview observes the same Draft activation gate as a paid request', async () => {
  const flag = process.env.SEEDANCE_2_5_DRAFT_ENABLED;
  try {
    process.env.SEEDANCE_2_5_DRAFT_ENABLED = '0';
    const response = await POST(new NextRequest('https://example.invalid/api/pricing/quote', {
      method: 'POST', body: JSON.stringify(draft),
    }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { status: 'unavailable' });
  } finally {
    if (flag === undefined) delete process.env.SEEDANCE_2_5_DRAFT_ENABLED;
    else process.env.SEEDANCE_2_5_DRAFT_ENABLED = flag;
  }
});

test('image preview retains the selected GPT complexity and signals support only after pricing', async () => {
  for (const modelId of ['gpt-image-2-6-flare', 'gpt-image-2-6-sunburst']) {
    for (const complexity of ['low', 'medium', 'high']) {
      const input = { ...image, modelId, complexity };
      assert.equal(resolvePublicModelScenario(input)?.context.complexity, complexity);
      assert.equal((await quotePublicModelScenario(input, priced()) as { modelSettingsVersion?: number }).modelSettingsVersion, 1);
    }
  }
  assert.equal(resolvePublicModelScenario({ ...image, complexity: 'bogus' }), null);
  assert.equal(resolvePublicModelScenario({ ...web, complexity: 'low' }), null);
  assert.equal('modelSettingsVersion' in await quotePublicModelScenario(image, priced()), false);
});

test('web search uses the model input schema and the actual image price addon', async () => {
  for (const modelId of ['nano-banana-2-1', 'nano-banana-2', 'nano-banana-pro', 'luma-uni-1', 'luma-uni-1-max']) {
    const input = { ...web, modelId, resolution: modelId.startsWith('luma') ? '2K' : web.resolution, enableWebSearch: true };
    const context = resolvePublicModelScenario(input)?.context;
    assert.equal(context?.addons?.enable_web_search, true, modelId);
    if (modelId === 'nano-banana-2-1') assert.equal(context.enableWebSearch, true);
    assert.equal((await quotePublicModelScenario(input, priced()) as { modelSettingsVersion?: number }).modelSettingsVersion, 1);
  }
  assert.equal(resolvePublicModelScenario({ ...image, enableWebSearch: true }), null);
  assert.equal(resolvePublicModelScenario({ ...video, enableWebSearch: true }), null);
  assert.equal('modelSettingsVersion' in await quotePublicModelScenario(web, priced()), false);
});

test('a Seedance reference clip or supported audio can stand on its own without inventing image 1', () => {
  for (const modelId of ['seedance-2-0', 'seedance-2-0-mini', 'seedance-2-0-fast', 'seedance-2-5', 'seedance-2-5-flash']) {
    const clip = { ...ref, modelId, durationSec: modelId.startsWith('seedance-2-0') ? 5 : 4, hasVideoInput: true, inputVideoDurationSec: 4 };
    const c = resolvePublicModelScenario(clip)?.context;
    assert.equal(c?.referenceImageCount, 0, modelId);
    assert.equal(c.inputVideoDurationSec, 4, modelId);
    assert.equal(c.hasVideoInput, true);
    assert.equal(resolvePublicModelScenario({ ...clip, inputVideoDurationSec: 0 }), null);
    assert.equal(resolvePublicModelScenario({ ...ref, modelId }), null);
  }
  const audio = { ...ref, referenceAudioCount: 1 };
  assert.equal(resolvePublicModelScenario(audio)?.context.inputImageCount, 0);
  assert.equal(resolvePublicModelScenario({ ...audio, modelId: 'seedance-2-0' }), null);
  assert.equal(resolvePublicModelScenario({ ...audio, modelId: 'seedance-2-5-flash', referenceAudioCount: 6 }), null);
  assert.equal(resolvePublicModelScenario({ ...audio, referenceAudioCount: 0.5 }), null);
  assert.equal(resolvePublicModelScenario({ ...audio, referenceAudioCount: 11 }), null);
});

test('bad option types fail before any public price read', async () => {
  for (const tweak of [{ workflowStep: 'final' }, { complexity: false }, { enableWebSearch: 'true' }, { referenceAudioCount: '1' }]) {
    const response = await POST(new NextRequest('https://example.invalid/api/pricing/quote', {
      method: 'POST', body: JSON.stringify({ ...video, mode: 'impossible', ...tweak }),
    }));
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});
