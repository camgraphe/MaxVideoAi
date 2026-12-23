import { getUpscaleToolEngine } from '@/config/tools-upscale-engines';
import { UPSCALE_VIDEO_DEFAULT_PRICE_MULTIPLIER, validateToolPriceMultiplier } from '@/lib/tools-dynamic-pricing';
import type {
  UpscaleMediaType,
  UpscaleMode,
  UpscaleOutputFormat,
  UpscaleTargetResolution,
  UpscaleToolEngineId,
  UpscaleToolEngineDefinition,
} from '@/types/tools-upscale';

export const UPSCALE_VIDEO_DEFAULT_FPS = 30;
export const UPSCALE_VIDEO_DYNAMIC_MARGIN_MULTIPLIER = UPSCALE_VIDEO_DEFAULT_PRICE_MULTIPLIER;
export const UPSCALE_OUTPUT_IMAGE_FETCH_TIMEOUT_MS = 20_000;
export const UPSCALE_OUTPUT_VIDEO_MIN_FETCH_TIMEOUT_MS = 60_000;
export const UPSCALE_OUTPUT_VIDEO_MAX_FETCH_TIMEOUT_MS = 10 * 60_000;
export const UPSCALE_OUTPUT_VIDEO_FETCH_TIMEOUT_PER_SECOND_MS = 4_000;

const TARGET_RESOLUTION_HEIGHT: Record<UpscaleTargetResolution, number> = {
  '720p': 720,
  '1080p': 1080,
  '1440p': 1440,
  '2160p': 2160,
};

export function clampUpscaleFactor(engine: UpscaleToolEngineDefinition, value?: number | null): number {
  const fallback = engine.defaultUpscaleFactor;
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  return engine.supportedUpscaleFactors.includes(rounded) ? rounded : fallback;
}

export function resolveUpscaleMode(engine: UpscaleToolEngineDefinition, value?: string | null): UpscaleMode {
  return (value === 'target' || value === 'factor') && engine.supportedModes.includes(value) ? value : engine.defaultMode;
}

export function resolveUpscaleTargetResolution(
  engine: UpscaleToolEngineDefinition,
  value?: string | null
): UpscaleTargetResolution {
  const fallback = engine.defaultTargetResolution ?? '1080p';
  return engine.supportedTargetResolutions?.includes(value as UpscaleTargetResolution)
    ? (value as UpscaleTargetResolution)
    : fallback;
}

export function resolveUpscaleOutputFormat(
  engine: UpscaleToolEngineDefinition,
  value?: string | null
): UpscaleOutputFormat {
  return engine.supportedOutputFormats.includes(value as UpscaleOutputFormat)
    ? (value as UpscaleOutputFormat)
    : engine.defaultOutputFormat;
}

export function getTargetResolutionHeight(value: UpscaleTargetResolution): number {
  return TARGET_RESOLUTION_HEIGHT[value];
}

export type UpscaleSize = { width: number; height: number; sourceWidth: number; sourceHeight: number };

/** A projected size for the estimate, never a promise about reconstructed detail. */
export function projectUpscaleSize({
  engine, width, height, mode, targetResolution, factor,
}: {
  engine: UpscaleToolEngineDefinition;
  width?: number | null;
  height?: number | null;
  mode?: UpscaleMode | null;
  targetResolution?: UpscaleTargetResolution | null;
  factor?: number | null;
}) {
  if (!width || !height || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) return null;
  const target = resolveUpscaleMode(engine, mode) === 'target' && targetResolution;
  const scale = target ? getTargetResolutionHeight(target) / Math.min(width, height) : clampUpscaleFactor(engine, factor);
  if (scale <= 1) return { error: engine.mediaType === 'video' ? 'UPSCALE_TARGET_NOT_LARGER' : 'UPSCALE_IMAGE_NOT_LARGER' } as const;
  // This method takes a factor, even when the editor asks for a resolution.
  if (engine.id === 'topaz-video' && scale > 4) return { error: 'UPSCALE_TARGET_TOO_LARGE' } as const;
  const size: UpscaleSize = { sourceWidth: width, sourceHeight: height, width: Math.round(width * scale), height: Math.round(height * scale) };
  return { size, scale };
}

export function estimateImageUpscaleCostUsd(params: {
  engineId: UpscaleToolEngineId;
  width?: number | null;
  height?: number | null;
  factor?: number | null;
  mode?: UpscaleMode;
  targetResolution?: UpscaleTargetResolution;
}): number {
  const engine = getUpscaleToolEngine(params.engineId, 'image');
  if (typeof engine.providerPriceUsd.perImage === 'number') {
    return engine.providerPriceUsd.perImage;
  }
  const sourcePixels =
    typeof params.width === 'number' && typeof params.height === 'number' && params.width > 0 && params.height > 0
      ? params.width * params.height
      : 1_000_000;
  const factor = projectUpscaleSize({ ...params, engine })?.scale ?? clampUpscaleFactor(engine, params.factor);
  const outputMegapixels = (sourcePixels * factor * factor) / 1_000_000;
  return Number(Math.max(0.001, outputMegapixels * (engine.providerPriceUsd.perMegapixel ?? 0.001)).toFixed(4));
}

