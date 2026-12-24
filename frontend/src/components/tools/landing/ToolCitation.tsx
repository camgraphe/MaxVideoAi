import React from 'react';
import type { AppLocale } from '@/i18n/locales';
import { localizedToolPath } from '../../../../i18n/tool-pathnames';
import { serializeJsonLd } from '@/lib/seo/jsonld';
import { publicPageDate } from '@/lib/seo/public-dates';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';
import type { DecisionId } from './tool-decisions';
import { ToolAnswerLink } from './ToolAnswerLink.client';

const copy = {
  en: { updated: 'Updated', label: 'Copy link', copied: 'Link copied', manual: 'Link to this answer' },
  fr: { updated: 'Mis à jour le', label: 'Copier le lien', copied: 'Lien copié', manual: 'Lien vers cette réponse' },
  es: { updated: 'Actualizado el', label: 'Copiar enlace', copied: 'Enlace copiado', manual: 'Enlace a esta respuesta' },
};

export function ToolCitation({ locale, id, fragment, linkOnly = false }: {
  locale: AppLocale;
  id: DecisionId | 'storyboard' | 'recast' | 'video-background-changer';
  fragment: string;
  /** Subsequent answers share the page's original update and WebPage schema. */
  linkOnly?: boolean;
}) {
  const path = '/tools/' + id;
  const day = linkOnly ? null : publicPageDate(path, locale);
  const canonical = CANONICAL_PRODUCTION_ORIGIN + (localizedToolPath(locale, path) ?? path);
  const { updated, ...strings } = copy[locale];
  const date = day && new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : locale, {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  }).format(new Date(day + 'T00:00:00Z'));
  return <div className="tool-citation">
    {day && <>
      <span data-page-update>{updated} <time dateTime={day}>{date}</time></span>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        url: canonical,
        inLanguage: locale,
        dateModified: day,
      }) }} />
    </>}
    <ToolAnswerLink key={canonical + fragment} {...strings} href={'#' + fragment} url={canonical + '#' + fragment}/>
  </div>;
}
