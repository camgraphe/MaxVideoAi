import { ChevronDown } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { type academyQuestions, questionHeadings } from '@/lib/academy/questions';

type Props = { locale: AppLocale; questions: ReturnType<typeof academyQuestions> };

export function CommonQuestions({ locale, questions: available }: Props) {
  if (!available.length) return null;
  return (
    <section id="questions" aria-labelledby="questions-title" className="academy-questions">
      <h2 id="questions-title">{questionHeadings[locale]}</h2>
      <div>
        {available.map(item => (
          <details key={item.question}>
            <summary>
              {locale === 'fr' ? item.question.replace(/ \?$/, '\u202f?') : item.question}
              <ChevronDown size={18} aria-hidden />
            </summary>
            <p>{item.answer}</p>
            <ul>{item.path.map(lesson => (
              <li key={lesson.id}>
                <Link prefetch={false} currentLocale={locale} href={{ pathname: '/academy/[slug]', params: { slug: lesson.slug } }}>
                  {lesson.title}
                </Link>
              </li>
            ))}</ul>
          </details>
        ))}
      </div>
    </section>
  );
}
