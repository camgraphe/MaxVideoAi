import { isNewSeedreamEngineId } from '@/lib/image/seedream-pricing';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';
import type { AppLocale } from '@/i18n/locales';
import type { PublicModelQuoteInput } from '@/lib/pricing-public-model-contract';
import { localePathnames } from '@/i18n/locales';
import { listFalEngines, type FalEngineEntry } from '@/config/falEngines';
import { listAngleToolEngines } from '@/config/tools-angle-engines';
import { listUpscaleToolEngines } from '@/config/tools-upscale-engines';
import type { EngineCaps, Mode, Resolution } from '@/types/engines';
import { CHARACTER_FORMAT_OPTIONS } from '@/lib/character-builder';
import type { AudioPackId, AudioVoiceMode } from '@/lib/audio-generation';
import type { GptImage2Quality } from '@/lib/image/gptImage2';
import { isGptImageFamilyEngineId } from '@/lib/image/gptImage2';
import { supportsImageGeneration, supportsVideoGeneration } from '@/lib/models/catalog';
import { buildCanonicalCompareSlug, isPublishedComparisonSlug } from '@/lib/compare-hub/data';
import {
  buildFixedPublicProductFacts,
  buildPublicPricingFacts,
} from '@/lib/pricing-public-facts';
import {
  quotePublicAudioPricingSnapshot,
  quotePublicPricing,
  scalePublicPricingQuote,
} from '@/lib/pricing-public-quote';
import { getLumaRay2BasePriceUsd } from '@/lib/luma-ray2-pricing-config';
import { isLumaAgentsImageEngineId, isLumaRay32EngineId, type LumaAgentsImageMode } from '@/lib/luma-agents';
import { buildSlugMap, type LocalizedSlugKey } from '@/lib/i18nSlugs';
import { formatCurrencyForLocale } from './pricingPageContent';
import { getPricingHubCopy } from './pricingHubCopy';

const FALLBACK_CURRENCY = 'USD';

const PRICING_DISPLAY_MODEL_ORDER = [
  'seedance-2-0',
  'seedance-2-0-fast',
  'dreamina-seedance-2-0-mini',
  'kling-3-turbo-pro',
  'kling-3-turbo-standard',
  'kling-3-pro',
  'kling-3-4k',
  'kling-3-standard',
  'veo-3-1',
  'veo-3-1-fast',
  'gemini-omni-flash',
  'veo-3-1-lite',
  'happy-horse-1-1',
  'ltx-2-5-pro',
  'ltx-2-5-fast',
  'ltx-2-3-fast',
  'ltx-2-3-pro',
  'wan-3-prime',
  'wan-3',
  'wan-2-6',
  'grok-imagine-video-1-5',
  'flux-3-max',
  'flux-3',
  'flux-3-draft',
  'minimax-h3',
  'minimax-h3-max',
  'minimax-hailuo-02-text',
  'luma-ray-2',
  'luma-ray-2-flash',
  'luma-ray-3-2',
  'happy-horse-1-0',
] as const;

const PRICING_DISPLAY_FAMILY_ORDER = [
  'seedance',
  'kling',
  'veo',
  'happy-horse',
  'ltx',
  'wan',
  'grok',
  'flux',
  'hailuo',
  'luma',
] as const;
const PRICING_FAMILY_VARIANT_ORDER: Readonly<Record<string, readonly string[]>> = {
  kling: ['kling-3-turbo-pro', 'kling-3-turbo-standard', 'kling-3-pro', 'kling-3-standard', 'kling-3-4k'],
  veo: ['veo-3-1', 'veo-3-1-fast', 'gemini-omni-flash', 'veo-3-1-lite'],
  hailuo: ['minimax-h3', 'minimax-h3-max', 'minimax-hailuo-02-text'],
  ltx: ['ltx-2-5-pro', 'ltx-2-5-fast', 'ltx-2-3', 'ltx-2-3-fast'],
  wan: ['wan-3-prime', 'wan-3', 'wan-2-6'],
  grok: ['grok-imagine-video-1-5'],
  flux: ['flux-3-max', 'flux-3', 'flux-3-draft'],
};
const PRICING_DISPLAY_MODEL_RANK = new Map<string, number>(
  PRICING_DISPLAY_MODEL_ORDER.map((slug, index) => [slug, index] as const)
);
const PRICING_DISPLAY_FAMILY_RANK = new Map<string, number>(
  PRICING_DISPLAY_FAMILY_ORDER.map((family, index) => [family, index] as const)
);
const LOCALIZED_BASE_SLUGS: Record<
  Extract<LocalizedSlugKey, 'models' | 'gallery' | 'compare' | 'pricing'>,
  Record<AppLocale, string>
> = {
  models: buildSlugMap('models'),
  gallery: buildSlugMap('gallery'),
  compare: buildSlugMap('compare'),
  pricing: buildSlugMap('pricing'),
};

export type VideoPriceScenario = {
  id: string;
  label: string;
  subLabel: string;
  resolution: Resolution;
  durationSec: number | null;
  audio: boolean;
  mode?: Mode;
  referenceImageCount?: number;
};

export type ImagePriceScenario = {
  id: string;
  resolution: string;
  quality?: GptImage2Quality;
  mode?: LumaAgentsImageMode;
  referenceImageCount?: number;
  quantity?: number;
};

export const VIDEO_PRICE_PRESETS = [
  { id: 'entry-route', label: 'Entry route', subLabel: 'Native', resolution: '720p', durationSec: null, audio: false },
  { id: '5s-720p', label: '5s 720p', subLabel: 'Draft', resolution: '720p', durationSec: 5, audio: false },
  { id: '10s-720p', label: '10s 720p', subLabel: 'Preview', resolution: '720p', durationSec: 10, audio: false },
  { id: '8s-1080p', label: '8s 1080p', subLabel: 'Premium', resolution: '1080p', durationSec: 8, audio: false },
  { id: '10s-1080p', label: '10s 1080p', subLabel: 'Standard', resolution: '1080p', durationSec: 10, audio: false },
  {
    id: '10s-1080p-audio',
    label: '10s + audio',
    subLabel: 'Narrative',
    resolution: '1080p',
    durationSec: 10,
    audio: true,
  },
  { id: '4k-route', label: '4K output', subLabel: 'Native / route', resolution: '4k', durationSec: null, audio: false },
] as const satisfies readonly VideoPriceScenario[];

export type VideoPricePreset = (typeof VIDEO_PRICE_PRESETS)[number];
export type VideoPricePresetId = VideoPricePreset['id'];

export const DEFAULT_VIDEO_PRICE_PRESET_ID: VideoPricePresetId = '10s-1080p';

const PRICING_HIGHLIGHT_EXCLUDED_ENGINE_IDS = new Set(['seedance-1-5-pro']);

export type PricingHubLink = {
  href: string;
  label: string;
};

export type PresetQuote = {
  status: 'exact' | 'unsupported' | 'closest' | 'live_quote';
  amountCents?: number;
  display?: string;
  note?: string;
  rateDisplay?: string;
  closest?: {
    label: string;
    amountCents: number;
    display: string;
  };
  sortValue?: number;
  isCheapest?: boolean;
};

export type VideoPricingRow = {
  id: string;
  anchorId: string;
  family: string;
  engineIcon: {
    id: string;
    label: string;
    brandId?: string;
  };
  engineName: string;
  modelHref?: string;
  variant: string | null;
  pricingGroup: 'recommended' | 'legacy';
  highlightEligible: boolean;
  notes: string[];
  links: PricingHubLink[];
  limitsLabel: string;
  quotes: Record<VideoPricePresetId, PresetQuote>;
  sortValue: number;
};

