import { ArrowUpRight } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { ComparisonReferences } from '../_lib/compare-references';

export function CompareReferences({ locale, references }: { locale: AppLocale; references: ComparisonReferences }) {
  const copy = {
    en: { title: 'Sources for these specifications', profile: 'MaxVideoAI settings', docs: 'Documentation' },
    fr: { title: 'Sources des caractéristiques', profile: 'Réglages MaxVideoAI', docs: 'Documentation' },
    es: { title: 'Fuentes de las especificaciones', profile: 'Ajustes de MaxVideoAI', docs: 'Documentación' },
  }[locale];
  return <aside id="sources" className="compare-references" aria-label={copy.title}>
    <h3>{copy.title}</h3>
    {references.map(({ name, profile, documentation }) => <div key={profile}>
      <a href={profile} aria-label={`${name} · ${copy.profile}`}>{name}<ArrowUpRight size={14} aria-hidden /></a>
      {documentation && <a href={documentation} aria-label={`${name} · ${copy.docs} · ${new URL(documentation).hostname}`}
        target="_blank" rel="noopener noreferrer">{new URL(documentation).hostname.replace(/^www\./, '')}<ArrowUpRight size={14} aria-hidden /></a>}
    </div>)}
  </aside>;
}
