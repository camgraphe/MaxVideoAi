import { listFalEngines, type FalEngineEntry } from '@/config/falEngines';
import { getRuntimeModelByCanonicalSlug, listRuntimeModels } from '@/config/model-runtime';
import { launchPicks } from './catalog-selection';
import { buildMarketingModelMenu, MARKETING_VIDEO_RELEASES } from '@/config/navigation';
import type { AppLocale } from '@/i18n/locales';
import { formatBenchmarkLaunchScore, getBenchmarkLaunchReview, getBenchmarkLaunchReviewCopy } from '@/lib/benchmark-launch-reviews';
import { getEnginePictogram } from '@/lib/engine-branding';
import { getLocalizedCapabilityKeywords, getLocalizedModelUseCases } from '@/lib/ltx-localization';
import { getEngineLocalized } from '@/lib/models/i18n';
import {
  isImageOnlyModel,
  isModelInScope,
  selectCurrentModelCatalogSlugs,
} from '@/lib/models/catalog';
import { computeMarketingPriceRange } from '@/lib/pricing-marketing';
import { formatPricePerUnit } from '@/lib/pricing-unit-display';
import type { ModelGalleryCard, ModelsGalleryCopy } from '@/components/marketing/ModelsGallery';

import {
  buildDefaultModelCompareHref,
  buildModelExamplesHref,
  type ModelsCatalogHeroCard,
} from './models-catalog-decision-data';
import {
  DEFAULT_CAPABILITY_KEYWORDS,
  DEFAULT_ENGINE_TYPE_LABELS,
  DEFAULT_SCORE_LABEL_MAP,
  DEFAULT_VALUE_CAPABILITY_FALLBACK,
  DEFAULT_VALUE_CONJUNCTION,
  DEFAULT_VALUE_SENTENCE_BY_LOCALE,
  DEFAULT_VALUE_STRENGTHS_FALLBACK,
  MODEL_CARD_DESCRIPTION_OVERRIDES,
  SCORE_LABEL_KEYS,
  USE_CASE_MAP,
  buildValueSentence,
  clampDescription,
  computeOverall,
  deriveStrengths,
  extractMaxDuration,
  extractMaxResolution,
  formatProviderLabel,
  getCatalogBySlug,
  getEngineDisplayName,
  getEngineTypeKey,
  getPrelaunchPricingLabel,
  getPrelaunchPricingNote,
  loadEngineKeySpecs,
  loadEngineScores,
  resolveSupported,
  sanitizeDescription,
  stripProvider,
  type EngineScore,
  type ModelsPageScope,
} from './models-catalog-utils';

