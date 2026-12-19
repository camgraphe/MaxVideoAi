import { ArrowUpRight, Maximize2 } from 'lucide-react';
import Image from 'next/image';
import type { AppLocale } from '@/i18n/locales';
import { filmStudy } from '@/lib/academy/studies';

export function FilmStudy({ id, locale }: { id: string; locale: AppLocale }) {
  const study = filmStudy(id, locale);
  if (!study) return null;
  return (
    <section className="academy-study" id="case-study" aria-labelledby="study-title">
      <div className="academy-study-source">
        <span>{study.kicker}</span>
        <span>{study.model} · <cite>{study.film}</cite></span>
      </div>
      <h2 id="study-title">{study.title}</h2>
      <p>{study.body}</p>
      <div className="academy-stills" data-count={study.frames.length}>
        {study.frames.map(({ src, caption }) => (
          <figure key={src}>
            <a href={src} target="_blank" rel="noopener noreferrer"
              aria-label={study.enlarge + ' · ' + caption}>
              <Image unoptimized loading="lazy" src={src} width={768} height={432} alt={study.film + ' · ' + caption} />
              <Maximize2 size={15} aria-hidden />
            </a>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
      <p>{study.tip}</p>
      <a className="academy-study-open" href={study.source} hrefLang={study.watch ? 'en' : locale}>
        {study.sourceLabel} <ArrowUpRight size={16} aria-hidden />
      </a>
    </section>
  );
}
