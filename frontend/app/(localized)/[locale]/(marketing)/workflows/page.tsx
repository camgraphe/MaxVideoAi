import '@/styles/marketing-workflows.css';
import { PhotoToVideo } from './_components/PhotoToVideo.client';
import type { Metadata } from 'next';
import { ArrowUpRight, ChevronDown, ImagePlus, Clapperboard, BadgeDollarSign, PlayCircle } from 'lucide-react';
import { EngineIcon } from '@/components/ui/EngineIcon';
import { Link } from '@/i18n/navigation';
import { resolveDictionary } from '@/lib/i18n/server';
import { ButtonLink } from '@/components/ui/Button';
import type { AppLocale } from '@/i18n/locales';
import { buildSlugMap } from '@/lib/i18nSlugs';
import { serializeJsonLd } from '@/lib/seo/jsonld';
import { PageUpdate } from '@/components/seo/PageUpdate';
import { publicPageDate } from '@/lib/seo/public-dates';
import { buildMetadataUrls } from '@/lib/metadataUrls';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { getExamplesHref } from '@/lib/examples-links';
import { getTranslations } from 'next-intl/server';

const WORKFLOWS_SLUG_MAP = buildSlugMap('workflows');

export const revalidate = 600;

export async function generateMetadata(props: { params: Promise<{ locale: AppLocale }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = params.locale;
  const t = await getTranslations({ locale, namespace: 'workflows.meta' });
  return buildSeoMetadata({
    locale,
    title: t('title'),
    description: t('description'),
    hreflangGroup: 'workflows',
    slugMap: WORKFLOWS_SLUG_MAP,
    imageAlt: t('title'),
    robots: {
      index: true,
      follow: true,
    },
  });
}

export default async function WorkflowsPage(props: { params: Promise<{ locale: AppLocale }> }) {
  const params = await props.params;
  const locale = params.locale;
  const { dictionary } = await resolveDictionary({ locale });
  const content = dictionary.workflows;
  const steps = content.how.steps;
  const features = content.capabilities.items;
  const exampleEntries = content.examples.items;
  const faqItems = content.faq.items;
  const stepIcons = [ImagePlus, Clapperboard, BadgeDollarSign, PlayCircle];

  const dateModified = publicPageDate('/workflows', locale);
  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: content.hero.title,
    url: buildMetadataUrls(locale, WORKFLOWS_SLUG_MAP, { englishPath: '/workflows' }).canonical,
    inLanguage: locale,
    dateModified,
  };
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: entry.answer,
      },
    })),
  };

  return (
    <div className="container-page section workflow-guide">
      <div className="workflow-sections">
        <div className="workflow-opening">
        <header className="stack-gap-sm workflow-intro">
          <h1 className="text-3xl font-semibold text-text-primary sm:text-5xl">
            {content.hero.title}
          </h1>
          <PageUpdate subject="guide" day={dateModified} locale={locale} />
          <p className="sm:max-w-[62ch] text-sm text-text-muted">
            {content.hero.subtitle}
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/app" prefetch={false} size="lg" className="shadow-card" linkComponent={Link}>
              {content.hero.primaryCta}
            </ButtonLink>
            <ButtonLink href={{ pathname: '/examples' }} prefetch={false} variant="outline" size="lg" linkComponent={Link}>
              {content.hero.secondaryCta}
            </ButtonLink>
            <Link
              href={{ pathname: '/models' }} prefetch={false}
              className="text-sm font-semibold text-text-secondary underline underline-offset-4 transition hover:text-text-primary"
            >
              {content.hero.tertiaryCta}
            </Link>
          </div>
          <Link prefetch={false} href="/ai-video-engines/best-for" className="workflow-pick">
            {{ en: 'Which model fits my shot?', fr: 'Quel modèle choisir pour ce plan ?', es: '¿Qué modelo me conviene para esta toma?' }[locale]}
            <ArrowUpRight aria-hidden size={16} />
          </Link>
        </header>
        {process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3' && <PhotoToVideo locale={locale} />}
        </div>

        <section id="how-it-works" className="workflow-chapter">
          <div className="stack-gap-sm">
            <h2 className="text-xl font-semibold text-text-primary sm:text-2xl">
              {content.how.title}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, index) => {
                const Icon = stepIcons[index] ?? Clapperboard;
                return (
                  <article key={step.title} className="workflow-step">
                    <div><Icon aria-hidden size={22} strokeWidth={1.6} /><span>{String(index + 1).padStart(2, '0')}</span></div>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="what-you-can-do" className="workflow-chapter">
          <div className="stack-gap-sm">
            <h2 className="text-xl font-semibold text-text-primary sm:text-2xl">
              {content.capabilities.title}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <div key={feature.title} className="rounded-2xl border border-hairline bg-surface p-4">
                  <h3 className="text-sm font-semibold text-text-primary">{feature.title}</h3>
                  <p className="mt-2 text-sm text-text-secondary">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="examples" className="workflow-chapter">
          <div className="stack-gap-sm">
            <h2 className="text-xl font-semibold text-text-primary sm:text-2xl">
              {content.examples.title}
            </h2>
            <p className="text-sm text-text-secondary">
              {content.examples.subtitle}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {exampleEntries.map((entry) => {

                const exampleHref = getExamplesHref(entry.slug) ?? { pathname: '/examples' };
                return (
                <Link
                  key={entry.slug}
                  prefetch={false}
                  href={exampleHref}
                  className="group flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3 text-left transition hover:bg-surface-2 hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                    <EngineIcon engine={{ id: entry.slug, label: entry.label, brandId: entry.brandId }}
                      size={24} rounded="xl" />
                    {entry.label}
                  </span>
                  <span className="text-xs text-text-muted transition group-hover:text-text-primary">
                    <ArrowUpRight aria-hidden size={16} />
                  </span>
                </Link>
              );
              })}
            </div>
          </div>
        </section>

        <section id="faq" className="workflow-chapter">
          <div className="stack-gap-sm">
            <h2 className="text-xl font-semibold text-text-primary sm:text-2xl">
              {content.faq.title}
            </h2>
            <div className="space-y-3">
              {faqItems.map((entry) => (
                <details
                  key={entry.question}
                  className="group rounded-2xl border border-hairline bg-surface px-4 py-3"
                >
                  <summary className="cursor-pointer list-none text-sm font-semibold text-text-primary">
                    {entry.question} <ChevronDown size={18} aria-hidden />
                  </summary>
                  <p className="mt-2 text-sm text-text-secondary">{entry.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="workflow-chapter">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-text-primary sm:text-2xl">
                {content.cta.title}
              </h2>
              <p className="mt-2 text-sm text-text-secondary">
                {content.cta.subtitle}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/app" prefetch={false} size="lg" className="shadow-card" linkComponent={Link}>
                {content.cta.primaryCta}
              </ButtonLink>
              <ButtonLink href={{ pathname: '/examples' }} variant="outline" size="lg" linkComponent={Link}>
                {content.cta.secondaryCta}
              </ButtonLink>
            </div>
          </div>
        </section>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([pageJsonLd, faqJsonLd]) }} />
    </div>
  );
}
