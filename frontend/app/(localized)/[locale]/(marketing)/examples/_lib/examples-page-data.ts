import type { ExampleGalleryVideo } from '@/components/examples/ExamplesGalleryGrid';
import type { AppLocale } from '@/i18n/locales';
import type { CurrentExamplePrice } from '@/server/current-example-price';
import { formatCurrentExamplePrice } from '@/lib/current-example-price-display';
import { galleryCaptionTitle } from '@/lib/public-watch-identities';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';

import { buildExamplePosterProjection } from '@/lib/media-helpers';
import { getExampleFamilyDescriptor, getExampleNavFamilyIds } from '@/lib/model-families';
import { canRecreatePublicExample } from '@/lib/public-example-recreation';
import type { ExampleSort, listExamplesPage } from '@/server/videos';
import {
  CURRENT_ENGINE_MODEL_LINKS_BY_GROUP,
  ENGINE_META,
  ENGINE_MODEL_LINKS,
  ENGINE_MODEL_LINKS_BY_GROUP,
  PREFERRED_ENGINE_ORDER,
  buildLocalizedExampleLabel,
  buildMainVideoHeroLine,
  buildModelHref,
  formatModelSlugLabel,
  formatPromptExcerpt,
  getAspectRatioStyle,
  getPlaceholderPoster,
  getVideoMimeType,
  isPortraitAspectRatio,
  normalizeFilterId,
  resolveEngineLinkId,
  resolveFilterDescriptor,
  toAbsoluteUrl,
  type EngineFilterOption,
} from './examples-route-utils';

type ExampleRouteVideo = Awaited<ReturnType<typeof listExamplesPage>>['items'][number];

export type ExamplesModelLink = {
  slug: string;
  label: string;
  href: string;
  engineId: string;
  brandId?: string;
};

export function buildExamplesEngineFilterState({
  allVideos,
  collapsedEngineParam,
}: {
  allVideos: ExampleRouteVideo[];
  collapsedEngineParam: string;
}) {
  const engineFilterMap = allVideos.reduce<Map<string, EngineFilterOption>>((acc, video) => {
    const canonicalEngineId = resolveEngineLinkId(video.engineId);
    if (!canonicalEngineId) return acc;
    const engineMeta = ENGINE_META.get(canonicalEngineId.toLowerCase()) ?? null;
    const descriptor = resolveFilterDescriptor(canonicalEngineId, engineMeta);
    if (!descriptor) return acc;
    const filterKey = descriptor.id.toLowerCase();
    const existing = acc.get(filterKey);
    if (existing) {
      existing.count += 1;
      return acc;
    }
    acc.set(filterKey, {
      id: descriptor.id,
      key: filterKey,
      label: descriptor.label,
      brandId: descriptor.brandId,
      count: 1,
    });
    return acc;
  }, new Map());

  const visibleFamilyIds = new Set([...getExampleNavFamilyIds(), collapsedEngineParam]);
  const engineFilterOptions = PREFERRED_ENGINE_ORDER.filter(id => visibleFamilyIds.has(id)).map((preferredId) => {
    const key = normalizeFilterId(preferredId);
    const existing = engineFilterMap.get(key);
    if (existing) {
      return existing;
    }
    const base = getExampleFamilyDescriptor(preferredId) ?? { id: preferredId, label: preferredId, brandId: undefined };
    return {
      id: base.id,
      key,
      label: base.label,
      brandId: base.brandId,
      count: 0,
    };
  });
  const selectedOption =
    collapsedEngineParam && engineFilterOptions.length
      ? engineFilterOptions.find((option) => option.key === normalizeFilterId(collapsedEngineParam)) ?? null
      : null;

  return {
    engineFilterOptions,
    selectedOption,
    selectedEngine: selectedOption?.id ?? null,
  };
}

