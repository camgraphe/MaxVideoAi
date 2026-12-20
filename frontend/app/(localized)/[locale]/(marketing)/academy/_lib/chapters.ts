import type { AppLocale } from '@/i18n/locales';
import type { AcademyLesson } from '@/lib/academy/catalog';
import moments from '@/content/academy/step-moments.json';
import type { LessonMedia } from './media';
import { readerCopy } from './reader-copy';

// The transcript and the Clip graph describe the film, even when the guide has a different outline.
export function chapterNames(locale: AppLocale, lesson: AcademyLesson, media: LessonMedia) {
  return media.chapterLabels?.[locale] ??
    [lesson.title, ...lesson.steps.map(step => step.title), readerCopy[locale].result];
}

// Jump to the reviewed gesture, not the beginning of a sentence that may follow it.
// The pilot's final chapter is its last written step. The other films have an extra closing chapter.
export function stepTimes(locale: AppLocale, lesson: AcademyLesson, media: LessonMedia | null) {
  if (!media || !media.chapterLabels) return media?.chapters;
  const labels = media.chapterLabels[locale];
  const entry = moments[lesson.id as keyof typeof moments];
  const end = lesson.id === '01' ? [] : media.chapters.slice(-1);
  if (!entry || entry.steps.length !== lesson.steps.length ||
      labels.length !== lesson.steps.length + 1 + end.length ||
      !lesson.steps.every((step, index) => step.title === labels[index + 1])) return undefined;
  const times = [0, ...entry.steps, ...end];
  return times.every((time, index) => time >= 0 && time < (times[index + 1] ?? media.duration)) ? times : undefined;
}

export function assistantTime(lesson: AcademyLesson, step: number, video: LessonMedia | null) {
  if (lesson.id === '01' && step === 2 && video?.chapterLabels && moments['01'].milo < video.duration) {
    return moments['01'].milo;
  }
}
