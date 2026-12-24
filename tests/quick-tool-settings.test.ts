import assert from 'node:assert/strict';
import test from 'node:test';
import { listUpscaleToolEngines } from '../frontend/src/config/tools-upscale-engines';
import { parseBackgroundSettings, parseUpscaleSettings } from '../frontend/src/lib/toolbox/quick-settings';
import { BACKGROUND_REMOVAL_OUTPUT_CODECS, BACKGROUND_REMOVAL_STUDIO_COLORS } from '../frontend/src/lib/tools-background-removal';
import { resolveGeneratedImageSource, resolveRecentUpscaleMedia } from '../frontend/src/components/tools/upscale/_lib/upscale-workspace-helpers';
import { prepareBackgroundRemoval } from '../frontend/src/server/tools/background-removal-prepare';
import { quoteToolboxRequest } from '../frontend/src/server/tools/toolbox-quote';
import { runBackgroundRemovalToolBase } from '../frontend/src/server/tools/background-removal';
import type { Job } from '../frontend/types/jobs';

test('standalone upscale restores only supported controls for the same kind, never a quote, asset, or retired method', () => {
  for (const entry of listUpscaleToolEngines()) {
    const { id: engineId, mediaType } = entry;
    for (const mode of entry.supportedModes) {
      for (const outputFormat of entry.supportedOutputFormats) {
        const value = { engineId, mediaType, mode, outputFormat, factor: 2, targetResolution: '1080p' };
        assert.deepEqual(parseUpscaleSettings(value, mediaType), value);
        assert.equal(parseUpscaleSettings(value, mediaType === 'image' ? 'video' : 'image'), null);
        for (const extra of [{ factor: 3 }, { mediaUrl: 'https://example.com' }, { acceptedQuote: {} },
          { engineId: 'flashvsr-video' }, { outputFormat: 'exe' }, { sourceJobId: 'private' }]) {
          assert.equal(parseUpscaleSettings({ ...value, ...extra }, mediaType), null);
        }
      }
    }
  }
});

test('upscale uses the selected original variant, never a poster or preview as the source or download', () => {
  const previewOnly = { thumbUrl: 'https://example.com/preview.webp', previewFrame: 'https://example.com/preview2.jpg' } as Job;
  assert.equal(resolveGeneratedImageSource(previewOnly), null);
  assert.equal(resolveRecentUpscaleMedia(previewOnly), null);
  const a = 'https://example.com/a.png', b = 'https://example.com/b.png';
  const group = { ...previewOnly, heroRenderId: a, renderIds: [a, b] };
  assert.equal(resolveGeneratedImageSource(group)?.url, a);
  assert.equal(resolveRecentUpscaleMedia(group, 1)?.url, b);
});

test('background controls keep supported color, codec and audio combinations only', () => {
  assert.deepEqual(BACKGROUND_REMOVAL_OUTPUT_CODECS, ['webm_vp9', 'mp4_h264', 'mp4_h265', 'mov_h265', 'mkv_h265', 'mkv_h264', 'mkv_vp9', 'gif']);
  for (const backgroundColor of BACKGROUND_REMOVAL_STUDIO_COLORS) {
    for (const outputCodec of BACKGROUND_REMOVAL_OUTPUT_CODECS) {
      for (const preserveAudio of [true, false]) {
        const value = { backgroundColor, outputCodec, preserveAudio };
        const supported = (backgroundColor !== 'Transparent' || outputCodec === 'webm_vp9') && !(outputCodec === 'gif' && preserveAudio);
        assert.deepEqual(parseBackgroundSettings(value), supported ? value : null);
        assert.equal(parseBackgroundSettings({ ...value, videoUrl: 'https://example.com/private.mp4' }), null);
      }
    }
  }
});

test('incompatible exports fail before media import, pricing, reservation or submission', async () => {
  const source = { videoUrl: 'https://example.com/in.mp4', durationSec: 8, preserveAudio: true, backgroundColor: 'Transparent' };
  const error = { code: 'unsupported_background_output', status: 422 };
  for (const config of [
    { ...source, outputContainerAndCodec: 'mp4_h264' },
    { ...source, backgroundColor: 'Green', outputContainerAndCodec: 'avi_h264' },
    { ...source, backgroundColor: 'Red', outputContainerAndCodec: 'gif' },
  ] as const) {
    await assert.rejects(quoteToolboxRequest({ toolId: 'background-removal', ...config }, 'alice'), error);
    await assert.rejects(runBackgroundRemovalToolBase({ userId: 'alice', ...config } as Parameters<typeof runBackgroundRemovalToolBase>[0]), error);
  }
});

test('background removal verifies the account and source on quote, remeasures on submit and enforces 60 seconds', async () => {
  const source = { videoUrl: 'https://example.com/in.mp4', durationSec: 1, videoWidth: 3, fps: 12 };
  let durationSec = 7.5;
  for (const intent of ['quote', 'submit'] as const) {
    const verified = await prepareBackgroundRemoval(source, 'alice', intent, async (url, owner, options) => {
      assert.equal(url, source.videoUrl);
      assert.equal(owner, 'alice');
      assert.equal(options?.refresh, intent === 'submit');
      return { durationSec, width: 1080, height: 1920, fps: 29.97 };
    });
    assert.deepEqual(verified.videoMetadata, { durationSec: 8, width: 1080, height: 1920, fps: 29.97 });
    assert.equal(verified.outputCodec, 'webm_vp9');
    assert.equal(verified.backgroundColor, 'Transparent');
  }
  for (durationSec of [60.001, 0, NaN]) {
    await assert.rejects(prepareBackgroundRemoval(source, 'alice', 'submit',
      async () => ({ durationSec, width: 1080, height: 1920, fps: 29.97 })), { code: 'video_metadata_required' });
  }
  await assert.rejects(prepareBackgroundRemoval(source, 'alice', 'quote', async () => { throw Error('internal'); }),
    { status: 422, code: 'video_metadata_required', message: /Unable to verify/ });
});
