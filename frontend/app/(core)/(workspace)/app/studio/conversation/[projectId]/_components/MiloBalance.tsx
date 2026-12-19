import { miloPackPrice } from '@/components/milo/milo-credit-format';
import { MILO_LAUNCH_BONUS, STUDIO_SOL_MONTHLY_CREDITS } from '@/lib/studio/assistance-contract';
import type {ReactNode} from 'react';
import {ChevronDown, Wallet} from 'lucide-react';
import type {AppLocale} from '@/i18n/locales';
import type {StudioAssistanceStatus, StudioCreditBalance, StudioCreditQuantity} from '@/lib/studio/assistance-contract';
import styles from './studio-assistance-credits.module.css';

type Props = {
  locale: AppLocale;
  credits: StudioCreditBalance;
  paid: boolean;
  simulated: boolean;
  launch: StudioAssistanceStatus['launch'];
  controls?: ReactNode;
};

// Display the two server balances independently. Reserved and paused funds are
// not spendable, and a launch grant must never be promised at the next renewal.
export function MiloBalance({locale,credits,paid,simulated,launch,controls}:Props) {
  const t=(en:string,fr:string,es:string)=>locale==='fr'?fr:locale==='es'?es:en;
  const formatter=new Intl.NumberFormat(locale);
  const number=(n:number)=>formatter.format(n);
  const {included,purchased}=credits;
  // A granted lot stays in the account until the end of its UTC month,
  // even when new grants have stopped. Never add anything to the balance here.
  const includesLaunch = included.total === STUDIO_SOL_MONTHLY_CREDITS + MILO_LAUNCH_BONUS;
  const unit=t('credits','crédits','créditos');
  const reserved=(n:number)=>n>0?<span className={styles.held}>{number(n)} {t('reserved','réservés','reservados')}</span>:null;
  const renewal=new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(included.renewsAt));
  function gauge(lot:StudioCreditQuantity, label:string, accessible:string, note:ReactNode, paused=false) {
    return <div className={styles.gauge} data-paused={paused||undefined}>
      <div>
        <span>{label}</span>
        <span><strong>{number(lot.remaining)}</strong> / {number(lot.total)} {unit}</span>
      </div>
      <progress aria-label={accessible} max={lot.total||1} value={lot.remaining}
        aria-valuetext={number(lot.remaining)+' / '+number(lot.total)+' '+unit}/>
      <small>{note} {reserved(lot.reserved)}</small>
    </div>;
  }
  return <section className={styles.usage} data-balance="">
    <div className={styles.usageTitle}>
      <h3><Wallet size={16} aria-hidden="true"/>{t('Your Milo credits','Vos crédits Milo','Tus créditos Milo')}</h3>
      <span>{simulated?t('Simulation','Simulation','Simulación'):t('Standard & Max','Standard et Max','Standard y Max')}</span>
    </div>
    {gauge(included,t('Included this month','Inclus ce mois-ci','Incluidos este mes'),
      t('Monthly included Milo credits remaining','Crédits Milo inclus restants','Créditos Milo incluidos disponibles'),
      <>
        {includesLaunch && <span className={styles.allowanceParts} data-included-breakdown="">
          <span>{number(STUDIO_SOL_MONTHLY_CREDITS)} {t('monthly','par mois','al mes')}</span>
          <span>+ {number(MILO_LAUNCH_BONUS)} {t('launch bonus','offerts au lancement','extra de lanzamiento')}</span>
        </span>}
        <span>{t('Used first · resets ','Utilisés en premier · remise à zéro le ','Se usan primero · reinicio el ')}<time dateTime={included.renewsAt}>{renewal} UTC</time></span>
      </>)}
    {launch?.giftAvailable&&!included.remaining&&<p role="status">{t('Launch credits available','Crédits de lancement disponibles','Créditos de lanzamiento disponibles')}</p>}
    {!!included.priorReserved&&<p className={styles.held} role="status">{number(included.priorReserved)} {t(
      'credits from earlier months remain reserved. They are separate from this month’s grant.',
      'crédits des mois précédents restent réservés, en dehors du solde de ce mois-ci.',
      'créditos de meses anteriores siguen reservados, aparte del saldo de este mes.')}</p>}
    {purchased.total>0&&gauge(purchased,t('Purchased balance','Crédits achetés','Créditos comprados'),
      t('Purchased Milo credits remaining','Crédits Milo achetés restants','Créditos Milo comprados disponibles'),
      <span>{paid?t('Enabled after included credits','Actifs après les crédits inclus','Activos tras los incluidos'):t('Paused','En pause','En pausa')}
        {' · '}{number(purchased.total-purchased.remaining-purchased.reserved)} {t('used','utilisés','usados')}</span>,!paid)}
    {controls}
    {purchased.packs.length>0&&<details className={styles.lots}>
      <summary>{t('Purchased packs','Packs achetés','Packs comprados')} · {purchased.packs.length}<ChevronDown size={14} aria-hidden="true"/></summary>
      <ol>{purchased.packs.map((item,index)=><li key={item.id}>
        <div><span>Pack {index+1} · {miloPackPrice(locale, item.amountCents)}</span><span>{number(item.remaining)} / {number(item.total)}</span></div>
        <progress max={item.total||1} value={item.remaining} aria-label={t('Milo pack ','Pack Milo ','Pack Milo ')+(index+1)+t(' credits remaining',' · crédits restants',' · créditos disponibles')}/>
        {reserved(item.reserved)}
      </li>)}</ol>
      <p>{t('Included credits first, then packs in purchase order.','Les crédits inclus d’abord, puis les packs par ordre d’achat.','Primero los incluidos y luego los packs por orden de compra.')}</p>
    </details>}
  </section>;
}
