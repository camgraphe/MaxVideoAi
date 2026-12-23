import { PageUpdate } from '@/components/seo/PageUpdate';
import { publicPageDate } from '@/lib/seo/public-dates';
import { cinematicVideoPromptLinks } from '../_lib/model-page-workflow-proofs';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { formatBenchmarkLaunchScore, getBenchmarkLaunchReview, getBenchmarkLaunchReviewCopy } from '@/lib/benchmark-launch-reviews';
import { FAQSchema } from '@/components/seo/FAQSchema';
import type { ModelCommercialData, ModelPagePricing } from '../_lib/model-page-commercial-data';
import type { ModelDecisionData } from '../_lib/model-page-decision-data';
import { buildModelSchemaPayloads } from '../_lib/model-page-schema-payloads';
import { formatModelPublicOffer } from '../_lib/model-page-offer-display';
import type { SpecSection, SoraCopy } from '../_lib/model-page-specs';
import { serializeJsonLd } from '../../model-jsonld';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicAsset } from './ModelCinematicAsset';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';
import { ModelCinematicAlternatives } from './ModelCinematicAlternatives';
import { ModelCinematicPricing } from './ModelCinematicPricing';
import { buildCinematicSpecRows, cinematicSpecCopy } from '../_lib/model-page-cinematic-specs';
import { ModelCinematicSpecTable } from './ModelCinematicSpecTable';
import { ModelCinematicSpecActions } from './ModelCinematicSpecActions.client';
import { CinematicArrow, CinematicPlus } from './ModelCinematicMarks';
import { buildCinematicDetailLinks, buildCinematicFamilyLinks, cinematicDiscoveryCopy } from '../_lib/model-page-cinematic-discovery';

export type CinematicDetailsProps = {
  pricing: Promise<ModelPagePricing>; commercial: ModelCommercialData;
  schema: Omit<Parameters<typeof buildModelSchemaPayloads>[0], 'pricingEngine' | 'publicOffer'>;
  decision: ModelDecisionData; locale: AppLocale;
  specTitle: string | null; specNote: string | null; specSections: SpecSection[];
  safetyRules: string[]; safetyInterpretation: string[]; boundaries: string[]; troubleshootingItems: string[];
  faqList: { question: string; answer: string }[]; faqTitle: string | null; copy: SoraCopy;
};
const labels = {
  en: { benchmark: 'How we benchmark', specs: 'Specifications', pricing: 'Plan your next creation', faq: 'A few things to know.', safety: 'People, likeness & responsible use', limits: 'Limits & practical advice', related: 'Find your next direction.' },
  fr: { benchmark: 'Notre méthode de comparaison', specs: 'Caractéristiques', pricing: 'Préparez votre prochaine création', faq: 'Quelques réponses utiles.', safety: 'Personnes, ressemblance et utilisation responsable', limits: 'Limites et conseils pratiques', related: 'Trouvez votre prochaine direction.' },
  es: { benchmark: 'Cómo evaluamos los modelos', specs: 'Características', pricing: 'Prepara tu próxima creación', faq: 'Algunas respuestas útiles.', safety: 'Personas, parecido y uso responsable', limits: 'Límites y consejos prácticos', related: 'Encuentra tu próxima dirección.' },
};
const videoEssentials = new Set(['textToVideo', 'imageToVideo', 'maxResolution', 'maxDuration', 'aspectRatios', 'referenceImageStyle', 'referenceVideo', 'firstLastFrame', 'audioOutput', 'videoToVideo']);
const moreSpecs = { en: 'All technical details', fr: 'Tous les détails techniques', es: 'Todos los detalles técnicos' };

