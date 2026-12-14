// Native video delivery tiers only. Keep automatic framing, image sizes and Draft separate.
export function videoResolutionHeight(resolution: unknown): number {
  if (typeof resolution !== 'string') return 0;
  if (/^\d{3,4}p$/i.test(resolution)) return Number.parseInt(resolution, 10);
  if (/^2k$/i.test(resolution)) return 1440;
  if (/^4k$/i.test(resolution)) return 2160;
  return 0;
}

/** Native preview tiers for new, unpriced requests. The caller validates its own controls and duration. */
export function videoPreviewTiers(mode: string, resolutions: readonly string[], initial: unknown): string[] {
  if (!['t2v', 'i2v', 'i2v_standard', 'fl2v', 'ref2v'].includes(mode)) return [];
  const current = videoResolutionHeight(initial);
  if (current <= 480) return [];
  return resolutions
    .map(resolution => ({ resolution, height: videoResolutionHeight(resolution) }))
    .filter(({ height }) => height >= 480 && height < current && height < 1080)
    .sort((a, b) => a.height - b.height)
    .map(({resolution}) => resolution);
}
