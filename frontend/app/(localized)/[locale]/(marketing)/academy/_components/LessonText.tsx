import type { ReactNode } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { AcademyLesson } from '@/lib/academy/catalog';
import { detailUrl, stepVisuals } from '@/lib/academy/visuals';
import { academyCopy } from '@/lib/academy/copy';
import type { LessonVideo } from '../_lib/media';
import { assistantTime, stepTimes } from '../_lib/chapters';
import { Chapter } from './LessonActions.client';
import { ShotPlanner } from './ShotPlanner.client';
import { LessonVisuals } from './LessonVisuals';

type Props = { locale: AppLocale; lesson: AcademyLesson; video: LessonVideo | null; action: ReactNode };

// The only markup in the reviewed copy is emphasis and localized links.
// Let React escape both the surrounding text and the link labels.
export function Inline({ children }: { children: string }) {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of children.matchAll(/\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/g)) {
    const [token, bold, label, href] = match;
    parts.push(children.slice(start, match.index));
    if (bold) parts.push(<strong key={match.index}>{bold}</strong>);
    else if (/^\/(?!\/)|^https:\/\//.test(href)) {
      parts.push(<a key={match.index} href={href}>{label}</a>);
    } else parts.push(label);
    start = match.index + token.length;
  }
  return <>{parts}{children.slice(start)}</>;
}

// Old examples now live in the steps. Keep external bookmarks on the relevant gesture.
const promptSteps: Record<string, number> = {
  '01': 2, '02': 3, '05': 3, '06': 2, '08': 1, '10': 3, '11': 3, '12': 3,
  '13': 3, '14': 2, '15': 3, '16': 3, '17': 3, '18': 3, '24': 3, '33': 1,
  '35': 3, '36': 3, '38': 4,
};
const sampleIds: Record<string, number> = {
  '01': 1, '05': 1, '06': 2, '08': 0, '10': 2, '11': 2, '12': 3, '13': 2,
  '14': 1, '15': 2, '16': 2, '17': 2, '18': 2, '23': 1, '28': 1, '29': 1, '30': 1, '36': 2, '37': 1,
  '38': 2, '39': 2, '40': 2,
};

function Bookmarks({ lesson, step }: { lesson: AcademyLesson; step: number }) {
  const { id } = lesson;
  const last = step === lesson.steps.length;
  const aliases = [];
  if (step === (promptSteps[id] ?? 2)) {
    aliases.push('academy-prompt');
    if (sampleIds[id] !== undefined) aliases.push('sample-' + sampleIds[id]);
  }
  if (last) {
    aliases.push('example');
    if (id === '12') aliases.push('step-5', 'step-6');
    if (['31', '32', '33', '34', '35', '46', '47', '48'].includes(id)) aliases.push('academy-followup');
  }
  return aliases.map(anchor => <span key={anchor} id={anchor} className="academy-bookmark" aria-hidden />);
}

export function LessonText({ lesson, locale, video, action }: Props) {
  const times = stepTimes(locale, lesson, video);
  const showCredits = lesson.id === '43';
  // Only the three-column layout places the first written steps beside the player.
  const capture = (step: number) => stepVisuals(lesson.id, step, locale)
    .find(visual => visual.type === 'capture')?.items[0];
  const first = capture(1);
  const openingCapture = first ?? capture(2);
  // Large zoom sources can delay the player's poster. Leave them lazy, as on short screens.
  const desktop = `(min-width: 1041px) and (min-height: ${first ? 900 : 1100}px)`;
  return (
    <div className="academy-document">
      {openingCapture && openingCapture.w <= 1920 && (
        <link rel="preload" as="image" media={desktop} fetchPriority="high"
          href={detailUrl(openingCapture.file)} />
      )}
      <section>
        <h2 className="sr-only">{academyCopy[locale].steps}</h2>
        <ol className="academy-steps" role="list">
          {lesson.steps.map((step, index) => {
            const position = index + 1;
            const time = times?.[position];
            const milo = times ? assistantTime(lesson, position, video) : undefined;
            return (
              <li key={position} id={'step-' + position}>
                <Bookmarks lesson={lesson} step={position} />
                <div className="academy-step-heading">
                  <a className="academy-number" href={'#step-' + position} aria-label={step.title}>
                    {String(position).padStart(2, '0')}
                  </a>
                  <h3>{step.title}</h3>
                  {time !== undefined && !step.choices && <Chapter time={time} locale={locale} title={step.title} />}
                </div>
                {step.body && <p><Inline>{step.body}</Inline></p>}
                {showCredits && position === 1 && action}
                {step.choices && <dl className="academy-decisions">{step.choices.map(([name, text], option) => {
                  const jump = option === 0 ? time : milo;
                  return (
                    <div key={name}>
                      <dt>{name}{jump !== undefined && <Chapter time={jump} locale={locale} title={name} />}</dt>
                      <dd><Inline>{text}</Inline></dd>
                    </div>
                  );
                })}</dl>}
                {step.more && <p><Inline>{step.more}</Inline></p>}
                {step.link && <a className="academy-step-link" href={step.link[0]}>
                  {step.link[1]}<ArrowRight size={15} aria-hidden />
                </a>}
                <LessonVisuals id={lesson.id} locale={locale} step={position} />
                {lesson.id === '48' && position === 2 && <ShotPlanner locale={locale} />}
              </li>
            );
          })}
        </ol>
        {!showCredits && action}
      </section>
      <section className="academy-help" id="check" aria-labelledby="troubleshooting">
        <h2 id="troubleshooting">{lesson.helpTitle}</h2>
        {lesson.help.map(([key, title, answer]) => (
          <details key={key} id={'help-' + key}>
            <summary><span><Inline>{title}</Inline></span><Plus size={18} aria-hidden /></summary>
            <p><Inline>{answer}</Inline></p>
          </details>
        ))}
      </section>
    </div>
  );
}
