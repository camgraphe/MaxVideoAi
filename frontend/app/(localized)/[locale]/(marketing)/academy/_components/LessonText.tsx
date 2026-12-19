import Image from 'next/image';
import { ArrowUpRight, Info } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import screens from '@/content/academy/screens.json';
import type { AcademyLesson } from '@/lib/academy/catalog';
import type { ScreenIndex } from '@/lib/academy/screens';
import { lessonComparison } from '@/lib/academy/comparison';
import { academyCopy } from '@/lib/academy/copy';
import type { LessonVideo } from '../_lib/media';
import { readerCopy } from '../_lib/reader-copy';
import { Chapter, CopyPrompt } from './LessonActions.client';
import { References } from './LessonMedia';
import { ShotPlanner } from './ShotPlanner.client';
import { Screenshot } from './Screenshot.client';

type Props = { locale: AppLocale; lesson: AcademyLesson; video: LessonVideo | null };
const controls = /\b(Choose from Media|Supported operations|Image → Video|Reference → Video|First frame|Start image|Download original|Generate|References|Upload|Media|Modify|Create|Extend|Images|Videos|Prompt)\b/g;

function Commands({ children }: { children: string }) {
  return children.split(controls).map((text, index) => index % 2 ? <strong key={index}>{text}</strong> : text);
}

function Framing({ locale }: { locale: AppLocale }) {
  const ui = readerCopy[locale];
  return (
    <div className="academy-framing">
      {(['reference.png', 'first.webp'] as const).map((file, index) => {
        const name = index === 0 ? ui.photo : ui.first;
        const href = '/academy-media/12/' + file;
        return (
          <a href={href} key={file} target="_blank" rel="noopener noreferrer">
            <Image unoptimized={index === 1} src={href} sizes="(max-width: 800px) 46vw, 270px" alt={index === 0 ? academyCopy[locale].referenceAlt : name} width={480} height={270} />
            <span>{name}<ArrowUpRight size={14} aria-hidden /></span>
          </a>
        );
      })}
    </div>
  );
}

export function LessonText({ lesson, locale, video }: Props) {
  const copy = academyCopy[locale];
  const ui = readerCopy[locale];
  const study = lessonComparison(lesson.id, locale);
  const prompt = lesson.exampleType === 'prompt';
  const message = lesson.group === 'connect';
  return (
    <div className="academy-document">
      <section>
        <h2 className="sr-only">{copy.steps}</h2>
        <ol className="academy-steps" role="list">
          {lesson.steps.map((step, index) => {
            const screen = (screens as ScreenIndex)[lesson.id]?.[index];
            const time = video?.chapters[index + 1];
            const tutorial = lesson.id === '12';
            return (
              <li key={index} id={`step-${index + 1}`}>
                <div className="academy-step-heading">
                  <a className="academy-number" href={`#step-${index + 1}`} aria-label={step.title}>
                    {String(index + 1).padStart(2, '0')}
                  </a>
                  <h3>{step.title}</h3>
                  {time !== undefined ? <Chapter time={time} locale={locale} title={step.title} /> : null}
                </div>
                <p><Commands>{step.body}</Commands></p>
                {step.choices ? <dl className="academy-decisions">{step.choices.map(([name, text]) => (
                  <div key={name}><dt lang="en">{name}</dt><dd>{text}</dd></div>
                ))}</dl> : null}
                {step.sample ? <blockquote>
                  <div className="academy-example-heading">
                    <strong>{ui.sample}</strong><CopyPrompt target={'sample-' + index} locale={locale} message={message} />
                  </div>
                  <span id={'sample-' + index}>{step.sample}</span>
                </blockquote> : null}
                {step.more ? <p>{tutorial ? <Commands>{step.more}</Commands> : step.more}</p> : null}
                {lesson.id === '48' && index === 1 ? <ShotPlanner locale={locale} /> : null}
                {study && study.step === index + 1 ? <div className="academy-framing" data-portrait={study.portrait || undefined}>
                  {study.assets.map(({ src, label, alt }) => (
                    <a key={src} href={src} target="_blank" rel="noopener noreferrer">
                      <Image unoptimized src={src} alt={alt} width={study.portrait ? 300 : 480} height={study.portrait ? 534 : 270} />
                      <span>{label}<ArrowUpRight size={14} aria-hidden /></span>
                    </a>
                  ))}
                </div> : null}
                {tutorial && index === 2 ? <Framing locale={locale} /> : null}
                {screen ? <Screenshot id={lesson.id} step={index + 1} title={step.title} screen={screen} locale={locale} /> : null}
              </li>
            );
          })}
        </ol>
      </section>
      <section className="academy-example" id={lesson.exchange ? undefined : 'example'}>
        {!lesson.exchange && <>
        <References id={lesson.id} locale={locale} />
        <div className="academy-example-heading">
          <h2>{message ? copy.message : prompt ? (['01', '05', '06', '10', '11', '12', '13', '15', '16', '17'].includes(lesson.id) ? ui.original : copy.prompt) : copy.example}</h2>
          {prompt ? <CopyPrompt locale={locale} message={message} /> : null}
        </div>
        <p id="academy-prompt" lang={lesson.exampleLanguage} data-prompt={prompt}>{lesson.example}</p>
        </>}
        <div className="academy-note" id="check">
          <Info size={19} aria-hidden />
          <div><h3>{copy.caution}</h3><p>{lesson.caution}</p></div>
        </div>
      </section>
    </div>
  );
}
