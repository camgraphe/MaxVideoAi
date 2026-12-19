import { ArrowRight, ArrowUpRight, Info } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import screens from '@/content/academy/screens.json';
import { academyAction, academyReviewed, isAcademyWorkspaceAction, type AcademyLesson } from '@/lib/academy/catalog';
import type { ScreenIndex } from '@/lib/academy/screens';
import { academyCopy } from '@/lib/academy/copy';
import { lessonCard } from '../_lib/cards';
import type { LessonVideo } from '../_lib/media';
import { Card } from './Card';
import { Chapter, CopyPrompt } from './LessonActions.client';
import { LessonMedia, References } from './LessonMedia';
import { Screenshot } from './Screenshot.client';

type Props = { locale: AppLocale; lesson: AcademyLesson; lessons: AcademyLesson[]; video: LessonVideo | null };

export function Lesson({ lesson, lessons, locale, video }: Props) {
  const copy = academyCopy[locale];
  const action = academyAction(locale, lesson.href);
  const workspace = isAcademyWorkspaceAction(lesson.href);
  const related = lesson.related.flatMap(id => lessons.filter(item => item.id === id));
  const next = lessons[lessons.indexOf(lesson) + 1];
  const isPrompt = lesson.exampleType === 'prompt';
  const review = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(academyReviewed));
  return (
    <>
      <nav className="academy-trail" aria-label="MaxVideoAI Academy">
        <Link prefetch={false} currentLocale={locale} href="/academy"><em>Academy</em></Link>
        <span aria-hidden>/</span>
        <Link prefetch={false} currentLocale={locale} href={{ pathname: '/academy', hash: lesson.group }}>{copy.groups[lesson.group]}</Link>
        <span aria-hidden>/</span>
        <span aria-current="page"><span className="sr-only">{copy.lesson} </span>{lesson.id}</span>
      </nav>
      <div className="academy-opening">
        <h1>{lesson.title}</h1>
        <div className="academy-viewer"><LessonMedia locale={locale} lesson={lesson} video={video} /></div>
        <div className="academy-overview">
          <p>{lesson.summary}</p>
          <h2>{copy.needs}</h2>
          <p>{lesson.needs}</p>
          <Link className="academy-cta" currentLocale={locale} prefetch={false} href={action}
            data-analytics-event={workspace ? 'cta_click' : undefined}
            data-analytics-cta-name={workspace ? 'open_workspace' : undefined}
            data-analytics-cta-location={workspace ? 'academy_lesson' : undefined}>
            {lesson.cta}<ArrowUpRight size={19} aria-hidden />
          </Link>
        </div>
      </div>
      <div className="academy-guide">
        <section>
          <h2 className="sr-only">{copy.steps}</h2>
          <ol className="academy-steps" role="list">
            {lesson.steps.map((step, index) => {
              const evidence = (screens as ScreenIndex)[lesson.id]?.[index];
              return (
                <li key={index} id={`step-${index + 1}`}>
                  <span className="academy-number" aria-hidden>{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <div className="academy-step-heading">
                      <h3>{step.title}</h3>
                      {video ? <Chapter time={video.chapters[index + 1]} locale={locale} title={step.title} /> : null}
                    </div>
                    <p>{step.body}</p>
                    {evidence ? <Screenshot id={lesson.id} step={index + 1} title={step.title} screen={evidence} locale={locale} /> : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
        <section className="academy-example">
          <References id={lesson.id} locale={locale} />
          <div className="academy-example-heading">
            <h2>{isPrompt ? copy.prompt : copy.example}</h2>
            {isPrompt ? <CopyPrompt locale={locale} /> : null}
          </div>
          <p id="academy-prompt" lang={lesson.exampleLanguage} data-prompt={isPrompt}>{lesson.example}</p>
          <div className="academy-note">
            <Info size={19} aria-hidden />
            <div><h3>{copy.caution}</h3><p>{lesson.caution}</p></div>
          </div>
        </section>
      </div>
      {related.length > 0 ? (
        <section className="academy-related">
          <h2>{copy.related}</h2>
          <ul>{related.map(item => <li key={item.id}><Card locale={locale} item={lessonCard(item)} /></li>)}</ul>
        </section>
      ) : null}
      <footer className="academy-end">
        <span>{copy.reviewed} <time dateTime={academyReviewed}>{review}</time></span>
        <Link href="/docs" currentLocale={locale} prefetch={false}>{copy.docs}</Link>
        {next ? (
          <Link href={{ pathname: '/academy/[slug]', params: { slug: next.slug } }} currentLocale={locale} prefetch={false}>
            {copy.next} · {next.title}<ArrowRight size={18} aria-hidden />
          </Link>
        ) : (
          <Link href="/academy" currentLocale={locale} prefetch={false}>{copy.back}<ArrowRight size={18} aria-hidden /></Link>
        )}
      </footer>
    </>
  );
}
