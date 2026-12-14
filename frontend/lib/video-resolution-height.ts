// Native video delivery tiers only. Keep automatic framing, image sizes and Draft separate.
export function videoResolutionHeight(resolution: unknown): number {
  if (typeof resolution !== 'string') return 0;
  if (/^\d{3,4}p$/i.test(resolution)) return Number.parseInt(resolution, 10);
  if (/^2k$/i.test(resolution)) return 1440;
  if (/^4k$/i.test(resolution)) return 2160;
  return 0;
}
