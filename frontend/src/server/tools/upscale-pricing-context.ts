import { computeBillingProductSnapshot, repriceCanonicalFixedProductSnapshot } from '@/lib/billing-products';
import {
  estimateImageUpscaleCostUsd,
  estimateVideoUpscaleCostUsd,
  projectUpscaleSize,
  type UpscaleSize,
} from '@/lib/tools-upscale';
import { resolveDynamicToolPriceMultiplier } from '@/lib/tools-dynamic-pricing';
import type { PricingSnapshot } from '@/types/engines';
import type { UpscaleToolEngineDefinition, UpscaleToolRequest } from '@/types/tools-upscale';
import {
  UPSCALE_SURFACE,
  type VideoMetadata,
} from './upscale-request-utils';
import { toolFailureMessage } from '@/lib/toolbox/errors';
import { UpscaleToolError } from './upscale-errors';

export type UpscalePricingEstimate = {
  megapixels?: number | null;
  frames?: number | null;
  durationSec?: number | null;
};

type ResolveUpscalePricingContextInput = {
  billingProductKey: string;
  engine: UpscaleToolEngineDefinition;
  input: Pick<UpscaleToolRequest, 'imageHeight' | 'imageWidth' | 'mediaType' | 'mode'>;
  targetResolution: UpscaleToolRequest['targetResolution'];
  upscaleFactor: number;
  videoMetadata: VideoMetadata | null;
};

export async function resolveUpscalePricingContext({
  billingProductKey,
  engine,
  input,
  targetResolution,
  upscaleFactor,
  videoMetadata,
}: ResolveUpscalePricingContextInput): Promise<{
  pricing: PricingSnapshot;
  pricingEstimate: UpscalePricingEstimate;
  size?: UpscaleSize;
}> {
  const projection = projectUpscaleSize({
    engine, mode: input.mode, targetResolution, factor: upscaleFactor,
    width: input.mediaType === 'video' ? videoMetadata?.width : input.imageWidth,
    height: input.mediaType === 'video' ? videoMetadata?.height : input.imageHeight,
  });
  if (projection?.error) {
    throw new UpscaleToolError(toolFailureMessage(projection.error, 'en'), { status: 422, code: projection.error });
  }
  try {
    let pricing = await computeBillingProductSnapshot({
      productKey: billingProductKey,
      quantity: 1,
      engineId: engine.id,
    });

    if (input.mediaType === 'video' && videoMetadata) {
      const estimate = estimateVideoUpscaleCostUsd({
        engineId: engine.id,
        width: videoMetadata.width,
        height: videoMetadata.height,
        durationSec: videoMetadata.durationSec,
        fps: videoMetadata.fps,
        mode: input.mode,
        targetResolution,
        factor: upscaleFactor,
      });
      const multiplier = resolveDynamicToolPriceMultiplier(billingProductKey, pricing.meta);
      if (multiplier == null) throw new Error('Dynamic upscale billing product is unsupported');
      const dynamicCents = Math.max(1, Math.ceil(estimate.costUsd * 100 * multiplier));
      const dynamicFloorCents = pricing.totalCents;
      pricing = repriceCanonicalFixedProductSnapshot(pricing, dynamicCents, {
        ...(dynamicCents > dynamicFloorCents
          ? { pricingModel: 'dynamic-upscale-video', dynamicFloorCents }
          : {}),
        surface: UPSCALE_SURFACE,
        billingProductKey,
        providerEstimateUsd: estimate.costUsd,
        dynamicMultiplier: multiplier,
        videoMetadata,
      });
      return {
        pricing,
        size: projection?.size,
        pricingEstimate: {
          megapixels: estimate.outputMegapixels,
          frames: estimate.frames,
          durationSec: videoMetadata.durationSec,
        },
      };
    }

    const estimateCostUsd = estimateImageUpscaleCostUsd({
      engineId: engine.id,
      width: input.imageWidth,
      height: input.imageHeight,
      mode: input.mode,
      targetResolution,
      factor: upscaleFactor,
    });
    pricing.meta = {
      ...(pricing.meta ?? {}),
      surface: UPSCALE_SURFACE,
      billingProductKey,
      providerEstimateUsd: estimateCostUsd,
    };

    return {
      pricing,
      size: projection?.size,
      pricingEstimate: {
        megapixels: projection?.size ? Number(((projection.size.width * projection.size.height) / 1_000_000).toFixed(4)) : null,
      },
    };
  } catch (error) {
    throw new UpscaleToolError('Unable to compute upscale pricing.', {
      status: 500,
      code: 'pricing_error',
      detail: error instanceof Error ? error.message : error,
    });
  }
}
