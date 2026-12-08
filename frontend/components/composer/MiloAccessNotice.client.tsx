'use client';
import { useId, type MouseEvent } from 'react';
import { CircleAlert, LoaderCircle, Send } from 'lucide-react';
import {MILO_LEVELS,miloLevelForModel,type StudioAssistanceStatus} from '@/lib/studio/assistance-contract';
import { availableMiloCredits } from '@/lib/studio/milo-funding';
import styles from './prompt-assistance.module.css';

/** Application feedback: never represented as an assistant reply or a purchase. */
export function MiloAccessNotice({authRequired=false,canUseLite=true,busy=false,onLite,onCredits,liteLabel='Send with Lite',placement='feedback',status,locale='en'}:{authRequired?:boolean;canUseLite?:boolean;busy?:boolean;onLite:()=>void;onCredits:()=>void;liteLabel?:string;placement?:'feedback'|'input';status?:StudioAssistanceStatus|null;locale?:string}) {
  if(authRequired) {
    const signIn = <a href={`/login?next=${encodeURIComponent(typeof window==='undefined'?'/app':window.location.pathname+window.location.search)}`}>Sign in to chat</a>;
    return placement === 'input'
      ? <div className={styles.inputNotice} role="status">{signIn} with Milo. Lite is free.</div>
      : <div className={styles.liveFeedback} role="status"><span>Sign in to chat with Milo. Lite is free.</span>{signIn}</div>;
  }
  const available=availableMiloCredits(status ?? null);
  const level=status?MILO_LEVELS[miloLevelForModel(status.selectedModel)].label:null;
  const t=(en:string,fr:string,es:string)=>locale.startsWith('fr')?fr:locale.startsWith('es')?es:en;
  const quantity=available===null?null:new Intl.NumberFormat(locale).format(available);
  return <div className={styles.liveFeedback} role="status">
    <span>{available===null
      ? t('Not enough credits for this message’s credit reservation. Some credits may remain.','Les crédits ne suffisent pas à réserver ce message. Il peut rester des crédits.','No hay suficientes créditos para la reserva de este mensaje. Puede que queden créditos.')
      : t(`${quantity} Milo credits available. This message needs a larger credit reservation${level?` at ${level}`:''}.`,`${quantity} crédits Milo disponibles. Ce message nécessite une réserve de crédits plus importante${level?` avec ${level}`:''}.`,`${quantity} créditos Milo disponibles. Este mensaje necesita una reserva de créditos mayor${level?` con ${level}`:''}.`)}{' '}
      {canUseLite?t('You can choose Milo Lite to send for free.','Vous pouvez choisir Milo Lite pour envoyer gratuitement.','Puedes elegir Milo Lite para enviar gratis.'):t('Free Lite is unavailable right now.','Lite gratuit est indisponible actuellement.','Lite gratis no está disponible ahora.')} {' '}
      {t('Open Milo to review credits and levels.','Ouvrez Milo pour consulter les crédits et les niveaux.','Abre Milo para revisar los créditos y niveles.')}
    </span>
    {canUseLite&&<button type="button" disabled={busy} onClick={onLite}>{liteLabel}</button>}
    <button type="button" disabled={busy} onClick={onCredits}>Add credits</button>
  </div>;
}

type MiloFundingNoticeProps = {
  status: StudioAssistanceStatus | null;
  locale: string;
  rejected: boolean;
  hasDraft: boolean;
  canUseLite: boolean;
  canSendWithLite: boolean;
  switching: boolean;
  busy: boolean;
  onLite: () => void;
  onCredits: (event: MouseEvent<HTMLButtonElement>) => void;
};

export function MiloFundingNotice({ status, locale, rejected, hasDraft, canUseLite, canSendWithLite, switching, busy, onLite, onCredits }: MiloFundingNoticeProps) {
  const noteId = useId();
  const available = availableMiloCredits(status);
  const quantity = available === null ? null : new Intl.NumberFormat(locale).format(available);
  const level = status ? MILO_LEVELS[miloLevelForModel(status.selectedModel)].label : null;
  const t = <T,>(en: T, fr: T, es: T) => locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
  const title = rejected
    ? t('Message not sent', 'Message non envoyé', 'Mensaje no enviado')
    : t('Not enough Milo credits', 'Crédits Milo insuffisants', 'Créditos Milo insuficientes');
  const balance = quantity === null ? null : t(
    <>You have <strong>{quantity} Milo {available === 1 ? 'credit' : 'credits'}</strong>.</>,
    <>Il te reste <strong>{quantity} {available === 1 ? 'crédit Milo' : 'crédits Milo'}</strong>.</>,
    <>Te {available === 1 ? 'queda' : 'quedan'} <strong>{quantity} {available === 1 ? 'crédito Milo' : 'créditos Milo'}</strong>.</>,
  );
  const reason = level ? t(
    <>That’s not enough to send with <strong>{level}</strong>.</>,
    <>Ce n’est pas assez pour envoyer avec <strong>{level}</strong>.</>,
    <>No alcanza para enviar con <strong>{level}</strong>.</>,
  ) : t('Your current Milo level needs more credits to send.', 'Ton niveau Milo actuel nécessite plus de crédits pour envoyer.', 'Tu nivel actual de Milo necesita más créditos para enviar.');
  const draftKept = t('Your draft is still here.', 'Ton brouillon est toujours là.', 'Tu borrador sigue aquí.');
  const liteUnavailable = t('Milo Lite is currently unavailable.', 'Milo Lite est indisponible pour le moment.', 'Milo Lite no está disponible en este momento.');
  const sendLabel = switching
    ? t('Switching to Milo Lite…', 'Passage à Milo Lite…', 'Cambiando a Milo Lite…')
    : t('Send for free with Milo Lite', 'Envoyer gratuitement avec Milo Lite', 'Enviar gratis con Milo Lite');

  return (
    <div className={styles.miloFundingNotice}>
      <div className={styles.miloFundingStatus} role="status" aria-atomic="true">
        <span className={styles.miloFundingIcon}><CircleAlert size={18} aria-hidden /></span>
        <h3>{title}</h3>
        <p>{balance}{balance && ' '}{reason}{hasDraft && <> {draftKept}</>}{!canUseLite && <> {liteUnavailable}</>}</p>
        {switching && <span className="sr-only">{sendLabel}</span>}
      </div>
      <div className={styles.miloFundingActions}>
        {canUseLite && <button type="button" className={styles.miloFundingPrimary} disabled={!canSendWithLite} onClick={onLite} aria-describedby={noteId}>
          {switching ? <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden /> : <Send size={16} aria-hidden />}
          {sendLabel}
        </button>}
        <button type="button" className={styles.miloFundingSecondary} disabled={busy} onClick={onCredits} aria-haspopup="dialog">
          {t('View my credits', 'Voir mes crédits', 'Ver mis créditos')}
        </button>
      </div>
      {canUseLite && <p id={noteId} className={styles.miloFundingNote}>
        {t('Lite stays selected for your next messages.', 'Si tu choisis Lite, il restera sélectionné pour les prochains messages.', 'Si eliges Lite, seguirá seleccionado para los próximos mensajes.')}
      </p>}
    </div>
  );
}
