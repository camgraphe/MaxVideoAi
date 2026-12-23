import { publicPageDate } from '@/lib/seo/public-dates';
import { compareDecision, compareGenerationNotice } from './_lib/compare-decision';
import { comparisonEvidenceSchema, comparisonReferences } from './_lib/compare-references';
import '@/styles/marketing-compare.css';
import './_components/compare-duel.css';
import './_components/compare-report.css';
import type { Metadata } from 'next';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { localePathnames, locales } from '@/i18n/locales';
import { resolveDictionary } from '@/lib/i18n/server';
import { buildMetadataUrls } from '@/lib/metadataUrls';
import { CompareDetailContent } from './_components/CompareDetailContent';
import {
  COMPARE_SLUG_MAP,
  ENGINE_OPTIONS,
  TROPHY_COMPARISONS,
} from './_lib/compare-page-config';
import type { Params } from './_lib/compare-page-types';
import { buildCompareDetailLabels, buildCompareDetailPageText, type ComparePageCopy } from './_lib/compare-page-copy';
import { getComparePageOverride } from './_lib/compare-page-overrides';
import { buildCompareFaqItems, buildCompareFaqJsonLd } from './_lib/compare-page-faq';
import { buildComparePageMetadata } from './_lib/compare-page-metadata';
import { buildRelatedComparisonLinks } from './_lib/compare-page-related-links';
import { loadComparePageData } from './_lib/compare-page-route-data';
import { buildCompareBreadcrumbJsonLd, buildCompareWebPageJsonLd } from './_lib/compare-page-schema';
import { buildComparisonMetrics } from './_lib/compare-page-scorecard';
import { getComparisonLaunchReview, getLaunchCapabilityScoreboard } from './_lib/compare-score-copy';
import { buildCompareSpecRows } from './_lib/compare-page-spec-rows';
import {
  getCanonicalCompareSlug,
  getEngineAccent,
  isEngineGeneratable,
  resolveEngines,
  resolveExcludedCompareRedirect,
  resolveLegacyCompareRedirect,
} from './_lib/compare-page-helpers';

export const dynamicParams = true;

export async function generateStaticParams(): Promise<Params[]> {
  const params: Params[] = [];
  locales.forEach((locale) => {
    TROPHY_COMPARISONS.forEach((slug) => {
      const canonical = getCanonicalCompareSlug(slug)?.canonicalSlug ?? slug;
      params.push({ locale, slug: canonical });
    });
  });
  return params;
}

export async function generateMetadata(
  props: {
    params: Promise<Params>;
    searchParams?: Promise<{ order?: string }>;
  }
): Promise<Metadata> {
  return buildComparePageMetadata(props);
}