const DECISION_DESCRIPTION_OVERRIDES: Record<string, string> = {
  'seedance-2-0': 'Best for premium multi-shot AI video with native audio, lip sync, and realistic motion.',
  'seedance-2-0-fast': 'Best for quick drafts, lower-cost iterations, shot planning, and native audio tests.',
  'kling-3-pro': 'Best for cinematic control, image-to-video, prompt adherence, and voice-led sequences.',
  'kling-3-standard': 'Best for controlled multi-shot scenes, native audio, lip sync, and lower-cost Kling workflows.',
  'kling-3-4k': 'Best for final 4K renders, visual quality, controlled motion, and premium delivery.',
  'veo-3-1': 'Best for ad-ready shots, references, first/last-frame control, and extend workflows.',
  'veo-3-1-fast': 'Best for faster Veo drafts, ad cuts, start-image workflows, and last-frame control.',
  'veo-3-1-lite': 'Best for budget Veo drafts, image-to-video tests, and first/last-frame workflows.',
  'ltx-2-3-pro': 'Best for all-in-one LTX workflows, retakes, audio, video-to-video, and 4K output.',
  'ltx-2-3-fast': 'Best for low-cost drafts, longer clips, fast prompt tests, and 4K workflows.',
  'sora-2': 'Best for cinematic scenes, character continuity, human fidelity, and native audio.',
  'sora-2-pro': 'Best for studio-grade hero shots, premium character scenes, and higher-resolution output.',
  'seedance-1-5-pro': 'Best for affordable cinematic motion, camera-locked shots, and first/last-frame control.',
  'luma-ray-3-2': 'Best for current Luma Modify Video, Reframe, guide-frame edits, and silent motion tests.',
  'luma-ray-2': 'Legacy Luma route for older Generate, Modify, Reframe prompts and compatibility checks.',
  'luma-ray-2-flash': 'Legacy fast Luma route for older draft prompts, Modify checks, and Reframe variants.',
  'pika-text-to-video': 'Best for stylized social clips, quick text-to-video tests, silent loops, and prompt variants.',
  'wan-2-6': 'Best for structured prompts, clean transitions, reference-video guidance, and optional audio on text/image starts.',
  'minimax-hailuo-02-text': 'Best for budget-friendly concept tests, first/last-frame control, and fast prompt iteration.',
  'happy-horse-1-1': 'Best for Alibaba text, image, and reference-to-video workflows with native audio and lip sync.',
  'happy-horse-1-0': 'Legacy Alibaba route for source-video edit workflows and older Happy Horse jobs.',
  'gpt-image-2': 'Best for text-heavy stills, product photography, controlled edits, and reference images.',
  'gpt-image-2-5-flare': 'Best for fast high-quality stills, readable text, product work, and everyday edits.',
  'gpt-image-2-5-sunburst': 'Best for maximum detail, precision edits, typography, and premium campaign finals.',
  seedream: 'Best for clean reference images, product visuals, and Seedance-ready stills.',
  'seedream-5-0-pro': 'Best for professional stills, dense infographics, and 2K campaign-ready images.',
  'nano-banana-lite': 'Best for fast 1K image drafts, social visuals, and local reference edits.',
  'nano-banana-2': 'Best for grounded stills, wide-format edits, and image references for video workflows.',
  'nano-banana-pro': 'Best for campaign stills, typography-focused edits, and polished product visuals.',
};

export type ModelsCatalogGalleryCopy = ModelsGalleryCopy & {
  scoreLabels?: Record<keyof EngineScore, string>;
  valueSentence?: {
    template?: string;
    strengthsFallback?: string;
    capabilityFallback?: string;
    conjunction?: string;
    useCases?: Record<string, string>;
    capabilityKeywords?: Record<string, string>;
  };
  stats?: ModelsGalleryCopy['stats'] & {
    typeShort?: string;
  };
};

export type ModelsCatalogEngineMetaCopy = Record<
  string,
  {
    displayName?: string;
    description?: string;
    priceBefore?: string;
    versionLabel?: string;
  }
>;

function listPublishedModelsByScope(scope: ModelsPageScope): FalEngineEntry[] {
  const allEngines = listFalEngines();
  const engineIndex = new Map<string, FalEngineEntry>(allEngines.map((entry) => [entry.modelSlug, entry]));
  const published = selectCurrentModelCatalogSlugs(listRuntimeModels());
  // Surface the release in the initial six cards without adding a seventh card or a hidden model.
  const MODELS_CATALOG_PRIORITY_ORDER = MARKETING_VIDEO_RELEASES.length
    ? Array.from(new Set([...launchPicks.filter(slug => published.includes(slug)), ...published]))
    : published;
  const currentEngines = MODELS_CATALOG_PRIORITY_ORDER
    .map((slug) => engineIndex.get(slug))
    .filter((entry): entry is FalEngineEntry => Boolean(entry));

  return currentEngines.filter((entry) => isModelInScope(entry, scope));
}

