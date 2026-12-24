import sharp from 'sharp';
import { getUpscaleToolEngine } from '@/config/tools-upscale-engines';
import { createBoundedMediaDownloader } from '@/server/bounded-media-download';
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_PIXELS } from '@/server/uploads/store-image-upload';
import { resolveUpscaleMode } from '@/lib/tools-upscale';
import { toolFailureMessage } from '@/lib/toolbox/errors';
import type { UpscaleMode } from '@/types/tools-upscale';
import { requireActiveUpscale, UpscaleToolError } from './upscale-errors';

const readImage = createBoundedMediaDownloader({
  accepted: ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/bmp', 'application/octet-stream'],
  maxBytes: MAX_IMAGE_UPLOAD_BYTES,
});
const active = new Set<string>();

type Input = { mediaUrl: string; engineId?: string; mode?: UpscaleMode; imageWidth?: number | null; imageHeight?: number | null };

/** Read the original for format-sensitive or resolution-sensitive methods only.
 * Never infer a PNG from the URL, a display derivative or a browser MIME hint. */
export async function inspectUpscaleImage(input: Input, account: string, download = readImage) {
  const engine = getUpscaleToolEngine(input.engineId, 'image');
  requireActiveUpscale(engine, input.engineId);
  const pngOnly = engine.id === 'recraft-crisp';
  const byTarget = resolveUpscaleMode(engine, input.mode) === 'target';
  if (!pngOnly && !byTarget) return { imageWidth: input.imageWidth, imageHeight: input.imageHeight };
  if (active.has(account) || active.size >= 2) throw new UpscaleToolError('Retry the image inspection.', { status: 429 });
  active.add(account);
  try {
    const { bytes } = await download({ file_id: 'upscale-image', download_url: input.mediaUrl });
    const data = await sharp(bytes, { limitInputPixels: MAX_IMAGE_UPLOAD_PIXELS }).metadata();
    if (!data.width || !data.height || (data.pages ?? 1) !== 1) throw new Error('Unsupported image.');
    if (pngOnly && data.format !== 'png') {
      throw new UpscaleToolError(toolFailureMessage('UPSCALE_PNG_REQUIRED', 'en'), { status: 422, code: 'UPSCALE_PNG_REQUIRED' });
    }
    const display = data.autoOrient ?? data;
    return { imageWidth: display.width, imageHeight: display.height };
  } catch (error) {
    if (error instanceof UpscaleToolError) throw error;
    throw new UpscaleToolError(toolFailureMessage('UPSCALE_IMAGE_UNREADABLE', 'en'), { status: 422, code: 'UPSCALE_IMAGE_UNREADABLE' });
  } finally {
    active.delete(account);
  }
}
