import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { Suspense, type CSSProperties } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { cinemaComparisons } from '@/config/cinema-comparisons';
import { isPublishedComparisonSlug } from '@/lib/compare-hub/data';
import { words, type Language } from './locale';
import { localModel, modelOrbit } from './model-orbit-data';
import { Path } from './Paths';
import { icons } from './reel';
import { models, type CinemaPrices } from './pricing';
import { ModelOrbit } from './ModelOrbit.client';
import { Estimates } from './Estimates.client';

function Orbit({ locale }: Language) {
  const t = words(locale);
  const orbit = modelOrbit(locale);
  const label = t('Explore all models', 'Voir tous les modèles', 'Explorar todos los modelos');
  return (
    <div className="mv-catalogue" id="explore-models">
      <ModelOrbit label={orbit.label}>
        <Path locale={locale} href="/models" className="mv-core" aria-label={label}><Image width={88} height={88} loading="lazy" src={icons.logo} alt="" aria-hidden="true" /></Path>
        {orbit.items.map(({ slug, name, icon, color, x, y, tilt, publicHref }) =>
          <a key={name} href={publicHref ?? '/app/audio'}
            aria-label={name} data-analytics-event="model_card_click" data-analytics-cta-location="examples_preview_model"
            data-analytics-cta-name={name} data-analytics-target-family="models" className="mv-satellite" data-engine={slug}
            style={{ left: x+'%', top: y+'%', '--tile': color, '--tilt': tilt+'deg' } as CSSProperties}>
            <span className="mv-logo-face">{icon ? <Image loading="lazy" alt="" aria-hidden="true" width={38} height={38} src={icon} sizes="52px" /> : <b>ElevenLabs</b>}</span>
            <span className="mv-logo-name" aria-hidden>{name}</span>
          </a>
        )}
      </ModelOrbit>
      <Path locale={locale} href="/models" className="mv-inline">{label}<ArrowUpRight size={16} /></Path>
    </div>
  );
}

function ComparisonLink({ locale, slug, label }: Language & { slug: string; label: string }) {
  if (!isPublishedComparisonSlug(slug)) return null;
  return <Path locale={locale} className="mv-pair" href={'/ai-video-engines/'+slug}
    data-analytics-event="comparison_card_click" data-analytics-cta-name={slug} data-analytics-cta-location="comparison_card"
    data-analytics-target-family="compare">{label} <ArrowUpRight aria-hidden size={15} /></Path>;
}

const moreComparisons = [
  ['wan-3-vs-wan-3-prime','Wan 3 vs Wan 3 Prime'],
  ['seedance-2-5-vs-seedance-2-5-flash','Seedance 2.5 vs Flash'], ['minimax-h3-vs-seedance-2-5','MiniMax H3 vs Seedance 2.5'],
  ['gemini-omni-flash-vs-veo-3-1','Gemini Omni Flash 1.2 vs Veo 3.1'], ['kling-3-pro-vs-seedance-2-5','Kling 3 Pro vs Seedance 2.5'],
];