export async function prepareModelsCatalogCards({
  activeLocale,
  engineMetaCopy,
  engineTypeLabelOverrides,
  galleryCopy,
  scope,
}: {
  activeLocale: AppLocale;
  engineMetaCopy: ModelsCatalogEngineMetaCopy;
  engineTypeLabelOverrides?: Record<string, string>;
  galleryCopy: ModelsCatalogGalleryCopy;
  scope: ModelsPageScope;
}): Promise<{ heroCards: ModelsCatalogHeroCard[]; cards: Promise<ModelGalleryCard[]> }> {
  const engineTypeLabels = {
    ...DEFAULT_ENGINE_TYPE_LABELS,
    ...(engineTypeLabelOverrides ?? {}),
  };
  const keySpecsMap = await loadEngineKeySpecs();
  const scoresMap = await loadEngineScores();
  const catalogBySlug = getCatalogBySlug();
  const engines = listPublishedModelsByScope(scope);
  const discoveryBadges = new Map([
    ...buildMarketingModelMenu(listRuntimeModels()).map(({ slug, badge }) => [slug, badge] as const),
    ...MARKETING_VIDEO_RELEASES.map(({ key, badge }) => [key, badge] as const),
  ]);

  const localizedMap = new Map<string, Awaited<ReturnType<typeof getEngineLocalized>>>(
    await Promise.all(
      engines.map(async (engine) => {
        const localized = await getEngineLocalized(engine.modelSlug, activeLocale);
        return [engine.modelSlug, localized] as const;
      })
    )
  );
  const pricingRangeMap = Promise.all(
    engines.map(async (engine) => {
      const range = await computeMarketingPriceRange(engine.engine, { durationSec: 5, memberTier: 'member', requireCurrentPolicy: true });
      return [engine.modelSlug, range] as const;
    })
  ).then((ranges) => new Map(ranges));

  const scoreLabelMap = { ...DEFAULT_SCORE_LABEL_MAP, ...(galleryCopy.scoreLabels ?? {}) };
  const scoreLabels = SCORE_LABEL_KEYS.map((key) => ({
    key,
    label: scoreLabelMap[key] ?? DEFAULT_SCORE_LABEL_MAP[key],
  }));
  const valueTemplate = galleryCopy.valueSentence?.template ?? DEFAULT_VALUE_SENTENCE_BY_LOCALE[activeLocale];
  const strengthsFallback =
    galleryCopy.valueSentence?.strengthsFallback ?? DEFAULT_VALUE_STRENGTHS_FALLBACK[activeLocale];
  const capabilityFallback =
    galleryCopy.valueSentence?.capabilityFallback ?? DEFAULT_VALUE_CAPABILITY_FALLBACK[activeLocale];
  const conjunction = galleryCopy.valueSentence?.conjunction ?? DEFAULT_VALUE_CONJUNCTION[activeLocale];
  const useCaseMap = {
    ...USE_CASE_MAP,
    ...getLocalizedModelUseCases(activeLocale),
    ...(galleryCopy.valueSentence?.useCases ?? {}),
  };
  const descriptionOverrides = MODEL_CARD_DESCRIPTION_OVERRIDES[activeLocale] ?? {};
  const capabilityMap = {
    ...DEFAULT_CAPABILITY_KEYWORDS,
    ...getLocalizedCapabilityKeywords(activeLocale),
    ...(galleryCopy.valueSentence?.capabilityKeywords ?? {}),
  };

  const launchReviewCopy = getBenchmarkLaunchReviewCopy(activeLocale);
  const heroCards: ModelsCatalogHeroCard[] = [];
  const cards = Promise.all(engines.map(async (engine): Promise<ModelGalleryCard> => {
    const meta = engineMetaCopy[engine.modelSlug] ?? engineMetaCopy[engine.id] ?? null;
    const localized = localizedMap.get(engine.modelSlug);
    const engineTypeKey = getEngineTypeKey(engine);
    const engineType = engineTypeLabels[engineTypeKey] ?? DEFAULT_ENGINE_TYPE_LABELS[engineTypeKey];
    const versionLabel = localized?.versionLabel ?? meta?.versionLabel ?? engine.versionLabel ?? '';
    const displayName =
      localized?.marketingName ?? meta?.displayName ?? engine.cardTitle ?? getEngineDisplayName(engine);
    const catalogEntry = catalogBySlug.get(engine.modelSlug) ?? null;
    const keySpecs = keySpecsMap.get(engine.modelSlug) ?? {};
    const scoreEntry =
      scoresMap.get(engine.modelSlug) ?? scoresMap.get(engine.engine.id) ?? scoresMap.get(engine.id) ?? null;
    const overallScore = computeOverall(scoreEntry);
    const launchAssessment = getBenchmarkLaunchReview(engine.modelSlug);
    const launchReview = launchAssessment ? {
      score: launchAssessment.score,
      formattedScore: formatBenchmarkLaunchScore(launchAssessment.score, activeLocale),
      label: launchReviewCopy.label,
      disclosure: launchReviewCopy.method,
    } : null;
    const strengths = deriveStrengths(scoreEntry, scoreLabels);
    const providerId = (engine.brandId ?? engine.engine.brandId ?? catalogEntry?.brandId ?? '').toString().toLowerCase();
    const providerLabel = formatProviderLabel(engine, catalogEntry);
    const engineName = stripProvider(displayName, providerLabel, providerId) || displayName;
    const normalizedVersion = versionLabel.replace(/^v\s*/i, '').trim();
    const versionTokens = normalizedVersion.toLowerCase().split(/\s+/);
    let matchedVersionTokens = 0;
    // The display name may place a descriptor between version tokens: "3 Video Draft".
    for (const token of engineName.toLowerCase().split(/\s+/)) {
      if (token === versionTokens[matchedVersionTokens]) matchedVersionTokens += 1;
    }
    const hasVersion =
      normalizedVersion &&
      (engineName.toLowerCase().includes(normalizedVersion.toLowerCase()) ||
        engineName.toLowerCase().includes(versionLabel.toLowerCase()) ||
        matchedVersionTokens === versionTokens.length);
    const titleLabel = normalizedVersion && !hasVersion ? `${engineName} ${normalizedVersion}` : engineName;
    const modes = new Set(catalogEntry?.engine?.modes ?? engine.engine.modes ?? []);
    const isImageOnly = isImageOnlyModel(engine);
    const t2v = resolveSupported((keySpecs as Record<string, unknown>).textToVideo) ?? modes.has('t2v');
    const i2v = resolveSupported((keySpecs as Record<string, unknown>).imageToVideo) ?? modes.has('i2v');
    const v2v =
      resolveSupported((keySpecs as Record<string, unknown>).videoToVideo) ??
      (modes.has('v2v') || modes.has('reframe'));
    const firstLast =
      resolveSupported((keySpecs as Record<string, unknown>).firstLastFrame) ??
      Boolean(catalogEntry?.engine?.keyframes);
    const extend = Boolean(catalogEntry?.engine?.extend);
    const lipSync = resolveSupported((keySpecs as Record<string, unknown>).lipSync) ?? undefined;
    const audioSupported =
      resolveSupported((keySpecs as Record<string, unknown>).audioOutput) ??
      (catalogEntry?.engine?.audio == null ? null : Boolean(catalogEntry.engine.audio));
    // Paired Enhance is a source operation; catalogue discovery describes native creation.
    const maxResolution = extractMaxResolution(
      engine.engine.operationCaps?.['flux-draft-enhance']
        ? undefined
        : (keySpecs as Record<string, string>).maxResolution,
      catalogEntry?.engine?.resolutions
    );
    const maxDuration = extractMaxDuration(
      (keySpecs as Record<string, string>).maxDuration,
      catalogEntry?.engine?.maxDurationSec ?? null
    );
    const href = { pathname: '/models/[slug]', params: { slug: engine.modelSlug } };
    // Price-free metadata is complete before any card waits for its exact range.
    // Only this narrow projection may enter the initial hero.
    heroCards.push({ id: engine.modelSlug, label: titleLabel, overallScore, scoreReview: scoreEntry?.review ?? null, launchReview, href });
    const pricingRange = (await pricingRangeMap).get(engine.modelSlug) ?? null;
    const priceFromCents = pricingRange?.min.cents ?? null;
    const isPrelaunchWaitlist = engine.availability === 'waitlist';
    const hasConfirmedPricing = !isPrelaunchWaitlist && typeof priceFromCents === 'number' && priceFromCents > 0;
    const showPrelaunchPricePlaceholder = isPrelaunchWaitlist;
    const priceFrom = hasConfirmedPricing
      ? isImageOnly
        ? `$${(priceFromCents / 100).toFixed(2)}`
        : `${formatPricePerUnit(activeLocale, pricingRange!.currency, priceFromCents / 100)}/s`
      : showPrelaunchPricePlaceholder
        ? getPrelaunchPricingLabel(activeLocale)
        : 'Data pending';
    const capabilityKeywordsList = [
      t2v ? 'T2V' : null,
      i2v ? 'I2V' : null,
      v2v ? 'V2V' : null,
      lipSync ? 'Lip sync' : null,
      audioSupported ? 'Audio' : null,
      firstLast ? 'First/Last' : null,
      extend ? 'Extend' : null,
    ].filter(Boolean) as string[];
    const capabilities = capabilityKeywordsList
      .filter((cap) => cap !== 'Lip sync' && cap !== 'Audio')
      .slice(0, 5) as string[];
    // A null default link alone still enables manual pairing on video cards.
    const compareDisabled = (!isImageOnly && !getRuntimeModelByCanonicalSlug(engine.modelSlug)?.publication.compare.published) || [
      'nano-banana',
      'nano-banana-lite',
      'nano-banana-pro',
      'nano-banana-2',
      'gpt-image-2',
      'gpt-image-2-5-flare',
      'gpt-image-2-5-sunburst',
      'seedream',
      'seedream-5-0-pro',
    ].includes(engine.modelSlug);
    const bestForFallback = catalogEntry?.bestFor ? sanitizeDescription(catalogEntry.bestFor) : engineType;
    const generatedDescription =
      DECISION_DESCRIPTION_OVERRIDES[engine.modelSlug] ??
      descriptionOverrides[engine.modelSlug] ??
      buildValueSentence({
        slug: engine.modelSlug,
        strengths,
        capabilities: capabilityKeywordsList,
        fallback: bestForFallback,
        template: valueTemplate,
        strengthsFallback,
        capabilityFallback,
        conjunction,
        useCaseMap,
        capabilityMap,
      });
    const microDescription = clampDescription(generatedDescription, 170);
    const pictogram = getEnginePictogram({
      id: engine.engine.id,
      brandId: engine.brandId ?? engine.engine.brandId,
      label: displayName,
    });

    return {
      id: engine.modelSlug,
      label: titleLabel,
      provider: providerLabel,
      engineId: engine.engine.id,
      brandId: engine.brandId ?? engine.engine.brandId ?? null,
      description: microDescription,
      versionLabel,
      badge: discoveryBadges.get(engine.modelSlug) ?? null,
      overallScore,
      scoreReview: scoreEntry?.review ?? null,
      launchReview,
      priceNote: showPrelaunchPricePlaceholder ? getPrelaunchPricingNote(activeLocale) : null,
      priceNoteHref: null,
      href,
      compareHref: compareDisabled ? null : buildDefaultModelCompareHref(engine.modelSlug),
      examplesHref: buildModelExamplesHref(engine.modelSlug),
      backgroundColor: pictogram.backgroundColor,
      textColor: pictogram.textColor,
      strengths,
      capabilities: capabilities.slice(0, 5),
      stats: {
        priceFrom: priceFrom === 'Data pending' ? '—' : priceFrom,
        maxDuration: isImageOnly ? 'Image' : maxDuration.label === 'Data pending' ? '—' : maxDuration.label,
        maxResolution: maxResolution.label === 'Data pending' ? '—' : maxResolution.label,
      },
      statsLabels: {
        duration: isImageOnly ? galleryCopy.stats?.typeShort ?? 'Type' : undefined,
      },
      audioAvailable: Boolean(audioSupported),
      compareDisabled,
      filterMeta: {
        engineType: isImageOnly ? 'image' : 'video',
        t2v,
        i2v,
        v2v,
        firstLast,
        extend,
        lipSync,
        audio: Boolean(audioSupported),
        maxResolution: maxResolution.value,
        maxDuration: maxDuration.value,
        priceFrom: hasConfirmedPricing ? priceFromCents / 100 : null,
        legacy: Boolean(engine.isLegacy),
      },
    };
  }));
  // Observe deferred failures immediately; the suspended consumer still receives
  // the original rejection, never a successful provisional-price card list.
  void cards.catch(() => undefined);
  return { heroCards, cards };
}

/** Compatibility reader for callers that need the complete exact catalogue. */
export async function buildModelsCatalogCards(input: Parameters<typeof prepareModelsCatalogCards>[0]): Promise<ModelGalleryCard[]> {
  return (await prepareModelsCatalogCards(input)).cards;
}
