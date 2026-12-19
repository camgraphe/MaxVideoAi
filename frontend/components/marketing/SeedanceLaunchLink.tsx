import { ArrowUpRight } from 'lucide-react';
import { getRuntimeModelById, isRuntimeModelPublicCurrent } from '@/config/model-runtime';
import type { AppLocale } from '@/i18n/locales';
import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import styles from './seedance-launch-link.module.css';

const copy = {
  en: {
    badge: 'New', home: 'Direct up to 30 seconds of multi-shot video with one prompt.',
    compare: 'Compare the six workflows, reference inputs and prices.',
    films: 'See examples and prompts', guide: 'Explore Seedance 2.6',
  },
  fr: {
    badge: 'Nouveau', home: 'Un seul prompt pour diriger plusieurs plans en 30 secondes maximum.',
    compare: 'Découvrez les six modes, les références acceptées et les prix.',
    films: 'Voir les vidéos et les prompts', guide: 'Découvrir Seedance 2.6',
  },
  es: {
    badge: 'Nuevo', home: 'Dirige varios planos en un video de hasta 30 segundos con un solo prompt.',
    compare: 'Consulta los seis modos, las referencias admitidas y los precios.',
    films: 'Ver videos y prompts', guide: 'Explorar Seedance 2.6',
  },
};

export function SeedanceLaunchLink({ locale, placement }: { locale: AppLocale; placement: 'home' | 'compare' }) {
  const release = getRuntimeModelById('seedance-2-6');
  if (!release || !isRuntimeModelPublicCurrent(release) || !release.publication.app.published ||
      release.publication.app.launchBadge !== 'new') return null;
  const t = copy[locale];
  return (
    <a className={styles.release} data-engine-launch={placement}
      href={localizeMarketingHref('/models/' + release.slug, locale)}
      data-analytics-event="model_card_click" data-analytics-cta-location={placement + '_model_launch'}
      data-analytics-cta-name={release.slug} data-analytics-target-family="models">
      <span className={styles.name}><small>{t.badge}</small>Seedance 2.6</span>
      <span className={styles.intro}>{t[placement]}</span>
      <span className={styles.action}>{placement === 'home' ? t.films : t.guide}<ArrowUpRight size={16} aria-hidden /></span>
    </a>
  );
}
