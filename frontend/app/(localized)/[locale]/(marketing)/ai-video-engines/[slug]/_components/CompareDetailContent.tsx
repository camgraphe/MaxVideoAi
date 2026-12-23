import { AcademyGuides } from '@/components/marketing/AcademyGuides';
import { CompareInteractionTracking } from './CompareInteractionTracking.client';
import { buildComparisonExport, publicComparisonUrl } from '../_lib/compare-export';
import { formatEngineName } from '../_lib/compare-page-engine-formatting';
import type { AppLocale } from '@/i18n/locales';
import type { BenchmarkScoreReview } from '@/lib/benchmark-score-review';
import { Link } from '@/i18n/navigation';
import type { SelectOption } from '@/components/ui/SelectMenu';
import type { CompareDetailLabels, ComparePageCopy } from '../_lib/compare-page-copy';
import type { CompareFaqItem } from '../_lib/compare-page-faq';
import type { EngineAccent } from '../_lib/compare-page-helpers';
import type { ComparePagePresentation } from '../_lib/compare-page-overrides-types';
import type { RelatedComparisonLink } from '../_lib/compare-page-related-links';
import type { CompareMetric } from '../_lib/compare-page-scorecard';
import type { ComparisonLaunchReview } from '../_lib/compare-score-copy';
import type { CompareSpecRow } from '../_lib/compare-page-spec-rows';
import type { ComparePricingDisplay, EngineCatalogEntry } from '../_lib/compare-page-types';
import { CompareDetailHero } from './CompareDetailHero';
import { CompareEngineHeroCards } from './CompareEngineHeroCards';
import { CompareFaqSection } from './CompareFaqSection';
import { ComparePricingQuickSection } from './ComparePricingQuickSection';
import { CompareRelatedSection } from './CompareRelatedSection';
import { CompareScorecardSection } from './CompareScorecardSection';
import { CompareModelGalleries } from './CompareModelGalleries';
import type { CompareGalleryVideo } from '../_lib/compare-gallery-data';
import type { SamePromptCase } from '../_lib/compare-same-prompt-data';
import { CompareSamePromptSection } from './CompareSamePromptSection';
import { CompareCapabilityScoreboard, CompareSpecsSection } from './CompareSpecsSection';

type CompareDetailContentProps = {
  galleries: { left: CompareGalleryVideo[]; right: CompareGalleryVideo[] };
  samePromptCases: SamePromptCase[];
  returnPath: string;
  priceSnapshotAt: string;
  specSources: Array<{ name: string; urls: string[] }>;
  activeLocale: AppLocale;
  breadcrumbJsonLd: unknown;
  compareCopy: ComparePageCopy;
  compareHubHref: string;
  comparisonMetrics: CompareMetric[];
  launchEditorialReviews: ComparisonLaunchReview[];
  criteriaCount: number;
  engineScoresBySlug: Record<string, number>;
  engineScoreReviewsBySlug?: Record<string, 'editorial-estimated'>;
  leftScoreReview?: BenchmarkScoreReview | null;
  rightScoreReview?: BenchmarkScoreReview | null;
  faqItems: CompareFaqItem[];
  faqJsonLd: unknown;
  generateWithLabel: string;
  heroIntroTemplate: string;
  labels: CompareDetailLabels;
  left: EngineCatalogEntry;
  leftAccent: EngineAccent;
  leftCanGenerate: boolean;
  leftScoreUpdated: string | null;
  leftOverall: number | null;
  leftPricingDisplay: ComparePricingDisplay;
  pageOverride?: ComparePagePresentation | null;
  pairHasNativeAudio: boolean;
  prelaunchNotice: { title: string; body: string } | null;
  relatedLinks: RelatedComparisonLink[];
  resolvedLeftOptions: SelectOption[];
  resolvedRightOptions: SelectOption[];
  right: EngineCatalogEntry;
  rightAccent: EngineAccent;
  rightCanGenerate: boolean;
  rightScoreUpdated: string | null;
  rightOverall: number | null;
  rightPricingDisplay: ComparePricingDisplay;
  scorecardCriteriaLabel: string;
  scorecardProvisionalNote: string | null;
  specRows: CompareSpecRow[];
  webPageJsonLd: { dateModified?: string };
};

