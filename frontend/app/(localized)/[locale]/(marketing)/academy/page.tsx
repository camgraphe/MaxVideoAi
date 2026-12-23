import { notFound } from 'next/navigation';
import { isAppLocale } from '@/i18n/locales';
import { PageUpdate } from '@/components/seo/PageUpdate';
import { academyLessons, academyReviewed } from '@/lib/academy/catalog';
import { Link } from '@/i18n/navigation';
import { academyMetadata, directorySchemas } from './_lib/seo';
import { featuredLesson, lessonCard } from './_lib/cards';
import { academyCopy } from '@/lib/academy/copy';
import { academyQuestions, questionHeadings } from '@/lib/academy/questions';
import { AcademyIndex } from './_components/AcademyIndex.client';
import { CommonQuestions } from './_components/CommonQuestions';
import { Schemas } from './_components/Schemas';
import './academy.css';
import './reader.css';
import './navigation.css';
import './directory.css';

type Props = { params: Promise<{ locale: string }> };
export const revalidate = 3600;

function directory(locale: string) {
  if (!isAppLocale(locale)) notFound();
  const lessons = academyLessons(locale);
  if (!lessons.length) notFound();
  return { locale, lessons, featured: featuredLesson(lessons) };
}

export async function generateMetadata({ params }: Props) {
  const { locale, featured } = directory((await params).locale);
  return academyMetadata(locale, featured);
}

export default async function AcademyPage({ params }: Props) {
  const { locale, lessons, featured } = directory((await params).locale);
  const copy = academyCopy[locale];
  const questions = academyQuestions(locale, lessons);
  return (
    <div className="container-page academy reader-page">
      <AcademyIndex
        key={locale}
        locale={locale}
        lessons={lessons.map(lessonCard)}
        featuredId={featured.id}
        questionsLabel={questions.length ? questionHeadings[locale] : undefined}
        questions={questions.map(({ question, answer, path }) => ({ question, answer, ids: path.map(item => item.id) }))}
      >
        <CommonQuestions locale={locale} questions={questions} />
        <p className="text-center"><PageUpdate subject="guide" day={academyReviewed} locale={locale} /></p>
        <p className="academy-docs">{copy.help} <Link href="/docs" currentLocale={locale} prefetch={false}>{copy.helpLink}</Link></p>
      </AcademyIndex>
      <Schemas items={directorySchemas(locale, lessons)} />
    </div>
  );
}
