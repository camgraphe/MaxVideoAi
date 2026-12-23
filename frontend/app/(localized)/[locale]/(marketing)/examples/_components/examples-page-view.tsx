import { PageUpdate } from '@/components/seo/PageUpdate';
import { AcademyGuides } from '@/components/marketing/AcademyGuides';
import { galleryPromptLinks } from '@/lib/examples/prompt-films';
import { ExamplesPromptStarters } from './examples-prompt-starters';
import { Suspense, type ReactNode } from 'react';
import { CharacterStudioPublicFilms } from '@/components/tools/character-builder/landing/CharacterStudioPublicFilms';
import type { ExamplesVersionLink } from '../_lib/examples-version-links';
import clsx from 'clsx';
import styles from './examples-editorial.module.css';
import type { ExampleGalleryVideo } from '@/components/examples/ExamplesGalleryGrid';
import type { AppLocale } from '@/i18n/locales';
import type { ExampleHeroLink } from '@/lib/examples/modelLandingTypes';
import type { ExampleSort, listExamplesPage } from '@/server/videos';
import type { ExamplesModelLink } from '../_lib/examples-page-data';
import type { ExamplesNextStepLink } from '../_lib/examples-page-copy';
import type { EngineFilterOption } from '../_lib/examples-route-utils';
import { ExamplesEngineFilterNav } from './examples-engine-filter-nav';
import { ExamplesJsonLdScripts } from './examples-jsonld-scripts';
import {
  ExamplesFaqSection,
  ExamplesFamilyIntro,
  ExamplesGallerySection,
  ExamplesIntroHero,
  ExamplesModelLandingCardsSection,
  ExamplesModelLinksSection,
  ExamplesNextStepsSection,
  ExamplesPaginationNav,
  ExamplesSummarySection,
} from './examples-route-sections';

type ExampleRouteVideo = Awaited<ReturnType<typeof listExamplesPage>>['items'][number];
type ExamplesPaginationHref = string | { pathname: '/examples'; query?: Record<string, string> };

type ExamplesPageViewProps = {
  browseByModelLabel: string;
  breadcrumbJsonLd: unknown;
  collectionJsonLd?: { dateModified: string } | null;
  currentModelPagesLabel: string;
  currentPage: number;
  displayTotalPages: number;
  engineFilterAllLabel: string;
  engineFilterOptions: EngineFilterOption[];
  faqBlock: {
    title: string;
    items: Array<{
      question: string;
      answer: string;
    }>;
  };
  faqJsonLd: unknown;
  galleryUiCopy: {
    audioAvailable: string;
    detailsCta: string;
    loading: string;
    noPreview: string;
  };
  getEngineFilterHref: (engineId: string | null) => string;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  heroBody: string;
  heroLead: string;
  heroSubtitle: string;
  heroTitle: string;
  heroLink?: ExampleHeroLink;
  initialDesktopBatch: number;
  initialExamples: ExampleGalleryVideo[];
  priceSlots?: Record<string, ReactNode>;
  promptStarters: ExamplesVersionLink[];
  initialMobileBatch: number;
  isModelLanding: boolean;
  itemListJson: unknown;
  loadMoreLabel: string;
  locale: AppLocale;
  longDescription: string;
  mainVideo: {
    video: ExampleRouteVideo;
    card: ExampleGalleryVideo;
  } | null;
  mainVideoCopy: {
    audioOn: string;
    fullPrompt: string;
    openExample: string;
    openWatchPage: string;
    preview: string;
  };
  mainVideoFeature: {
    aspectRatio: string;
    contentUrl: string | null;
    heroLine: string | null;
    isPortrait: boolean;
    mimeType: string;
    poster: string | null;
    promptFull: string | null;
    title: string;
  };
  modelLandingSections?: Array<{
    title: string;
    body: string;
  }>;
  modelLandingGuideTitle?: string;
  modelLandingSummary?: string;
  modelLandingLabel?: string;
  modelLinks: ExamplesModelLink[];
  modelPagesLabel: string;
  nextHref: ExamplesPaginationHref;
  nextLabel: string;
  nextOffsetStart: number;
  nextStepLinks: ExamplesNextStepLink[];
  pageLabel: string;
  pageOffsetEnd: number;
  previousHref: ExamplesPaginationHref;
  previousLabel: string;
  pricingLinkLabel: string;
  pricingPath: string;
  primaryModelLinks: ExamplesModelLink[];
  selectedEngine: string | null;
  showGallerySection: boolean;
  sort: ExampleSort;
  supportedOlderModelLinks: ExamplesModelLink[];
  supportedOlderVersionLabel: string;
  totalPages: number;
  usesCurrentAndSupportedBlocks: boolean;
};