export default async function CompareDetailPage(
  props: {
    params: Promise<Params>;
    searchParams?: Promise<{ order?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const activeLocale = params.locale ?? 'en';
  const { dictionary } = await resolveDictionary({ locale: activeLocale });
  const compareCopy = (dictionary.comparePage ?? {}) as ComparePageCopy;
  const labels = buildCompareDetailLabels(compareCopy);
  const slug = params.slug;
  const canonicalInfo = getCanonicalCompareSlug(slug);
  if (!canonicalInfo) {
    notFound();
  }
  const requestedOrder = typeof searchParams?.order === 'string' ? searchParams.order : null;
  const excludedRedirect = resolveExcludedCompareRedirect({ slug: canonicalInfo.canonicalSlug, order: requestedOrder, locale: activeLocale });
  if (excludedRedirect) redirect(excludedRedirect);
  const legacyRedirect = resolveLegacyCompareRedirect({ slug: canonicalInfo.canonicalSlug, order: requestedOrder, locale: activeLocale });
  if (legacyRedirect) permanentRedirect(legacyRedirect);
  const resolved = resolveEngines(canonicalInfo.canonicalSlug);
  if (!resolved) {
    notFound();
  }
  const localePrefix = localePathnames[activeLocale] ? `/${localePathnames[activeLocale]}` : '';
  const compareBase = COMPARE_SLUG_MAP[activeLocale] ?? COMPARE_SLUG_MAP.en ?? 'ai-video-engines';
  const compareHubHref = `${localePrefix}/${compareBase}`.replace(/\/{2,}/g, '/');
  const canonicalSlug = canonicalInfo.canonicalSlug;
  const authoredOverride = getComparePageOverride(activeLocale, canonicalSlug);
  const launchReview = getComparisonLaunchReview(resolved.left.modelSlug, resolved.right.modelSlug);
  const pageOverride = launchReview && !authoredOverride?.capabilityScoreboard
    ? { ...authoredOverride, capabilityScoreboard: getLaunchCapabilityScoreboard(activeLocale) }
    : authoredOverride;
  const compareHubCanonicalUrl = buildMetadataUrls(activeLocale, undefined, { englishPath: '/ai-video-engines' }).canonical;
  const comparisonCanonicalUrl = buildMetadataUrls(activeLocale, undefined, {
    englishPath: `/ai-video-engines/${canonicalSlug}`,
  }).canonical;
  const metaOverride = {
    ...(compareCopy.meta?.slugOverrides?.[canonicalSlug] ?? {}),
    ...(pageOverride?.meta ?? {}),
  };
  if (canonicalSlug !== slug) {
    const orderParam = requestedOrder ?? canonicalInfo.leftSlug;
    const query = orderParam ? `?order=${orderParam}` : '';
    permanentRedirect(`${localePrefix}/${compareBase}/${canonicalSlug}${query}`.replace(/\/{2,}/g, '/'));
  }
  let { left, right } = resolved;
  const shouldSwapDisplayOrder = Boolean(requestedOrder && requestedOrder === right.modelSlug);
  if (shouldSwapDisplayOrder) {
    [left, right] = [right, left];
  }
  const { routeData, leftGallery, rightGallery, samePromptCases } = await loadComparePageData({ activeLocale, left, right, canonicalSlug });
  left = routeData.left;
  right = routeData.right;
  const {
    criteriaCount,
    engineScoresBySlug,
    engineScoreReviewsBySlug,
    hasPrelaunchEngine,
    leftOverall,
    leftPricingDisplay,
    leftScore,
    leftSpecs,
    pairHasKling3Native4k,
    pairHasNativeAudio,
    rightOverall,
    rightPricingDisplay,
    rightScore,
    rightSpecs,
  } = routeData;
  const {
    generateWithLabel,
    heroIntroTemplate,
    prelaunchNotice,
    scorecardCriteriaLabel,
    scorecardProvisionalNote,
  } = buildCompareDetailPageText({
    activeLocale,
    compareCopy,
    criteriaCount,
    hasPrelaunchEngine,
    labels,
    pageHeroIntro: pageOverride?.heroIntro,
    pairHasKling3Native4k,
    hasShowdownSlots: false,
  });
  const leftAccent = getEngineAccent(left);
  const rightAccent = getEngineAccent(right);
  const leftCanGenerate = isEngineGeneratable(left);
  const rightCanGenerate = isEngineGeneratable(right);
  // Observed production latency is not a controlled editorial speed score.
  const speedScores = { leftScore: null, rightScore: null };
  const resolvedLeftOptions = ENGINE_OPTIONS;
  const resolvedRightOptions = ENGINE_OPTIONS;
  const specLabels = compareCopy.specLabels ?? {};
  const specRows = buildCompareSpecRows({
    activeLocale,
    leftLatency: routeData.leftLatency,
    rightLatency: routeData.rightLatency,
    left,
    right,
    leftSpecs,
    rightSpecs,
    leftPricingDisplay,
    rightPricingDisplay,
    pairHasNativeAudio,
    specLabels,
    withCapabilityScoreboard: Boolean(pageOverride?.capabilityScoreboard),
  });

  const relatedLinks = buildRelatedComparisonLinks(canonicalSlug, activeLocale);

  const generationNotice = compareGenerationNotice(activeLocale, left, right);
  const decisionSummary = generationNotice ?? pageOverride?.decisionSummary
    ?? compareDecision(activeLocale, left, right, leftSpecs, rightSpecs);
  const presentation = decisionSummary ? { ...pageOverride, generationNotice, decisionSummary } : pageOverride;
  const faqItems = buildCompareFaqItems({
    activeLocale,
    compareCopy,
    labels,
    left,
    right,
    leftPricingDisplay,
    rightPricingDisplay,
    leftSpecs,
    rightSpecs,
    pageOverride: presentation,
    pairHasKling3Native4k,
    pairHasNativeAudio,
    specLabels,
    hasShowdownSlots: false,
  });
  const faqJsonLd = buildCompareFaqJsonLd(faqItems);

  const breadcrumbJsonLd = buildCompareBreadcrumbJsonLd({
    compareCopy,
    compareHubCanonicalUrl,
    comparisonCanonicalUrl,
    left,
    right,
  });

  const webPageJsonLd = buildCompareWebPageJsonLd({
    dateModified: publicPageDate(`/ai-video-engines/${canonicalSlug}`, activeLocale),
    authored: authoredOverride,
    compareHubCanonicalUrl,
    evidence: comparisonEvidenceSchema(activeLocale, comparisonReferences(activeLocale, left, right, routeData.specSources)),
    compareCopy,
    comparisonCanonicalUrl,
    pairHasNativeAudio,
    left,
    metaOverride,
    right,
  });

  const leftLaunchReview = getComparisonLaunchReview(left.modelSlug, right.modelSlug, left.modelSlug);
  const rightLaunchReview = getComparisonLaunchReview(left.modelSlug, right.modelSlug, right.modelSlug);
  const comparisonMetrics = buildComparisonMetrics({
    leftHasAudio: left.engine?.audio,
    rightHasAudio: right.engine?.audio,
    leftLatency: routeData.leftLatency,
    rightLatency: routeData.rightLatency,
    activeLocale,
    compareCopy,
    leftLaunchReview,
    rightLaunchReview,
    leftScore,
    rightScore,
    pairHasNativeAudio,
    speedScores,
  });

  return (
    <CompareDetailContent
      priceSnapshotAt={routeData.priceSnapshotAt}
      specSources={routeData.specSources}
      galleries={{ left: leftGallery, right: rightGallery }}
      samePromptCases={samePromptCases}
      returnPath={`${localePrefix}/${compareBase}/${canonicalSlug}`}
      activeLocale={activeLocale}
      breadcrumbJsonLd={breadcrumbJsonLd}
      compareCopy={compareCopy}
      compareHubHref={compareHubHref}
      comparisonMetrics={comparisonMetrics}
      launchEditorialReviews={[leftLaunchReview, rightLaunchReview].filter(review => review !== undefined)}
      criteriaCount={criteriaCount}
      faqItems={faqItems}
      faqJsonLd={faqJsonLd}
      generateWithLabel={generateWithLabel}
      heroIntroTemplate={heroIntroTemplate}
      labels={labels}
      left={left}
      leftAccent={leftAccent}
      leftCanGenerate={leftCanGenerate}
      leftScoreUpdated={leftLaunchReview?.criteriaReviewedAt ?? leftScore?.last_updated ?? null}
      leftOverall={leftOverall}
      leftPricingDisplay={leftPricingDisplay}
      pageOverride={presentation}
      pairHasNativeAudio={pairHasNativeAudio}
      prelaunchNotice={prelaunchNotice}
      relatedLinks={relatedLinks}
      resolvedLeftOptions={resolvedLeftOptions}
      resolvedRightOptions={resolvedRightOptions}
      engineScoresBySlug={engineScoresBySlug}
      engineScoreReviewsBySlug={engineScoreReviewsBySlug}
      leftScoreReview={leftScore?.review}
      rightScoreReview={rightScore?.review}
      right={right}
      rightAccent={rightAccent}
      rightCanGenerate={rightCanGenerate}
      rightScoreUpdated={rightLaunchReview?.criteriaReviewedAt ?? rightScore?.last_updated ?? null}
      rightOverall={rightOverall}
      rightPricingDisplay={rightPricingDisplay}
      scorecardCriteriaLabel={scorecardCriteriaLabel}
      scorecardProvisionalNote={scorecardProvisionalNote}
      specRows={specRows}
      webPageJsonLd={webPageJsonLd}
    />
  );
}
