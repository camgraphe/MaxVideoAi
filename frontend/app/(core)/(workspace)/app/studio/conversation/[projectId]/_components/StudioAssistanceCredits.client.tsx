'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { ArrowRight, Check, ChevronDown, Clapperboard, Layers3, WandSparkles, X } from 'lucide-react';
import {
  MILO_LEVELS, miloLevelForModel, studioCreditTariffForModel, STUDIO_SOL_PACK_CENTS,
  type MiloLevel, type StudioAssistanceChoice,
} from '@/lib/studio/assistance-contract';
import { MiloModeComparison } from '@/components/milo/MiloModeComparison';
import { miloModes } from '@/components/milo/milo-mode-copy';
import { MiloBalance } from './MiloBalance';
import { MiloCreditTerms } from './MiloCreditTerms';
import { MiloCreditNotices } from './MiloCreditNotices';
import { MiloCreditPacks, MiloPackConfirmation, type Pack, type PackReview } from './MiloCreditPacks';
import type { StudioAssistanceProps } from './StudioAssistance.client';
import styles from './studio-assistance-credits.module.css';

type Props = StudioAssistanceProps & {
  context?: 'studio' | 'composer';
  initialTopUp?: boolean;
  initialView?: MiloLevel;
  trigger: RefObject<HTMLButtonElement>;
  fallbackTrigger?: RefObject<HTMLButtonElement>;
  onClose: () => void;
};

const levels = Object.keys(MILO_LEVELS) as MiloLevel[];
const icons = { lite: WandSparkles, standard: Clapperboard, max: Layers3 };
const modeActions = { lite: 'select_luna', standard: 'select_terra', max: 'select_sol' } as const;

