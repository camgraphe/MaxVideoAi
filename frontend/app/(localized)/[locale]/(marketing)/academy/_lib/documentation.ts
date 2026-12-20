import type { AppLocale } from '@/i18n/locales';
import { normalizeSearch } from './search';

// The reference links point at the original documentation. Keep the existing fragments:
// they are also used by the product, the portable guides and incoming support links.
export const documentation = {
  en: {
    start: 'Getting started', safety: 'Content policy', reference: 'Account and policies', search: 'Search documentation',
    sections: ['Individual account', 'Pricing and payments', 'Refunds', 'Content checks', 'Product access', 'Media library'],
  },
  fr: {
    start: 'Bien démarrer', safety: 'Règles de contenu', reference: 'Compte et règles', search: 'Rechercher dans la documentation',
    sections: ['Compte individuel', 'Tarifs et paiements', 'Remboursements', 'Contrôle des contenus', 'Accès au produit', 'Bibliothèque de médias'],
  },
  es: {
    start: 'Primeros pasos', safety: 'Normas de contenido', reference: 'Cuenta y políticas', search: 'Buscar en la documentación',
    sections: ['Cuenta individual', 'Precios y pagos', 'Reembolsos', 'Control de contenido', 'Acceso al producto', 'Biblioteca de medios'],
  },
};

const fragments = ['onboarding', 'pricing', 'refunds', 'safety', 'api', 'library'] as const;

export function docsResults(locale: AppLocale, query: string) {
  const ui = documentation[locale];
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  return [
    { href: '/docs/get-started', label: ui.start },
    ...fragments.map((id, i) => ({ href: '/docs#' + id, label: ui.sections[i] })),
    { href: '/docs/brand-safety', label: ui.safety },
  ].filter(({ label }) => terms.every(word => normalizeSearch(label).includes(word)));
}
