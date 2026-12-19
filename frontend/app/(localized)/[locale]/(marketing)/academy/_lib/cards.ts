import screens from '@/content/academy/screens.json';
import type { ScreenIndex } from '@/lib/academy/screens';
import { type AcademyLesson, lessonPoster } from '@/lib/academy/catalog';
import { lessonVideo } from './media';

export function featuredLesson(lessons: AcademyLesson[]) {
  return lessons.find(lesson => lesson.id === '12') ?? lessons[0];
}

/** No full prompt, transcript or private path belongs in the searchable client index. */
export function lessonCard({ id, group, title, slug, steps, summary, searchQuestion, aliases, shortTitle }: AcademyLesson) {
  // Model and control names often appear only in the depicted selector.
  const controls = (screens as ScreenIndex)[id]?.map(screen => screen.label).filter(Boolean) ?? [];
  return {
    id, group, title, slug, poster: lessonPoster(id),
    duration: lessonVideo(id)?.duration,
    shortTitle: shortTitle ?? title,
    aliases: aliases ?? [],
    keywords: [summary, ...steps.map(step => step.title), ...controls, searchQuestion].join(' '),
  };
}

export type LessonCard = ReturnType<typeof lessonCard>;
