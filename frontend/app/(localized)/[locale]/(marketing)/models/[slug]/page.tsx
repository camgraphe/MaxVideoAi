import { BRAND_SOCIAL_IMAGE, modelSocialImage } from '@/lib/seo/social-preview-images';
import { modelExamplePlaylistKeys, projectModelPageGallery } from '@/server/model-gallery-projection';
import '@/styles/model-utilities.css';
import '@/styles/marketing-models.css';
import '@/styles/marketing-models-cinematic.css';
import '@/styles/marketing-models-specialties.css';
import { ModelComparisonArchive } from './_components/ModelComparisonArchive';
import { ModelArchivePage } from './_components/ModelArchivePage';
import { buildModelArchiveMetadata } from './_lib/model-page-archive-metadata';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { resolveDictionary } from '@/lib/i18n/server';
import { listFalEngines, getFalEngineBySlug, type FalEngineEntry } from '@/config/falEngines';
import {
  isRuntimeModelPagePublished,
  isRuntimePresentationOnlyModel,
  listPublishedRuntimeModels,
  resolveRuntimePublicSlug,
} from '@/config/model-runtime';
import { locales, type AppLocale } from '@/i18n/locales';
import { buildMetadataUrls } from '@/lib/metadataUrls';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { resolveLocalesForEnglishPath } from '@/lib/seo/alternateLocales';
import { heldModelPageDemo, projectModelPageRelease, projectModelPageSpecs } from './_lib/model-page-flux-release';
import { getEngineLocalized, type EngineLocalizedContent } from '@/lib/models/i18n';
import { resolvePublicMarketingVideoUrl } from '@/lib/media';
import { listModelExamplePlaylist, getPublicVideosByIds, getPublicVideoIds, type GalleryVideo } from '@/server/videos';
import { applyEnginePricingOverride } from '@/lib/pricing-definition';
import { createScopedPublicPricingReaders } from '@/server/pricing/quote-public-model-scenario';
import { prepareModelPageInputs } from './_lib/model-page-inputs';
import {
  buildDetailSlugMap,
  MODELS_BASE_PATH_MAP,
} from './_lib/model-page-links';
import { buildModelDecisionData } from './_lib/model-page-decision-data';
import { isPublishedModelPage } from './_lib/model-page-publication';
import { buildModelPageSpecProjection } from './_lib/model-page-spec-projection';
import { buildModelPagePriceProjection } from './_lib/model-page-pricing';
import { requiresPinnedModelPromptingDemo } from './_lib/model-page-prompting-prompt-source';
import {
  pickDemoMedia,
  pickHeroMedia,
  normalizeMediaUrl,
  toFeaturedMedia,
  toGalleryCard,
  type FeaturedMedia,
} from './_lib/model-page-media';
import { FEATURED_EXAMPLE_MEDIA, PREFERRED_MEDIA } from './_lib/model-page-static';
import {
  DEFAULT_DETAIL_COPY,
  MODEL_OG_IMAGE_MAP,
  buildSoraCopy,
  pickCompareEngines,
  type DetailCopy,
} from './_lib/model-page-copy';
import {
  resolveAudioPricingLabels,
  resolveSpecRowLabel,
} from './_lib/model-page-specs';
import { MarketingModelPageLayout } from './_components/MarketingModelPageLayout';
import {
  buildModelPrelaunchMetadata,
  renderMarketingModelPrelaunchPage,
} from './_lib/model-page-prelaunch-route';
import { isPrelaunchModelPageTemplateSlug } from './_lib/model-page-template-registry';

type PageParams = {
  params: Promise<{
    locale: AppLocale;
    slug: string;
  }>;
};

export const dynamicParams = false;
export const revalidate = 300;

const UNBRANDED_MODEL_TITLE_SLUGS = new Set([
  'pika-text-to-video',
  'ltx-2-3-fast',
  'seedance-2-0',
  'seedance-2-5',
  'veo-3-1',
]);

export function generateStaticParams() {
  return locales.flatMap((locale) =>
    listPublishedRuntimeModels().map((model) => ({ locale, slug: model.slug }))
  );
}