export type VideoPricingHighlight = {
  label: string;
  value: string;
  href?: string;
  featured?: { engineName: string; price: string; intent: string };
  /** Static description only. No engine, amount or row can be inferred from it. */
  unquotedScenario?: { intent: string; settings: string; status: string };
};

export type VideoPricingMatrixData = {
  presets: readonly VideoPricePreset[];
  rows: VideoPricingRow[];
  highlights: VideoPricingHighlight[];
};

export type PopularPriceCheckRow = {
  id: string;
  priceCheck: string;
  engine: string;
  price: string;
  link: PricingHubLink;
};

export type ImagePricingRow = {
  id: string;
  anchorId: string;
  engine: string;
  modelHref?: string;
  standardImage: string;
  highQualityImage: string;
  reference: string;
  sizes: string;
  links: PricingHubLink[];
};

export type AudioPricingRow = {
  id: string;
  anchorId: string;
  mode: string;
  thirtySeconds: string;
  sixtySeconds: string;
  oneTwentySeconds: string;
  voiceClone: string;
  links: PricingHubLink[];
};

export type ToolPricingRow = {
  id: string;
  anchorId: string;
  tool: string;
  standardOutput: string;
  proOutput: string;
  bestUsedBefore: string;
  links: PricingHubLink[];
};

export type OtherSurfacePricingData<AudioRow = AudioPricingRow> = {
  imageRows: ImagePricingRow[];
  audioRows: AudioRow[];
  toolRows: ToolPricingRow[];
  recastExamples?: Array<{ outputSeconds: number; sourceSeconds: number; price720: string; price1080: string }>;
};

export type PricingHubData<AudioRow = AudioPricingRow> = {
  video: VideoPricingMatrixData;
  popularChecks: PopularPriceCheckRow[];
  otherSurfaces: OtherSurfacePricingData<AudioRow>;
};

type AudioRateMode = 'default' | 'audio_off';

function formatPrice(locale: AppLocale, cents: number | null | undefined, currency = FALLBACK_CURRENCY) {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return getPricingHubCopy(locale).liveQuote;
  return formatCurrencyForLocale(locale, currency, cents / 100);
}

function formatRateDisplay(locale: AppLocale, cents: number | null | undefined, currency = FALLBACK_CURRENCY) {
  const price = formatPrice(locale, cents, currency);
  const copy = getPricingHubCopy(locale);
  return price === copy.liveQuote ? price : copy.quote.perSecond(price);
}

function formatCompactSeconds(locale: AppLocale, seconds: number) {
  return locale === 'en' ? `${seconds}s` : `${seconds} s`;
}

function anchorFromSlug(slug: string) {
  return `${slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-pricing`;
}

export function isPricingDiscoveryEntry(entry: FalEngineEntry) {
  if (entry.availability !== 'available' && entry.availability !== 'limited') return false;
  if (entry.lifecycle !== 'current' && entry.lifecycle !== 'legacy') return false;
  return entry.surfaces.pricing.includeInEstimator === true;
}

function collectFields(engine: EngineCaps) {
  return [...(engine.inputSchema?.required ?? []), ...(engine.inputSchema?.optional ?? [])];
}

function parseDurationValue(value: number | string | undefined) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function selectedPricingMode(entry: FalEngineEntry, mode?: Mode) {
  return mode ?? (entry.engine.modes.includes('t2v') ? 't2v' : entry.engine.modes[0]);
}

function collectDurationOptions(entry: FalEngineEntry, mode?: Mode): number[] | null {
  const selected = selectedPricingMode(entry, mode);
  const duration = entry.engine.modeCaps?.[selected]?.duration
    ?? entry.modes.find((item) => item.mode === selected)?.ui.duration;
  const field = collectFields(entry.engine).find(
    (item) => item.id === 'duration' && (!item.modes?.length || item.modes.includes(selected))
  );
  const numeric = (values: Array<number | string>) => values.map(parseDurationValue)
    .filter((value): value is number => value != null && value > 0);
  const fieldOptions = field?.values ? numeric(field.values) : null;
  const modeOptions = duration && 'options' in duration ? numeric(duration.options) : null;
  // Mode and configured schema restrictions intersect; another mode cannot add a duration.
  const options = modeOptions
    ? modeOptions.filter((value) => !fieldOptions || fieldOptions.includes(value))
    : fieldOptions;
  return options
    ? [...new Set(options)].filter((value) => value <= getEngineMaxDurationSec(entry)).sort((a, b) => a - b)
    : null;
}

function getEngineMaxDurationSec(entry: FalEngineEntry) {
  return Math.min(entry.engine.maxDurationSec, entry.engine.pricingDetails?.maxDurationSec ?? entry.engine.maxDurationSec);
}

function resolveDurationSupport(entry: FalEngineEntry, requestedDurationSec: number | null, locale: AppLocale, mode?: Mode) {
  const copy = getPricingHubCopy(locale);
  if (requestedDurationSec == null) return { supported: true, durationSec: null, note: null as string | null };
  const options = collectDurationOptions(entry, mode);
  if (options) {
    if (!options.length) return { supported: false, durationSec: null, note: copy.quote.unsupported };
    if (options.includes(requestedDurationSec)) {
      return { supported: true, durationSec: requestedDurationSec, note: null as string | null };
    }
    const maxOption = Math.max(...options);
    const minOption = Math.min(...options);
    const closest = options.reduce((best, option) =>
      Math.abs(option - requestedDurationSec) < Math.abs(best - requestedDurationSec) ? option : best
    );
    if (maxOption < requestedDurationSec) {
      return { supported: false, durationSec: closest, note: copy.quote.maxDuration(maxOption) };
    }
    if (minOption > requestedDurationSec) {
      return { supported: false, durationSec: closest, note: copy.quote.minDuration(minOption) };
    }
    return { supported: false, durationSec: closest, note: copy.quote.durationsOnly(options.slice(0, 3)) };
  }
  const maxDurationSec = getEngineMaxDurationSec(entry);
  if (requestedDurationSec <= maxDurationSec) {
    return { supported: true, durationSec: requestedDurationSec, note: null as string | null };
  }
  return { supported: false, durationSec: maxDurationSec, note: copy.quote.maxDuration(maxDurationSec) };
}

function chooseFourKDuration(entry: FalEngineEntry, mode?: Mode) {
  const options = collectDurationOptions(entry, mode);
  const preferred = [10, 8, 5];
  const exactPreferred = preferred.find((duration) => options?.includes(duration));
  if (exactPreferred != null) return exactPreferred;
  if (options) {
    return options.find((duration) => duration >= 5) ?? options[0] ?? null;
  }
  const maxDurationSec = getEngineMaxDurationSec(entry);
  if (maxDurationSec >= 10) return 10;
  if (maxDurationSec >= 8) return 8;
  if (maxDurationSec >= 5) return 5;
  return maxDurationSec > 0 ? maxDurationSec : null;
}

function chooseEntryDuration(entry: FalEngineEntry, mode?: Mode) {
  const options = collectDurationOptions(entry, mode);
  const preferred = [10, 8, 5, 6, 12, 15, 4];
  const exactPreferred = preferred.find((duration) => options?.includes(duration));
  if (exactPreferred != null) return exactPreferred;
  if (options) return options[0] ?? null;
  const maxDurationSec = getEngineMaxDurationSec(entry);
  return maxDurationSec > 0 ? Math.min(maxDurationSec, 10) : null;
}