export function ExamplesPageView({
  browseByModelLabel,
  breadcrumbJsonLd,
  collectionJsonLd,
  currentModelPagesLabel,
  currentPage,
  displayTotalPages,
  engineFilterAllLabel,
  engineFilterOptions,
  faqBlock,
  faqJsonLd,
  galleryUiCopy,
  getEngineFilterHref,
  hasNextPage,
  hasPreviousPage,
  heroBody,
  heroLead,
  heroSubtitle,
  heroTitle,
  heroLink,
  initialDesktopBatch,
  initialExamples,
  priceSlots,
  promptStarters,
  initialMobileBatch,
  isModelLanding,
  itemListJson,
  loadMoreLabel,
  locale,
  longDescription,
  modelLandingSections,
  modelLandingGuideTitle,
  modelLandingLabel,
  modelLandingSummary,
  modelLinks,
  modelPagesLabel,
  nextHref,
  nextLabel,
  nextOffsetStart,
  nextStepLinks,
  pageLabel,
  pageOffsetEnd,
  previousHref,
  previousLabel,
  pricingLinkLabel,
  pricingPath,
  primaryModelLinks,
  selectedEngine,
  showGallerySection,
  sort,
  supportedOlderModelLinks,
  supportedOlderVersionLabel,
  totalPages,
  usesCurrentAndSupportedBlocks,
}: ExamplesPageViewProps) {
  const illustrated = process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3';
  const hubSubtitle = locale === 'fr'
    ? 'Explorez les vidéos. Retrouvez leur prompt. Créez la vôtre.'
    : locale === 'es'
      ? 'Explora los videos. Copia el prompt. Crea tu versión.'
      : 'Explore the videos. Find the prompt. Create your own.';

  return (
    <>
      <ExamplesEngineFilterNav
        locale={locale}
        browseByModelLabel={browseByModelLabel}
        engineFilterAllLabel={engineFilterAllLabel}
        engineFilterOptions={engineFilterOptions}
        getEngineFilterHref={getEngineFilterHref}
        selectedEngine={selectedEngine}
      />

      <div
        className={clsx(
          'container-page max-w-[1800px]',
          engineFilterOptions.length ? 'pb-[var(--section-padding-y)] pt-4 sm:pt-6' : 'section'
        )}
      >
        <div className={clsx("space-y-6 sm:space-y-8", illustrated && styles.collection)}>
          <ExamplesIntroHero
            update={collectionJsonLd && <PageUpdate day={collectionJsonLd.dateModified} locale={locale} subject={isModelLanding ? 'guide' : 'page'} />}
            heroLead={heroLead}
            heroSubtitle={isModelLanding || illustrated ? heroSubtitle : hubSubtitle}
            heroTitle={heroTitle}
            heroLink={isModelLanding ? heroLink : undefined}
          />

          <ExamplesGallerySection
            audioAvailableLabel={galleryUiCopy.audioAvailable}
            detailsCtaLabel={galleryUiCopy.detailsCta}
            engineFilter={selectedEngine?.toLowerCase() ?? null}
            initialDesktopBatch={initialDesktopBatch}
            initialExamples={initialExamples}
            priceSlots={priceSlots}
            initialMobileBatch={initialMobileBatch}
            initialOffset={nextOffsetStart}
            loadMoreLabel={loadMoreLabel}
            loadingLabel={galleryUiCopy.loading}
            locale={locale}
            noPreviewLabel={galleryUiCopy.noPreview}
            pageOffsetEnd={pageOffsetEnd}
            prioritizeFirstPoster={true}
            openingEnabled={currentPage === 1 && sort === 'playlist'}
            show={showGallerySection}
            sort={sort}
          />

          <ExamplesPaginationNav
            currentPage={currentPage}
            displayTotalPages={displayTotalPages}
            hasNextPage={hasNextPage}
            hasPreviousPage={hasPreviousPage}
            nextHref={nextHref}
            nextLabel={nextLabel}
            pageLabel={pageLabel}
            previousHref={previousHref}
            previousLabel={previousLabel}
            show={totalPages > 1}
          />

          <div className={styles.editorial}>
            {!isModelLanding && !selectedEngine && currentPage === 1 && sort === 'playlist' ? (
              <div id="character-studio" className="scroll-mt-24">
                <Suspense fallback={null}>
                  <CharacterStudioPublicFilms locale={locale} showLink excludedVideoUrls={initialExamples.flatMap(video => video.videoUrl ? [video.videoUrl] : [])} />
                </Suspense>
              </div>
            ) : null}

            {isModelLanding ? (
              <div className={styles.guide}>
                <div className={styles.guideText}>
                  {heroBody && modelLandingLabel ? (
                    <ExamplesFamilyIntro body={heroBody} label={modelLandingLabel} locale={locale} title={modelLandingGuideTitle} />
                  ) : null}

                  {currentPage === 1 && sort === 'playlist' ? (
                    <ExamplesPromptStarters locale={locale} starters={promptStarters} />
                  ) : null}
                  {modelLandingSummary ? (
                    <ExamplesSummarySection longDescription={longDescription} modelLandingSummary={modelLandingSummary} />
                  ) : null}
                </div>
                <ExamplesModelLinksSection
                  currentModelPagesLabel={currentModelPagesLabel}
                  galleryExamples={initialExamples}
                  isModelLanding={isModelLanding}
                  locale={locale}
                  modelLinks={modelLinks}
                  modelPagesLabel={modelPagesLabel}
                  pricingLinkLabel={pricingLinkLabel}
                  pricingPath={pricingPath}
                  primaryModelLinks={primaryModelLinks}
                  selectedEngine={selectedEngine}
                  supportedOlderModelLinks={supportedOlderModelLinks}
                  supportedOlderVersionLabel={supportedOlderVersionLabel}
                  usesCurrentAndSupportedBlocks={usesCurrentAndSupportedBlocks}
                />
              </div>
            ) : !illustrated ? (
              <ExamplesSummarySection longDescription={longDescription} />
            ) : null}

            <ExamplesModelLandingCardsSection
              sections={modelLandingSections}
              family={selectedEngine}
              locale={locale}
              promptLinks={sort === 'playlist' ? galleryPromptLinks(selectedEngine, locale, initialExamples) : []} />

            {currentPage === 1 && sort === 'playlist' && <AcademyGuides source="gallery" family={selectedEngine} locale={locale} />}

            <ExamplesNextStepsSection
              locale={locale}
              nextStepLinks={nextStepLinks}
              intro={isModelLanding ? undefined : longDescription}
            />

            <ExamplesFaqSection faqBlock={faqBlock} />
          </div>
        </div>

        <ExamplesJsonLdScripts
          breadcrumbJsonLd={breadcrumbJsonLd}
          faqJsonLd={faqJsonLd}
          itemListJson={collectionJsonLd ? [collectionJsonLd, itemListJson].filter(Boolean) : itemListJson}
        />
      </div>
    </>
  );
}