export function estimateVideoUpscaleCostUsd(params: {
  engineId: UpscaleToolEngineId;
  width: number;
  height: number;
  durationSec: number;
  fps?: number | null;
  mode?: UpscaleMode | null;
  targetResolution?: UpscaleTargetResolution | null;
  factor?: number | null;
}): { costUsd: number; frames: number; outputMegapixels: number } {
  const engine = getUpscaleToolEngine(params.engineId, 'video');
  const mode = resolveUpscaleMode(engine, params.mode);
  const targetResolution = mode === 'target' ? resolveUpscaleTargetResolution(engine, params.targetResolution) : null;
  const durationSec = Math.max(1, Math.ceil(params.durationSec));
  const fps = Math.max(1, Math.round(params.fps ?? UPSCALE_VIDEO_DEFAULT_FPS));
  const frames = durationSec * fps;
  const sourcePixels = Math.max(1, params.width * params.height);
  const targetHeight = targetResolution ? getTargetResolutionHeight(targetResolution) : null;
  const targetScale = targetHeight ? Math.max(1, targetHeight / Math.min(params.width, params.height)) : null;
  const factor = targetScale ?? clampUpscaleFactor(engine, params.factor);
  const outputMegapixels = (sourcePixels * factor * factor * frames) / 1_000_000;
  const perSecond = targetResolution ? engine.providerPriceUsd.perSecondByResolution?.[targetResolution] : null;
  const costUsd =
    typeof perSecond === 'number'
      ? perSecond * durationSec
      : outputMegapixels * ((engine.providerPriceUsd.perVideoMegapixelFrame ?? 0.001 / 1_000_000) * 1_000_000);
  return {
    costUsd: Number(Math.max(0.01, costUsd).toFixed(4)),
    frames,
    outputMegapixels: Number(outputMegapixels.toFixed(4)),
  };
}

export type UpscaleVideoPricingMetadata = {
  width: number;
  height: number;
  durationSec: number;
  fps?: number | null;
};

export type UpscalePricingPreview = {
  totalCents: number | null;
  currency: string;
  ready: boolean;
  estimate: {
    megapixels?: number | null;
    frames?: number | null;
    durationSec?: number | null;
  } | null;
};

export function buildUpscalePricingPreview(params: {
  mediaType: UpscaleMediaType;
  engineId: UpscaleToolEngineId;
  unitPriceCents?: number | null;
  currency?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  videoMetadata?: UpscaleVideoPricingMetadata | null;
  mode?: UpscaleMode | null;
  targetResolution?: UpscaleTargetResolution | null;
  upscaleFactor?: number | null;
  priceMultiplier?: number;
}): UpscalePricingPreview {
  const unitPriceCents =
    typeof params.unitPriceCents === 'number' && Number.isFinite(params.unitPriceCents)
      ? Math.max(0, Math.round(params.unitPriceCents))
      : null;
  const currency = typeof params.currency === 'string' && params.currency.trim() ? params.currency.trim().toUpperCase() : 'USD';

  const engine = getUpscaleToolEngine(params.engineId, params.mediaType);
  const projected = projectUpscaleSize({
    engine, mode: params.mode, targetResolution: params.targetResolution, factor: params.upscaleFactor,
    width: params.mediaType === 'image' ? params.imageWidth : params.videoMetadata?.width,
    height: params.mediaType === 'image' ? params.imageHeight : params.videoMetadata?.height,
  });
  if (projected?.error) return { totalCents: null, currency, ready: false, estimate: null };

  if (params.mediaType === 'image') {
    return {
      totalCents: unitPriceCents,
      currency,
      ready: typeof unitPriceCents === 'number',
      estimate: null,
    };
  }

  const metadata = params.videoMetadata;
  if (
    !metadata ||
    metadata.width <= 0 ||
    metadata.height <= 0 ||
    metadata.durationSec <= 0 ||
    typeof unitPriceCents !== 'number'
  ) {
    return {
      totalCents: unitPriceCents,
      currency,
      ready: false,
      estimate: null,
    };
  }

  const estimate = estimateVideoUpscaleCostUsd({
    engineId: params.engineId,
    width: metadata.width,
    height: metadata.height,
    durationSec: metadata.durationSec,
    fps: metadata.fps,
    mode: params.mode,
    targetResolution: params.targetResolution,
    factor: params.upscaleFactor,
  });
  const multiplier = validateToolPriceMultiplier(params.priceMultiplier ?? UPSCALE_VIDEO_DYNAMIC_MARGIN_MULTIPLIER);
  const dynamicCents = Math.max(1, Math.ceil(estimate.costUsd * 100 * multiplier));

  return {
    totalCents: Math.max(unitPriceCents, dynamicCents),
    currency,
    ready: true,
    estimate: {
      megapixels: estimate.outputMegapixels,
      frames: estimate.frames,
      durationSec: metadata.durationSec,
    },
  };
}

export function resolveUpscaleOutputFetchTimeoutMs(params: {
  mediaType: UpscaleMediaType;
  durationSec?: number | null;
}): number {
  if (params.mediaType !== 'video') return UPSCALE_OUTPUT_IMAGE_FETCH_TIMEOUT_MS;
  const durationSec =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec) && params.durationSec > 0
      ? Math.ceil(params.durationSec)
      : 1;
  return Math.min(
    UPSCALE_OUTPUT_VIDEO_MAX_FETCH_TIMEOUT_MS,
    Math.max(UPSCALE_OUTPUT_VIDEO_MIN_FETCH_TIMEOUT_MS, durationSec * UPSCALE_OUTPUT_VIDEO_FETCH_TIMEOUT_PER_SECOND_MS)
  );
}

export function isUpscaleMediaType(value: unknown): value is UpscaleMediaType {
  return value === 'image' || value === 'video';
}