export function buildExamplesModelLinks({
  locale,
  selectedEngine,
  usesCurrentAndSupportedBlocks,
}: {
  locale: AppLocale;
  selectedEngine: string | null;
  usesCurrentAndSupportedBlocks: boolean;
}) {
  const modelSlugs = selectedEngine ? ENGINE_MODEL_LINKS_BY_GROUP[selectedEngine.toLowerCase()] ?? [] : [];
  const modelLinks = modelSlugs.map((slug) => {
    const meta = ENGINE_META.get(slug);
    const label = meta?.label ?? formatModelSlugLabel(slug);
    return {
      slug,
      label,
      href: buildModelHref(locale, slug),
      engineId: meta?.id ?? slug,
      brandId: meta?.brandId,
    };
  });
  const currentModelSlugs = selectedEngine ? CURRENT_ENGINE_MODEL_LINKS_BY_GROUP[selectedEngine.toLowerCase()] ?? [] : [];
  const currentModelSlugSet = new Set(currentModelSlugs);
  const primaryModelLinks =
    usesCurrentAndSupportedBlocks
      ? modelLinks.filter((model) => currentModelSlugSet.has(model.slug))
      : modelLinks;
  const supportedOlderModelLinks =
    usesCurrentAndSupportedBlocks
      ? modelLinks.filter((model) => !currentModelSlugSet.has(model.slug))
      : [];

  return {
    modelLinks,
    primaryModelLinks,
    supportedOlderModelLinks,
  };
}

export function buildExamplesGalleryData({
  allVideos,
  locale,
  selectedEngine,
  currentPrices,
}: {
  allVideos: ExampleRouteVideo[];
  locale: AppLocale;
  selectedEngine: string | null;
  currentPrices?: ReadonlyMap<string, CurrentExamplePrice>;
}): {
  videos: ExampleRouteVideo[];
  clientVideos: ExampleGalleryVideo[];
} {
  const filteredEntries = selectedEngine
    ? allVideos
        .map((video, index) => {
          const canonicalEngineId = resolveEngineLinkId(video.engineId);
          if (!canonicalEngineId) return null;
          const engineMeta = ENGINE_META.get(canonicalEngineId.toLowerCase()) ?? null;
          const descriptor = resolveFilterDescriptor(canonicalEngineId, engineMeta);
          if (!descriptor) return null;
          if (descriptor.id.toLowerCase() !== selectedEngine.toLowerCase()) return null;
          return { video, index };
        })
        .filter((entry): entry is { video: ExampleRouteVideo; index: number } => Boolean(entry))
    : allVideos.map((video, index) => ({ video, index }));

  return {
    videos: filteredEntries.map((entry) => entry.video),
    clientVideos: filteredEntries.map(({ video, index }) => buildClientVideo({ video, index, locale, currentPrice: currentPrices?.get(video.id) })),
  };
}

export function buildExamplesGalleryPresentation({
  allVideos,
  clientVideos,
  pageOffsetStart,
  videos,
}: {
  allVideos: ExampleRouteVideo[];
  clientVideos: ExampleGalleryVideo[];
  currentPage: number;
  isModelLanding: boolean;
  pageOffsetStart: number;
  sort: ExampleSort;
  videos: ExampleRouteVideo[];
}) {
  // The entire logical page is server rendered. Opening videos are part of these same results.
  const mainVideo: { video: ExampleRouteVideo; card: ExampleGalleryVideo } | null = null;
  const galleryVideos = videos;
  const galleryClientVideos = clientVideos;
  const initialExamples = clientVideos;
  const initialDesktopBatch = clientVideos.length;
  const pageOffsetEnd = pageOffsetStart + allVideos.length;
  const nextOffsetStart = pageOffsetEnd;
  const showGallerySection = clientVideos.length > 0;

  return {
    galleryClientVideos,
    galleryVideos,
    initialDesktopBatch,
    initialExamples,
    mainVideo,
    nextOffsetStart,
    pageOffsetEnd,
    showGallerySection,
  };
}

