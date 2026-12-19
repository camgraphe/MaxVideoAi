import NextLink from 'next/link';
import { ideaCopy, type IdeaLocale } from '@/lib/studio/conversation-ideas';
import { ArrowRight } from 'lucide-react';
import { STUDIO_SOL_CREDITS_PER_DOLLAR, STUDIO_SOL_MONTHLY_CREDITS, STUDIO_SOL_PACK_CENTS } from '@/lib/studio/assistance-contract';
import styles from './studio-director.module.css';

export function StudioCreditPacks({ entryHref, locale }: { entryHref: string; locale: IdeaLocale }) {
  const t = ideaCopy(locale);
  const format = new Intl.NumberFormat(t('en-US','fr-FR','es-ES'));
  const monthly = format.format(STUDIO_SOL_MONTHLY_CREDITS);
  return <aside className={styles.creditBand} aria-label={t('Milo credits and prices','Crédits et tarifs de Milo','Créditos y precios de Milo')}>
    <div>
      <h3>{monthly} {t('Milo credits included each month','crédits Milo inclus chaque mois','créditos de Milo incluidos al mes')}</h3>
      <p>{t('Standard and Max share these credits for assistance only. Media generation is billed separately. No automatic refills.',
        'Standard et Max partagent ces crédits d’assistance. La génération de médias est facturée à part. Aucune recharge automatique.',
        'Standard y Max comparten estos créditos de asistencia. La generación se cobra aparte. Sin recargas automáticas.')}</p>
    </div>
    <ul aria-label={t('Optional Milo credit packs','Recharges de crédits Milo','Paquetes opcionales de créditos de Milo')}>
      {STUDIO_SOL_PACK_CENTS.map(cents => <li key={cents}>
        <strong>{locale === 'fr' ? `${cents/100} $` : `$${cents/100}`}</strong>
        <span>{format.format(cents * STUDIO_SOL_CREDITS_PER_DOLLAR / 100)} {t('credits','crédits','créditos')}</span>
      </li>)}
    </ul>
    <NextLink className={styles.topUp} prefetch={false} href={`${entryHref}&panel=credits`}
      data-analytics-event="cta_click" data-analytics-cta-name="studio_credit_packs"
      data-analytics-cta-location="studio_modes" data-analytics-target-family="studio">
      {t('Add Milo credits','Recharger mes crédits Milo','Recargar créditos de Milo')} <ArrowRight size={16} aria-hidden/>
    </NextLink>
  </aside>;
}
