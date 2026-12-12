import { Suspense } from 'react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { heroCopy } from './locale';
import { buildReel, type Film } from './reel';
import type { CinemaPrices, Estimate } from './pricing';
import { HeroPlayer } from './HeroPlayer.client';
import './consent.css';

export function HeroQuote({ locale, film, price }: { locale: AppLocale; film: Film; price?: Estimate }) {
  const t = heroCopy(locale);
  const label = film.mode === 'i2v' ? t.image : t.text;
  return (
    <Link href="/ai-video-engines" prefetch={false} className="mv-quote"
      data-analytics-event="hero_compare_click" data-analytics-cta-name="compare_engines"
      data-analytics-cta-location="home_hero" data-analytics-target-family="compare"
      data-unavailable={price?.amount === null || undefined}
      title={price?.sample ? t.sample : undefined}>
      <span>{t.clip} · {label}</span>
      <span>{price?.amount && t.estimate} <strong>{price ? price.amount ?? t.check : '…'}</strong></span>
      <span><b>{film.name}</b> {film.resolution} · {film.audio ? t.audio : t.silent}</span>
      {price?.sample && <span className="sr-only">{t.sample}</span>}
    </Link>
  );
}

async function ResolvedQuote({ locale, film, pending }: { locale: AppLocale; film: Film; pending: Promise<Estimate> }) {
  return <HeroQuote film={film} locale={locale} price={await pending} />;
}

export function CinemaHero({ locale, preview, prices }: {
  locale: AppLocale; preview: string | null; prices: CinemaPrices;
}) {
  const films = buildReel(locale, preview);
  const quotes = films.map(film => (
    <Suspense key={film.id} fallback={<HeroQuote film={film} locale={locale} />}>
      <ResolvedQuote film={film} locale={locale} pending={prices(film.id, film.resolution, film.audio, film.mode)} />
    </Suspense>
  ));
  const t = heroCopy(locale);
  return (
    <section className="mv-hero" aria-labelledby="mv-title">
      <div className="mv-intro">
        <p className="mv-kicker">{t.eyebrow}</p>
        <h1 id="mv-title">{t.title} <span>{t.ending}</span></h1>
        <p>{t.intro}</p>
        <div className="mv-actions">
          <Link className="mv-action mv-light" href="/app" prefetch={false} data-analytics-event="hero_start_render_click"
            data-analytics-cta-name="start_render" data-analytics-cta-location="home_hero">{t.create} <span aria-hidden>↗</span></Link>
          <Link className="mv-action mv-ghost" href="/examples" prefetch={false} data-analytics-event="hero_examples_click"
            data-analytics-cta-name="see_examples" data-analytics-cta-location="home_hero" data-analytics-target-family="examples">{t.examples}</Link>
        </div>
      </div>
      <HeroPlayer films={films} quotes={quotes} copy={t} />
    </section>
  );
}
