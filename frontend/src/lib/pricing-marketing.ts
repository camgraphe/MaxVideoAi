import type { EngineCaps } from '@/types/engines';
import { computeCanonicalPublicSnapshot, computeCurrentPublicSnapshot } from '@/server/pricing/quote-public';
import {
  GPT_IMAGE_2_CANONICAL_SIZE_VALUES,
  isGptImage25EngineId,
  type GptImage2Quality,
  type GptImage25Quality,
} from '@/lib/image/gptImage2';

type MemberTier = 'member' | 'plus' | 'pro';

const DEFAULT_DURATION_SEC = 5;
const PREFERRED_RESOLUTIONS = ['720p', '1080p', '4k', '1440p', '768p', '512p'];
const GPT_IMAGE_2_MARKETING_QUALITIES: GptImage2Quality[] = ['low', 'medium', 'high'];
const GPT_IMAGE_2_5_MARKETING_QUALITIES: GptImage25Quality[] = ['low', 'medium', 'high', 'xhigh', 'max'];

function isPerImageEngine(engine: EngineCaps) {
  return engine.pricing?.unit === 'image' || engine.modes.every((mode) => mode === 't2i' || mode === 'i2i');
}

/** Use the advertised 10 s Draft for Kling 4.5 unit labels. A shorter
 * rounded quote would inflate both displayed per-second amounts. */
export function marketingVideoReference(engine: EngineCaps, fallbackDurationSec = DEFAULT_DURATION_SEC): {
  mode?: 't2v'; durationSec: number;
} {
  if (engine.id !== 'kling-v4-5-preview') return { durationSec: fallbackDurationSec };
  return { mode: 't2v', durationSec: Number(engine.modeCaps?.t2v?.duration?.default ?? 10) };
}

function selectMarketingResolutions(resolutions: string[], limit = 3, preferred = PREFERRED_RESOLUTIONS): string[] {
  const normalized = resolutions.filter((value) => value && value !== 'auto');
  if (!normalized.length) return [];
  const byKey = new Map(normalized.map((value) => [value.toLowerCase(), value]));
  const ordered: string[] = [];
  preferred.forEach((key) => {
    const match = byKey.get(key);
    if (match) ordered.push(match);
  });
  normalized.forEach((value) => {
    if (!ordered.includes(value)) ordered.push(value);
  });
  return limit > 0 ? ordered.slice(0, limit) : ordered;
}

export type MarketingPricePoint = {
  resolution: string;
  cents: number;
  currency: string;
  quality?: string;
};

export async function computeMarketingPricePoints(
  engine: EngineCaps,
  options?: { durationSec?: number; memberTier?: MemberTier; limit?: number | null; requireCurrentPolicy?: boolean;
    currentSnapshot?: typeof computeCurrentPublicSnapshot }
): Promise<MarketingPricePoint[]> {
  const hasOnlyImageModes = engine.modes.length > 0 && engine.modes.every((mode) => mode === 't2i' || mode === 'i2i');
  const reference = marketingVideoReference(engine);
  const mode = hasOnlyImageModes && engine.modes.includes('t2i') ? 't2i' : reference.mode;
  // Marketing has no owned source images, so edit-only/reference-required
  // engines cannot supply a reference-free image scenario here.
  if (hasOnlyImageModes && !mode) return [];
  if (mode && engine.inputSchema?.required?.some((field) =>
    field.type === 'image' && (!field.modes?.length || field.modes.includes(mode))
  )) return [];
  const durationSec = isPerImageEngine(engine) ? 1 : options?.durationSec ?? reference.durationSec;
  const memberTier = options?.memberTier ?? 'member';
  const resolutionLimit = options?.limit === null ? 0 : options?.limit ?? 3;
  const resolutions =
    engine.id === 'gpt-image-2' || isGptImage25EngineId(engine.id)
      ? [...GPT_IMAGE_2_CANONICAL_SIZE_VALUES]
      : selectMarketingResolutions(engine.resolutions ?? [], resolutionLimit, reference.mode ? engine.resolutions : undefined);
  if (!resolutions.length) return [];
  const qualities: Array<GptImage25Quality | undefined> = isGptImage25EngineId(engine.id)
    ? GPT_IMAGE_2_5_MARKETING_QUALITIES
    : engine.id === 'gpt-image-2'
      ? GPT_IMAGE_2_MARKETING_QUALITIES
      : [undefined];

  const points: MarketingPricePoint[] = [];
  for (const resolution of resolutions) {
    for (const quality of qualities) {
      try {
        const snapshot = await (options?.requireCurrentPolicy ? options.currentSnapshot ?? computeCurrentPublicSnapshot : computeCanonicalPublicSnapshot)({
          engine,
          durationSec,
          resolution,
          membershipTier: memberTier,
          quality,
          ...(mode ? { mode } : {}),
        });
        const units = isPerImageEngine(engine)
          ? durationSec
          : typeof snapshot.base.seconds === 'number'
            ? snapshot.base.seconds
            : durationSec;
        if (!units) continue;
        const unitCents = snapshot.totalCents / units;
        points.push({
          resolution,
          quality,
          cents: unitCents,
          currency: snapshot.currency ?? 'USD',
        });
      } catch {
        // ignore pricing failures for marketing surfaces
      }
    }
  }
  return points;
}

export type MarketingPriceRange = {
  currency: string;
  min: MarketingPricePoint;
  max: MarketingPricePoint;
};

export async function computeMarketingPriceRange(
  engine: EngineCaps,
  options?: { durationSec?: number; memberTier?: MemberTier; limit?: number | null; requireCurrentPolicy?: boolean;
    currentSnapshot?: typeof computeCurrentPublicSnapshot }
): Promise<MarketingPriceRange | null> {
  const points = await computeMarketingPricePoints(engine, options);
  if (!points.length) return null;
  const sorted = [...points].sort((a, b) => a.cents - b.cents);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  return {
    currency: min.currency,
    min,
    max,
  };
}
