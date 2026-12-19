import type { RefObject } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Plus } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { miloPackPrice, miloWalletTopUpHint } from '@/components/milo/milo-credit-format';
import { STUDIO_SOL_PACK_CENTS } from '@/lib/studio/assistance-contract';
import styles from './studio-assistance-credits.module.css';

export type Pack = typeof STUDIO_SOL_PACK_CENTS[number];
export type PackReview = {
  amountCents: Pack;
  expectedRevision: number;
  tariffVersion: string;
  purchaseKey: string;
  remaining: number;
  rate: number;
};
type CommonProps = { locale: AppLocale; disabled: boolean };

type OptionsProps = CommonProps & {
  pack: Pack;
  rate: number;
  opener: RefObject<HTMLButtonElement>;
  restore: boolean;
  collapsed: boolean;
  onPick: (pack:Pack) => void;
  onReview: () => void;
};

export function MiloCreditPacks({locale, disabled, pack, rate, collapsed, onPick, onReview, opener, restore}: OptionsProps) {
  const t = (en:string,fr:string,es:string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const number = new Intl.NumberFormat(locale);
  const price = (amount: Pack) => miloPackPrice(locale, amount);
  const title = t('Add credits','Ajouter des crédits','Añadir créditos');
  const options = <section className={styles.packs}>
    {!collapsed && <h3>{title}</h3>}
    <div className={styles.packOptions} role="group" aria-label={t('Milo pack price','Prix du pack Milo','Precio del pack de Milo')}>
      {STUDIO_SOL_PACK_CENTS.map(amount => <button key={amount} type="button" disabled={disabled}
        aria-pressed={pack === amount} onClick={() => onPick(amount)}>
        <strong>{price(amount)}</strong>{' '}<small>{number.format(amount * rate / 100)} {t('credits','crédits','créditos')}</small>
      </button>)}
    </div>
    <button type="button" ref={opener} className={styles.primary} disabled={disabled} onClick={onReview}>
      {t('Review '+price(pack)+' Milo pack','Vérifier le pack Milo à '+price(pack),'Revisar el pack de Milo de '+price(pack))}
      <ArrowRight size={16} aria-hidden/>
    </button>
    <small>
      {number.format(rate)} {t('Milo credits = $1 · One-time purchase','crédits Milo = 1 $ · Achat ponctuel','créditos de Milo = $1 · Compra única')}
      <br />{miloWalletTopUpHint(locale)}
    </small>
  </section>;
  return collapsed ? <details className={styles.addCredits} open={restore || undefined}>
    <summary><span><Plus size={16} aria-hidden/>{title}</span><ChevronDown size={16} aria-hidden/></summary>
    {options}
  </details> : options;
}

type ReviewProps = CommonProps & {
  mode: string;
  review: PackReview;
  back: RefObject<HTMLButtonElement>;
  busy: boolean;
  stale: boolean;
  onBack: () => void;
  onConfirm: () => void;
};

export function MiloPackConfirmation({locale, disabled, mode, review, back, busy, stale, onBack, onConfirm}:ReviewProps) {
  const t = (en:string,fr:string,es:string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const number = new Intl.NumberFormat(locale);
  const {amountCents, remaining, rate} = review;
  const added = amountCents * rate / 100;
  const amount = miloPackPrice(locale, amountCents);
  return <section className={styles.purchase}>
    <button type="button" ref={back} className={styles.link} disabled={busy} onClick={onBack}>
      <ArrowLeft size={14} aria-hidden/> {t('Back to assistance','Retour à l’assistance','Volver al asistente')}
    </button>
    {stale ? <p role="alert" className={styles.notice}>{t(
      'Your balance or rate changed. Go back and review the pack again.',
      'Votre solde ou le tarif a changé. Revenez en arrière pour vérifier le pack.',
      'Tu saldo o la tarifa han cambiado. Vuelve atrás para revisar el pack.'
    )}</p> : <>
      <div className={styles.purchaseSummary}>
        <h3>{number.format(added)} {t('Milo credits','crédits Milo','créditos de Milo')}</h3>
        <strong>{amount}</strong>
      </div>
      <dl>
        <div><dt>{t('Purchased credits left','Crédits achetés restants','Créditos comprados disponibles')}</dt><dd>{number.format(remaining)}</dd></div>
        <div><dt>{t('This pack adds','Crédits du pack','Créditos del pack')}</dt><dd>+{number.format(added)}</dd></div>
        <div><dt>{t('New purchased balance','Nouveau solde acheté','Nuevo saldo comprado')}</dt><dd>{number.format(remaining + added)}</dd></div>
      </dl>
      <p>{t(
        'This one-time purchase deducts '+amount+' from your MaxVideoAI balance. No automatic refills.',
        'Cet achat unique prélève '+amount+' sur votre solde MaxVideoAI. Aucune recharge automatique.',
        'Esta compra única descuenta '+amount+' de tu saldo MaxVideoAI. Sin recargas automáticas.'
      )}</p>
      <p>{t(
        'Confirming also selects Milo '+mode+' and enables your purchased credits after your included credits run out.',
        'La confirmation sélectionne également Milo '+mode+' et active les crédits achetés une fois les crédits inclus épuisés.',
        'Al confirmar, también seleccionas Milo '+mode+' y activas los créditos comprados cuando se agoten los incluidos.'
      )}</p>
      <button type="button" className={styles.primary} disabled={disabled} onClick={onConfirm}>
        {busy ? t('Purchasing…','Achat en cours…','Procesando…') : t('Confirm purchase · ','Confirmer l’achat · ','Confirmar compra · ')+amount}
        <ArrowRight size={16} aria-hidden/>
      </button>
    </>}
  </section>;
}