function chooseEntryResolution(engine: EngineCaps) {
  const resolutions = engine.resolutions.map(String);
  // Show the lower-priced Preview alongside the existing 1080p presets.
  if (engine.id === 'kling-v4-5-preview' && resolutions.includes('480p')) return '480p';
  const preferred = ['720p', '768p', '1080p', '480p', '540p', '512p', '4k'];
  const normalized = new Map(resolutions.map((resolution) => [resolution.toLowerCase(), resolution]));
  const exactPreferred = preferred.map((resolution) => normalized.get(resolution)).find(Boolean);
  return exactPreferred ?? resolutions[0] ?? '720p';
}

function resolveResolutionSupport(engine: EngineCaps, requestedResolution: string, locale: AppLocale) {
  const copy = getPricingHubCopy(locale);
  const normalizedRequested = requestedResolution.toLowerCase();
  const resolutions = engine.resolutions.map(String);
  const exactResolution = resolutions.find((resolution) => resolution.toLowerCase() === normalizedRequested);
  if (exactResolution) {
    return { supported: true, resolution: exactResolution, note: null as string | null };
  }
  const preferredClosest =
    normalizedRequested === '720p'
      ? resolutions.find((resolution) => resolution.toLowerCase() === '1080p') ??
        resolutions.find((resolution) => resolution.toLowerCase() === '768p')
      : normalizedRequested === '4k'
        ? resolutions.find((resolution) => resolution.toLowerCase() === '1440p') ??
          resolutions.find((resolution) => resolution.toLowerCase() === '1080p')
        : resolutions.find((resolution) => resolution.toLowerCase() === '720p') ??
          resolutions.find((resolution) => resolution.toLowerCase() === '768p');
  const closest = preferredClosest ?? resolutions[0] ?? requestedResolution;
  const note =
    resolutions.length === 1
      ? copy.quote.resolutionOnly(formatResolutionLabel(closest))
      : copy.quote.resolutionUnavailable(formatResolutionLabel(requestedResolution));
  return { supported: false, resolution: closest, note };
}

function formatResolutionLabel(resolution: string) {
  const normalized = resolution.toLowerCase();
  if (normalized === '4k') return '4K';
  if (/^\d+p$/.test(normalized)) return normalized;
  return resolution;
}

function quoteVideoScenarioCents(
  engine: EngineCaps,
  resolution: string,
  durationSec: number,
  audioMode: AudioRateMode = 'default',
  mode: Mode = 't2v',
  referenceImageCount = 0
) {
  try {
    const lumaBasePriceUsd = getLumaRay2BasePriceUsd(engine.id);
    const facts = buildPublicPricingFacts({
      engine,
      durationSec,
      resolution,
      mode,
      ...(mode === 'a2v' ? { inputAudioDurationSec: durationSec } : {}),
      referenceImageCount,
      ...(audioMode === 'audio_off' ? { addons: { audio_off: true } } : {}),
      ...(Number.isFinite(lumaBasePriceUsd) && lumaBasePriceUsd > 0 ? { lumaRay2BasePriceUsd: lumaBasePriceUsd } : {}),
    });
    return quotePublicPricing({
      facts: facts.facts,
      scenario: {
        id: `pricing-hub:${engine.id}:${durationSec}:${resolution}:${audioMode}`,
        engineId: facts.facts.engineId,
        resolution,
        membershipTier: 'member',
      },
      compatibilityProfileId: isLumaRay32EngineId(engine.id) || engine.id === 'minimax-h3'
        ? facts.compatibilityProfileId
        : 'public-rounded-vendor-current',
    }).customerTotalCents;
  } catch {
    return null;
  }
}

function supportsAudioOff(engine: EngineCaps) {
  return Boolean(engine.pricingDetails?.addons?.audio_off);
}

function resolvePresetDuration(entry: FalEngineEntry, preset: VideoPriceScenario) {
  if (preset.id === 'entry-route') return chooseEntryDuration(entry, preset.mode);
  if (preset.id === '4k-route') return chooseFourKDuration(entry, preset.mode);
  return preset.durationSec;
}

export function getPresetQuote(entry: FalEngineEntry, preset: VideoPriceScenario, locale: AppLocale): PresetQuote {
  const copy = getPricingHubCopy(locale);
  const engine = entry.engine;
  const resolution =
    preset.id === 'entry-route'
      ? { supported: true, resolution: chooseEntryResolution(engine), note: null as string | null }
      : resolveResolutionSupport(engine, preset.resolution, locale);
  const currency = engine.pricingDetails?.currency ?? engine.pricing?.currency ?? FALLBACK_CURRENCY;
  const audioMode: AudioRateMode = preset.audio ? 'default' : supportsAudioOff(engine) ? 'audio_off' : 'default';
  const canExactAudio = preset.audio ? engine.audio : true;
  const requestedDurationSec = resolvePresetDuration(entry, preset);
  const duration = resolveDurationSupport(entry, requestedDurationSec, locale, preset.mode);
  const exact = resolution.supported && duration.supported && canExactAudio && requestedDurationSec != null;

  const exactCents =
    exact && duration.durationSec != null
      ? quoteVideoScenarioCents(
          engine,
          resolution.resolution,
          duration.durationSec,
          audioMode,
          preset.mode,
          preset.referenceImageCount
        )
      : null;
  if (exact) {
    const note = preset.id === 'entry-route'
      ? `${formatCompactSeconds(locale, duration.durationSec!)} ${formatResolutionLabel(resolution.resolution)}${
          !preset.audio && engine.audio && !supportsAudioOff(engine) ? ` · ${copy.quote.audioIncluded}` : ''}`
      : preset.id === '4k-route'
        ? copy.quote.fourKNote(duration.durationSec!)
        : !preset.audio && engine.audio && !supportsAudioOff(engine) ? copy.quote.audioIncluded : undefined;
    if (exactCents == null || duration.durationSec == null) {
      return {
        status: 'live_quote',
        display: copy.liveQuote,
        note,
        sortValue: Number.POSITIVE_INFINITY,
      };
    }
    const rateCents = duration.durationSec > 0 ? exactCents / duration.durationSec : null;
    return {
      status: 'exact',
      amountCents: exactCents ?? undefined,
      display: formatPrice(locale, exactCents, currency),
      note,
      rateDisplay: formatRateDisplay(locale, rateCents, currency),
      sortValue: exactCents ?? Number.POSITIVE_INFINITY,
    };
  }

  const note = !canExactAudio
    ? copy.quote.audioUnavailable
    : !duration.supported
      ? duration.note
      : resolution.note ?? copy.quote.unsupported;
  return {
    status: 'unsupported',
    display: '—',
    note: note ?? undefined,
    sortValue: Number.POSITIVE_INFINITY,
  };
}

export function getExactVideoPresetInput(entry: FalEngineEntry, preset: VideoPriceScenario, locale: AppLocale) {
  // Compatibility is independent of whether the legacy catalogue has a price.
  const status = getPresetQuote(entry, preset, locale).status;
  if (status !== 'exact' && status !== 'live_quote') return null;
  const resolution = preset.id === 'entry-route'
    ? chooseEntryResolution(entry.engine)
    : resolveResolutionSupport(entry.engine, preset.resolution, locale).resolution;
  const durationSec = resolvePresetDuration(entry, preset);
  const mode = preset.mode ?? (entry.engine.modes.includes('t2v') ? 't2v' : entry.engine.modes[0]);
  if (!durationSec || !mode) return null;
  const togglesAudio = entry.modes.find((candidate) => candidate.mode === mode)?.ui.audioToggle;
  return { modelId: entry.id, mode, durationSec, resolution,
    ...(togglesAudio ? { audio: preset.audio } : {}),
    ...(preset.referenceImageCount ? { referenceImageCount: preset.referenceImageCount } : {}) };
}

