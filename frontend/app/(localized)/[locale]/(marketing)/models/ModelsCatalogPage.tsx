import { pageSocialImage } from '@/lib/seo/social-preview-images';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { resolveDictionary } from '@/lib/i18n/server';
import type { AppLocale } from '@/i18n/locales';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import {
  MODELS_SLUG_MAP,
  getModelsScopeEnglishPath,
  getScopeDefaults,
  splitHeroAccentTitle,
  splitModelsHeroTitle,
  type ModelsPageScope,
} from './_lib/models-catalog-utils';
import {
  prepareModelsCatalogCards,
  type ModelsCatalogEngineMetaCopy,
  type ModelsCatalogGalleryCopy,
} from './_lib/models-catalog-cards';
import { buildModelsFaqItems } from './_lib/models-catalog-sections';
import { buildModelsCatalogDecisionData, buildModelsCatalogHeroData } from './_lib/models-catalog-decision-data';
import {
  buildModelsCatalogBreadcrumbJsonLd,
  buildModelsCatalogFaqJsonLd,
  buildModelsCatalogItemListJsonLd,
} from './_lib/models-catalog-jsonld';
import { ModelsCatalogAnchorRestore } from './_components/ModelsCatalogAnchorRestore.client';
import { ModelsCatalogDecisionFaq } from './_components/ModelsCatalogDecisionFaq';
import { ModelsCatalogGallerySection } from './_components/ModelsCatalogGallerySection';
import { ModelsCatalogDirectory, ModelsCatalogScopeNav } from './_components/ModelsCatalogDirectory';
import { ModelsCatalogHero } from './_components/ModelsCatalogHero';
import { ModelsCatalogJsonLdScripts } from './_components/ModelsCatalogJsonLdScripts';
import { ModelsCatalogPopularComparisons } from './_components/ModelsCatalogPopularComparisons';
import { ModelsCatalogPricingLimitsSection } from './_components/ModelsCatalogPricingLimitsSection';
import { catalogSelection, isCatalogRefresh } from './_lib/catalog-selection';
import { ModelsCatalogRecommendedSection } from './_components/ModelsCatalogRecommendedSection';
import { ModelsCatalogUseCaseStrip } from './_components/ModelsCatalogUseCaseStrip';

type ModelsDecisionCopy = {
  eyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  primaryCta?: string;
  secondaryCta?: string;
  topPicksTitle?: string;
  topPicksViewAll?: string;
  useCasesTitle?: string;
  useCasesViewAll?: string;
  bestLabel?: string;
  recommendedTitle?: string;
  recommendedSubtitle?: string;
  recommendedSeeAll?: string;
  recommendedFromLabel?: string;
  recommendedDurationLabel?: string;
  recommendedResolutionLabel?: string;
  allModelsTitle?: string;
  allModelsSubtitle?: string;
  popularComparisonsTitle?: string;
  popularComparisonsSubtitle?: string;
  compareHubLabel?: string;
  pricingLimitsTitle?: string;
  pricingLimitsBody?: string;
  faqTitle?: string;
};

type ModelsListingCopy = {
  decision?: ModelsDecisionCopy;
  hero?: {
    title?: string;
    subtitle?: string;
    bullets?: string[];
    compareLabel?: string;
  };
  grid?: {
    srTitle?: string;
    bridgeText?: string;
  };
  reliability?: {
    faq?: { question?: string; answer?: string }[];
  };
};

export async function generateModelsMetadata({
  params,
  scope = 'all',
}: {
  params: { locale: AppLocale };
  scope?: ModelsPageScope;
}): Promise<Metadata> {
  const locale = params.locale;
  const scopeDefaults = getScopeDefaults(scope, locale);
  const t = scope === 'all' ? await getTranslations({ locale, namespace: 'models.meta' }) : null;
  const meta = buildSeoMetadata({
    locale,
    title: scope === 'all' ? t!('title') : scopeDefaults.metaTitle,
    description: scope === 'all' ? t!('description') : scopeDefaults.metaDescription,
    ...(scope === 'all'
      ? {
          hreflangGroup: 'models' as const,
          slugMap: MODELS_SLUG_MAP,
        }
      : {
          englishPath: getModelsScopeEnglishPath(scope),
        }),
    image: pageSocialImage(scope === 'all' ? 'models' : `models-${scope}`, locale),
    imageAlt: scope === 'all' ? t!('title') : scopeDefaults.metaTitle,
  });
  return meta;
}

