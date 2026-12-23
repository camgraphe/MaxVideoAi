import { PageUpdate } from '@/components/seo/PageUpdate';
import { publicPageDate } from '@/lib/seo/public-dates';
import { ArrowUpRight, ChevronDown, Layers, Plus, BookOpen, MessageCircle, ShieldCheck } from 'lucide-react';
import { SeedanceLaunchLink } from '@/components/marketing/SeedanceLaunchLink';
import './comparison-opening.css';
import { pageSocialImage } from '@/lib/seo/social-preview-images';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { FAQSchema } from '@/components/seo/FAQSchema';
import { EngineIcon } from '@/components/ui/EngineIcon';
import { BenchmarkMethodologyLink } from '@/components/marketing/BenchmarkMethodologyLink';
import { buildSlugMap } from '@/lib/i18nSlugs';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { resolveDictionary } from '@/lib/i18n/server';
import {
  buildCanonicalCompareSlug,
  getHubEngines,
  getPopularComparisons,
  getRankedComparisonPairs,
  getSuggestedOpponents,
  getUseCaseBuckets,
  isPublishedComparisonSlug,
} from '@/lib/compare-hub/data';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';
import { loadHubCovers, popularCovers } from './_lib/compare-hub-artwork';
import { getUseCaseScene } from './_lib/compare-use-scenes';
import { buildHubCollection } from './_lib/compare-hub-schema';
import { VersionChoices } from './_components/VersionChoices';
import { ComparisonPreview } from './_components/ComparisonPreview';
import './compare-visuals.css';
import './comparison-browse.css';
import { CompareNowWidget } from './CompareNowWidget.client';
import { UseCaseExplorer } from './UseCaseExplorer.client';
import { EnginesCatalog, type EngineCatalogCard } from './EnginesCatalog.client';
import { ComparisonsDirectory } from './ComparisonsDirectory.client';
import { getBestForCta, getHubCopy } from './_lib/ai-video-engines-copy';
import { loadHubEngineScoreData } from './_lib/ai-video-engines-scores';

const COMPARE_SLUG_MAP = buildSlugMap('compare');