export function StudioAssistanceCreditsDialog({
  simulated=false, tasksEnabled, initialView, initialTopUp=false, status, busy, error, locale, conversationBusy,
  choose, refresh, onChoice, trigger, fallbackTrigger, onClose, context='studio',
}:Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const active = status && miloLevelForModel(status.selectedModel);
  // A mode button only previews its features. Leave the live selection alone until confirmation.
  const [preview,setPreview] = useState(initialView);
  const view = preview ?? active ?? 'standard';
  const [pack,setPack] = useState<Pack>(STUDIO_SOL_PACK_CENTS[0]);
  const [review,setReview] = useState<PackReview | null>(null);
  const t = (en:string,fr:string,es:string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const copy = miloModes[locale];
  const example = copy[context][levels.indexOf(view)];
  const selected = MILO_LEVELS[view];
  const lite = view === 'lite';
  const tariff = studioCreditTariffForModel(selected.model, !!status?.launch);
  const credits = status?.credits;
  const locked = !status?.enabled || busy || conversationBusy || !!status?.unresolvedCalls || !!error;
  const unavailable = status?.sponsoredAvailable === false && !!(lite || status.launch || credits?.included.remaining);
  const offerCovered = !!(!initialTopUp && status?.launch && credits &&
    (credits.included.remaining >= status.launch.maxMessageCredits || status.launch.giftAvailable));
  const stale = !!review && (review.expectedRevision !== status?.revision || review.tariffVersion !== tariff.version ||
    review.remaining !== credits?.purchased.remaining || review.rate !== credits?.creditsPerDollar);
  const noSpend = locked || unavailable || simulated || lite || !credits;
  // A direct top-up opens the existing wallet, without the introductory
  // mode examples pushing the selected pack off screen on a phone.
  const [topUp,setTopUp] = useState(initialTopUp && !simulated && !lite);
  const selectedMode = useRef<HTMLButtonElement>(null);
  const previousView = useRef(view);
  const reviewOpener = useRef<HTMLButtonElement>(null);
  const [openedReview,setOpenedReview] = useState(false);
  const returning = useRef(false);

  useEffect(() => {
    const element = dialog.current, opener = trigger.current, fallback = fallbackTrigger?.current;
    element?.showModal();
    return () => {
      element?.close();
      (opener?.isConnected ? opener : fallback)?.focus();
    };
  },[trigger,fallbackTrigger]);
  useEffect(() => {
    if (previousView.current !== view || review || error) dialog.current?.scrollTo?.({top:0});
    previousView.current = view;
    if (review) back.current?.focus();
    else if (returning.current) {
      reviewOpener.current?.focus();
      returning.current = false;
    }
  },[view,review,error]);

  async function select(choice:StudioAssistanceChoice) {
    // Pausing spending must stay available even when a previous usage is unresolved.
    const pause = choice.action === 'disable_paid';
    if (pause ? busy || !!error : locked || unavailable) return;
    if (choice.action === 'purchase_pack' && (noSpend || !review || stale)) return;
    if (await choose(choice)) {
      onChoice();
      onClose();
    }
  }
  function startReview() {
    if (noSpend || !status || !credits) return;
    setReview({
      amountCents: pack, expectedRevision: status.revision, tariffVersion: tariff.version,
      purchaseKey: crypto.randomUUID(), remaining: credits.purchased.remaining, rate: credits.creditsPerDollar,
    });
  }

  return <dialog ref={dialog} className={styles.dialog} data-context={context} aria-labelledby={id}
    onCancel={event => {event.preventDefault(); if (!busy) onClose();}}
    onClick={event => {if (event.target === event.currentTarget && !busy) onClose();}}>
    <div className={styles.body}>
      <header className={styles.heading}>
        <h2 id={id}>{review ? t('Review purchase','Vérifier l’achat','Revisar la compra') :
          topUp ? t('Milo credits','Crédits Milo','Créditos de Milo') :
          t('Modes & credits','Modes et crédits','Modos y créditos')}</h2>
        {active && !review && <span className={styles.active}>
          {t('Active','Actif','Activo')} · {MILO_LEVELS[active].label}
        </span>}
        <button type="button" className={styles.close} autoFocus disabled={busy}
          aria-label={t('Close assistance','Fermer l’assistance','Cerrar asistente')} onClick={onClose}>
          <X size={18} aria-hidden/>
        </button>
      </header>
      <MiloCreditNotices {...{status, busy, error, refresh, locale, lite, unavailable}}/>
      {!simulated && <p className={styles.costBoundary} data-milo-billing="">{copy.creditPurpose}</p>}
      {review ? <MiloPackConfirmation locale={locale} mode={selected.label} disabled={noSpend || stale}
        review={review} stale={stale} back={back} busy={busy} onBack={() => { returning.current = true; setOpenedReview(true); setReview(null); }}
        onConfirm={() => void select({
          action:'purchase_pack', amountCents:review.amountCents, expectedRevision:review.expectedRevision,
          tariffVersion:review.tariffVersion, purchaseKey:review.purchaseKey,
        })} /> : <>
        {!topUp && <>
        <div className={styles.models} role="group" aria-label={t('Assistant model','Modèle d’assistance','Modelo del asistente')}>
          {levels.map((level,i) => {
            const Icon = icons[level];
            const label = MILO_LEVELS[level].label;
            return <button type="button" key={level} ref={view === level ? selectedMode : undefined} data-mode={level} aria-label={label} aria-pressed={view === level}
              aria-describedby={id + level} disabled={busy} onClick={() => {setOpenedReview(false); setPreview(level);}}>
              <span><Icon size={16} aria-hidden/>{label}{active === level && <Check size={14} aria-hidden/>}</span>
              <small id={id + level}>{copy.headings[i]}</small>
            </button>;
          })}
        </div>
        <div className={styles.modeInfo} aria-live="polite" aria-atomic="true">
          <div className={styles.modeTitle} data-milo-launch={!lite && status?.launch ? '' : undefined}>
            <strong>Milo {selected.label}</strong>
            <span>{lite ? t('Replies included','Réponses incluses','Respuestas incluidas') :
              status?.launch ? status.launch.maxMessageCredits+t(' credits max per message',' crédits max. par message',' créditos máx. por mensaje') :
              t('Milo credits per request','Crédits Milo par demande','Créditos de Milo por solicitud')}</span>
          </div>
          <p>{example.description}</p>
          <q>{example.request}</q>
        </div>
        {status && credits && active !== view && <button type="button" className={styles.primary}
          disabled={locked || unavailable}
          onClick={() => void select({action:modeActions[view],expectedRevision:status.revision})}>
          {t('Continue with ','Continuer avec ','Continuar con ')+selected.label}<ArrowRight size={16} aria-hidden/>
        </button>}
        </>}
        {status && credits && <>
          <MiloBalance locale={locale} credits={credits} launch={status.launch} paid={status.paid.enabled} simulated={simulated}
            controls={!simulated && (status.paid.enabled ?
              <button type="button" className={styles.link} disabled={busy || !!error}
                onClick={() => void select({action:'disable_paid',expectedRevision:status.revision})}>
                {t('Pause purchased Milo usage','Suspendre les crédits Milo achetés','Pausar el uso de créditos comprados')}
              </button> : !lite && credits.purchased.remaining > 0 && <div>
                {active !== view && <small>{t('Resuming also selects Milo ','La reprise sélectionne aussi Milo ','Reanudar también selecciona Milo ')}{selected.label}.</small>}
                <button type="button" className={styles.link} disabled={noSpend}
                  onClick={() => void select({action:'resume_paid',expectedRevision:status.revision,tariffVersion:tariff.version})}>
                  {t('Resume purchased Milo usage','Réactiver les crédits Milo achetés','Reanudar el uso de créditos comprados')}
                </button>
              </div>)} />
          {lite ? <div className={styles.liteNote}>
            <p>{t(
              'One message at a time. Request size, fair use and availability limits apply.',
              'Un message à la fois, dans les limites de taille, d’usage raisonnable et de disponibilité.',
              'Un mensaje a la vez. Se aplican límites de tamaño, uso razonable y disponibilidad.'
            )}</p>
            <button type="button" className={styles.link} onClick={() => setPreview('max')}>
              {t('Explore Max','Découvrir Max','Ver Max')} <ArrowRight size={14} aria-hidden/>
            </button>
          </div> : !simulated && <>
            {topUp && active !== view && <p className={styles.modeSwitch}>{t(
              'Confirming a pack switches you to Milo ',
              'Confirmer un pack active Milo ',
              'Confirmar un pack activa Milo '
            )}{selected.label}.</p>}
            <MiloCreditPacks locale={locale} pack={pack} rate={credits.creditsPerDollar} collapsed={offerCovered}
              disabled={noSpend} onPick={setPack} onReview={startReview} opener={reviewOpener} restore={openedReview}/>
            {topUp ? <button type="button" className={styles.link} onClick={() => {
              setTopUp(false);
              requestAnimationFrame(() => {dialog.current?.scrollTo?.({top:0}); selectedMode.current?.focus({preventScroll:true});});
            }}>{t('View Milo modes','Voir les modes de Milo','Ver modos de Milo')} <ArrowRight size={14} aria-hidden/></button>
            : !offerCovered && <button type="button" className={styles.link} onClick={() => setPreview('lite')}>
              {t('Explore Lite','Découvrir Lite','Ver Lite')} <ArrowRight size={14} aria-hidden/>
            </button>}
          </>}
        </>}
        {!topUp && <details className={styles.compare}>
          <summary>{copy.action}<ChevronDown size={15} aria-hidden/></summary>
          <MiloModeComparison locale={locale} simulated={simulated} selected={selected.label} compact/>
        </details>}
        {status && credits && !simulated && <MiloCreditTerms locale={locale} mode={selected.label} price={tariff}
          tasksEnabled={tasksEnabled} launch={status.launch} composer={context === 'composer'}/>}
        <p className={styles.footer}>{simulated ?
          t('Local preview · simulated credits and responses. No charge.','Essai local · réponses et crédits simulés. Aucun débit.','Prueba local con créditos y respuestas simulados. Sin cargos.') :
          t('You approve the price before each generation or paid analysis.',
            'Vous validez le prix avant chaque génération ou analyse payante.',
            'Apruebas el precio antes de cada generación o análisis de pago.')}</p>
      </>}
    </div>
  </dialog>;
}
