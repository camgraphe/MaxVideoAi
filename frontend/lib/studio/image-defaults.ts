import { gptImage26PixelSize, gptImage26SizeMatchesRatio } from '@/lib/image/gptImage26Dimensions';

export const STUDIO_DEFAULT_IMAGE_MODEL_ID = 'gpt-image-2-6-flare';

/** Studio briefs use ratios, but both the estimate and the quote need the same exact pixels. */
export function studioGpt26Resolution(
  resolutions: readonly string[],
  settings: { resolution?: unknown; imageWidth?: unknown; imageHeight?: unknown },
  ratio: string,
  fallback: string,
): string | null {
  const hasDimensions = settings.imageWidth !== undefined || settings.imageHeight !== undefined;
  try {
    let resolution = settings.resolution;
    if (resolution == null) {
      if (hasDimensions) resolution = 'custom';
      else if (ratio === 'auto') resolution = fallback;
      else resolution = resolutions.find(value => {
        if (value === 'custom' || value === 'auto') return false;
        const size = gptImage26PixelSize(value);
        return size && gptImage26SizeMatchesRatio(size, ratio);
      });
    }
    if (typeof resolution !== 'string' || !resolutions.includes(resolution)) return null;
    const pixels = gptImage26PixelSize(resolution, hasDimensions
      ? { width: Number(settings.imageWidth), height: Number(settings.imageHeight) } : undefined);
    if (hasDimensions && (!pixels || pixels.width !== settings.imageWidth || pixels.height !== settings.imageHeight)) return null;
    if (ratio !== 'auto' && (!pixels || !gptImage26SizeMatchesRatio(pixels, ratio))) return null;
    return resolution;
  } catch {
    return null;
  }
}
