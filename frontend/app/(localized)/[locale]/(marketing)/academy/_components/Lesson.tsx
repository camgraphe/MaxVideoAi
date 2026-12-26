import { ArrowDown, ArrowRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { academyReviewDay } from '@/config/review-days';
import { academyAction, isAcademyWorkspaceAction, type AcademyLesson } from '@/lib/academy/catalog';
import { academyCopy } from '@/lib/academy/copy';
import { lessonReading, readingTitle } from '@/lib/academy/reading';
import { lessonCard } from '../_lib/cards';
import type { LessonVideo } from '../_lib/media';
import { stepTimes } from '../_lib/chapters';
import { readerCopy } from '../_lib/reader-copy';
import { LessonMedia } from './LessonMedia';
import { LessonNavigator } from './LessonNavigator.client';
import { LessonOutline } from './LessonOutline.client';
import { filmStudy } from '@/lib/academy/studies';
import { FilmStudy } from './FilmStudy';
import { Inline, LessonText } from './LessonText';
import { Card } from './Card';

type Props = { locale: AppLocale; lesson: AcademyLesson; lessons: AcademyLesson[]; video: LessonVideo | null };

export function Lesson({ lesson, lessons, locale, video }: Props) {
  const copy = academyCopy[locale];
  const ui = readerCopy[locale];
  const study = filmStudy(lesson.id, locale);
  const action = academyAction(locale, lesson.href);
  const workspace = isAcademyWorkspaceAction(lesson.href);
  const related = lesson.related.flatMap(id => lessons.filter(item => item.id === id));
  const reading = lessonReading(locale, lesson);
  const next = lessons[lessons.indexOf(lesson) + 1];
  const academyReviewed = academyReviewDay(lesson.slug);
  const review = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(academyReviewed));

  const cta = (
    <Link className="academy-cta" currentLocale={locale} prefetch={false} href={action}
      data-analytics-event={workspace ? 'cta_click' : undefined}
      data-analytics-cta-name={workspace ? 'open_workspace' : undefined}
      data-analytics-cta-location={workspace ? 'academy_lesson' : undefined}>
      {lesson.cta}<ArrowUpRight size={17} aria-hidden />
    </Link>
  );

  return (
    <div className="academy-reader">
      <LessonNavigator locale={locale} active={lesson.id} items={lessons.map(lessonCard)} />
      <div className="academy-overview">
        <nav className="academy-trail" aria-label={copy.guideName}>
          <Link prefetch={false} currentLocale={locale} href="/academy">{copy.guide}</Link>
          <ChevronRight size={13} aria-hidden />
          <Link prefetch={false} currentLocale={locale} href={{ pathname: '/academy', hash: lesson.group }}>{copy.groups[lesson.group]}</Link>
          <ChevronRight size={13} aria-hidden />
          <span aria-current="page">{copy.lesson} {lesson.id}</span>
        </nav>
        <h1>{lesson.title}</h1>
        <p><Inline>{lesson.answer}</Inline></p>
      </div>
      <aside className="academy-reference" aria-label={ui.inLesson}>
        <div className="academy-resource">
          <LessonMedia locale={locale} lesson={lesson} video={video} />
          <LessonOutline headings={lesson.steps.map(step => step.title)} times={stepTimes(locale, lesson, video)}
            result={video?.chapterLabels?.[locale].at(-1)} locale={locale}
            planner={lesson.id === '48'} help={lesson.helpTitle} related={related.length ? copy.related : undefined} />
        </div>
      </aside>
      <div className="academy-writing">
        {study && <a className="academy-jump" href="#case-study">
          <ArrowDown size={15} aria-hidden />{study.kicker} · {study.film}
        </a>}
        <LessonText lesson={lesson} locale={locale} video={video} action={cta} />
        <FilmStudy id={lesson.id} locale={locale} />
        {reading.length > 0 && (
          <section className="academy-reading" aria-labelledby="reading-title">
            <h2 id="reading-title">{readingTitle[locale]}</h2>
            <ul>{reading.map(item => (
              <li key={item.href}>
                <Link currentLocale={locale} prefetch={false} href={item.href}>
                  {item.label}<ArrowRight size={16} aria-hidden />
                </Link>
              </li>
            ))}</ul>
          </section>
        )}
        {related.length > 0 ? (
          <section className="academy-related" id="related-guides">
            <h2>{copy.related}</h2>
            <ul>{related.map(item => <li key={item.id}><Card locale={locale} item={lessonCard(item)} /></li>)}</ul>
          </section>
        ) : null}
        <footer className="academy-end">
          <span>{copy.reviewed} <time dateTime={academyReviewed}>{review}</time></span>
          <Link href="/docs" currentLocale={locale} prefetch={false}>{copy.docs}</Link>
          {next && <Link href={{ pathname: '/academy/[slug]', params: { slug: next.slug } }} currentLocale={locale} prefetch={false}>
            {copy.next} · {next.title}<ArrowRight size={18} aria-hidden />
          </Link>}
        </footer>
      </div>
    </div>
  );
}
