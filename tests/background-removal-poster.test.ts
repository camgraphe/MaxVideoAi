import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { ensureExecutableFfmpegPath } from '../frontend/server/ffmpeg-runtime';
import { renderUploadVideoThumbnail } from '../frontend/server/upload-thumbnails';

test('a WebM cutout poster preserves the separate VP9 alpha plane without changing ordinary video posters', async () => {
  const requireFrontend = createRequire(resolve('frontend/package.json'));
  const ffmpeg = await ensureExecutableFfmpegPath(requireFrontend('@ffmpeg-installer/ffmpeg').path);
  // Both halves contain visible RGB. Only the right half should be visible in the cutout.
  const frame = Buffer.alloc(64 * 48 * 4);
  for (let pixel = 0; pixel < 64 * 48; pixel++) {
    frame.writeUInt32BE(pixel % 64 < 32 ? 0xf02a1100 : 0x10ad67ff, pixel * 4);
  }
  const data = execFileSync(ffmpeg, [
    '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '64x48', '-r', '4', '-i', 'pipe:0',
    '-pix_fmt', 'yuva420p', '-c:v', 'libvpx-vp9', '-auto-alt-ref', '0', '-f', 'webm', 'pipe:1',
  ], { input: Buffer.concat(Array(5).fill(frame)), timeout: 30_000 });

  const cutout = await renderUploadVideoThumbnail({ data, decodeVp9Alpha: true });
  assert.equal(cutout?.mime, 'image/webp');
  assert.equal(cutout.extension, 'webp');
  const { data: pixels, info } = await sharp(cutout.data).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  const at = (fraction: number) => (Math.floor(info.height / 2) * info.width + Math.floor(info.width * fraction)) * 4;
  assert.ok(pixels[at(0.25) + 3] < 5, 'the checkerboard must be visible before playback');
  assert.ok(pixels[at(0.75) + 3] > 250, 'the subject stays opaque');
  const ordinary = await renderUploadVideoThumbnail({ data });
  assert.equal(ordinary?.mime, 'image/jpeg');
  assert.equal(ordinary.extension, 'jpg');
  assert.equal((await sharp(ordinary.data).metadata()).hasAlpha, false);
});
