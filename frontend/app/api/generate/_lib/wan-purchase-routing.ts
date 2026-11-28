import type { PricingSnapshot } from '@/types/engines';
import type { WanPurchaseCanary } from '@/server/video-providers/router';
import { customerPurchaseCeiling, planWanPurchase } from '@/server/video-providers/purchase-router';
import { WAN_3_PROVIDER_ASPECT_RATIOS } from '@/config/fal-engines/wan-3-shared';
import { validateGenerationImageDimensions } from './generation-image-dimensions';
import type { WanRequestFacts } from '@/lib/video-routing/wan-request';

export function buildWanPurchaseDecision(
  params: {
    engineId: string;
    fallbackToFalEnabled: boolean;
    purchaseCanary?: WanPurchaseCanary;
    pricing: PricingSnapshot;
  },
  request: WanRequestFacts
) {
  const ceiling = params.engineId === 'wan-3-prime' ? process.env.WAN_PRIME_PURCHASE_CEILING_USD
    : params.engineId === 'wan-3' && params.purchaseCanary ? process.env.WAN_STANDARD_PURCHASE_CEILING_USD : undefined;
  const configured = ceiling?.trim();
  const serverCap = configured ? Math.floor(Number(configured) * 1e6) : Number.MAX_SAFE_INTEGER;
  const cap = Math.min(serverCap, customerPurchaseCeiling(params.pricing));
  return planWanPurchase(request, {
    ceilingMicros: cap,
    unavailable: params.fallbackToFalEnabled ? {} : { fal: 'Fal fallback disabled' },
  }, params.purchaseCanary, Date.now());
}

/** The provider inherits the original image. A nearest-ratio label or client-supplied metadata cannot prove a fixed format. */
export async function readWanFirstFrameAspectRatio(engineId: string, userId: string, url: string,
  queryFn: <T = unknown>(sql: string, params?: unknown[]) => Promise<T[]>) {
  const result = await validateGenerationImageDimensions({
    engineId, userId, imageUrls: [url], sourceImageUrl: url, deps: { queryFn },
  }).catch(() => null);
  if (!result?.ok || !result.sourceImageDimensions) return;
  const { width, height } = result.sourceImageDimensions;
  return WAN_3_PROVIDER_ASPECT_RATIOS.find(ratio => {
    const [w, h] = ratio.split(':').map(Number);
    return width * h === height * w;
  });
}
