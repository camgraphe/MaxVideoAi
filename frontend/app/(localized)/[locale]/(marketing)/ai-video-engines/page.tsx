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
import { buildHubCollection } from './_lib/compare-hub-schema';
import { VersionChoices } from './_components/VersionChoices';
import { ComparisonPreview } from './_components/ComparisonPreview';
import './compare-visuals.css';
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
  }));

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
          {illustrated && <VersionChoices locale={locale} entries={allComparisonEntries} title={copy.sections.versionsTitle} />}
        </section>

        <section id="compare-uses" className="stack-gap scroll-mt-24">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.useCasesTitle}</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">{copy.sections.useCasesIntro}</p>
          </div>
          <UseCaseExplorer covers={illustrated ? covers : undefined} buckets={useCaseBuckets} compareLabel={copy.popularCompareLabel} />
          {mcpLink ? (
            <Link href={mcpLink.href} className="inline-flex text-sm font-semibold text-brand transition hover:text-brandHover">
              {mcpLink.label} →
            </Link>
          ) : null}
          <div className="hub-guides rounded-2xl border border-hairline bg-surface p-5 shadow-card">
            <h3 className="text-base font-semibold text-text-primary">{bestForCta.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">{bestForCta.body}</p>
            <Link
              href={{ pathname: '/ai-video-engines/best-for' }}
              className="mt-4 inline-flex text-sm font-semibold text-brand transition hover:text-brandHover"
            >
              {bestForCta.label} →
            </Link>
          </div>
        </section>

        <section className="stack-gap">
          <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.enginesTitle}</h2>
          <p className="text-sm text-text-secondary">{copy.sections.enginesIntro}</p>
          <SeedanceLaunchLink locale={locale} placement="compare" />
          <details className="group rounded-2xl border border-hairline bg-surface p-4 shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-hairline bg-bg px-4 py-3 text-left transition hover:border-text-muted">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-text-primary">{enginesToggleLabel}</span>
                <span className="block text-xs text-text-muted group-open:hidden">
                  {copy.sections.enginesToggleHintClosed}
                </span>
                <span className="hidden text-xs text-text-muted group-open:block">
                  {copy.sections.enginesToggleHintOpen}
                </span>
              </span>
              <span
                aria-hidden
                className="ml-3 inline-flex h-7 w-7 items-center justify-center rounded-full border border-hairline text-text-secondary transition group-open:rotate-180"
              >
                ▼
              </span>
            </summary>
            <div className="mt-4">
              <EnginesCatalog cards={engineCards} extendedCards={extendedEngineCards} labels={copy.catalogLabels} />
            </div>
          </details>
        </section>

        <section id="all-comparisons" className="stack-gap scroll-mt-24">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.allComparisonsTitle}</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">
              {copy.sections.allComparisonsIntro}{' '}
            <Link
              href={{ pathname: '/docs/[slug]', params: { slug: 'brand-safety' } }}
              className="font-semibold text-brand hover:text-brandHover"
            >
              {copy.sections.complianceLabel}
            </Link>
            .
            </p>
          </div>
          {illustrated && shortcuts}
          <ComparisonsDirectory
            entries={allComparisonEntries}
            labels={copy.listLabels}
            initialCount={24}
          />
        </section>

        <section className="compare-questions stack-gap">
          <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{copy.sections.faqTitle}</h2>
          <div className="stack-gap-sm text-base leading-relaxed text-text-secondary">
            {copy.faq.map((item) => (
              <article key={item.question} className="rounded-card border border-hairline bg-surface p-5 shadow-card">
                <h3 className="text-lg font-semibold text-text-primary">{item.question}</h3>
                <p className="mt-2 text-sm text-text-secondary">{item.answer}</p>
              </article>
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