function buildLocalizedMarketingHref(locale: AppLocale, key: keyof typeof LOCALIZED_BASE_SLUGS, slug?: string) {
  const prefix = localePathnames[locale] ? `/${localePathnames[locale]}` : '';
  const segment = LOCALIZED_BASE_SLUGS[key][locale] ?? LOCALIZED_BASE_SLUGS[key].en;
  return `${prefix}/${segment}${slug ? `/${slug}` : ''}`.replace(/\/{2,}/g, '/');
}

function buildPricingAnchorHref(locale: AppLocale, anchorId: string) {
  return `${buildLocalizedMarketingHref(locale, 'pricing')}#${anchorId}`;
}

function buildVideoLinks(entry: FalEngineEntry, locale: AppLocale): PricingHubLink[] {
  const copy = getPricingHubCopy(locale);
  const links: PricingHubLink[] = [];
  if (entry.surfaces.modelPage.indexable) {
    links.push({ label: copy.links.model, href: buildLocalizedMarketingHref(locale, 'models', entry.modelSlug) });
  }
  if (entry.surfaces.examples.includeInFamilyResolver && entry.family) {
    links.push({ label: copy.links.examples, href: buildLocalizedMarketingHref(locale, 'gallery', entry.family) });
  }
  const compareSlug = [
    ...(entry.surfaces.compare.suggestOpponents ?? []),
    ...(entry.surfaces.compare.publishedPairs ?? []),
  ]
    .map((opponentSlug) => buildCanonicalCompareSlug(entry.modelSlug, opponentSlug))
    .find(isPublishedComparisonSlug);
  if (entry.surfaces.compare.includeInHub && compareSlug) {
    links.push({
      label: copy.links.compare,
      href: buildLocalizedMarketingHref(locale, 'compare', compareSlug),
    });
  }
  const appEngineId = entry.engine.id || entry.id || entry.modelSlug;
  links.push({ label: copy.links.livePrice, href: `/app?engine=${encodeURIComponent(appEngineId)}` });
  return links;
}

function buildModelHref(entry: FalEngineEntry, locale: AppLocale) {
  return entry.surfaces.modelPage.indexable ? buildLocalizedMarketingHref(locale, 'models', entry.modelSlug) : undefined;
}

function buildVideoNotes(entry: FalEngineEntry, locale: AppLocale) {
  const copy = getPricingHubCopy(locale);
  const engine = entry.engine;
  const notes = new Set<string>();
  if (engine.audio) notes.add(supportsAudioOff(engine) ? copy.quote.audioOptional : copy.quote.audioIncluded);
  else notes.add(copy.quote.silent);
  if (engine.resolutions.length === 1 && engine.resolutions[0].toLowerCase() === '4k') notes.add('4K');
  if (engine.modes.includes('t2v')) notes.add('T2V');
  if (engine.modes.includes('i2v') || engine.modes.includes('ref2v')) notes.add('I2V');
  if (engine.latencyTier === 'fast') notes.add(copy.quote.fast);
  return [...notes].slice(0, 5);
}

function formatDurationCap(entry: FalEngineEntry, locale: AppLocale) {
  const options = collectDurationOptions(entry);
  const seconds = options?.length ? Math.max(...options) : getEngineMaxDurationSec(entry);
  return formatCompactSeconds(locale, seconds);
}

function getMaxResolutionLabel(resolutions: string[]) {
  const normalized = resolutions.map((resolution) => resolution.toLowerCase());
  const priority = ['4k', '1440p', '1080p', '768p', '720p', '512p', '480p'];
  const match = priority.find((resolution) => normalized.includes(resolution));
  if (match) return match === '4k' ? '4K' : match;
  const fallback = resolutions[resolutions.length - 1] ?? '';
  return fallback.toLowerCase() === '4k' ? '4K' : fallback;
}

function buildCapsLabel(entry: FalEngineEntry, locale: AppLocale) {
  const copy = getPricingHubCopy(locale);
  const engine = entry.engine;
  const resolutions = engine.resolutions.map(String);
  const onlyFourK = resolutions.length === 1 && resolutions[0].toLowerCase() === '4k';
  const modes = [
    engine.modes.includes('t2v') ? 'T2V' : null,
    engine.modes.includes('i2v') || engine.modes.includes('ref2v') ? 'I2V' : null,
  ].filter(Boolean);
  const tokens = [
    formatDurationCap(entry, locale),
    getMaxResolutionLabel(resolutions),
    onlyFourK ? copy.quote.dedicated : engine.audio ? (supportsAudioOff(engine) ? copy.quote.audioOptional : copy.quote.audio) : copy.quote.silent,
    modes.length ? modes.join('/') : null,
    engine.latencyTier === 'fast' ? copy.quote.fast : null,
  ].filter((token): token is string => Boolean(token));
  return tokens.slice(0, 5).join(' · ');
}

function getEntryPricingIdentity(entry: FalEngineEntry) {
  return entry.modelSlug || entry.id || entry.engine.id;
}

function isLegacyPricingEngine(entry: FalEngineEntry) {
  return entry.lifecycle === 'legacy';
}

function isPricingHighlightEligible(entry: FalEngineEntry) {
  const identity = getEntryPricingIdentity(entry);
  return !isLegacyPricingEngine(entry) && !PRICING_HIGHLIGHT_EXCLUDED_ENGINE_IDS.has(identity);
}

function formatPricingEngineName(entry: FalEngineEntry) {
  return (entry.marketingName || entry.engine.label)
    .replace(/^MiniMax\s+(?=Hailuo\b)/i, '')
    .replace(/\s+Text\s*&\s*Image\s+to\s+Video$/i, '');
}

function getPricingDisplayRank(entry: FalEngineEntry) {
  const modelRank = PRICING_DISPLAY_MODEL_RANK.get(entry.modelSlug);
  if (modelRank != null) return modelRank;
  const familyRank = PRICING_DISPLAY_FAMILY_RANK.get(entry.family ?? entry.provider);
  if (familyRank != null) return PRICING_DISPLAY_MODEL_ORDER.length + familyRank * 100;
  return 9_000;
}

export function markCheapestQuotes(rows: VideoPricingRow[]) {
  VIDEO_PRICE_PRESETS.forEach((preset) => {
    const exactQuotes = rows
      .map((row) => ({ row, quote: row.quotes[preset.id] }))
      .filter(
        (item) =>
          item.row.highlightEligible && item.quote.status === 'exact' && typeof item.quote.amountCents === 'number'
      );
    const cheapest = exactQuotes.reduce(
      (best, item) => (!best || item.quote.amountCents! < best.quote.amountCents! ? item : best),
      null as { row: VideoPricingRow; quote: PresetQuote } | null
    );
    if (cheapest) {
      cheapest.quote.isCheapest = true;
    }
  });
  return rows;
}

function comparePricingRowsByQuote(first: VideoPricingRow, second: VideoPricingRow) {
  return first.sortValue - second.sortValue
    || first.engineName.localeCompare(second.engineName)
    || first.id.localeCompare(second.id);
}