export async function generateMetadata(props: PageParams): Promise<Metadata> {
  const params = await props.params;
  const { slug, locale } = params;
  const model = resolveRuntimePublicSlug(slug);
  if (!model || !isRuntimeModelPagePublished(model)) {
    return {
      title: 'Model not found - MaxVideo AI',
      robots: { index: false, follow: false },
    };
  }

  const canonicalSlug = model.slug;
  const localized = projectModelPageRelease(await getEngineLocalized(canonicalSlug, locale), canonicalSlug, locale);
  if (model.lifecycle === 'deep_legacy' && localized.archive) {
    return buildModelArchiveMetadata(model, localized.archive, locale);
  }
  const detailSlugMap = buildDetailSlugMap(canonicalSlug);
  const publishableLocales = Array.from(resolveLocalesForEnglishPath(`/models/${canonicalSlug}`));

  if (
    isRuntimePresentationOnlyModel(model) ||
    isPrelaunchModelPageTemplateSlug(canonicalSlug)
  ) {
    return buildModelPrelaunchMetadata({
      model,
      localizedContent: localized,
      locale,
    });
  }

  const engine = getFalEngineBySlug(slug);
  if (!isPublishedModelPage(engine)) {
    return {
      title: 'Model not found - MaxVideo AI',
      robots: { index: false, follow: false },
    };
  }

  const decisionData = buildModelDecisionData({
    engine,
    locale,
    decisionContent: localized.decision,
  });
  const fallbackTitle = engine.seo.title ?? `${engine.marketingName} — MaxVideo AI`;
  const title = decisionData?.meta.title ?? localized.seo.title ?? fallbackTitle;
  const description =
    decisionData?.meta.description ??
    localized.seo.description ??
    engine.seo.description ??
    'Explore availability, prompts, pricing, and render policies for this model on MaxVideoAI.';
  const ogImagePath =
    modelSocialImage(canonicalSlug, locale) ?? localized.seo.image ?? MODEL_OG_IMAGE_MAP[canonicalSlug] ?? engine.media?.imagePath ?? BRAND_SOCIAL_IMAGE;
  return buildSeoMetadata({
    locale,
    title,
    description,
    slugMap: detailSlugMap,
    englishPath: `/models/${canonicalSlug}`,
    availableLocales: publishableLocales,
    image: ogImagePath,
    imageAlt: title,
    ogType: 'article',
    titleBranding: locale === 'en' && UNBRANDED_MODEL_TITLE_SLUGS.has(canonicalSlug) ? 'none' : 'auto',
    robots: {
      index: engine.surfaces.modelPage.indexable,
      follow: true,
    },
  });
}

