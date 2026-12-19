import Image from 'next/image';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import { ANGLE_ORBIT_ASSETS } from '@/components/tools/angle/landing/angle-landing-assets';
import frames from '@/config/model-cinematic-start-frames.json';
import { localeLabels, locales, type AppLocale } from '@/i18n/locales';
import { lessonPoster, type AcademyLesson } from '@/lib/academy/catalog';
import { academyCopy, clock } from '@/lib/academy/copy';
import type { LessonVideo } from '../_lib/media';
import { Chapter } from './LessonActions.client';

type Props = { locale: AppLocale; lesson: AcademyLesson; video: LessonVideo | null };

export function LessonMedia({ lesson, locale, video }: Props) {
  const copy = academyCopy[locale];
  const poster = lessonPoster(lesson.id);
  if (!video) {
    return (
      <div className="academy-player">
        <Image priority width={1280} height={720} src={poster} sizes="(max-width: 860px) 100vw, 710px" alt="" />
      </div>
    );
  }
  return (
    <>
      <div className="academy-player" id="watch">
        <PublicVideoPlayer key={lesson.id} src={`${video.directory}/film.mp4`} poster={poster} locale={locale}
          title={lesson.title} crossOrigin={video.uploadedAt ? 'anonymous' : undefined}>
          {locales.map(lang => (
            <track key={lang} kind={lang === 'en' ? 'captions' : 'subtitles'} label={localeLabels[lang]}
              srcLang={lang} default={locale === lang} src={`${video.directory}/${lang}.vtt`} />
          ))}
        </PublicVideoPlayer>
      </div>
      <details className="academy-transcript">
        <summary>
          <span>{clock(Math.round(video.duration))} · {copy.audio}<span className="academy-captions"> · {copy.captions} EN / FR / ES</span></span>
          <span>{copy.transcript}<ChevronDown size={16} aria-hidden /></span>
        </summary>
        <ol>
          {video.transcripts[locale].map((line, index) => (
            <li key={index}>
              <Chapter time={video.chapters[index]} locale={locale} title={lesson.steps[index - 1]?.title ?? lesson.title} />
              <p>{line}</p>
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}

const references = {
  en: { shoe: 'Side view of a blue and white sneaker', turned: 'Three-quarter view of the same sneaker', frame: 'Drummer on a rooftop at dusk', source: 'Source', result: '45° view' },
  fr: { shoe: 'Basket bleue et blanche de profil', turned: 'La même basket vue de trois quarts', frame: 'Batteuse sur un toit au crépuscule', source: 'Source', result: 'Vue à 45°' },
  es: { shoe: 'Zapatilla azul y blanca de perfil', turned: 'La misma zapatilla en vista de tres cuartos', frame: 'Baterista en una azotea al anochecer', source: 'Original', result: 'Vista a 45°' },
};

export function References({ id, locale }: { id: string; locale: AppLocale }) {
  const copy = academyCopy[locale];
  const ref = references[locale];
  const pair = ANGLE_ORBIT_ASSETS.product;
  const drummer = frames.find(item => item.id === 'after-the-beat');
  const source = '/academy-media/12/reference.png';
  const assets = {
    '07': [{ src: pair.source, href: pair.source, alt: ref.shoe, label: ref.source }, { src: pair.output, href: pair.output, alt: ref.turned, label: ref.result }],
    '10': drummer ? [{ src: drummer.display.url, href: drummer.original.url, alt: ref.frame, label: copy.reference }] : [],
    '12': [{ src: source, href: source, alt: copy.referenceAlt, label: copy.reference }],
  }[id];
  if (!assets?.length) return null;
  return (
    <div className="academy-references" data-pair={assets.length === 2}>
      {assets.map(({ src, href, label, alt }) => (
        <a key={src} href={href} target="_blank" rel="noopener noreferrer">
          <Image src={src} alt={alt} width={240} height={assets.length === 2 ? 180 : 135} sizes={assets.length === 2 ? '240px' : '122px'} />
          <span>{label}<ArrowUpRight size={16} aria-hidden /></span>
        </a>
      ))}
    </div>
  );
}