export function CompareDetailContent({
  galleries, returnPath, priceSnapshotAt, specSources, samePromptCases,
  activeLocale,
  breadcrumbJsonLd,
  compareCopy,
  compareHubHref,
  comparisonMetrics,
  launchEditorialReviews,
  criteriaCount,
  engineScoresBySlug,
  engineScoreReviewsBySlug,
  leftScoreReview,
  rightScoreReview,
  faqItems,
  faqJsonLd,
  generateWithLabel,
  heroIntroTemplate,
  labels,
  left,
  leftAccent,
  leftCanGenerate,
  leftScoreUpdated,
  leftOverall,
  leftPricingDisplay,
  pageOverride,
  pairHasNativeAudio,
  prelaunchNotice,
  relatedLinks,
  resolvedLeftOptions,
  resolvedRightOptions,
  right,
  rightAccent,
  rightCanGenerate,
  rightScoreUpdated,
  rightOverall,
  rightPricingDisplay,
  scorecardCriteriaLabel,
  scorecardProvisionalNote,
  specRows,
  webPageJsonLd,
}: CompareDetailContentProps) {
  const pair = { activeLocale, compareCopy, left, right };
  const duel = galleries.left.length > 0 && galleries.right.length > 0;
  const canonicalUrl = publicComparisonUrl(returnPath);
  const comparisonMarkdown = buildComparisonExport({ locale: activeLocale, path: returnPath,
    editorialReviews: launchEditorialReviews.map(review => ({
      date: review.date, score: review.score, modelName: formatEngineName(review.modelSlug === left.modelSlug ? left : right),
    })),
    editorialReviewNote: pageOverride?.capabilityScoreboard?.scoreNote,
    scoreReviews: [{ name: formatEngineName(left), review: leftScoreReview }, { name: formatEngineName(right), review: rightScoreReview }],
    leftName: formatEngineName(left), rightName: formatEngineName(right), metrics: comparisonMetrics, specRows,
    leftUpdated: leftScoreUpdated, rightUpdated: rightScoreUpdated, leftPricing: leftPricingDisplay,
    rightPricing: rightPricingDisplay, priceSnapshotAt, labels,
    sources: specSources, summary: pageOverride?.generationNotice ?? pageOverride?.quickVerdict?.body ?? pageOverride?.decisionSummary, samePromptCase: samePromptCases[0] });
  const scores = { comparisonMetrics, launchEditorialReviews, engineScoreReviewsBySlug };
  const cards = (
    <CompareEngineHeroCards
      {...pair} {...scores} duel={duel}
      engineScoresBySlug={engineScoresBySlug}
      leftOverall={leftOverall} rightOverall={rightOverall}
      resolvedLeftOptions={resolvedLeftOptions} resolvedRightOptions={resolvedRightOptions}
    />
  );
  const opening = { left: galleries.left.slice(0, 3), right: galleries.right.slice(0, 3) };
  const gallery = (
    <CompareModelGalleries locale={activeLocale} left={left} right={right} galleries={opening}
      hero={duel ? cards : undefined} hasSamePrompt={samePromptCases.length > 0}
      {...scores} />
  );
  return (
    <div id="comparison-detail" data-model-left={left.modelSlug} data-model-right={right.modelSlug} className="compare-editorial relative isolate">
      <CompareInteractionTracking locale={activeLocale} />
      <div className="compare-canvas">
        <div className="compare-flow">
          <CompareDetailHero
            dateModified={webPageJsonLd.dateModified}
            {...pair}
            compareHubHref={compareHubHref}
            duel={duel ? gallery : undefined}
            heroIntroTemplate={heroIntroTemplate}
            pageOverride={pageOverride}
            prelaunchNotice={prelaunchNotice}
            pricing={{ left: leftPricingDisplay, right: rightPricingDisplay }}
          />
          {!duel && cards}
          <CompareCapabilityScoreboard activeLocale={activeLocale} compareCopy={compareCopy} labels={labels}
            left={left} right={right} pageOverride={pageOverride} specRows={specRows} />
          {!duel && gallery}
          <section className="compare-report">
            <CompareScorecardSection galleries={galleries} scoreExample={pageOverride?.scoreExample}
              leftScoreReview={leftScoreReview}
              rightScoreReview={rightScoreReview}
              comparisonMarkdown={comparisonMarkdown}
              canonicalUrl={canonicalUrl}
              activeLocale={activeLocale}
              compareCopy={compareCopy}
              comparisonMetrics={comparisonMetrics}
              criteriaCount={criteriaCount}
              generateWithLabel={generateWithLabel}
              labels={labels}
              left={left}
              leftAccent={leftAccent}
              leftCanGenerate={leftCanGenerate}
              leftScoreUpdated={leftScoreUpdated}
              right={right}
              rightAccent={rightAccent}
              rightCanGenerate={rightCanGenerate}
              rightScoreUpdated={rightScoreUpdated}
              scorecardCriteriaLabel={scorecardCriteriaLabel}
              scorecardProvisionalNote={scorecardProvisionalNote}
              launchEditorialReviews={launchEditorialReviews}
            />
            <CompareSamePromptSection cases={samePromptCases} locale={activeLocale} />
            <ComparePricingQuickSection
              priceSnapshotAt={priceSnapshotAt}
              activeLocale={activeLocale}
              pricingCreditLink={pageOverride?.pricingCreditLink}
              left={left}
              leftPricingDisplay={leftPricingDisplay}
              right={right}
              rightPricingDisplay={rightPricingDisplay}
            />
            <CompareSpecsSection
              {...pair}
              sources={specSources}
              labels={labels}
              pageOverride={pageOverride}
              pairHasNativeAudio={pairHasNativeAudio}
              specRows={specRows}
            />
          </section>
          <AcademyGuides source="comparison" models={[left.modelSlug, right.modelSlug]} locale={activeLocale} />
          <CompareRelatedSection compareCopy={compareCopy} locale={activeLocale} relatedLinks={relatedLinks} />
          <CompareFaqSection
            {...pair}
            breadcrumbJsonLd={breadcrumbJsonLd}
            faqItems={faqItems}
            faqJsonLd={faqJsonLd}
            pageOverride={pageOverride}
            webPageJsonLd={webPageJsonLd}
          />

          <div className="compare-return">
            <Link href={compareHubHref} className="font-semibold text-brand hover:text-brandHover">
              {compareCopy.hero?.back ?? 'Back to comparisons'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
