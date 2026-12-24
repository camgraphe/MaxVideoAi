import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { buildMarketingServiceJsonLd } from '@/lib/seo/marketingServiceJsonLd';
import { buildToolBreadcrumbJsonLd, serializeJsonLd } from './landing/tool-marketing-json-ld';
import { ToolDecision } from '@/components/tools/landing/ToolDecision';
import { resolveDictionary } from '@/lib/i18n/server';
import { ToolJourneyNav } from '@/components/tools/landing/ToolJourneyNav';
import { ToolWorkspacePreview } from '@/components/tools/landing/ToolWorkspacePreview';
import { QUICK_TOOL_ART } from './toolbox-art';
import Image from 'next/image';
import type { Dictionary } from '@/lib/i18n/types';
import { FAQSchema } from '@/components/seo/FAQSchema';
import { UpscaleInspector } from './upscale/_components/UpscaleInspector.client';
import styles from './upscale/_components/upscale-inspector.module.css';

const DETAIL_IMAGE_URL = QUICK_TOOL_ART['upscale-video'];

type UpscaleLandingContent = Dictionary['toolMarketing']['upscale'];

function SectionIntro({
  eyebrow,
  title,
  body,
}: {
  eyebrow: string;
  title: string;
  body?: string;
}) {
  return (
    <div className="max-w-3xl">
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">{title}</h2>
      {body ? <p className="mt-3 text-sm leading-7 text-text-secondary sm:text-base">{body}</p> : null}
    </div>
  );
}

export async function UpscaleLandingPage({ content }: { content: UpscaleLandingContent }) {
  const { locale, dictionary } = await resolveDictionary();
  const faqEntries = content.faq.map((entry) => ({ question: entry.q, answer: entry.a }));
  const modelGuide = content.modelGuide;
  const canonicalUrl = 'https://maxvideoai.com' + localizePathFromEnglish(locale, '/tools/upscale');
  const serviceJsonLd = buildMarketingServiceJsonLd({
    url: canonicalUrl, description: content.meta.description, name: content.hero.title, serviceType: content.hero.badge,
  });
  const breadcrumb = buildToolBreadcrumbJsonLd({
    locale, canonicalUrl,
    breadcrumb: {
      home: { en: 'Home', fr: 'Accueil', es: 'Inicio' }[locale],
      tools: dictionary.toolMarketing.journey.all,
      current: dictionary.toolMarketing.journey.upscale,
    },
  });

  return (
    <div className="bg-bg tool-detail-page tool-upscale-page"><ToolJourneyNav active="upscale" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumb) }} />
      <FAQSchema questions={faqEntries} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(serviceJsonLd) }} />

      <UpscaleInspector locale={locale} badge={content.hero.badge} title={content.hero.title} body={content.hero.body} />
      <section className={`container-page ${styles.tips}`} aria-labelledby="upscale-size-guide">
        <div>
          <h2 id="upscale-size-guide">{content.models.title}</h2>
          <p>{content.models.body}</p>
        </div>
        {content.models.cards.map((card, index) => (
          <article key={card.title}>
            <h3>{index + 1}. {card.title}</h3>
            <p>{card.body}</p>
          </article>
        ))}
      </section>
      <div className="container-page"><ToolDecision locale={locale} id="upscale" /></div>
      <ToolWorkspacePreview tool="upscale" title={content.hero.studioLabel} body={content.workflow.overlay.body} />
      <section className="section">
        <div className="container-page max-w-6xl stack-gap-md">
          <div className="overflow-hidden rounded-[22px] border border-hairline bg-surface shadow-card">
            <div className="grid gap-4 border-b border-hairline bg-bg px-5 py-5 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1fr)] lg:items-end">
              <SectionIntro eyebrow={modelGuide.eyebrow} title={modelGuide.title} body={modelGuide.body} />
              <div className="grid gap-2 sm:grid-cols-3">
                {content.hero.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-[12px] border border-hairline bg-surface px-4 py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">{metric.label}</p>
                    <p className="mt-1 text-sm font-semibold text-text-primary">{metric.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <details className="tool-model-details"><summary>{modelGuide.title}<span aria-hidden="true">+</span></summary><div className="overflow-x-auto">
              <table className="min-w-[920px] w-full border-collapse text-left">
                <thead className="bg-surface-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-4">{modelGuide.columns.model}</th>
                    <th scope="col" className="px-5 py-4">{modelGuide.columns.bestFor}</th>
                    <th scope="col" className="px-5 py-4">{modelGuide.columns.quality}</th>
                    <th scope="col" className="px-5 py-4">{modelGuide.columns.price}</th>
                    <th scope="col" className="px-5 py-4">{modelGuide.columns.useWhen}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {modelGuide.rows.map((row) => (
                    <tr key={row.model} className="align-top">
                      <th scope="row" className="px-5 py-5 text-sm font-semibold text-text-primary">{row.model}</th>
                      <td className="px-5 py-5 text-sm leading-6 text-text-secondary">{row.bestFor}</td>
                      <td className="px-5 py-5 text-sm leading-6 text-text-secondary">{row.quality}</td>
                      <td className="px-5 py-5 text-sm leading-6 text-text-secondary">{row.price}</td>
                      <td className="px-5 py-5 text-sm leading-6 text-text-secondary">{row.useWhen}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div></details>
          </div>
        </div>
      </section>

      <section className="border-y border-hairline bg-surface section">
        <div className="container-page grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)] lg:items-center">
          <div className="relative aspect-[16/11] overflow-hidden rounded-[28px] border border-hairline bg-bg shadow-card">
            <Image src={DETAIL_IMAGE_URL} alt="" fill sizes="(max-width: 1024px) 100vw, 560px" className="object-cover" />
            <div className="absolute inset-x-5 bottom-5 rounded-[20px] border border-white/20 bg-black/45 p-4 text-white backdrop-blur">
              <p className="text-sm font-semibold">{content.workflow.overlay.title}</p>
              <p className="mt-1 text-xs leading-5 text-slate-200">{content.workflow.overlay.body}</p>
            </div>
          </div>

          <div className="stack-gap-md">
            <SectionIntro eyebrow={content.workflow.eyebrow} title={content.workflow.title} />
            <div className="grid gap-3">
              {content.workflow.steps.map((step, index) => (
                <div key={step.title} className="grid grid-cols-[44px_minmax(0,1fr)] gap-4 rounded-[18px] border border-hairline bg-bg p-4 shadow-sm">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand text-sm font-semibold text-on-brand">
                    {index + 1}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-text-primary">{step.title}</h3>
                    <p className="mt-1 text-sm leading-7 text-text-secondary">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container-page max-w-5xl stack-gap-md">
          <SectionIntro eyebrow={content.faqSection.eyebrow} title={content.faqSection.title} />
          <div className="grid gap-3">
            {content.faq.map((entry) => <details key={entry.q} name="upscale-faq" className="tool-faq-item"><summary>{entry.q}<span aria-hidden="true">+</span></summary><p>{entry.a}</p></details>)}
          </div>
        </div>
      </section>
    </div>
  );
}
