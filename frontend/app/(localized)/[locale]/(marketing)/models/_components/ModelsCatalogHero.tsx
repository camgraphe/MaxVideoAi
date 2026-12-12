import '@/styles/marketing-catalog.css';
import Image from 'next/image';
import { isCatalogRefresh } from '../_lib/catalog-selection';
import { CREATIVE_FILMS } from '@/components/marketing/creative-films';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { UIIcon } from '@/components/ui/UIIcon';
import type { ModelsCatalogDecisionBadge, ModelsCatalogHeroCard, ModelsCatalogTopPick } from '../_lib/models-catalog-decision-data';
import { ModelsCatalogTopPicksPanel } from './ModelsCatalogTopPicksPanel';

// Use the public model examples and the matching eligible card destinations.
const videoCovers = [
  ['magi-2', 'vesper-market-v2.webp'],
  ['happywan', '88815b15d431c3526aeb663485075f1169135a2cbc09d7600c702b9352c5cd13.webp'],
  ['kling-v4', '00a65f0d00c44b9ce6a016a17135cf2f992183be9f435cee97f194eb123885ef.webp'],
] as const;

const imageCovers = [
  ['nano-banana-3', '1e9071086a346a24039fca8712aabdd286e8c5b681f038c6ecd66b174d527bbb.webp'],
  ['seedream-5-5', '17e3dfc0480a8ee5b4341b62d739a8f91c305c762e6d87c2f73159214600369d.webp'],
  ['kling-image-v4', '5c2e9af4a36e37e898118765148d9b74afc886e7c50fb44da41ce77c058ef8fc.webp'],
] as const;

type ModelsCatalogHeroProps = {
  cards: ModelsCatalogHeroCard[];
  imageOnly: boolean;
  badges: ModelsCatalogDecisionBadge[];
  eyebrow: string;
  heroAccentParts: {
    emphasis: string;
    prefix: string;
  };
  heroSubhead: string;
  heroTitleParts: {
    accent: string;
    lead: string;
  };
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  topPicks: ModelsCatalogTopPick[];
  topPicksTitle: string;
  topPicksViewAllLabel: string;
};

export function ModelsCatalogHero({
  cards,
  imageOnly,
  badges,
  eyebrow,
  heroAccentParts,
  heroSubhead,
  heroTitleParts,
  primaryCtaLabel,
  secondaryCtaLabel,
  topPicks,
  topPicksTitle,
  topPicksViewAllLabel,
}: ModelsCatalogHeroProps) {
  const covers = imageOnly ? imageCovers : videoCovers;
  const scenes = isCatalogRefresh() ? covers.flatMap(([id, file]) => {
    const card = cards.find(item => item.id === id);
    return card ? [{ ...card, src: `/assets/model-examples/${id}/${file}` }] : [];
  }) : [];
  return (
    <section className="catalog-editorial-hero relative isolate overflow-hidden border-b border-hairline bg-bg">
      <div className="container-page relative z-10 max-w-[1248px] py-10 sm:py-12 lg:min-h-[430px] lg:py-10">
        <div className="catalog-opening">
          <div className="min-w-0">
            <header className="min-w-0 max-w-[720px]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-text-muted">{eyebrow}</p>
              <h1 className="mt-4 text-balance text-[40px] font-semibold leading-[1.04] tracking-normal text-text-primary sm:text-[54px] lg:text-[58px] xl:text-[60px]">
                {heroTitleParts.lead}
                {heroTitleParts.accent ? (
                  <>
                    <br />
                    <span>
                      {heroAccentParts.prefix}
                      {heroAccentParts.emphasis}
                    </span>
                  </>
                ) : null}
              </h1>
              <p className="mt-5 max-w-[62ch] text-base font-medium leading-relaxed text-text-secondary sm:text-lg">
                {heroSubhead}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="#models-grid"
                  className="inline-flex min-h-11 items-center gap-2 rounded-[8px] bg-text-primary px-5 text-sm font-semibold text-bg shadow-[0_14px_28px_rgba(15,23,42,0.16)] transition hover:-translate-y-0.5 hover:opacity-90"
                >
                  {primaryCtaLabel}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
                <Link
                  href={imageOnly && isCatalogRefresh() ? '/app/image' : '/ai-video-engines'}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[8px] border border-hairline bg-surface/88 px-5 text-sm font-semibold text-text-primary shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-text-muted"
                >
                  {secondaryCtaLabel}
                </Link>
              </div>
            </header>

            <div className="mt-7 flex flex-wrap gap-3">
              {badges.map((badge) => (
                <span
                  key={badge.label}
                  className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface/86 px-3 py-2 text-xs font-semibold text-text-secondary shadow-sm backdrop-blur"
                >
                  <UIIcon icon={badge.icon} size={14} />
                  {badge.label}
                </span>
              ))}
            </div>
          </div>

          {scenes.length === covers.length ? (
            <div className="catalog-scenes">
              {scenes.map((item, index) => (
                <Link key={item.id} href={item.href} prefetch={false}>
                  <Image src={item.src} alt="" aria-hidden="true" fill sizes={index === 0 ? '(max-width: 700px) 90vw, 540px' : '(max-width: 700px) 44vw, 270px'} />
                  <span>{item.label}<ArrowRight size={15} aria-hidden /></span>
                </Link>
              ))}
            </div>
          ) : isCatalogRefresh() ? null : <div className="catalog-creative-stack" aria-hidden="true">{[CREATIVE_FILMS[0],CREATIVE_FILMS[3],CREATIVE_FILMS[1]].map((film)=><div key={film.key}><Image src={film.poster} alt="" aria-hidden="true" fill sizes="(max-width: 700px) 55vw, 360px"/><span>{film.model}</span></div>)}</div>}
        </div>
        {topPicks.length ? <ModelsCatalogTopPicksPanel title={topPicksTitle} viewAllLabel={topPicksViewAllLabel} items={topPicks}/> : null}
      </div>
    </section>
  );
}