export default async function ModelsCatalogPage({ scope = 'all' }: { scope?: ModelsPageScope }) {
  const { locale, dictionary } = await resolveDictionary();
  const activeLocale = locale as AppLocale;
  const scopeDefaults = getScopeDefaults(scope, activeLocale);

  const content = dictionary.models;
  const galleryCopy = (content.gallery ?? {}) as unknown as ModelsCatalogGalleryCopy;
  const listingCopy = (content.listing ?? {}) as ModelsListingCopy;
  const decisionCopy = listingCopy.decision ?? {};
  const latest = isCatalogRefresh() ? catalogSelection(activeLocale) : null;
  const heroTitle =
    scope === 'all'
      ? decisionCopy.heroTitle ?? listingCopy.hero?.title ?? content.hero?.title ?? scopeDefaults.heroTitle
      : scopeDefaults.heroTitle;
  const heroSubhead =
    scope === 'all'
      ? decisionCopy.heroSubtitle ?? listingCopy.hero?.subtitle ?? content.hero?.subtitle ?? scopeDefaults.heroSubhead
      : scopeDefaults.heroSubhead;
  const { heroCards, cards } = await prepareModelsCatalogCards({
    activeLocale,
    engineMetaCopy: (content.meta ?? {}) as ModelsCatalogEngineMetaCopy,
    engineTypeLabelOverrides: content.engineTypeLabels as Record<string, string> | undefined,
    galleryCopy,
    scope,
  });
  const heroData = buildModelsCatalogHeroData({ activeLocale, cards: heroCards });

  const heroTitleParts = splitModelsHeroTitle(latest?.headlines[scope] ?? heroTitle);
  const heroAccentParts = splitHeroAccentTitle(heroTitleParts.accent);
  const galleryVisibleFilters: Array<'sort' | 'mode' | 'format' | 'duration' | 'price' | 'age'> =
    scope === 'all'
      ? ['sort', 'format', 'mode', 'price', 'age']
      : scope === 'image'
        ? ['sort', 'format', 'price', 'age']
        : ['sort', 'format', 'mode', 'price', 'duration', 'age'];
  const gallerySrTitle =
    scope === 'all' ? listingCopy.grid?.srTitle ?? scopeDefaults.gridSrTitle : scopeDefaults.gridSrTitle;
  const galleryBridgeText =
    scope === 'all' ? listingCopy.grid?.bridgeText ?? scopeDefaults.bridgeText : scopeDefaults.bridgeText;
  async function ModelsCatalogSections() {
    const modelCards = await cards;
    const decisionData = buildModelsCatalogDecisionData({ activeLocale, cards: modelCards });
    const faqItems =
      scope === 'all'
        ? decisionData.faqItems
        : buildModelsFaqItems({
            listingFaq: listingCopy.reliability?.faq,
            scope,
          });

    const breadcrumbJsonLd = buildModelsCatalogBreadcrumbJsonLd({
      activeLocale,
      breadcrumbCurrent: scopeDefaults.breadcrumbCurrent,
      scope,
    });
    const itemListJsonLd = buildModelsCatalogItemListJsonLd({ activeLocale, modelCards, scope });
    const faqJsonLd = buildModelsCatalogFaqJsonLd(faqItems);
    return (
      <>
        {scope === 'all' && decisionData.recommendedCards.length ? (
          <ModelsCatalogRecommendedSection
            locale={activeLocale}
            title={decisionCopy.recommendedTitle ?? scopeDefaults.chooseOutcomeTitle}
            subtitle={decisionCopy.recommendedSubtitle ?? scopeDefaults.chooseOutcomeSubtitle}
            cards={decisionData.recommendedCards}
            allModelsLabel={decisionCopy.recommendedSeeAll ?? decisionCopy.allModelsTitle ?? gallerySrTitle}
            statsLabels={{
              from: decisionCopy.recommendedFromLabel ?? galleryCopy.stats?.from ?? 'From',
              duration: decisionCopy.recommendedDurationLabel ?? galleryCopy.stats?.maxDurShort ?? 'Max dur.',
              resolution: decisionCopy.recommendedResolutionLabel ?? galleryCopy.stats?.maxResShort ?? 'Max res.',
            }}
          />
        ) : null}

        <div className="py-8 sm:py-10">
          <ModelsCatalogGallerySection
            allowCompare={scope !== 'image'}
            bridgeText={galleryBridgeText}
            cards={modelCards}
            copy={content.gallery}
            ctaLabel={content.cardCtaLabel ?? 'View specs'}
            initialEngineType={scope === 'image' ? 'image' : 'video'}
            srTitle={gallerySrTitle}
            showEngineTypeTabs={scope === 'all'}
            title={scope === 'all' ? decisionCopy.allModelsTitle ?? scopeDefaults.gridSrTitle : scopeDefaults.gridSrTitle}
            subtitle={scope === 'all' ? decisionCopy.allModelsSubtitle ?? scopeDefaults.bridgeText : scopeDefaults.bridgeText}
            visibleFilters={galleryVisibleFilters}
          />
        </div>

        <div className="container-page max-w-[1248px] pb-[var(--section-padding-y)]">
          <div className="space-y-6">
            {scope === 'all' ? (
              <>
                <ModelsCatalogPopularComparisons
                  title={decisionCopy.popularComparisonsTitle ?? scopeDefaults.reliabilityTitle}
                  subtitle={decisionCopy.popularComparisonsSubtitle ?? scopeDefaults.reliabilitySubtitle}
                  hubLabel={decisionCopy.compareHubLabel ?? 'Compare hub'}
                  comparisons={decisionData.popularComparisons}
                />
                <ModelsCatalogPricingLimitsSection
                  title={decisionCopy.pricingLimitsTitle ?? scopeDefaults.reliabilityTitle}
                  body={decisionCopy.pricingLimitsBody ?? scopeDefaults.reliabilitySubtitle}
                  items={decisionData.pricingLimits}
                  locale={activeLocale}
                />
              </>
            ) : null}
            <ModelsCatalogDecisionFaq
              title={scope === 'all' ? decisionCopy.faqTitle ?? scopeDefaults.reliabilityTitle : scopeDefaults.reliabilityTitle}
              items={faqItems}
            />
          </div>
        </div>

        <ModelsCatalogJsonLdScripts
          breadcrumbJsonLd={breadcrumbJsonLd}
          faqJsonLd={faqJsonLd}
          itemListJsonLd={itemListJsonLd}
        />
      </>
    );
  }

  return (
    <div className="bg-bg text-text-primary">
      <ModelsCatalogAnchorRestore />
      <ModelsCatalogHero
        cards={heroCards}
        imageOnly={scope === 'image'}
        badges={heroData.badges}
        eyebrow={decisionCopy.eyebrow ?? scopeDefaults.breadcrumbCurrent ?? 'AI model directory'}
        heroAccentParts={heroAccentParts}
        heroSubhead={latest?.intros[scope] ?? heroSubhead}
        heroTitleParts={heroTitleParts}
        primaryCtaLabel={decisionCopy.primaryCta ?? 'Browse models'}
        secondaryCtaLabel={scope === 'image' && latest ? scopeDefaults.ctaPrimaryLabel : decisionCopy.secondaryCta ?? 'Compare engines'}
        topPicks={heroData.topPicks}
        topPicksTitle={decisionCopy.topPicksTitle ?? 'Recommended starting points'}
        topPicksViewAllLabel={decisionCopy.topPicksViewAll ?? 'View all recommendations'}
      />
      <ModelsCatalogScopeNav locale={activeLocale} scope={scope} />
      {scope === 'all' ? (
        <ModelsCatalogUseCaseStrip
          bestLabel={latest?.tryLabel ?? decisionCopy.bestLabel ?? 'Best'}
          title={decisionCopy.useCasesTitle ?? scopeDefaults.chooseOutcomeTitle}
          viewAllLabel={decisionCopy.useCasesViewAll ?? scopeDefaults.ctaPrimaryLabel}
          items={heroData.useCases}
        />
      ) : null}
      <Suspense fallback={<div className="min-h-screen" aria-hidden="true" />}>
        <ModelsCatalogSections />
      </Suspense>
      <ModelsCatalogDirectory cards={heroCards} locale={activeLocale} />
    </div>
  );
}