async function renderMarketingModelPage({
  engine,
  detailCopy,
  localizedContent,
  locale,
}: {
  engine: FalEngineEntry;
  detailCopy: DetailCopy;
  localizedContent: EngineLocalizedContent;
  locale: AppLocale;
}) {
  const { currentSnapshot, quoteModel } = createScopedPublicPricingReaders();
  const detailSlugMap = buildDetailSlugMap(engine.modelSlug);
  const publishableLocales = Array.from(resolveLocalesForEnglishPath(`/models/${engine.modelSlug}`));
  const metadataUrls = buildMetadataUrls(locale, detailSlugMap, {
    englishPath: `/models/${engine.modelSlug}`,
    availableLocales: publishableLocales,
  });
  const canonicalRaw = metadataUrls.canonical;
  const canonicalUrl = canonicalRaw.replace(/\/+$/, '') || canonicalRaw;
  const localizedCanonicalUrl = canonicalUrl;
  const copy = buildSoraCopy(localizedContent, engine.modelSlug, locale);
  const appPath = engine.category === 'image' ? '/app/image' : '/app';
  const appGenerationEnabled = engine.surfaces.app.enabled;
  const fallbackMarketingHref = copy.primaryCtaHref ?? localizedContent.hero?.ctaPrimary?.href ?? `/models/${engine.modelSlug}`;
  const resolveGalleryCardHref = <T extends { recreateHref?: string | null }>(card: T): T =>
    appGenerationEnabled ? card : { ...card, recreateHref: fallbackMarketingHref };
  const engineModes = engine.engine.modes ?? [];
  const hasVideoMode = engineModes.some((mode) => mode.endsWith('v'));
  const hasImageMode = engineModes.some((mode) => mode.endsWith('i'));
  const isVideoEngine = hasVideoMode;
  const isImageEngine = hasImageMode && !hasVideoMode;
  const backPath = (() => {
    try {
      const url = new URL(canonicalUrl);
      return url.pathname || `/models/${engine.modelSlug}`;
    } catch {
      return `/models/${engine.modelSlug}`;
    }
  })();
  const showPriceInSpecs =
    engine.id !== 'lumaRay2' && engine.surfaces.pricing.includeInEstimator;
  const inputs = prepareModelPageInputs(
    locale,
    async () => {
      let examples: GalleryVideo[] = [];
      let managedCuration = false;
      const examplePlaylistKeys = modelExamplePlaylistKeys(engine.modelSlug);
      try {
        for (const playlistKey of examplePlaylistKeys) {
          const selection = await listModelExamplePlaylist(playlistKey, 200);
          examples = selection.videos;
          managedCuration = selection.managed;
          if (examples.length || managedCuration) break;
        }
      } catch (error) {
        console.warn('[models/sora-2] failed to load examples', error);
      }
      return projectModelPageGallery({
        engine, examples, managed: managedCuration,
        preferred: PREFERRED_MEDIA[engine.modelSlug] ?? {hero:null,demo:null},
        featuredIds: FEATURED_EXAMPLE_MEDIA[engine.modelSlug] ?? [],
        getPublicVideosByIds,
        getPublicVideoIds,
        toCard: video => resolveGalleryCardHref(toGalleryCard(
          video, engine.brandId, localizedContent.marketingName ?? engine.marketingName,
          engine.modelSlug, engine.id, backPath, appPath, undefined, locale,
        )),
      });
    },
    async (overrides) => {
      const pricingEngine = applyEnginePricingOverride(engine.engine, overrides[engine.engine.id]);
      const projection = await buildModelPagePriceProjection(pricingEngine, locale, {
        isImageEngine,
        showPriceInSpecs,
        rowLabel: resolveSpecRowLabel(locale, isImageEngine ? 'pricePerImage' : 'pricePerSecond', isImageEngine),
        audioLabels: resolveAudioPricingLabels(locale),
        currentSnapshot,
      });
      return { pricingEngine, ...projection };
    },
  );
  const { benchmarkScoreSlugs, keySpecsMap, gallery } = await inputs.critical;
  const { preferredIds, managed: managedCuration } = gallery;
  const heldDemo = heldModelPageDemo(engine.modelSlug);
  const galleryVideos = heldDemo ? gallery.galleryVideos.filter(video => video.id !== heldDemo) : gallery.galleryVideos;
  const showBenchmarkLink = isVideoEngine && benchmarkScoreSlugs.has(engine.modelSlug);
  const modelName = localizedContent.marketingName ?? engine.marketingName;
  const fallbackMedia: FeaturedMedia = {
    id: `${engine.modelSlug}-hero-fallback`,
    prompt:
      engine.type === 'image'
        ? `${modelName} demo still from MaxVideoAI`
        : `${modelName} demo clip from MaxVideoAI`,
    videoUrl:
      engine.type === 'image'
        ? null
        : (resolvePublicMarketingVideoUrl(engine.media?.videoUrl) ?? resolvePublicMarketingVideoUrl(engine.demoUrl)),
    posterUrl: normalizeMediaUrl(engine.media?.imagePath),
    durationSec: null,
    hasAudio: engine.type === 'image' ? false : true,
    href: null,
    label: modelName ?? 'Sora',
  };

  let heroMedia = pickHeroMedia(galleryVideos, preferredIds.hero, fallbackMedia, { preserveOrder: managedCuration });
  if (!managedCuration && engine.modelSlug === 'kling-2-5-turbo') {
    const heroCandidate =
      galleryVideos.find((video) => video.aspectRatio === '16:9' && Boolean(video.videoUrl)) ??
      galleryVideos.find((video) => video.aspectRatio === '16:9');
    if (heroCandidate) {
      heroMedia = toFeaturedMedia(heroCandidate) ?? heroMedia;
    }
  }
  const requirePinnedDemo = requiresPinnedModelPromptingDemo(engine.modelSlug);
  const demoId = requirePinnedDemo ? PREFERRED_MEDIA[engine.modelSlug]?.demo ?? null : preferredIds.demo;
  let demoMedia = pickDemoMedia(galleryVideos, heroMedia?.id ?? null, demoId, fallbackMedia, {
    allowFallbackReuse: engine.modelSlug === 'happy-horse-1-1',
    requirePreferred: requirePinnedDemo,
  });
  if (engine.modelSlug === 'sora-2-pro') {
    demoMedia = heroMedia;
  }
  const compareEngines = pickCompareEngines(listFalEngines(), engine.modelSlug);
  const faqEntries = localizedContent.faqs.length ? localizedContent.faqs : copy.faqs;
  const keySpecsEntry =
    keySpecsMap.get(engine.modelSlug) ?? keySpecsMap.get(engine.id) ?? null;
  const specInput = { engine, locale, isImageEngine, showPriceInSpecs, keySpecs: projectModelPageSpecs(keySpecsEntry?.keySpecs, engine.modelSlug, locale) };
  const { keySpecValues, keySpecRows } = buildModelPageSpecProjection(specInput);
  const pricing = inputs.pricing.then((projection) => {
    if (!projection) throw new Error('Model price projection was not started');
    return { ...projection, ...buildModelPageSpecProjection({ ...specInput, projection }) };
  });
  void pricing.catch(() => undefined);

  return (
    <MarketingModelPageLayout
      backLabel={detailCopy.backLabel}
      pricingLinkLabel={detailCopy.pricingLinkLabel}
      localizedContent={localizedContent}
      copy={copy}
      engine={engine}
      pricing={pricing}
      quoteModel={quoteModel}
      isVideoEngine={isVideoEngine}
      isImageEngine={isImageEngine}
      showBenchmarkLink={showBenchmarkLink}
      heroMedia={heroMedia}
      demoMedia={demoMedia}
      galleryVideos={galleryVideos}
      compareEngines={compareEngines}
      faqEntries={faqEntries}
      keySpecRows={keySpecRows}
      keySpecValues={keySpecValues}
      engineSlug={engine.modelSlug}
      locale={locale}
      canonicalUrl={canonicalUrl}
      localizedCanonicalUrl={localizedCanonicalUrl}
      breadcrumb={detailCopy.breadcrumb}
    />
  );
}