export function orderPricingRows(rows: VideoPricingRow[]) {
  let orderedRows = [...rows].sort(comparePricingRowsByQuote);
  Object.entries(PRICING_FAMILY_VARIANT_ORDER).forEach(([family, variantOrder]) => {
    const familyRows = orderedRows
      .filter((row) => row.family === family)
      .sort((first, second) => {
        const groupRank = Number(first.pricingGroup === 'legacy') - Number(second.pricingGroup === 'legacy');
        const firstRank = variantOrder.indexOf(first.id);
        const secondRank = variantOrder.indexOf(second.id);
        return groupRank
          || (firstRank === -1 ? Number.MAX_SAFE_INTEGER : firstRank)
            - (secondRank === -1 ? Number.MAX_SAFE_INTEGER : secondRank)
          || comparePricingRowsByQuote(first, second);
      });
    let familyIndex = 0;
    orderedRows = orderedRows.map((row) => row.family === family ? familyRows[familyIndex++] ?? row : row);
  });
  return orderedRows;
}

export function buildVideoPricingRowsFromEntries(
  entries: readonly FalEngineEntry[],
  locale: AppLocale,
) {
  const rows = entries
    .filter((entry) => supportsVideoGeneration(entry) && isPricingDiscoveryEntry(entry))
    .map((entry): VideoPricingRow => {
      const quotes = Object.fromEntries(
        VIDEO_PRICE_PRESETS.map((preset) => [preset.id, getPresetQuote(entry, preset, locale)])
      ) as Record<VideoPricePresetId, PresetQuote>;
      const defaultQuote = quotes[DEFAULT_VIDEO_PRICE_PRESET_ID];
      const exactRank =
        defaultQuote.status === 'exact'
          ? 0
          : defaultQuote.status === 'closest'
            ? 1
            : defaultQuote.status === 'live_quote'
              ? 2
              : 3;
      const pricedRank = typeof defaultQuote.amountCents === 'number' ? defaultQuote.amountCents : 99_999;
      const pricingGroup = isLegacyPricingEngine(entry) ? 'legacy' : 'recommended';
      const highlightEligible = isPricingHighlightEligible(entry);
      const displayRank = getPricingDisplayRank(entry);
      return {
        id: entry.id ?? entry.engine.id ?? entry.modelSlug,
        anchorId: anchorFromSlug(entry.modelSlug),
        family: entry.family ?? entry.provider,
        engineName: formatPricingEngineName(entry),
        modelHref: buildModelHref(entry, locale),
        engineIcon: {
          id: entry.engine.id || entry.id,
          label: formatPricingEngineName(entry),
          brandId: entry.brandId ?? entry.engine.brandId ?? undefined,
        },
        variant: entry.versionLabel ?? entry.engine.variant ?? null,
        pricingGroup,
        highlightEligible,
        limitsLabel: buildCapsLabel(entry, locale),
        notes: buildVideoNotes(entry, locale),
        links: buildVideoLinks(entry, locale),
        quotes,
        sortValue:
          (pricingGroup === 'legacy' ? 1 : 0) * 1_000_000_000 +
          exactRank * 1_000_000 +
          pricedRank * 100 +
          displayRank,
      };
    });

  return markCheapestQuotes(orderPricingRows(rows));
}

function buildVideoPricingRows(locale: AppLocale) {
  return buildVideoPricingRowsFromEntries(listFalEngines(), locale);
}

function cheapestExactRow(rows: VideoPricingRow[], presetId: VideoPricePresetId) {
  return rows.reduce(
    (best, row) => {
      const quote = row.quotes[presetId];
      if (quote.status !== 'exact' || typeof quote.amountCents !== 'number') return best;
      if (!best || quote.amountCents < best.quote.amountCents!) return { row, quote };
      return best;
    },
    null as { row: VideoPricingRow; quote: PresetQuote } | null
  );
}

export function buildVideoHighlights(rows: VideoPricingRow[], locale: AppLocale): VideoPricingHighlight[] {
  const copy = getPricingHubCopy(locale);
  const eligibleRows = rows.filter((row) => row.highlightEligible);
  const bestDraft = cheapestExactRow(eligibleRows, '5s-720p');
  const cheapest8s = cheapestExactRow(eligibleRows, '8s-1080p');
  const cheapest10s = cheapestExactRow(eligibleRows, '10s-1080p');
  const cheapestAudio = cheapestExactRow(eligibleRows, '10s-1080p-audio');
  const cheapest4k = cheapestExactRow(eligibleRows, '4k-route');
  const dedicated4k = cheapestExactRow(
    eligibleRows.filter((row) => row.limitsLabel.toLowerCase().includes(copy.quote.dedicated.toLowerCase()) || row.engineName.toLowerCase().includes('4k')),
    '4k-route'
  );
  const currentGenCount = eligibleRows.length;
  const unquoted = (id: VideoPricePresetId, intent: string) => {
    const preset = VIDEO_PRICE_PRESETS.find(item => item.id === id);
    if (!preset?.durationSec) return undefined;
    return {
      intent,
      settings: `${preset.durationSec} s · ${preset.resolution}${preset.audio ? ' + audio' : ''}`,
      status: copy.video.highlights.checkInApp,
    };
  };
  return [
    {
      label: copy.video.highlights.bestDraft,
      unquotedScenario: bestDraft ? undefined : unquoted('5s-720p', copy.video.highlights.draftIntent),
      featured: bestDraft?.quote.display ? { engineName: bestDraft.row.engineName, price: bestDraft.quote.display, intent: copy.video.highlights.draftIntent } : undefined,
      value: bestDraft ? `${bestDraft.row.engineName} · ${bestDraft.quote.display}` : copy.liveQuote,
      href: bestDraft ? `#${bestDraft.row.anchorId}` : undefined,
    },
    {
      label: copy.video.highlights.cheapest8s,
      value: cheapest8s ? `${cheapest8s.row.engineName} · ${cheapest8s.quote.display}` : copy.liveQuote,
      href: cheapest8s ? `#${cheapest8s.row.anchorId}` : undefined,
    },
    {
      label: copy.video.highlights.cheapest10s,
      unquotedScenario: cheapest10s ? undefined : unquoted('10s-1080p', copy.video.highlights.detailIntent),
      featured: cheapest10s?.quote.display ? { engineName: cheapest10s.row.engineName, price: cheapest10s.quote.display, intent: copy.video.highlights.detailIntent } : undefined,
      value: cheapest10s ? `${cheapest10s.row.engineName} · ${cheapest10s.quote.display}` : copy.liveQuote,
      href: cheapest10s ? `#${cheapest10s.row.anchorId}` : undefined,
    },
    {
      label: copy.video.highlights.cheapestAudio,
      unquotedScenario: cheapestAudio ? undefined : unquoted('10s-1080p-audio', copy.video.highlights.soundIntent),
      featured: cheapestAudio?.quote.display ? { engineName: cheapestAudio.row.engineName, price: cheapestAudio.quote.display, intent: copy.video.highlights.soundIntent } : undefined,
      value: cheapestAudio ? `${cheapestAudio.row.engineName} · ${cheapestAudio.quote.display}` : copy.liveQuote,
      href: cheapestAudio ? `#${cheapestAudio.row.anchorId}` : undefined,
    },
    {
      label: copy.video.highlights.cheapest4k,
      value: cheapest4k ? `${cheapest4k.row.engineName} · ${cheapest4k.quote.display} · ${cheapest4k.quote.note}` : copy.noExactRoute,
      href: cheapest4k ? `#${cheapest4k.row.anchorId}` : undefined,
    },
    {
      label: copy.video.highlights.dedicated4k,
      value: dedicated4k ? `${dedicated4k.row.engineName} · ${dedicated4k.quote.display} · ${dedicated4k.quote.note}` : copy.noExactRoute,
      href: dedicated4k ? `#${dedicated4k.row.anchorId}` : undefined,
    },
    {
      label: copy.video.highlights.currentGenCount,
      value: copy.video.highlights.currentGenValue(currentGenCount),
    },
  ];
}