export function buildExamplesMainVideoFeatureData({
  locale,
  mainVideo,
  modelLandingLabel,
}: {
  locale: AppLocale;
  mainVideo: {
    video: ExampleRouteVideo;
    card: ExampleGalleryVideo;
  } | null;
  modelLandingSummary?: string | null;
  modelLandingLabel?: string | null;
  modelLandingHeroSubtitle?: string | null;
}) {
  const mainVideoModelLabel = modelLandingLabel ?? mainVideo?.card.engineLabel ?? 'Model';
  const title =
    locale === 'en'
      ? mainVideo?.video.promptExcerpt ||
        mainVideo?.video.prompt ||
        `${mainVideoModelLabel} example video`
      : buildLocalizedExampleLabel(
          locale,
          mainVideoModelLabel,
          mainVideo?.video.aspectRatio ?? mainVideo?.card.aspectRatio ?? null,
          mainVideo?.video.durationSec ?? null
        );
  const promptFull = mainVideo?.video.prompt?.trim() || null;
  const heroLine = mainVideo
    ? buildMainVideoHeroLine(locale, mainVideo.card.engineLabel)
    : null;
  const contentUrl = mainVideo ? toAbsoluteUrl(mainVideo.video.videoUrl ?? null) : null;
  const poster =
    mainVideo?.card.rawPosterUrl ?? mainVideo?.card.heroPosterUrl ?? mainVideo?.card.optimizedPosterUrl ?? null;
  const aspectRatio = getAspectRatioStyle(mainVideo?.video.aspectRatio ?? mainVideo?.card.aspectRatio ?? null);
  const isPortrait = isPortraitAspectRatio(mainVideo?.video.aspectRatio ?? mainVideo?.card.aspectRatio ?? null);
  const mimeType = getVideoMimeType(contentUrl);

  return {
    aspectRatio,
    contentUrl,
    heroLine,
    isPortrait,
    mimeType,
    poster,
    promptFull,
    title,
  };
}

function buildClientVideo({
  index,
  locale,
  video,
  currentPrice,
}: {
  index: number;
  locale: AppLocale;
  video: ExampleRouteVideo;
  currentPrice?: CurrentExamplePrice;
}): ExampleGalleryVideo {
  const canonicalEngineId = resolveEngineLinkId(video.engineId);
  const engineKey = canonicalEngineId?.toLowerCase() ?? video.engineId?.toLowerCase() ?? '';
  const engineMeta = engineKey ? ENGINE_META.get(engineKey) ?? null : null;
  const descriptor = canonicalEngineId ? resolveFilterDescriptor(canonicalEngineId, engineMeta) : null;
  const modelSlug = engineMeta?.modelSlug ?? (descriptor ? ENGINE_MODEL_LINKS[descriptor.id.toLowerCase()] : null);
  const modelHref = modelSlug ? buildModelHref(locale, modelSlug) : null;
  const sourcePromptExcerpt = formatPromptExcerpt(video.promptExcerpt?.trim() || video.prompt?.trim() || '') || null;
  const promptDisplay =
    locale === 'en'
      ? formatPromptExcerpt(video.promptExcerpt || video.prompt || 'MaxVideoAI render')
      : buildLocalizedExampleLabel(
          locale,
          (video.engineLabel || engineMeta?.label) ?? 'Engine',
          video.aspectRatio ?? null,
          video.durationSec
        );

  return {
    id: video.id,
    href: video.previewReviewHref ?? galleryWatchPath(video.id),
    title: galleryCaptionTitle(video.id, sourcePromptExcerpt),
    engineLabel: (video.engineLabel || engineMeta?.label) ?? 'Engine',
    engineIconId: engineMeta?.id ?? canonicalEngineId ?? video.engineId ?? 'engine',
    engineBrandId: engineMeta?.brandId,
    priceLabel: formatCurrentExamplePrice(currentPrice, locale),
    prompt: promptDisplay,
    sourcePromptExcerpt,
    promptFull: locale === 'en' ? video.prompt ?? null : null,
    aspectRatio: video.aspectRatio ?? null,
    outputWidth: video.outputWidth,
    outputHeight: video.outputHeight,
    durationSec: video.durationSec,
    hasAudio: video.hasAudio,
    ...buildExamplePosterProjection(video.thumbUrl, getPlaceholderPoster(video.aspectRatio)),
    videoUrl: video.videoUrl ?? null,
    previewVideoUrl: video.previewVideoUrl ?? null,
    ...(video.hoverPreviewVideoUrl ? { hoverPreviewVideoUrl: video.hoverPreviewVideoUrl } : {}),
    recreateHref: !video.previewReviewHref && canRecreatePublicExample(video.engineId) ? `/app?from=${encodeURIComponent(video.id)}` : null,
    modelHref,
    sourceIndex: index,
  };
}
