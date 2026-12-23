import assert from 'node:assert/strict';
import test from 'node:test';
import type { PricingSnapshot } from '@maxvideoai/pricing';
import films from '../frontend/config/kling-v4-5-preview-reviewed-films.json';
import { KLING_V45_ENGINE as engine } from '../frontend/src/config/fal-engines/kling-v4-5-preview';
import type { PricingContext } from '../frontend/src/lib/pricing-context';
import type { GalleryVideo } from '../frontend/server/videos-normalization';
import { quoteCurrentExamplePrice } from '../frontend/server/current-example-price';
import { projectExampleWatchDetail } from '../frontend/server/example-watch-detail';

function published(film: (typeof films)[keyof typeof films]): GalleryVideo {
  const generationMode = film.inputs.length ? 'i2v' : 't2v';
  return {
    id: film.id, userId: null, engineId: engine.id, engineLabel: engine.label, prompt: film.prompt,
    promptExcerpt: film.prompt.slice(0, 100), generationMode, requestedResolution: film.resolution,
    durationSec: film.durationSec, aspectRatio: film.aspectRatio, outputWidth: film.width, outputHeight: film.height,
    videoUrl: 'https://media.maxvideoai.com/marketing-media/' + film.copyId + '/' + film.sha256 + '.mp4',
    hasAudio: true, visibility: 'public', indexable: true, canUpscale: false, createdAt: '2026-12-22T23:00:00Z',
    ...(generationMode === 'i2v' ? { hasUnsharedReferences: true } : {}),
  };
}

test('the 12 reviewed gallery cards quote their submitted seconds and mode using the live tariff', async () => {
  for (const [slot, film] of Object.entries(films)) {
    const video = published(film);
    const calls: PricingContext[] = [];
    const result = await quoteCurrentExamplePrice(video, { quote: async context => {
      calls.push(context);
      return { totalCents: 917, currency: 'USD' } as PricingSnapshot;
    } });
    assert.equal(result.kind, 'exact', slot);
    assert.equal(result.amountCents, 917);
    assert.equal(calls.length, 1);
    const [context] = calls;
    assert.equal(context.engine.id, engine.id);
    assert.equal(context.durationSec, film.durationSec);
    assert.equal(context.mode, film.mode);
    assert.equal(context.resolution, '480p');
    assert.equal(context.aspectRatio, film.aspectRatio);
    assert.equal(context.inputImageCount ?? 0, film.inputs.length);
  }
});

test('one and two frame watch prices use I2V without proposing text-only substitutions or exposing inputs', async () => {
  for (const film of [films.tango, films['photo-finish'], films['crooked-kiss']]) {
    const video = { ...published(film), finalPriceCents: 117, currency: 'USD' };
    const seen: PricingContext[] = [];
    const detail = await projectExampleWatchDetail(video, null, async context => {
      seen.push(context);
      return { totalCents: 823, currency: 'USD' };
    }, [engine]);
    assert.deepEqual(detail?.inputPrice, { amountCents: 823, currency: 'USD' });
    assert.deepEqual(detail?.historicalCost, { amountCents: 117, currency: 'USD' });
    assert.deepEqual(detail?.quotes, []);
    assert.deepEqual(detail?.references, []);
    assert.equal(detail?.scenario, null);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].mode, 'i2v');
    assert.equal(seen[0].durationSec, film.durationSec);
    assert.equal(seen[0].inputImageCount, film.inputs.length);
    assert.equal(detail?.recreateHref, '/app?from=' + film.id);
  }
});

test('changed copies, disabled modes and missing quotes cannot borrow a launch price', async () => {
  const video = published(films.tango);
  for (const patch of [
    { id: 'not-reviewed' }, { prompt: 'Different shot' }, { durationSec: 8 }, { requestedResolution: '1080p' },
    { hasAudio: false }, { aspectRatio: '4:3' }, { videoUrl: video.videoUrl + '?stale=1' },
    { videoUrl: published(films['photo-finish']).videoUrl }, { indexable: false }, { visibility: 'private' as const },
  ]) {
    const changed = { ...video, ...patch };
    const price = await quoteCurrentExamplePrice(changed, {
      quote: async () => ({ totalCents: 900, currency: 'USD' } as PricingSnapshot),
    });
    assert.notEqual(price.kind, 'exact', JSON.stringify(patch));
    const detail = await projectExampleWatchDetail(changed, null, async () => ({ totalCents: 1, currency: 'USD' }), [engine]);
    assert.equal(detail?.inputPrice, undefined);
  }
  const disabled = await projectExampleWatchDetail(video, null, async () => ({ totalCents: 1, currency: 'USD' }), [{ ...engine, modes: ['t2v'] }]);
  assert.equal(disabled?.inputPrice, undefined);
  const offline = await projectExampleWatchDetail(video, null, async () => { throw Error('unavailable'); }, [engine]);
  assert.equal(offline?.inputPrice, undefined);
});
