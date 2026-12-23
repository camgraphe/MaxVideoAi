import React from 'react';
import { ArrowUpRight, Link2 } from 'lucide-react';
import { localizedToolPath } from '../../../../i18n/tool-pathnames';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import { decisionLanguage, decisionLinks, type DecisionId } from './tool-decisions';
import { decisionsEn } from './tool-decisions.en';
import { decisionsFr } from './tool-decisions.fr';
import { decisionsEs } from './tool-decisions.es';

/** Visible in the first HTML response, including the examples and link to a complementary tool. */
export function ToolDecision({ locale, id }: { locale: string; id: DecisionId }) {
  const language = decisionLanguage(locale);
  const c = { en: decisionsEn, fr: decisionsFr, es: decisionsEs }[language][id];
  const { fragment, englishPath, translatedPath } = decisionLinks[id];
  const [path, anchor] = (language === 'en' ? englishPath : translatedPath ?? englishPath).split('#');
  const label = { en: 'Link to this answer', fr: 'Lien vers cette réponse', es: 'Enlace a esta respuesta' }[language];
  return <section className="tool-decision" id={fragment} aria-labelledby={fragment + '-heading'}>
    <div>
      <h2 id={fragment + '-heading'}>{c.question}</h2>
      <p>{c.answer}</p>
      <div className="tool-decision-links">
        {isCreatorPublicPathAvailable(path) &&
          <a href={(localizedToolPath(language, path) ?? path) + (anchor ? '#' + anchor : '')}>
            {c.related} <ArrowUpRight size={17} aria-hidden />
          </a>}
        <a href={'#' + fragment} aria-label={label} title={label}><Link2 size={18} aria-hidden /></a>
      </div>
    </div>
    <dl>{c.cases.map(([title, detail]) =>
      <div key={title}><dt>{title}</dt><dd>{detail}</dd></div>)}
    </dl>
  </section>;
}