export async function generateMetadata(props: { params: Promise<{ locale: AppLocale }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = params.locale;
  const t = await getTranslations({ locale, namespace: 'aiVideoEngines.meta' });

  return buildSeoMetadata({
    locale,
    title: t('title'),
    description: t('description'),
    hreflangGroup: 'compare',
    slugMap: COMPARE_SLUG_MAP,
    image: pageSocialImage('compare', locale),
    imageAlt: t('title'),
    ogType: 'website',
    titleBranding: 'none',
    keywords: ['AI video engines', 'AI video engine comparison', 'compare AI video generators', 'Kling 4 vs Seedance 2.5', 'MaxVideoAI'],
  });
}

export default async function AiVideoEnginesPage() {
  const { locale } = await resolveDictionary();
  const copy = getHubCopy(locale);
  const illustrated = process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3';
  const mcpLink = getMcpInternalLink(locale, 'models');
  const bestForCta = getBestForCta(locale);
  const engines = getHubEngines();
  const enginesWithWaitlist = getHubEngines({ includeLimited: true, includeWaitlist: true });
  const [{ scores: scoreMap, reviews: scoreReviews, launchScores }, covers] = await Promise.all([
    loadHubEngineScoreData(locale),
    loadHubCovers(illustrated ? engines.map(engine => engine.modelSlug) : []),
  ]);
  const enginesBySlug = new Map(engines.map((engine) => [engine.modelSlug, engine]));
  const isIndexablePair = (slug: string) => isComparisonIndexable(locale, slug);

  const engineOptions = engines.map((engine) => ({ value: engine.modelSlug, label: engine.marketingName }));
  const popularComparisons = getPopularComparisons(engines).filter((pair) => isIndexablePair(pair.slug)).slice(0, 6);
  const pickCovers = illustrated ? popularCovers(popularComparisons, covers) : [];
  const useCaseBuckets = getUseCaseBuckets(engines).map((bucket) => ({
    id: bucket.id,
    label: copy.useCaseLabels[bucket.id] ?? bucket.id,
    pairs: bucket.pairs.filter((pair) => isIndexablePair(pair.slug)),
  })).filter(bucket => bucket.pairs.length > 0).map(bucket => illustrated ? {
    ...bucket,
    scene: getUseCaseScene(bucket.id, locale),
    images: popularCovers(bucket.pairs, covers),
  } : bucket);

  const toEngineCards = (list: ReturnType<typeof getHubEngines>): EngineCatalogCard[] =>
    list.map((engine) => {
      const compareActions = getSuggestedOpponents(engine.modelSlug, list, list.length)
        .map((opponent) => {
          return {
            slug: buildCanonicalCompareSlug(engine.modelSlug, opponent.modelSlug),
            label: opponent.marketingName,
          };
        })
        .filter(
          (action) => isPublishedComparisonSlug(action.slug) && isIndexablePair(action.slug)
        )
        .slice(0, 3);

      return {
        ...engine,
        compareActions,
      };
    });

  const engineCards = toEngineCards(engines);
  const extendedEngineCards = toEngineCards(enginesWithWaitlist);

  const allComparisonEntries = getRankedComparisonPairs(enginesWithWaitlist)
    .filter((pair) => isIndexablePair(pair.slug))
    .map((pair) => ({
      slug: pair.slug,
      label: pair.label,
    }));
  const engineMetaBySlug = Object.fromEntries(
    engines.map((engine) => [
      engine.modelSlug,
      {
        ...(illustrated ? { cover: covers[engine.modelSlug] } : {}),
        overall: scoreMap.get(engine.modelSlug) ?? null,
        reviewStatus: scoreReviews[engine.modelSlug] ?? null,
        strengths: engine.bestFor ?? null,
        modes: engine.modes,
      },
    ])
  );
  const defaultComparison = allComparisonEntries[0];
  const enginesToggleLabel = copy.sections.enginesToggle.replace('{count}', String(engineCards.length));
  const quickStartComparisons = [
    'happywan-vs-wan-3',
    'happywan-vs-kling-v4',
    'kling-v4-vs-seedance-2-5',
    'minimax-h3-vs-seedance-2-5',
    'flux-3-vs-flux-3-max',
    'wan-3-vs-wan-3-prime',
  ].flatMap((slug) => {
    const pair = allComparisonEntries.find((entry) => entry.slug === slug);
    return pair ? [pair] : [];
  }).filter((entry) => isIndexablePair(entry.slug));
  if (!quickStartComparisons.length && defaultComparison) quickStartComparisons.push(defaultComparison);

  // Show quick starts once, in the searchable list. The remaining links stay in native HTML.
  const starts = new Set(quickStartComparisons.map(pair => pair.slug));
  const directoryEntries = illustrated
    ? [...quickStartComparisons, ...allComparisonEntries.filter(pair => !starts.has(pair.slug))]
    : allComparisonEntries;
  const directoryBrands = illustrated ? Object.fromEntries(enginesWithWaitlist.map(model => [
    model.modelSlug, { name: model.marketingName, id: model.brandId },
  ])) : undefined;
  const shortcuts = quickStartComparisons.length ? (
    <div className="hub-shortcuts flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs">
      <span className="font-semibold uppercase tracking-micro text-text-muted">
        {copy.sections.quickStartLabel}
      </span>
      {quickStartComparisons.map((comparison) => (
        <Link
          key={comparison.slug}
          prefetch={false}
          href={{ pathname: '/ai-video-engines/[slug]', params: { slug: comparison.slug } }}
          className="font-semibold text-brand transition hover:text-brandHover"
        >
          {comparison.label}
        </Link>
      ))}
    </div>
  ) : null;

  const faqJsonLdEntries = copy.faq.slice(0, 5).map((entry) => ({
    question: entry.question,
    answer: entry.answer,
  }));

  return (
    <div className="compare-editorial-page bg-bg">
      <section className="compare-editorial-opening">

        <div className="container-page compare-opening-grid">
            <header className="compare-opening-copy">
              {!illustrated && <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-text-muted">{copy.hero.eyebrow}</p>}
              <h1 className="mt-3 text-4xl font-semibold leading-[1.04] text-text-primary sm:text-6xl">
                {copy.hero.title}
              </h1>
              <p className="mx-auto mt-5 max-w-[680px] text-base leading-7 text-text-secondary">{copy.hero.intro}</p>
              <PageUpdate day={publicPageDate('/ai-video-engines', locale)} locale={locale} />

            </header>

            <div className="compare-workbench stack-gap-sm">
              <CompareNowWidget
                options={engineOptions}
                defaultLeft="kling-v4"
                defaultRight="seedance-2-5"
                engineMetaBySlug={engineMetaBySlug}
                launchScores={launchScores}
                illustrated={illustrated}
                labels={copy.hero.compareNow}
                embedded
                className="p-0"
              />
              <div className="compare-method flex justify-center">
                {illustrated && <a href="#all-comparisons">{copy.sections.allComparisonsTitle} <span>{allComparisonEntries.length}</span></a>}
                {illustrated && <a href="#compare-uses">{copy.sections.useCasesTitle}</a>}
                <BenchmarkMethodologyLink locale={locale} variant={illustrated ? 'inline' : 'pill'} />
              </div>
              {!illustrated && shortcuts}
            </div>
          </div>
        </section>

      <div className="container-page max-w-[1220px] pb-[var(--section-padding-y)] pt-8">
      <div className="hub-sections stack-gap-lg">
        <section className="stack-gap">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.popularTitle}</h2>
              <p className="mt-2 text-sm leading-relaxed text-text-secondary">{copy.sections.popularIntro}</p>
            </div>
            <Link href="#all-comparisons" className="text-sm font-semibold text-brand transition hover:text-brandHover">
              {copy.sections.allComparisonsTitle} →
            </Link>
          </div>
          <div className="hub-picks grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularComparisons.map((comparison, index) => {
              const leftEngine = enginesBySlug.get(comparison.leftSlug);
              const rightEngine = enginesBySlug.get(comparison.rightSlug);

              return (
                <Link
                  href={{ pathname: '/ai-video-engines/[slug]', params: { slug: comparison.slug } }}
                  prefetch={false}
                  aria-label={`${copy.popularCompareLabel} · ${comparison.leftName} vs ${comparison.rightName}`}
                  key={comparison.slug}
                  className="compare-popular-card block group min-w-0 rounded-[16px] border border-hairline bg-surface p-4 shadow-card transition motion-safe:hover:-translate-y-0.5 hover:border-brand/35"
                >
                  {illustrated && <ComparisonPreview pair={comparison} covers={pickCovers[index]} />}
                  <div className="hub-pick-heading flex items-start gap-3">
                    {!illustrated && <div aria-hidden="true" className="flex shrink-0 items-center -space-x-2">
                      <EngineIcon
                        engine={{ id: comparison.leftSlug, brandId: leftEngine?.brandId, label: leftEngine?.marketingName ?? comparison.leftName }}
                        size={42}
                        rounded="full"
                        className="ring-4 ring-surface"
                      />
                      <EngineIcon
                        engine={{ id: comparison.rightSlug, brandId: rightEngine?.brandId, label: rightEngine?.marketingName ?? comparison.rightName }}
                        size={42}
                        rounded="full"
                        className="ring-4 ring-surface"
                      />
                    </div>}
                    <h3 className="min-w-0 text-base font-semibold leading-snug text-text-primary">
                      <span className="block truncate">{comparison.leftName}</span>
                      <span className="block truncate"><em>vs</em> {comparison.rightName}</span>
                    </h3>
                  </div>
                  <div className="compare-popular-tags mt-4 flex flex-wrap gap-1.5">
                    {comparison.tags.map((tag) => (
                      <span
                        key={`${comparison.slug}-${tag}`}
                        className="rounded-full border border-hairline bg-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-micro text-text-muted"
                      >
                        {copy.tagLabels[tag] ?? tag}
                      </span>
                    ))}
                  </div>
                  <span className="compare-popular-cta mt-4 inline-flex text-sm font-semibold text-brand">
                    {copy.popularCompareLabel} <span aria-hidden>→</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {illustrated && (
          <VersionChoices locale={locale} entries={allComparisonEntries} title={copy.sections.versionsTitle}
            controls={copy.railControls} covers={covers} />
        )}

        <section id="compare-uses" className="stack-gap scroll-mt-24">
          <div className="hub-section-heading">
            <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.useCasesTitle}</h2>
            <Link href={{ pathname: '/ai-video-engines/best-for' }} className="hub-guide-link text-sm font-semibold text-brand">
              <BookOpen size={17} aria-hidden />{bestForCta.label}<ArrowUpRight size={16} aria-hidden />
            </Link>
          </div>
          <UseCaseExplorer controls={copy.railControls} buckets={useCaseBuckets} />
        </section>

        <section id="all-comparisons" className="stack-gap scroll-mt-24">
          <ComparisonsDirectory entries={directoryEntries} labels={copy.listLabels} title={copy.sections.allComparisonsTitle}
            brands={directoryBrands} initialCount={illustrated ? 12 : 24} />
          <details className="hub-catalog group">
            <summary>
              <Layers size={23} strokeWidth={1.6} aria-hidden />
              <span>
                <strong>{enginesToggleLabel}</strong>
                <span>{copy.sections.enginesIntro}</span>
              </span>
              <ChevronDown aria-hidden size={21} />
            </summary>
            <EnginesCatalog cards={engineCards} extendedCards={extendedEngineCards} labels={copy.catalogLabels} />
          </details>
          <SeedanceLaunchLink locale={locale} placement="compare" />
        </section>

        <section className="compare-questions stack-gap">
          <div>
            <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.faqTitle}</h2>
            <div className="hub-help">
              {mcpLink && <Link href={mcpLink.href}>
                <MessageCircle aria-hidden size={18} />{mcpLink.label}<ArrowUpRight aria-hidden size={16} />
              </Link>}
              <Link href={{ pathname: '/docs/[slug]', params: { slug: 'brand-safety' } }}>
                <ShieldCheck aria-hidden size={18} />{copy.sections.complianceLabel}<ArrowUpRight aria-hidden size={16} />
              </Link>
            </div>
          </div>
          <div className="hub-answers">
            {copy.faq.map(item => (
              <details key={item.question}>
                <summary>{item.question}<Plus size={19} aria-hidden /></summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildHubCollection(locale, copy, popularComparisons)).replace(/</g, '\\u003c') }}
        />
        <FAQSchema questions={faqJsonLdEntries} />
      </div>
      </div>
    </div>
  );
}
