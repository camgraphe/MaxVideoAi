import { notFound } from 'next/navigation';
import { isAppLocale } from '@/i18n/locales';
import { academyLessons } from '@/lib/academy/catalog';
import { academyMetadata, lessonSchemas } from '../_lib/seo';
import { lessonVideo } from '../_lib/media';
import { Lesson } from '../_components/Lesson';
import { Schemas } from '../_components/Schemas';
import '../academy.css';
import '../reader.css';
import '../navigation.css';

type Props = { params: Promise<{ locale: string; slug: string }> };
export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return academyLessons('en').map(({ slug }) => ({ slug }));
}

function resolveLesson({ locale, slug }: { locale: string; slug: string }) {
  if (!isAppLocale(locale)) notFound();
  const lessons = academyLessons(locale);
  const lesson = lessons.find(entry => entry.slug === slug);
  if (!lesson) notFound();
  return { locale, lessons, lesson };
}

export async function generateMetadata({ params }: Props) {
  const { locale, lesson } = resolveLesson(await params);
  return academyMetadata(locale, lesson, true);
}

export default async function LessonPage({ params }: Props) {
  const { locale, lessons, lesson } = resolveLesson(await params);
  const video = lessonVideo(lesson.id);
  return (
    <article id="article" className="container-page academy reader-page">
      <Lesson key={lesson.id} locale={locale} lessons={lessons} lesson={lesson} video={video} />
      <Schemas items={lessonSchemas(locale, lesson, video)} />
    </article>
  );
}