export default async function ModelDetailPage(props: PageParams) {
  const params = await props.params;
  const { slug, locale: routeLocale } = params;
  const localizedModelsBase = (MODELS_BASE_PATH_MAP[routeLocale ?? 'en'] ?? 'models').replace(/^\/+|\/+$/g, '');
  const model = resolveRuntimePublicSlug(slug);
  if (!model || !isRuntimeModelPagePublished(model)) {
    notFound();
  }

  if (slug !== model.slug) {
    permanentRedirect(`/${localizedModelsBase}/${model.slug}`.replace(/\/{2,}/g, '/'));
  }

  {
    // Default every model slug to the canonical marketing renderer so new launches
    // do not silently fall back to the older, thinner detail page.
    const activeLocale = routeLocale ?? 'en';
    const { dictionary } = await resolveDictionary();
    const detailCopy: DetailCopy = {
      ...DEFAULT_DETAIL_COPY,
      ...(dictionary.models.detail ?? {}),
      breadcrumb: { ...DEFAULT_DETAIL_COPY.breadcrumb, ...(dictionary.models.detail?.breadcrumb ?? {}) },
    };
    const localizedContent = projectModelPageRelease(await getEngineLocalized(model.slug, activeLocale), model.slug, activeLocale);
    const comparisons = model.lifecycle === 'deep_legacy'
      ? <ModelComparisonArchive slug={model.slug} locale={activeLocale} />
      : null;
    if (model.lifecycle === 'deep_legacy' && localizedContent.archive) {
      return (
        <>
          <ModelArchivePage model={model} value={localizedContent.archive} locale={activeLocale} />
          {comparisons}
        </>
      );
    }
    if (
      isRuntimePresentationOnlyModel(model) ||
      isPrelaunchModelPageTemplateSlug(model.slug)
    ) {
      return await renderMarketingModelPrelaunchPage({
        model,
        detailCopy,
        localizedContent,
        locale: activeLocale,
      });
    }

    const engine = getFalEngineBySlug(model.slug);
    if (!isPublishedModelPage(engine)) {
      notFound();
    }
    const detail = await renderMarketingModelPage({
      engine,
      detailCopy,
      localizedContent,
      locale: activeLocale,
    });
    return comparisons ? <>{detail}{comparisons}</> : detail;
  }
}
