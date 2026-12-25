import sharp from 'sharp';
import { MAX_IMAGE_UPLOAD_PIXELS } from '@/server/uploads/store-image-upload';
import type { BackgroundRemovalStudioBackgroundColor } from '@/types/tools-background-removal';
import { BackgroundRemovalToolError } from './background-removal-errors';

const decode = (bytes: Uint8Array) => sharp(bytes, { limitInputPixels: MAX_IMAGE_UPLOAD_PIXELS, failOn: 'error' });

/** Send a correctly oriented image with EXIF and other private metadata stripped. */
export async function prepareMaskInput(bytes: Uint8Array) {
  return decode(bytes).rotate().toColourspace('srgb').png().toBuffer();
}

/** Use the alpha only. RGB under the transparent pixels in the raw provider PNG
 * may still contain the entire original background. Scrub it before any storage. */
export async function applyBackgroundMask(
  original: Buffer, matte: Uint8Array, color: BackgroundRemovalStudioBackgroundColor
) {
  const { data: pixels, info } = await decode(original).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const mask = decode(matte);
  const meta = await mask.metadata();
  if (channels !== 4 || meta.format !== 'png' || !meta.hasAlpha || meta.width !== width || meta.height !== height
    || (meta.pages ?? 1) !== 1) throw invalidMask();
  const alpha = await mask.extractChannel('alpha').raw().toBuffer();
  let visible = 0;
  let removed = 0;
  for (let index = 0; index < alpha.length; index += 1) {
    const offset = index * 4;
    const coverage = alpha[index];
    const opacity = Math.min(pixels[offset + 3], coverage > 251 ? 255 : coverage);
    if (opacity < 4) {
      pixels.fill(0, offset, offset + 4);
      if (coverage < 4) removed++;
    } else {
      pixels[offset + 3] = opacity;
      if (opacity >= 128) visible++;
    }
  }
  if (!visible || !removed || alpha.length !== width * height) throw invalidMask();
  const output = sharp(pixels, { raw: { width, height, channels: 4 } });
  if (color !== 'Transparent') output.flatten({ background: color === 'Green' ? '#00c352' : color });
  return output.png().toBuffer();
}

function invalidMask() {
  return new BackgroundRemovalToolError('The image cutout could not be verified.', {
    status: 502, code: 'invalid_background_mask',
  });
}