function quoteImageScenarioCents(engine: EngineCaps, preset: ImagePriceScenario) {
  // New native tariffs are read through the current canonical server owner.
  if (isNewSeedreamEngineId(engine.id) || engine.id === NANO_BANANA_3_ENGINE_ID) return null;
  try {
    const mode = preset.mode ?? 't2i';
    const quantity = Math.max(1, Math.floor(preset.quantity ?? 1));
    const scalePerUnit = quantity > 1 && !isLumaAgentsImageEngineId(engine.id);
    const facts = buildPublicPricingFacts({
      engine,
      durationSec: scalePerUnit ? 1 : quantity,
      resolution: preset.resolution,
      quality: preset.quality ?? 'medium',
      mode,
      referenceImageCount: Math.max(0, Math.floor(preset.referenceImageCount ?? 0)),
      useFlatImageUnitFacts: true,
    });
    const quote = quotePublicPricing({
      facts: facts.facts,
      scenario: {
        id: `pricing-hub:${engine.id}:${preset.id}`,
        engineId: facts.facts.engineId,
        mode,
        resolution: preset.resolution,
        membershipTier: 'member',
      },
      compatibilityProfileId: isLumaAgentsImageEngineId(engine.id)
        ? facts.compatibilityProfileId
        : 'public-rounded-vendor-current',
    });
    return (scalePerUnit ? scalePublicPricingQuote(quote, quantity) : quote).customerTotalCents;
  } catch {
    return null;
  }
}

function formatImageQuantityNote(locale: AppLocale, quantity: number, resolution: string) {
  const label =
    locale === 'fr'
      ? quantity > 1
        ? 'images'
        : 'image'
      : locale === 'es'
        ? quantity > 1
          ? 'imágenes'
          : 'imagen'
        : quantity > 1
          ? 'images'
          : 'image';
  return `${quantity} ${label} · ${resolution}`;
}

function formatLumaImageReferenceNote(locale: AppLocale, mode: LumaAgentsImageMode, referenceImageCount: number) {
  if (mode === 't2i') {
    if (referenceImageCount <= 0) return '2K';
    if (locale === 'fr') return `${referenceImageCount} refs image · 2K`;
    if (locale === 'es') return `${referenceImageCount} refs de imagen · 2K`;
    return `${referenceImageCount} image refs · 2K`;
  }
  if (referenceImageCount <= 0) {
    if (locale === 'fr') return 'Source edit · 2K';
    if (locale === 'es') return 'Edición de fuente · 2K';
    return 'Source edit · 2K';
  }
  if (locale === 'fr') return `Source + ${referenceImageCount} refs · 2K`;
  if (locale === 'es') return `Fuente + ${referenceImageCount} refs · 2K`;
  return `Source + ${referenceImageCount} refs · 2K`;
}

function getLumaAgentsImagePresetQuote(
  entry: FalEngineEntry,
  preset: ImagePriceScenario,
  locale: AppLocale,
  currency: string
): PresetQuote | null {
  if (!isLumaAgentsImageEngineId(entry.engine.id)) return null;

  const mode = preset.mode ?? 't2i';
  const referenceImageCount = Math.max(0, Math.floor(preset.referenceImageCount ?? 0));
  const amountCents = quoteImageScenarioCents(entry.engine, {
    ...preset,
    mode,
    referenceImageCount,
  });
  if (amountCents == null) return null;

  return {
    status: 'exact',
    amountCents,
    display: formatPrice(locale, amountCents, currency),
    note: formatLumaImageReferenceNote(locale, mode, referenceImageCount),
    sortValue: amountCents,
  };
}

export function getImagePresetQuote(
  entry: FalEngineEntry,
  preset: ImagePriceScenario,
  locale: AppLocale
): PresetQuote {
  const copy = getPricingHubCopy(locale);
  const engine = entry.engine;
  const currency = engine.pricingDetails?.currency ?? engine.pricing?.currency ?? FALLBACK_CURRENCY;
  const quantity = Math.max(1, Math.floor(preset.quantity ?? 1));

  if (!supportsImageGeneration(entry)) {
    return {
      status: 'unsupported',
      display: '—',
      note: copy.quote.unsupported,
      sortValue: Number.POSITIVE_INFINITY,
    };
  }

  const lumaAgentsQuote = getLumaAgentsImagePresetQuote(entry, preset, locale, currency);
  if (lumaAgentsQuote) return lumaAgentsQuote;

  const totalCents = quoteImageScenarioCents(engine, { ...preset, quantity });
  if (totalCents == null) {
    return {
      status: 'live_quote',
      display: copy.liveQuote,
      note: preset.resolution,
      sortValue: Number.POSITIVE_INFINITY,
    };
  }

  return {
    status: 'exact',
    amountCents: totalCents,
    display: formatPrice(locale, totalCents, currency),
    note: quantity > 1 ? formatImageQuantityNote(locale, quantity, preset.resolution) : preset.resolution,
    sortValue: totalCents,
  };
}

function buildImageLinks(entry: FalEngineEntry, locale: AppLocale): PricingHubLink[] {
  const copy = getPricingHubCopy(locale);
  const links: PricingHubLink[] = [];
  if (entry.surfaces.modelPage.indexable) {
    links.push({ label: copy.links.model, href: buildLocalizedMarketingHref(locale, 'models', entry.modelSlug) });
  }
  links.push({ label: copy.links.imageApp, href: `/app/image?engine=${encodeURIComponent(entry.id)}` });
  return links;
}

function formatImageSizeSummary(resolutions: string[], locale: AppLocale) {
  const copy = getPricingHubCopy(locale);
  const normalized = resolutions.map((resolution) => resolution.toLowerCase());
  const labels = new Set<string>();
  if (normalized.some((resolution) => resolution.includes('square') || resolution.includes('1:1'))) labels.add(copy.quote.square);
  if (normalized.some((resolution) => resolution.includes('portrait') || resolution.includes('9:16'))) labels.add(copy.quote.portrait);
  if (normalized.some((resolution) => resolution.includes('landscape') || resolution.includes('16:9'))) labels.add(copy.quote.landscape);
  if (normalized.includes('1k') || normalized.some((resolution) => resolution.includes('1024'))) labels.add('1K');
  if (normalized.includes('1.5k')) labels.add('1.5K');
  if (normalized.includes('2k') || normalized.some((resolution) => resolution.includes('2048'))) labels.add('2K');
  if (normalized.includes('3k')) labels.add('3K');
  if (
    normalized.includes('4k') ||
    normalized.includes('4K'.toLowerCase()) ||
    normalized.some((resolution) => resolution.includes('4096'))
  ) {
    labels.add('4K');
  }
  if (!labels.size && resolutions.length) return resolutions.slice(0, 3).join(' · ');
  return labels.size ? [...labels].join(' · ') : copy.quote.appPresets;
}

