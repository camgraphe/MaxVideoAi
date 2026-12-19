import type { AppLocale } from '@/i18n/locales';
import type { AcademyLesson } from '@/lib/academy/catalog';
import { exchangeLabels } from '@/lib/academy/conversation';
import { CopyPrompt } from './LessonActions.client';

export function LessonConversation({ lesson, locale }: { lesson: AcademyLesson; locale: AppLocale }) {
  if (!lesson.exchange) return null;
  const labels = exchangeLabels[locale];
  const lines = [
    { name: labels.idea, text: lesson.example, id: 'academy-prompt' },
    { name: labels.reply, text: lesson.exchange.reply },
    { name: labels.followup, text: lesson.exchange.followup, id: 'academy-followup' },
  ];
  return (
    <section className="academy-dialogue" id="example">
      <h2>{labels.title}</h2>
      <dl>
        {lines.map(({ name, text, id }) => (
          <div key={id ?? 'reply'} data-answer={!id || undefined}>
            <dt>{name}</dt>
            <dd>
              <p id={id}>{text}</p>
              {id ? <CopyPrompt locale={locale} target={id} message /> : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
