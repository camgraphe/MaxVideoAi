import { SeedanceLaunchLink } from '@/components/marketing/SeedanceLaunchLink';
import { homeSocialPreview } from '@/lib/seo/social-preview-images';
import '@/styles/marketing-cinema.css';
import '@/styles/marketing-home.css';
import './_components/cinema/cinema.css';
import { CinemaHome } from './_components/cinema/CinemaHome';
import { CinemaHero } from './_components/cinema/CinemaHero';
import { createCinemaPrices } from './_components/cinema/pricing';
import { previewOrigin } from './_components/cinema/review';
import { Suspense } from 'react';
import { buildHomeComparisonData, buildHomeComparisonLinks } from './_lib/home-comparison-data';
import { HomePricingSection } from '@/components/marketing/home/HomePricingSection';
import { HomeDeferredPricing } from './_components/HomeDeferredPricing';
import { HomeCreativeWorlds } from '@/components/marketing/home/HomeCreativeWorlds';
import { HomeConversationSection } from '@/components/marketing/home/HomeConversationSection';
import { HomeCreationSection } from '@/components/marketing/home/HomeCreationSection';
import { HomeModelChoice } from '@/components/marketing/home/HomeModelChoice';
import { HomeToolsGallery } from '@/components/marketing/home/HomeToolsGallery';
import { HomeCharacterStudio } from '@/components/marketing/home/HomeCharacterStudio';
import { HomeCharacterStudioProof } from './_components/HomeCharacterStudioProof';
import { prepareHomePageData } from './_lib/home-page-data';
import { HomeDiscovery } from './_components/HomeDiscovery';
import { HomeModelDiscovery } from '@/components/marketing/home/HomeModelDiscovery';
import { assembleHomepageExampleCards } from './_lib/home-route-data/examples';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { resolveDictionary } from '@/lib/i18n/server';
import { normalizeAppLocale } from '@/i18n/locales';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { DeferredMarketingContent } from '@/components/marketing/DeferredMarketingContent';
import {
  HomeFaq,
  HomeHero,
  WorkflowSeoSummary,
  type WorkflowSeoSummaryCopy,
} from '@/components/marketing/home/HomeRedesignSections';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import {
  BEST_FOR_MAIN_SLUGS,
  buildBestForGuideCards,
  buildHeroContent,
  buildProgrammedHeroItems,
  filterProviderItems,
  type RedesignContent,
} from './_lib/home-route-data';
import { buildFaqSchema, buildItemListSchema, buildSoftwareSchema, serializeJsonLd } from './_lib/home-jsonld';

export const revalidate = 60;

const hasCinemaOpening = () => process.env.MAXVIDEOAI_HOME_HERO === 'v3';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = normalizeAppLocale(params.locale);
  const t = await getTranslations({ locale, namespace: 'home.meta' });

  return buildSeoMetadata({
    locale,
    title: t('title'),
    description: t('description'),
    hreflangGroup: 'home',
    ...homeSocialPreview(locale, hasCinemaOpening(), t('title')),
  });
}

export default async function HomePage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  const locale = normalizeAppLocale(params.locale);
  const { dictionary } = await resolveDictionary({ locale });
  const content = dictionary.home.redesign as RedesignContent;
  const workflowSeoCopy = dictionary.home.seoContent as WorkflowSeoSummaryCopy | undefined;
  const startupFameLabel = dictionary.home.partners?.startupFameLabel ?? 'Featured on Startup Fame';
  const hero = buildHeroContent(locale, content);
  const newHero = hasCinemaOpening();
  const newSections = process.env.MAXVIDEOAI_HOME_SECTIONS === 'v3';
  const prices = createCinemaPrices(locale);
  const preview = previewOrigin();
  const cinema = { locale, prices, preview, content, credit: startupFameLabel };
  if (newHero && newSections) return <CinemaHome {...cinema} />;
  const pendingData = prepareHomePageData(locale, content);
  const { programmedHeroSlots, engineScores } = await pendingData.critical;
  const programmedHeroItems = buildProgrammedHeroItems(locale, content, programmedHeroSlots);
  if (newSections) {
    return <CinemaHome {...cinema} originalHero={
      <HomeHero copy={hero} programmedHeroItems={programmedHeroItems} currentHeroPricesPending={pendingData.heroPrices} locale={locale} />
    } />;
  }
  const primaryBestForCards = buildBestForGuideCards(content, BEST_FOR_MAIN_SLUGS);
  const comparisonScores = buildHomeComparisonData(engineScores);
  const comparison = <HomeModelChoice locale={locale} scores={comparisonScores} startupFameLabel={startupFameLabel} comparisons={buildHomeComparisonLinks()} />;
  const providers = filterProviderItems(content);
  const fallbackExamples = assembleHomepageExampleCards({ locale, content, globalCandidates: [], familyVideos: new Map() });
  const mcpLink = getMcpInternalLink(locale, 'home');
  const softwareSchema = buildSoftwareSchema(content, locale);
  const faqSchema = buildFaqSchema(content.faq.items);
  const itemListSchema = buildItemListSchema(content, providers);

  return (
    <div className="home-monochrome home-cinema">
      {newHero ? <div className="mv-home"><CinemaHero locale={locale} prices={prices} preview={preview} /></div> : <HomeHero
        copy={hero}
        programmedHeroItems={programmedHeroItems}
        currentHeroPricesPending={pendingData.heroPrices}
        locale={locale}
      />}
      <SeedanceLaunchLink locale={locale} placement="home" />
      <DeferredMarketingContent><HomeCreationSection locale={locale} /></DeferredMarketingContent>
      <DeferredMarketingContent>
        <Suspense fallback={<HomeCharacterStudio locale={locale} />}>
          <HomeCharacterStudioProof locale={locale} />
        </Suspense>
      </DeferredMarketingContent>
      <DeferredMarketingContent>
        <HomeCreativeWorlds locale={locale} cards={primaryBestForCards} examplesCopy={content.examples} modelDiscovery={
          <Suspense fallback={<HomeModelDiscovery locale={locale} examples={fallbackExamples} providers={providers} copy={content.examples} />}>
            <HomeDiscovery locale={locale} examples={pendingData.examples} providers={providers} copy={content.examples} />
          </Suspense>
        } />
      </DeferredMarketingContent>
      <DeferredMarketingContent>
        <Suspense fallback={comparison}>{comparison}</Suspense>
      </DeferredMarketingContent>
      <DeferredMarketingContent>
        <HomeToolsGallery locale={locale} />
      </DeferredMarketingContent>
      <DeferredMarketingContent>
        <HomeConversationSection locale={locale} assistantHref={mcpLink?.href} />
      </DeferredMarketingContent>
      <DeferredMarketingContent>
        <Suspense fallback={<HomePricingSection locale={locale} copy={content.pricingTrust} pending />}>
          <HomeDeferredPricing locale={locale} models={pendingData.priceModels} copy={content.pricingTrust} />
        </Suspense>
      </DeferredMarketingContent>
      <DeferredMarketingContent>
        {workflowSeoCopy ? <WorkflowSeoSummary copy={workflowSeoCopy} locale={locale} /> : null}
        <HomeFaq copy={content.faq} items={content.faq.items} />
      </DeferredMarketingContent>
      <script id="home-webapp-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(softwareSchema) }} />
      <script id="home-faq-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }} />
      <script id="home-provider-itemlist-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListSchema) }} />
    </div>
  );
}
