import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getUpscaleToolEngine } from '../frontend/src/config/tools-upscale-engines';
import { buildUpscalePricingPreview, estimateImageUpscaleCostUsd, projectUpscaleSize } from '../frontend/src/lib/tools-upscale';
import { buildUpscaleFalInput } from '../frontend/src/server/tools/upscale-request-utils';
import { inspectUpscaleImage } from '../frontend/src/server/tools/upscale-image-source';

test('target and factor projections preserve orientation and match the actual supported request', () => {
  const engine = getUpscaleToolEngine('topaz-video', 'video');
  for (const [width, height] of [[960, 540], [540, 960], [1000, 1000], [1616, 902]]) {
    const metadata = { width, height, durationSec: 5, fps: 30 };
    const projected = projectUpscaleSize({ engine, width, height, mode: 'target', targetResolution: '2160p' });
    assert.ok(projected?.size);
    assert.equal(Math.min(projected.size.width, projected.size.height), 2160);
    const input = buildUpscaleFalInput({
      engine, mode: 'target', targetResolution: '2160p', mediaUrl: 'https://media.example/first.mp4',
      upscaleFactor: 2, outputFormat: 'mp4', metadata,
    });
    assert.equal(input.upscale_factor, projected.scale);
  }
  const metadata = { width: 640, height: 360, durationSec: 5, fps: 30 };
  assert.equal(buildUpscalePricingPreview({ mediaType: 'video', engineId: 'topaz-video', mode: 'target',
    targetResolution: '2160p', videoMetadata: metadata, unitPriceCents: 80 }).ready, false);
  assert.throws(() => buildUpscaleFalInput({ engine, mode: 'target', targetResolution: '2160p',
    mediaUrl: 'https://media.example/360p.mp4', upscaleFactor: 2, outputFormat: 'mp4', metadata }));
  assert.equal(projectUpscaleSize({ ...metadata, engine: getUpscaleToolEngine('seedvr-video', 'video'),
    mode: 'target', targetResolution: '2160p' })?.scale, 6);
  assert.equal(estimateImageUpscaleCostUsd({ engineId: 'seedvr-image', width: 960, height: 540,
    mode: 'target', targetResolution: '2160p', factor: 2 }), 0.0083);
  assert.deepEqual(projectUpscaleSize({ engine: getUpscaleToolEngine('seedvr-image'), width: 540, height: 960,
    mode: 'factor', factor: 2, targetResolution: '2160p' })?.size, { width: 1080, height: 1920, sourceWidth: 540, sourceHeight: 960 });
});

test('image inspection checks the original bytes instead of a filename and ignores untrusted size hints for targets', async () => {
  const input = { mode: 'factor' as const, engineId: 'recraft-crisp', mediaUrl: 'https://media.example/pretend.png', imageWidth: 10, imageHeight: 10 };
  const jpgName = 'https://media.example/no-extension?version=1';
  const provide = (path: string) => async () => ({ bytes: readFileSync(path), fileName: 'pretend.png', mimeType: 'image/png' });
  const image = provide('frontend/public/assets/tools/atelier-v1/tide-04.webp');
  const png = provide('frontend/public/favicon-32x32.png');
  await assert.rejects(inspectUpscaleImage(input, 'owner', image), { status: 422, code: 'UPSCALE_PNG_REQUIRED' });
  assert.deepEqual(await inspectUpscaleImage({ ...input, mediaUrl: jpgName }, 'owner', png), { imageWidth: 32, imageHeight: 32 });
  assert.deepEqual(await inspectUpscaleImage({ ...input, engineId: 'seedvr-image', mode: 'target' }, 'owner', png),
    { imageWidth: 32, imageHeight: 32 });
  await assert.rejects(inspectUpscaleImage(input, 'owner', async () => { throw new Error('private storage'); }), { code: 'UPSCALE_IMAGE_UNREADABLE' });
  await inspectUpscaleImage({ ...input, engineId: 'topaz-image' }, 'owner', async () => { throw new Error('no source probe for factor mode'); });
});
