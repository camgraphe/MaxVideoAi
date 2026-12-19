import { ChevronDown, Link2 } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { type academyQuestions, questionHeadings } from '@/lib/academy/questions';

const permalink = { en: 'Link to this answer', fr: 'Lien vers cette réponse', es: 'Enlace a esta respuesta' };

type Props = { locale: AppLocale; questions: ReturnType<typeof academyQuestions> };

export function CommonQuestions({ locale, questions: available }: Props) {
  if (!available.length) return null;
  return (
    <section id="questions" aria-labelledby="questions-title" className="academy-questions">
      <h2 id="questions-title">{questionHeadings[locale]}</h2>
      <div>
        {available.map(item => (
          <details key={item.anchor} id={item.anchor}>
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
            <a className="academy-permalink" href={'#' + item.anchor}>
              <Link2 size={16} aria-hidden />{permalink[locale]}
            </a>
          </details>
        ))}
      </div>
    </section>
  );
}