export function getImagePricePresetInput(entry: FalEngineEntry, highQuality: boolean): PublicModelQuoteInput {
  const engine = entry.engine;
  const resolutions = engine.resolutions.map(String);
  const standardResolution = isGptImageFamilyEngineId(engine.id) ? '1024x768'
    : resolutions.includes('1k') ? '1k'
      : resolutions.includes('square_hd') ? 'square_hd' : resolutions[0] ?? 'auto';
  const highResolution = isGptImageFamilyEngineId(engine.id) ? '3840x2160'
    : resolutions.includes('4k') ? '4k'
      : resolutions.includes('2k') ? '2k' : resolutions[resolutions.length - 1] ?? standardResolution;
  const quality = highQuality ? 'high' : 'medium';
  const qualityField = [...(engine.inputSchema?.required ?? []), ...(engine.inputSchema?.optional ?? [])]
    .find((field) => field.id === 'quality' && (!field.modes || field.modes.includes('t2i')));
  return { modelId: entry.id, mode: 't2i', durationSec: 1,
    resolution: highQuality ? highResolution : standardResolution,
    quantity: 1,
    ...(qualityField?.values?.includes(quality) ? { quality } : {}) };
}

function buildImagePricingRows(locale: AppLocale): ImagePricingRow[] {
  return listFalEngines()
    .filter((entry) => supportsImageGeneration(entry) && isPricingDiscoveryEntry(entry))
    .map((entry): ImagePricingRow => {
      const engine = entry.engine;
      const resolutions = engine.resolutions.map(String);
      const standardResolution = getImagePricePresetInput(entry, false).resolution;
      const highResolution = getImagePricePresetInput(entry, true).resolution;
      return {
        id: entry.id,
        anchorId: anchorFromSlug(entry.modelSlug),
        engine: entry.marketingName || engine.label,
        modelHref: buildModelHref(entry, locale),
        standardImage: formatPrice(
          locale,
          quoteImageScenarioCents(engine, {
            id: 'standard-image',
            resolution: standardResolution,
            quality: 'medium',
          })
        ),
        highQualityImage: formatPrice(
          locale,
          quoteImageScenarioCents(engine, {
            id: 'high-quality-image',
            resolution: highResolution,
            quality: 'high',
          })
        ),
        reference: engine.modes.includes('i2i') ? getPricingHubCopy(locale).quote.supported : '—',
        sizes: formatImageSizeSummary(resolutions, locale),
        links: buildImageLinks(entry, locale),
      };
    })
    .sort((a, b) => a.engine.localeCompare(b.engine));
}

function audioPrice(locale: AppLocale, pack: AudioPackId, durationSec: number, voiceMode?: AudioVoiceMode) {
  const snapshot = quotePublicAudioPricingSnapshot({
    pack,
    durationSec,
    voiceMode,
    script: null,
    musicEnabled: true,
  });
  return formatPrice(locale, snapshot.totalCents, snapshot.currency);
}

function buildAudioPricingRows(locale: AppLocale): AudioPricingRow[] {
  const copy = getPricingHubCopy(locale);
  const appLink = [{ label: copy.links.audioApp, href: '/app/audio' }];
  return [
    {
      id: 'audio-music-only',
      anchorId: 'audio-music-only-pricing',
      mode: `${copy.audioModes.musicOnly} · Google Lyria 3`,
      thirtySeconds: audioPrice(locale, 'music_only', 30),
      sixtySeconds: audioPrice(locale, 'music_only', 60),
      oneTwentySeconds: audioPrice(locale, 'music_only', 120),
      voiceClone: '—',
      links: appLink,
    },
    {
      id: 'audio-voice-only',
      anchorId: 'audio-voice-over-pricing',
      mode: `${copy.audioModes.voiceOnly} · Seed Audio 1.0`,
      thirtySeconds: audioPrice(locale, 'voice_only', 30),
      sixtySeconds: audioPrice(locale, 'voice_only', 60),
      oneTwentySeconds: audioPrice(locale, 'voice_only', 120),
      voiceClone: copy.quote.optional,
      links: appLink,
    },
    {
      id: 'audio-cinematic',
      anchorId: 'audio-cinematic-pricing',
      mode: `${copy.audioModes.cinematic} · Mirelo SFX + ${copy.audioModes.musicOnly.toLowerCase()}`,
      thirtySeconds: audioPrice(locale, 'cinematic', 30),
      sixtySeconds: audioPrice(locale, 'cinematic', 60),
      oneTwentySeconds: audioPrice(locale, 'cinematic', 120),
      voiceClone: '—',
      links: appLink,
    },
    {
      id: 'audio-cinematic-voice',
      anchorId: 'audio-cinematic-voice-pricing',
      mode: `${copy.audioModes.cinematicVoice} · Mirelo SFX + Seed Audio 1.0`,
      thirtySeconds: audioPrice(locale, 'cinematic_voice', 30),
      sixtySeconds: audioPrice(locale, 'cinematic_voice', 60),
      oneTwentySeconds: audioPrice(locale, 'cinematic_voice', 120),
      voiceClone: copy.quote.optional,
      links: appLink,
    },
    {
      id: 'audio-voice-clone',
      anchorId: 'seed-audio-reference-voice-pricing',
      mode: copy.audioModes.voiceClone,
      thirtySeconds: audioPrice(locale, 'voice_only', 30, 'clone'),
      sixtySeconds: audioPrice(locale, 'voice_only', 60, 'clone'),
      oneTwentySeconds: audioPrice(locale, 'voice_only', 120, 'clone'),
      voiceClone: copy.quote.sampleRequired,
      links: appLink,
    },
  ];
}

function fixedPublicProductCents(engineId: string, amountCents: number) {
  const facts = buildFixedPublicProductFacts({
    engineId,
    currency: FALLBACK_CURRENCY,
    amountCents,
    quantity: 1,
    unit: 'run',
  });
  return quotePublicPricing({
    facts: facts.facts,
    scenario: {
      id: `pricing-hub:${engineId}`,
      engineId,
      membershipTier: 'member',
    },
    compatibilityProfileId: facts.compatibilityProfileId,
  }).customerTotalCents;
}

function formatFixedPublicProduct(locale: AppLocale, engineId: string, amountCents: number) {
  return formatPrice(locale, fixedPublicProductCents(engineId, amountCents));
}