function Guides({ locale }: Language) {
  const t = words(locale);
  const featured = [...cinemaComparisons(locale).slice(2), ['happywan-vs-wan-3', 'HappyWan vs Wan 3']];
  const cases = [
    ['cinematic-realism', t('Cinematic realism', 'Rendu cinéma', 'Realismo cinematográfico')],
    ['image-to-video', t('Image-to-video', 'Image en vidéo', 'Imagen a video')],
    ['reference-to-video', t('Reference-to-video', 'Vidéo avec références', 'Video con referencias')],
    ['fast-drafts', t('Fast drafts', 'Essais rapides', 'Borradores rápidos')],
    ['ads', t('Product ads', 'Publicité produit', 'Anuncios de productos')],
  ];
  const guides = [
    ['minimax-h3-max','MiniMax H3 Max'], ['wan-3-prime','Wan 3 Prime'], ['flux-3-max','FLUX 3 Max'],
    ['kling-3-pro','Kling 3 Pro'], ['happy-horse-1-1','Happy Horse 1.1'],
    ['ltx-2-5-pro', 'LTX 2.5 Pro'], ['ltx-2-5-fast','LTX 2.5 Fast'], ['ltx-2-3-pro','LTX 2.3 Pro'], ['ltx-2-3-fast','LTX 2.3 Fast'],
    ['pika-text-to-video',t('Pika 2.2 · Archived', 'Pika 2.2 · Archives', 'Pika 2.2 · Archivo')],
  ];
  return (
    <details className="mv-guides">
      <summary className="mv-inline">{t('More guides', 'Autres guides', 'Más guías')}<ChevronDown size={16} /></summary>
      <div>
        <div><h3>{t('Compare models', 'Comparer deux modèles', 'Compara modelos')}</h3>
          {featured.map(([slug, label]) => <ComparisonLink key={slug} locale={locale} slug={slug} label={label} />)}
          <Path locale={locale} href="/ai-video-engines">{t('All comparisons', 'Tous les comparatifs', 'Todas las comparativas')}</Path>
        </div>
        <div><h3>{t('Choose by task', 'Choisir par usage', 'Elige según tu proyecto')}</h3>
          {cases.map(([slug, label]) => <Path locale={locale} key={slug} href={'/ai-video-engines/best-for/'+slug}
            data-analytics-event="shot_type_card_click" data-analytics-cta-name={slug} data-analytics-cta-location="shot_type_card">{label}</Path>)}
          <Path locale={locale} href="/ai-video-engines/best-for">{t('All use cases', 'Tous les usages', 'Todos los casos de uso')}</Path>
        </div>
        <div><h3>{t('More comparisons', 'Autres comparaisons', 'Más comparativas')}</h3>
          {moreComparisons.map(([slug,label]) => <ComparisonLink key={slug} locale={locale} slug={slug} label={label} />)}
        </div>
        <div><h3>{t('Model guides', 'Guides par modèle', 'Guías por modelo')}</h3>
          {guides.map(([id,name]) => <Path key={id} href={'/models/'+id} locale={locale}>{name}</Path>)}
        </div>
      </div>
    </details>
  );
}

async function Prices({ locale, prices }: Language & { prices: CinemaPrices }) {
  const rows = await Promise.all([...models, { id: 'magi-2', name: 'MAGI-2' }].map(async model => {
    const [hd, full] = await Promise.all([model.id === 'magi-2' ? null : prices(model.id,'720p',true), prices(model.id,'1080p',true)]);
    return { ...model, href: localModel(model.id,locale), hd, full };
  }));
  return <Estimates locale={locale} rows={rows} />;
}

export function Compare({ locale, prices }: Language & { prices: CinemaPrices }) {
  const t = words(locale);
  return (
    <section className="mv-panel mv-sand mv-comparison" id="compare" aria-labelledby="compare-title">
      <div className="mv-choose">
        <h2 className="mv-heading" id="compare-title">{t('Compare AI video models.', 'Comparez les modèles vidéo IA.', 'Compara modelos de video con IA.')}</h2>
        {cinemaComparisons(locale).slice(0, 2).reverse().map(([slug,label]) => <ComparisonLink key={slug} locale={locale} slug={slug} label={label} />)}
        <div className="mv-actions">
          <Path locale={locale} className="mv-action" href="/benchmarks#scorecards">{t('View scorecards', 'Voir les notes', 'Ver puntuaciones')}</Path>
          <Guides locale={locale} />
        </div>
      </div>
      <Orbit locale={locale} />
      <div className="mv-calculator" id="your-price">
        <Suspense fallback={<div className="mv-quotes" aria-busy="true" />}><Prices locale={locale} prices={prices} /></Suspense>
        <Link className="mv-inline" href="/app" prefetch={false}>{t('Check your price in the app', 'Vérifier le prix dans l’appli', 'Ver el precio en la app')}<ArrowUpRight size={16} /></Link>
        <Path locale={locale} className="mv-under" href="/pay-as-you-go-ai-video-generator">
          {t('How pay as you go works', 'Le paiement à l’usage', 'Cómo funciona el pago por uso')}
        </Path>
      </div>
    </section>
  );
}
