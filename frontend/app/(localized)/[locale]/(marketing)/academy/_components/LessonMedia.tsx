import Image from 'next/image';
import { ChevronDown } from 'lucide-react';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import { localeLabels, locales, type AppLocale } from '@/i18n/locales';
import { lessonPoster, type AcademyLesson } from '@/lib/academy/catalog';
import { academyCopy, clock } from '@/lib/academy/copy';
import type { LessonVideo } from '../_lib/media';
import { chapterNames } from '../_lib/chapters';
import { LessonFrame } from './LessonFrame.client';
import { Chapter, Cinema, LinkedMoment, PlayCover } from './LessonActions.client';

type Props = { locale: AppLocale; lesson: AcademyLesson; video: LessonVideo | null };

export function LessonMedia({ lesson, locale, video }: Props) {
  const copy = academyCopy[locale];
  const revision = video?.previewVersion ? '?v=' + video.previewVersion : '';
  const poster = lessonPoster(lesson.id) + revision;
  if (!video) {
    return (
      <div className="academy-player">
        <Image priority width={1280} height={720} src={poster} sizes="(max-width: 980px) 100vw, 460px" alt={lesson.title} />
      </div>
    );
  }
  const names = chapterNames(locale, lesson, video);
  return (
    <>
      <div className="academy-player" id="watch">
        <PublicVideoPlayer surface="academy" key={lesson.id + revision} src={`${video.directory}/film.mp4${revision}`} poster={poster} locale={locale}
          title={lesson.title} crossOrigin={video.uploadedAt ? 'anonymous' : undefined}>
          {locales.map(lang => (
            <track key={lang} kind={lang === 'en' ? 'captions' : 'subtitles'} label={localeLabels[lang]}
              srcLang={lang} default={locale === lang} src={`${video.directory}/${lang}.vtt${revision}`} />
          ))}
        </PublicVideoPlayer>
        <LinkedMoment duration={video.duration} />
        <PlayCover key={video.directory + revision} title={lesson.title} locale={locale} duration={video.duration} />
      </div>
      <div className="academy-playback-tools">
        <Cinema locale={locale} />
        <noscript><style>{'.academy-theater {display:none!important}'}</style></noscript>
        <details className="academy-transcript">
          <summary>
            <span>{clock(Math.round(video.duration))} · {copy.audio}<span className="academy-captions"> · {copy.captions} EN / FR / ES</span></span>
            <span>{copy.transcript}<ChevronDown size={16} aria-hidden /></span>
          </summary>
          <ol>
            {video.transcripts[locale].map((line, index) => (
              <li key={index}>
                <Chapter time={video.chapters[index]} locale={locale} title={names[index] ?? lesson.title} />
                <p>{line}</p>
              </li>
            ))}
          </ol>
        </details>
        <LessonFrame key={video.directory + revision} locale={locale} />
      </div>
    </>
  );
}
