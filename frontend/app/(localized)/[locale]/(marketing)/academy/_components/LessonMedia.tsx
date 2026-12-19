import Image from 'next/image';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import { academyReferences } from '@/lib/academy/references';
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

export function References({ id, locale }: { id: string; locale: AppLocale }) {
  const assets = academyReferences(id, locale);
  if (!assets.length) return null;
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