function buildToolPricingRows(locale: AppLocale): ToolPricingRow[] {
  const copy = getPricingHubCopy(locale);
  const fourKFormat = CHARACTER_FORMAT_OPTIONS.find((option) => option.id === '4k');
  const angleEngines = listAngleToolEngines();
  const upscaleImageEngines = listUpscaleToolEngines('image');
  const upscaleVideoEngines = listUpscaleToolEngines('video');
  const fluxAngle = angleEngines.find((engine) => engine.id === 'flux-multiple-angles');
  const qwenAngle = angleEngines.find((engine) => engine.id === 'qwen-multiple-angles');
  const seedvrImage = upscaleImageEngines.find((engine) => engine.id === 'seedvr-image');
  const topazImage = upscaleImageEngines.find((engine) => engine.id === 'topaz-image');
  const seedvrVideo = upscaleVideoEngines.find((engine) => engine.id === 'seedvr-video');
  const topazVideo = upscaleVideoEngines.find((engine) => engine.id === 'topaz-video');

  return [
    {
      id: 'character-builder-draft',
      anchorId: 'character-builder-pricing',
      tool: copy.tools.characterBuilderDraft,
      standardOutput: copy.liveQuote,
      proOutput: `${fourKFormat?.label ?? '4K'}: ${copy.liveQuote}`,
      bestUsedBefore: copy.tools.imageToVideoReferences,
      links: [
        { label: copy.links.tool, href: '/tools/character-builder' },
        { label: copy.links.livePrice, href: '/app/tools/character-builder' },
      ],
    },
    {
      id: 'character-builder-final',
      anchorId: 'character-builder-final-pricing',
      tool: copy.tools.characterBuilderFinal,
      standardOutput: copy.liveQuote,
      proOutput: `${fourKFormat?.label ?? '4K'}: ${copy.liveQuote}`,
      bestUsedBefore: copy.tools.finalCharacterReferences,
      links: [
        { label: copy.links.tool, href: '/tools/character-builder' },
        { label: copy.links.livePrice, href: '/app/tools/character-builder' },
      ],
    },
    {
      id: 'change-camera-angle',
      anchorId: 'change-camera-angle-pricing',
      tool: copy.tools.changeCameraAngle,
      standardOutput: `${fluxAngle?.label ?? 'FLUX'}: ${formatFixedPublicProduct(locale, 'angle-flux-single', 4)}`,
      proOutput: `${qwenAngle?.label ?? 'Qwen'}: ${formatFixedPublicProduct(locale, 'angle-qwen-single', 7)}`,
      bestUsedBefore: copy.tools.imageToVideoSetup,
      links: [
        { label: copy.links.tool, href: '/tools/angle' },
        { label: copy.links.livePrice, href: '/app/tools' },
      ],
    },
    {
      id: 'generate-best-angles',
      anchorId: 'generate-best-angles-pricing',
      tool: copy.tools.generateBestAngles,
      standardOutput: `${fluxAngle?.label ?? 'FLUX'}: ${formatFixedPublicProduct(locale, 'angle-flux-multi', 24)}`,
      proOutput: `${qwenAngle?.label ?? 'Qwen'}: ${formatFixedPublicProduct(locale, 'angle-qwen-multi', 40)}`,
      bestUsedBefore: copy.tools.storyboardCoverage,
      links: [
        { label: copy.links.tool, href: '/tools/angle' },
        { label: copy.links.livePrice, href: '/app/tools' },
      ],
    },
    {
      id: 'image-upscale',
      anchorId: 'upscale-pricing',
      tool: copy.tools.imageUpscale,
      standardOutput: `${seedvrImage?.label ?? '2x'}: ${formatFixedPublicProduct(locale, 'upscale-image-seedvr', 4)}`,
      proOutput: `${topazImage?.label ?? '4x'}: ${formatFixedPublicProduct(locale, 'upscale-image-topaz', 12)}`,
      bestUsedBefore: copy.tools.imageToVideoSourceCleanup,
      links: [
        { label: copy.links.tool, href: '/tools/upscale' },
        { label: copy.links.livePrice, href: '/app/tools' },
      ],
    },
    {
      id: 'video-upscale',
      anchorId: 'video-upscale-pricing',
      tool: copy.tools.videoUpscale,
      standardOutput: `${seedvrVideo?.label ?? '1080p'}: ${formatFixedPublicProduct(locale, 'upscale-video-seedvr', 25)}`,
      proOutput: `${topazVideo?.label ?? '4K'}: ${formatFixedPublicProduct(locale, 'upscale-video-topaz', 80)}`,
      bestUsedBefore: copy.tools.finalExport,
      links: [
        { label: copy.links.tool, href: '/tools/upscale' },
        { label: copy.links.livePrice, href: '/app/tools' },
      ],
    },
  ];
}

export function buildPopularChecks(
  locale: AppLocale,
  videoRows: VideoPricingRow[],
  imageRows: ImagePricingRow[],
  voiceExample: { mode: string; price: string } | undefined,
  toolRows: ToolPricingRow[]
): PopularPriceCheckRow[] {
  const copy = getPricingHubCopy(locale);
  const currentRows = videoRows.filter((row) => row.highlightEligible);
  const rowFor = (presetId: VideoPricePresetId) => cheapestExactRow(currentRows, presetId);
  const draft720 = rowFor('5s-720p');
  const premium8s = rowFor('8s-1080p');
  const video1080 = rowFor('10s-1080p');
  const audio1080 = rowFor('10s-1080p-audio');
  const imageRow = imageRows[0];
  const upscaleRow = toolRows.find((row) => row.id === 'video-upscale');
  return [
    {
      id: '5s-720p-video',
      priceCheck: copy.popularChecks.rows.draft720,
      engine: draft720?.row.engineName ?? copy.liveQuote,
      price: draft720?.quote.display ?? copy.liveQuote,
      link: { label: copy.links.viewRow, href: draft720 ? buildPricingAnchorHref(locale, draft720.row.anchorId) : '/app' },
    },
    {
      id: '8s-1080p-premium-video',
      priceCheck: copy.popularChecks.rows.premium8s,
      engine: premium8s?.row.engineName ?? copy.liveQuote,
      price: premium8s?.quote.display ?? copy.liveQuote,
      link: { label: copy.links.viewRow, href: premium8s ? buildPricingAnchorHref(locale, premium8s.row.anchorId) : '/app' },
    },
    {
      id: '10s-1080p-video',
      priceCheck: copy.popularChecks.rows.video1080,
      engine: video1080?.row.engineName ?? copy.liveQuote,
      price: video1080?.quote.display ?? copy.liveQuote,
      link: { label: copy.links.viewRow, href: video1080 ? buildPricingAnchorHref(locale, video1080.row.anchorId) : '/app' },
    },
    {
      id: '10s-1080p-audio-video',
      priceCheck: copy.popularChecks.rows.audio1080,
      engine: audio1080?.row.engineName ?? copy.liveQuote,
      price: audio1080?.quote.display ?? copy.liveQuote,
      link: { label: copy.links.viewRow, href: audio1080 ? buildPricingAnchorHref(locale, audio1080.row.anchorId) : '/app' },
    },
    {
      id: 'one-image-generation',
      priceCheck: copy.popularChecks.rows.image,
      engine: imageRow?.engine ?? copy.liveQuote,
      price: imageRow?.standardImage ?? copy.liveQuote,
      link: {
        label: copy.links.imagePricing,
        href: buildPricingAnchorHref(locale, 'image-pricing'),
      },
    },
    {
      id: '30s-voice-over',
      priceCheck: copy.popularChecks.rows.voiceOver,
      engine: voiceExample?.mode ?? copy.audioModes.voiceOnly,
      price: voiceExample?.price ?? copy.liveQuote,
      link: { label: copy.links.audioPricing, href: buildPricingAnchorHref(locale, 'audio-pricing') },
    },
    {
      id: '4k-upscale',
      priceCheck: copy.popularChecks.rows.upscale4k,
      engine: upscaleRow?.tool ?? copy.tools.videoUpscale,
      price: upscaleRow?.proOutput ?? copy.liveQuote,
      link: { label: copy.links.toolPricing, href: buildPricingAnchorHref(locale, 'upscale-pricing') },
    },
  ];
}

export function buildPricingHubData(locale: AppLocale): PricingHubData {
  const videoRows = buildVideoPricingRows(locale);
  const imageRows = buildImagePricingRows(locale);
  const audioRows = buildAudioPricingRows(locale);
  const voice = audioRows.find(row => row.id === 'audio-voice-only');
  const toolRows = buildToolPricingRows(locale);

  return {
    video: {
      presets: VIDEO_PRICE_PRESETS,
      rows: videoRows,
      highlights: buildVideoHighlights(videoRows, locale),
    },
    popularChecks: buildPopularChecks(locale, videoRows, imageRows, voice && { mode: voice.mode, price: voice.thirtySeconds }, toolRows),
    otherSurfaces: {
      imageRows,
      audioRows,
      toolRows,
    },
  };
}
