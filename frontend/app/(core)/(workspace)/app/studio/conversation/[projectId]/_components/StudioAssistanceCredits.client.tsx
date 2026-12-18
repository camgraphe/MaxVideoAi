'use client';

import {useEffect,useId,useRef,useState,type RefObject} from 'react';
import {ArrowLeft,ArrowUpRight,Check,ChevronDown,MessageCircle,Sparkles,X} from 'lucide-react';
import {MILO_LEVELS,miloLevelForModel,studioCreditTariffForModel,STUDIO_SOL_PACK_CENTS,type MiloLevel,type StudioAssistanceChoice} from '@/lib/studio/assistance-contract';
import {MiloModeComparison} from '@/components/milo/MiloModeComparison';
import {miloModes} from '@/components/milo/milo-mode-copy';
import {getMcpIntegration} from '@/lib/mcp-integration-registry';
import {buildMarketingLocaleSwitchHref} from '@/lib/i18n/marketing-locale-switch';
import type {StudioAssistanceProps} from './StudioAssistance.client';
import styles from './studio-assistance-credits.module.css';

const setupLinks=(['chatgpt','claude','codex'] as const).map(getMcpIntegration).filter(integration=>integration.site.publication==='live'&&integration.installation.directMcp==='available');
type Review={amountCents:200|500|1000;expectedRevision:number;tariffVersion:string;purchaseKey:string;remaining:number};