/** Shares exact commercial/schema data with other pages; owns its own editorial composition. */
export async function ModelCinematicDetails({ pricing, commercial, schema, decision, locale, specNote, specSections,
  safetyRules, safetyInterpretation, boundaries, troubleshootingItems, faqList, faqTitle, copy, presentation }: CinematicDetailsProps & { presentation: CinematicPresentation }) {
  const [current, { pricingEngine, scenarios, publicOffer }] = await Promise.all([pricing, commercial]);
  const l = labels[locale];
  const launchReview = getBenchmarkLaunchReview(presentation.content.modelSlug);
  const offer = publicOffer ? formatModelPublicOffer(publicOffer, locale) : null;
  const panel = presentation.examples.panels.find(item => item.placement === 'details');
  const asset = presentation.assets.find(item => item.id === panel?.assetIds[0]);
  const plan = presentation.examples.shotPlans?.find(item => item.assetId === asset?.id);
  const workflows = presentation.content.workflows;
  const videoDetails = asset && !asset.editorialReview && plan && workflows ? <ModelCinematicVideoPrompt title={asset.title}
    prompt={plan.prompt ?? `${presentation.ui.animateFrame} ${plan.motion}\n${presentation.ui.sound}: ${plan.sound}`}
    note={plan.proofNote ?? workflows.promptNote} imageDetailsLabel={workflows.imageDetailsLabel} ui={presentation.ui} asset={asset.video ? undefined : asset} creation={asset.videoCreation ?? cinematicVideoPromptLinks(presentation.assistantHref, asset.id)} /> : undefined;
  const rows = buildCinematicSpecRows(current.keySpecRows, pricingEngine, locale, presentation.content.variant === 'image');
  const primaryRows = rows.filter(row => presentation.content.variant === 'image' || videoEssentials.has(row.id));
  const secondaryRows = rows.filter(row => !primaryRows.includes(row));
  const detailedSections = presentation.content.variant === 'video' ? specSections : [];
  const specCopy = cinematicSpecCopy[locale];
  const tableTitle = `${schema.heroTitle} — ${l.specs}`;
  const source = `${schema.localizedCanonical}#specs`;
  const related = decision.decisionCards.filter(card => !card.cta.href.endsWith('#prompting'));
  const hasModeRecipes = presentation.capabilities?.items.some(item => item.demonstration?.creation || (item.videoRecipe && item.visual?.illustration));
  const familyLinks = workflows || hasModeRecipes ? buildCinematicFamilyLinks(presentation.content.modelSlug, locale) : [];
  const discovery = cinematicDiscoveryCopy[locale];
  const preservedLinks = buildCinematicDetailLinks(presentation.content, decision.hero.quickLinks, locale);
  const alternatives = presentation.content.alternatives;
  const providerCapabilities = presentation.content.providerCapabilities;
  const benchmarkLink = preservedLinks.find(link => link.href.includes('/benchmarks#review-'));
  const currentScenarios = scenarios ?? decision.pricing.scenarios;
  const unitRates = alternatives ? current.keySpecRows.filter(row => row.key === 'pricePerSecond'
    && (row.valueLines?.length || current.pricePerSecondLabel)) : undefined;
  return <>
    {buildModelSchemaPayloads({ ...schema, pricingEngine, publicOffer }).map((payload, index) => <script key={index} id={`model-jsonld-${index}`} type="application/ld+json" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: serializeJsonLd(payload) }} />)}
    <section id="specs" className="cinema-specs cinema-section"><div className="cinema-wrap">
      <header className="cinema-section-heading cinema-spec-heading">
        <div>
          <h2>{tableTitle}</h2><p>{specNote}</p>
          <PageUpdate subject="model" day={publicPageDate(`/models/${schema.engine.modelSlug}`, locale)} locale={locale} />
          {launchReview ? (
            <p>
              <Link href={{ pathname: '/benchmarks', hash: `review-${launchReview.modelSlug}` }} prefetch={false}
                className="font-medium underline underline-offset-4" data-score-review="launch-editorial">
                {getBenchmarkLaunchReviewCopy(locale).label} · <strong>{formatBenchmarkLaunchScore(launchReview.score, locale)}/10</strong>
              </Link>
            </p>
          ) : null}
        </div>
        <ModelCinematicSpecActions title={tableTitle} rows={rows} source={source} locale={locale} slug={presentation.content.modelSlug} reviewedAt={presentation.content.specsReviewedAt} />
      </header>
      <div className={asset ? 'cinema-specs-layout' : undefined}>{asset ? <div className="cinema-settings-proof"><ModelCinematicAsset heading="h3" asset={asset} ui={presentation.ui} compact details={videoDetails} />
      </div> : null}<div className="cinema-settings-data">
      <ModelCinematicSpecTable rows={primaryRows} title={tableTitle} locale={locale} />
      {secondaryRows.length || detailedSections.length ? <details className="cinema-disclosure"><summary>{moreSpecs[locale]}<CinematicPlus /></summary><div>
        {secondaryRows.length ? <ModelCinematicSpecTable rows={secondaryRows} title={tableTitle} locale={locale} /> : null}
        {detailedSections.map(section => <div key={section.title}><h3>{section.title}</h3><p>{section.intro}</p><ul>{section.items.map(item => <li key={item}>{item}</li>)}</ul></div>)}
      </div></details> : null}
      <p className="cinema-spec-source">{specCopy.context} {presentation.content.specsReviewedAt ? <>{specCopy.reviewed}: <time dateTime={presentation.content.specsReviewedAt}>{presentation.content.specsReviewedAt}</time>. </> : null}<a href={source}>{specCopy.source}: MaxVideoAI</a>{alternatives ? <> · <Link href={benchmarkLink?.href ?? "/benchmarks"} prefetch={false}>{benchmarkLink?.label ?? l.benchmark}</Link></> : null}
        {presentation.content.benchmarkSource ? <> · <a href={presentation.content.benchmarkSource.href}>{presentation.content.benchmarkSource.label}</a></> : null}</p>
    </div></div>
    {providerCapabilities ? <section id="provider-capabilities" className="mt-10 border-t border-current/15 pt-5" aria-labelledby="provider-capabilities-title">
      <h3 id="provider-capabilities-title" className="text-xl font-semibold">{providerCapabilities.title}</h3>
      <p className="mt-2">{providerCapabilities.intro}</p>
      <dl className="my-5 grid gap-4 sm:grid-cols-2">{providerCapabilities.items.map(item => <div key={item.title}>
        <dt className="font-semibold">{item.title}</dt><dd className="mt-1">{item.body}</dd>
      </div>)}</dl>
      <a href={providerCapabilities.source.href} className="cinema-source-link" target="_blank" rel="noopener noreferrer">{providerCapabilities.source.label}<CinematicArrow direction="external" /></a>
    </section> : null}
    </div></section>
    <div className={alternatives ? "cinema-next-band cinema-next-band--choices" : "cinema-next-band"}><div className="cinema-wrap cinema-spec-next">
      <ModelCinematicPricing pricing={decision.pricing} scenarios={alternatives ? currentScenarios.filter(item => item.id !== 'max-duration') : currentScenarios} create={decision.hero.primaryCta} locale={locale} offer={offer} unitRates={unitRates} />
      {alternatives ? <ModelCinematicAlternatives content={alternatives} slug={presentation.content.modelSlug}
        family={familyLinks} quickLinks={preservedLinks.filter(link => link !== benchmarkLink)} locale={locale} /> : related.length || familyLinks.length || preservedLinks.length ? <nav id="compare" className="cinema-related-links" aria-label={specCopy.related}><h3>{familyLinks.length ? discovery.title : specCopy.related}</h3>{related.map(card => <Link key={card.title} href={card.cta.href} prefetch={false} data-analytics-event="cta_click" data-analytics-cta-name="choose_model" data-analytics-cta-location="model_related"><span>{card.title}</span><CinematicArrow /><small>{card.body}</small></Link>)}
        {familyLinks.length ? <div className="cinema-family-links"><p>{discovery.versions}</p><ul>{familyLinks.map(link => <li key={link.href}><Link href={link.href} prefetch={false} data-analytics-event="cta_click" data-analytics-cta-name="choose_model" data-analytics-cta-location="model_related" data-analytics-target-family="models">{link.label}<CinematicArrow /></Link></li>)}</ul></div> : null}
        {preservedLinks.map(link => <Link key={link.href} href={link.href} prefetch={false} className="cinema-source-link">{link.label}<CinematicArrow /></Link>)}
        {workflows ? <Link href="/ai-video-engines" prefetch={false} className="cinema-source-link" data-analytics-event="cta_click" data-analytics-cta-name="all_comparisons" data-analytics-cta-location="model_related" data-analytics-target-family="compare">{discovery.allComparisons}<CinematicArrow /></Link> : null}
      </nav> : null}
    </div></div>
    <section id="faq" className="cinema-faq cinema-section"><div className="cinema-wrap cinema-faq-grid"><header><p className="cinema-eyebrow">{faqTitle ?? 'FAQ'}</p><h2>{l.faq}</h2></header><div>{faqList.map(entry => <details key={entry.question} className="cinema-disclosure"><summary>{entry.question}<CinematicPlus /></summary><div><p>{entry.answer}</p></div></details>)}
      <details id="tips" className="cinema-disclosure"><summary>{l.limits}<CinematicPlus /></summary><div><ul>{[...boundaries, ...troubleshootingItems].map(item => <li key={item}>{item}</li>)}</ul></div></details>
      <details id="safety" className="cinema-disclosure"><summary>{copy.safetyTitle ?? l.safety}<CinematicPlus /></summary><div><ul>{[...safetyRules, ...safetyInterpretation].map(item => <li key={item}>{item}</li>)}</ul>{copy.safetyNote ? <p>{copy.safetyNote}</p> : null}</div></details>
    </div></div><FAQSchema questions={faqList} /></section>
  </>;
}