export function StudioAssistanceCreditsDialog({simulated=false,tasksEnabled,initialView,status,busy,error,locale,conversationBusy,choose,refresh,onChoice,trigger,fallbackTrigger,onClose,context='studio'}:StudioAssistanceProps&{context?:'studio'|'composer';initialView?:MiloLevel;trigger:RefObject<HTMLButtonElement>;fallbackTrigger?:RefObject<HTMLButtonElement>;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),back=useRef<HTMLButtonElement>(null),id=useId();
  const [view,setView]=useState<MiloLevel>(initialView??(status?miloLevelForModel(status.selectedModel):'standard'));
  const initializedView=useRef(Boolean(initialView||status));
  useEffect(()=>{if(!initializedView.current&&status){setView(miloLevelForModel(status.selectedModel));initializedView.current=true;}},[status]);
  const [pack,setPack]=useState<200|500|1000>(200),[review,setReview]=useState<Review|null>(null);
  const t=(en:string,fr:string)=>locale==='fr'?fr:en;
  const preview=simulated;
  const modes=miloModes[locale];
  const quantity=(value:number)=>new Intl.NumberFormat(locale==='fr'?'fr-FR':'en-US').format(value);
  const price=(cents:number)=>'$'+cents/100;
  const mcpHref=(pathname:string,hash='')=>'https://maxvideoai.com'+buildMarketingLocaleSwitchHref({pathname,targetLocale:locale,hash});
  useEffect(()=>{const element=dialog.current,opener=trigger.current,fallback=fallbackTrigger?.current;element?.showModal();return()=>{element?.close();(opener?.isConnected?opener:fallback)?.focus();};},[trigger,fallbackTrigger]);
  useEffect(()=>{dialog.current?.scrollTo?.({top:0});if(review)back.current?.focus();},[view,review]);
  const selected=MILO_LEVELS[view],viewTariff=studioCreditTariffForModel(selected.model,!!status?.launch);
  const credits=status?.credits,locked=!status?.enabled||busy||conversationBusy||!!status?.unresolvedCalls||!!error;
  const solUnavailable=status?.sponsoredAvailable===false&&!!(status.launch||credits?.included.remaining),lunaUnavailable=status?.sponsoredAvailable===false;
  async function select(choice:StudioAssistanceChoice){if(!(choice.action==='disable_paid'?busy||!!error:locked)&&await choose(choice)){onChoice();onClose();}}
  function startReview(){if(locked||solUnavailable||!status||!credits)return;setReview({amountCents:pack,expectedRevision:status.revision,tariffVersion:viewTariff.version,purchaseKey:crypto.randomUUID(),remaining:credits.purchased.remaining});}
  const offerCovered=Boolean(status?.launch && credits && (credits.included.remaining>=status.launch.maxMessageCredits || status.launch.giftAvailable));
  const packOptions=<section className={styles.packs}>
    {!offerCovered&&<h3>{status?.launch?t('Add credits','Ajouter des crédits'):t('A little more room to create.','Un peu plus de liberté pour créer.')}</h3>}
    <div className={styles.packOptions} role="group" aria-label={t('Milo pack price','Prix du pack Milo')}>{STUDIO_SOL_PACK_CENTS.map(amount=><button type="button" key={amount} disabled={locked||solUnavailable} aria-pressed={pack===amount} onClick={()=>setPack(amount)}>{price(amount)}{' '}<small>{quantity(amount*10)} {t('credits','crédits')}</small></button>)}</div>
    <button type="button" className={styles.primary} disabled={locked||solUnavailable} onClick={startReview}>{t('Buy ','Acheter le pack Milo à ')+price(pack)+t(' Milo pack','')}<ArrowUpRight size={15}/></button>
    <small>{t('Packs add up · no automatic refill','Les packs se cumulent · sans recharge automatique')}</small>
  </section>;
  const comparison=(
      <details className={styles.compare}>
        <summary>{modes.action}<ChevronDown aria-hidden="true" size={14}/></summary>
        <MiloModeComparison locale={locale} simulated={simulated} selected={selected.label}/>
      </details>
  );
  return <dialog ref={dialog} className={styles.dialog} data-context={context} aria-labelledby={id} onCancel={event=>{event.preventDefault();if(!busy)onClose();}} onClick={event=>{if(event.target===event.currentTarget&&!busy)onClose();}}>
    <header className={styles.heading}><div><span className={styles.eyebrow}>{context==='composer'?'MILO':'MILO · STUDIO'}</span><h2 id={id}>{review?t('A little more Milo.','Un peu plus de Milo.'):status?.launch?t('Modes & credits','Modes et crédits'):locale==='fr'?<>Donnez vie à vos <em>idées.</em></>:<>Keep your ideas <em>moving.</em></>}</h2></div><button type="button" autoFocus className={styles.close} disabled={busy} aria-label={t('Close assistance','Fermer l’assistance')} onClick={onClose}><X size={18}/></button></header>
    {error&&<div role="alert" className={styles.notice}><p>{error==='STALE'?t('Your credits or tariff changed. Refresh, then review your choice again.','Vos crédits ou le tarif ont changé. Actualisez puis vérifiez votre choix.'):error==='WALLET_INSUFFICIENT'?t('Your MaxVideoAI balance cannot fund this pack. Top up your balance to continue.','Votre solde MaxVideoAI ne suffit pas pour ce pack. Rechargez-le pour continuer.'):t('We could not verify this operation. Refresh your credits before trying again.','Nous n’avons pas pu vérifier cette opération. Actualisez vos crédits avant de réessayer.')}</p><button type="button" disabled={busy} onClick={()=>void refresh()}>{t('Refresh usage','Actualiser l’utilisation')}</button>{error==='WALLET_INSUFFICIENT'&&<a href="/billing" target="_blank" rel="noopener noreferrer">{t('Top up balance','Recharger le solde')}</a>}</div>}
    {!!status?.unresolvedCalls&&<p className={styles.notice} role="status">{t('A previous assistance cost needs verification. Its reserved credits stay held until settlement or a support release.','Un coût d’assistance précédent doit être vérifié. Les crédits réservés restent bloqués jusqu’à confirmation ou restitution par le support.')} <a href="/contact" target="_blank" rel="noopener noreferrer">{t('Contact support','Contacter le support')}</a></p>}
    {(view!=='lite'?solUnavailable:lunaUnavailable)&&<p className={styles.notice} role="status">{view!=='lite'?t('Free Studio assistance is temporarily unavailable. Free credits remain first in line. Buying a pack will not restore free assistance; your credits stay intact.','L’assistance gratuite est temporairement indisponible. Les crédits gratuits restent prioritaires. Acheter un pack ne rétablit pas le service ; vos crédits sont conservés.'):t('Lite is temporarily unavailable. Your monthly Milo credits and purchased balance stay intact.','Lite est temporairement indisponible. Vos crédits Milo mensuels et votre solde acheté sont conservés.')}</p>}
    {!status&&!error&&<p role="status">{t('Checking your credits…','Vérification de vos crédits…')}</p>}
    {status&&!status.enabled&&<p role="status">{t('Milo assistance is unavailable in this environment.','L’assistance Milo est indisponible dans cet environnement.')}</p>}
    {!review&&<>
      {context==='composer'&&!status?.launch&&<p className={styles.notice}>{t('Your mode and credits are shared with Studio. Changing modes does not buy credits.','Votre mode et vos crédits sont partagés avec Studio. Changer de mode n’achète pas de crédits.')}</p>}
      {!status?.launch&&<p className={styles.intro}>{t('Milo helps you create, edit and explore MaxVideoAI. Choose a mode for your request.','Milo vous accompagne pour créer, modifier et explorer MaxVideoAI. Choisissez un mode pour votre demande.')}</p>}
      <div className={styles.models} role="group" aria-label={t('Assistant model','Modèle d’assistance')}>
        {(Object.keys(MILO_LEVELS) as MiloLevel[]).map((level,i)=><button type="button" key={level} aria-label={MILO_LEVELS[level].label} aria-pressed={view===level} onClick={()=>setView(level)}><div>{level==='lite'?<MessageCircle size={15}/>:<Sparkles size={15}/>}<span>{MILO_LEVELS[level].label}</span>{status?.selectedModel===MILO_LEVELS[level].model&&<Check size={14}/>}</div><small>{modes.headings[i]}</small></button>)}
      </div>
      {!preview&&comparison}
    </>}
    {status&&credits&&preview&&<>
      {view==='lite'
        ? <p className={styles.launch}>
            <strong>Milo Lite</strong>
            <span>{t('Included · no Milo credits used','Inclus · aucun crédit Milo décompté')}</span>
          </p>
        : <>
          <p className={styles.launch} data-milo-launch={status.launch?'':undefined}>
            <strong>Milo {selected.label}</strong>
            {status.launch&&<span>{quantity(status.launch.maxMessageCredits)}{t(' credits max per message',' crédits max. par message')}</span>}
          </p>
          <div className={styles.testBalance}>
            <span>{t('Left this month','Restants ce mois-ci')}</span>
            <strong>{quantity(credits.included.remaining)} / {quantity(credits.included.total)} {t('credits','crédits')}</strong>
            <progress max={credits.included.total||1} value={credits.included.remaining}
              aria-label={t('Monthly included Milo credits remaining','Crédits Milo inclus restants')}/>
          </div>
        </>}
      {status.selectedModel!==selected.model&&<button type="button" className={styles.primary}
        disabled={locked||(view==='lite'?lunaUnavailable:solUnavailable)}
        onClick={()=>void select({action:view==='lite'?'select_luna':view==='standard'?'select_terra':'select_sol',expectedRevision:status.revision})}>
        {t('Continue with ','Continuer avec ')+selected.label}<ArrowUpRight size={15}/>
      </button>}
      {comparison}
      <footer className={styles.footer}><p>{t('Local preview · simulated credits and responses. No charge.','Essai local · réponses et crédits simulés. Aucun débit.')}</p>
      </footer>
    </>}
    {status&&credits&&!preview&&(review?<section className={styles.purchase}>
      <button type="button" ref={back} className={styles.back} disabled={busy} onClick={()=>setReview(null)}><ArrowLeft size={13}/>{t('Back to assistance','Retour à l’assistance')}</button>
      <div className={styles.purchaseSummary}><div><Sparkles size={18}/><h3>{quantity(review.amountCents*10)} {t('Milo credits','crédits Milo')}</h3><p>{t('For Standard and Max creative direction and planning.','Pour la direction créative et la planification avec Standard et Max.')}</p></div><strong>{price(review.amountCents)}<small>{t('one-time','achat unique')}</small></strong></div>
      <dl className={styles.purchaseTotals}><div><dt>{t('Purchased credits left','Crédits achetés restants')}</dt><dd>{quantity(review.remaining)}</dd></div><div><dt>{t('This pack adds','Ce pack ajoute')}</dt><dd>+{quantity(review.amountCents*10)}</dd></div><div><dt>{t('New purchased balance','Nouveau solde acheté')}</dt><dd>{quantity(review.remaining+review.amountCents*10)} {t('credits','crédits')}</dd></div></dl>
      <p>{t('Your free credits are always used first. This pack adds to your existing balance.','Vos crédits gratuits sont toujours utilisés en premier. Ce pack s’ajoute à votre solde actuel.')}</p>
      <p className={styles.purchaseDisclosure}>{t('This purchase deducts ','Cet achat prélève ')}<strong>{price(review.amountCents)}</strong>{t(' from your MaxVideoAI balance and enables purchased Milo usage after your free credits. No subscription or automatic refill.',' sur votre solde MaxVideoAI et active l’utilisation des crédits Milo achetés après les gratuits. Sans abonnement ni recharge automatique.')}</p>
      <button type="button" className={styles.primary} disabled={locked||solUnavailable} onClick={()=>void select({action:'purchase_pack',amountCents:review.amountCents,expectedRevision:review.expectedRevision,tariffVersion:review.tariffVersion,purchaseKey:review.purchaseKey})}>{busy?t('Purchasing…','Achat en cours…'):t('Confirm purchase · ','Confirmer l’achat · ')+price(review.amountCents)}<ArrowUpRight size={15}/></button>
    </section>:<>
      {view!=='lite'?<>
        {status.launch&&<p className={styles.launch} data-milo-launch>
          <strong>Milo {selected.label}</strong>
          <span>{status.launch.maxMessageCredits}{t(' credits max per message',' crédits max. par message')}</span>
          {status.launch.giftAvailable&&!credits.included.remaining&&<span>{t('Launch credits available','Crédits de lancement disponibles')}</span>}
        </p>}
        {status.selectedModel!==selected.model&&<button type="button" className={styles.primary} disabled={locked||solUnavailable} onClick={()=>void select({action:view==='standard'?'select_terra':'select_sol',expectedRevision:status.revision})}>{t('Continue with ','Continuer avec ')+selected.label}<ArrowUpRight size={15}/></button>}
        <div className={styles.usage}><div className={styles.usageTitle}><h3>{t('Your Milo credits','Vos crédits Milo')}</h3><span>{quantity(credits.creditsPerDollar)} {t('credits = $1','crédits = $1')}</span></div>
          <section><div><span>{t('Included this month','Inclus ce mois-ci')}</span></div><p className={styles.creditCount}><strong>{quantity(credits.included.remaining)}</strong><span>/ {quantity(credits.included.total)} {t('credits left','crédits restants')}</span></p><progress max={credits.included.total} value={credits.included.remaining} aria-label={t('Monthly included Milo credits remaining','Crédits Milo inclus restants')}/><small>{t('Used first · renews ','Utilisés en premier · renouvellement le ')}{new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(credits.included.renewsAt))}</small>{credits.included.reserved>0&&<small className={styles.held}>{quantity(credits.included.reserved)} {t('reserved','réservés')}</small>}</section>
          {(!status.launch||credits.purchased.total>0)&&<section><div><span>{t('Purchased balance','Solde acheté')}</span></div><p className={styles.creditCount}><strong>{quantity(credits.purchased.remaining)}</strong><span>/ {quantity(credits.purchased.total)} {t('credits left','crédits restants')}</span></p><progress max={credits.purchased.total||1} value={credits.purchased.remaining} aria-label={t('Purchased Milo credits remaining','Crédits Milo achetés restants')}/><small>{quantity(credits.purchased.total)} {t('bought','achetés')} · {quantity(credits.purchased.total-credits.purchased.remaining-credits.purchased.reserved)} {t('used','utilisés')}</small>{credits.purchased.reserved>0&&<small className={styles.held}>{quantity(credits.purchased.reserved)} {t('reserved','réservés')}</small>}</section>}
        </div>
        {!!credits.included.priorReserved&&<p className={styles.held} role="status">{quantity(credits.included.priorReserved)} {t('credits from earlier months remain reserved. They are separate from this month’s grant.','crédits des mois précédents restent réservés, séparément du quota de ce mois-ci.')}</p>}
        {credits.purchased.packs.length>0&&<details className={`${styles.details} ${styles.packHistory}`}><summary>{t('Purchased packs','Packs achetés')} · {credits.purchased.packs.length}<ChevronDown size={13}/></summary><ol>{credits.purchased.packs.map((item,index)=><li key={item.id}><div><span>{t('Pack','Pack')} {index+1} · {price(item.amountCents)}</span><span>{quantity(item.remaining)} / {quantity(item.total)} · {Math.round(item.remaining/item.total*100)}%</span></div><progress max={item.total} value={item.remaining} aria-label={t('Milo pack ','Pack Milo ')+(index+1)+t(' credits remaining',' : crédits restants')}/>{item.reserved>0&&<small>{quantity(item.reserved)} {t('reserved','réservés')}</small>}</li>)}</ol><p>{t('Free credits first, then purchased packs in purchase order.','Les crédits gratuits en premier, puis les packs dans l’ordre d’achat.')}</p></details>}
        {offerCovered
          ? <details className={`${styles.details} ${styles.addCredits}`}><summary>{t('Add credits','Ajouter des crédits')}<ChevronDown size={13}/></summary>{packOptions}</details>
          : packOptions}
        {!status.paid.enabled&&credits.purchased.remaining>0&&<div><p>{t('Purchased usage is paused. Only included credits will be used until you resume.','L’utilisation des crédits achetés est suspendue. Seuls les crédits inclus seront utilisés jusqu’à la reprise.')}</p><button type="button" className={styles.link} disabled={locked||solUnavailable} onClick={()=>void select({action:'resume_paid',expectedRevision:status.revision,tariffVersion:viewTariff.version})}>{t('Resume purchased Milo usage','Réactiver les crédits Milo achetés')}</button></div>}
        {status.paid.enabled&&<button type="button" className={styles.link} disabled={busy||!!error} onClick={()=>void select({action:'disable_paid',expectedRevision:status.revision})}>{t('Pause purchased Milo usage','Suspendre les crédits Milo achetés')}</button>}
        {!offerCovered&&<div className={styles.lunaNudge}><span>{t('Keep going with Lite, free.','Continuez gratuitement avec Lite.')}</span><button type="button" onClick={()=>setView('lite')}>{t('Explore Lite','Découvrir Lite')}<ArrowUpRight size={12}/></button></div>}
      </>:<section className={styles.lunaView}><span className={styles.free}>{t('INCLUDED','INCLUS')}</span><h3>{t('Everyday chat. No monthly quota.','Échangez sans quota mensuel.')}</h3><p>{t('Talk through an idea, refine a prompt, or make a simple edit. Milo handles your prompts and tools in Lite mode.','Explorez une idée, affinez un prompt ou faites une retouche simple. Milo s’occupe des prompts et des outils en mode Lite.')}</p><div className={styles.fairUse}><strong>{t('Plenty of room for a conversation.','De la place pour vos conversations.')}</strong><p>{t('One message at a time, with a generous request-size limit. Fair use and service availability apply.','Un message à la fois, avec une limite de taille généreuse. Selon un usage raisonnable et la disponibilité du service.')}</p></div><p className={styles.complex}>{t('For intricate creative direction or detailed plans, choose ','Pour une direction créative complexe ou des plans détaillés, choisissez ')}<strong>Max.</strong></p><button type="button" className={styles.primary} disabled={locked||lunaUnavailable} onClick={()=>void select({action:'select_luna',expectedRevision:status.revision})}>{t('Continue with Lite','Continuer avec Lite')}<ArrowUpRight size={15}/></button><button type="button" className={styles.link} onClick={()=>setView('max')}>{t('Explore Max','Découvrir Max')}</button></section>}
      <details className={styles.details}><summary>{t('How credits & pricing work','Crédits et tarifs : comment ça marche')}<ChevronDown size={13}/></summary><p>{status.launch?t('Create and Studio share credits. Standard and Max are billed at cost, rounded down to the cent per message. A cache write costs $10 per million tokens.','Solde commun à Create et Studio. Standard et Max à prix coûtant, arrondi au centime inférieur par message. L’écriture en cache coûte 10 $ par million de jetons.'):t('Standard and Max share one balance. 1,000 credits = $1 of assistance usage. Input, cached input and output have different costs; credits express that usage in one unit. All calls within a message are added together, then rounded up to the next cent.','Standard et Max partagent un solde commun. 1 000 crédits = $1 d’assistance. L’entrée, l’entrée en cache et la sortie ont des coûts différents ; les crédits les expriment dans une seule unité. Les appels d’un message sont additionnés, puis arrondis au centime supérieur.')}</p>{view!=='lite'&&<p>{selected.label} · {t('Per million tokens: ','Par million de tokens : ')}${viewTariff.noncachedInputUsdPerMillion} {t('input','entrée')} · ${viewTariff.cachedInputUsdPerMillion} {t('cached input','entrée en cache')} · ${viewTariff.outputUsdPerMillion} {t('output, including reasoning.','sortie, raisonnement compris.')}</p>}<p>{t('Free credits renew each calendar month in UTC and do not carry over. Purchased credits never expire. No automatic refill.','Les crédits offerts sont renouvelés chaque mois en UTC, sans report. Les crédits achetés restent disponibles sans expiration ni recharge automatique.')} {status.launch&&<>{t('Launch offer until ','Offre de lancement jusqu’au ')}{new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(status.launch.endsAt))}.</>}</p><p>{context==='composer'?t('One model call per message. Stopping the wait does not cancel a call already started. Use Check reply to recover it without another model call.','Un appel par message. Arrêter l’attente n’annule pas un appel déjà commencé. Vérifiez la réponse pour la récupérer sans nouvel appel.'):tasksEnabled?t('Each request has a bounded work allowance. Continuing retains recorded usage; extending its credit ceiling requires your confirmation.','Chaque demande dispose d’une enveloppe de travail limitée. Continuer conserve l’utilisation enregistrée ; augmenter son plafond nécessite votre confirmation.'):t('Long conversations and references use more input. Up to four model calls per message, including retries.','Les longues conversations et les références utilisent davantage d’entrée. Jusqu’à quatre appels par message, nouvelles tentatives comprises.')}</p></details>
      <footer className={styles.footer}><p>{t('Images, videos & exports are priced and confirmed separately.','Images, vidéos et exports ont leurs propres tarifs et confirmations.')}</p><div className={styles.mcp}><a href={mcpHref('/mcp')} target="_blank" rel="noopener noreferrer">{t('Use your own assistant via MCP','Utilisez votre propre assistant via MCP')}<ArrowUpRight size={11}/></a><nav aria-label={t('MCP connection guides','Guides de connexion MCP')}>{setupLinks.map(integration=><a key={integration.id} href={mcpHref(integration.englishPath,'setup')} target="_blank" rel="noopener noreferrer">{integration.label}</a>)}</nav></div><p className={styles.mcpNote}>{t('Your assistant’s plan and usage limits apply.','Les conditions et limites de votre assistant s’appliquent.')}</p></footer>
    </>)}
  </dialog>;
}
