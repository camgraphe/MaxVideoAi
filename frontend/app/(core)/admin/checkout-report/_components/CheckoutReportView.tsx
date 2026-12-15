import Link from 'next/link';
import Form from 'next/form';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type { CheckoutAbandonmentSignal, CheckoutReportRange, CheckoutReportStatus, CheckoutReport, CheckoutReportRecentAttempt } from '@/server/checkout-report';
import type { CheckoutFilter } from '@/server/checkout-report-page';
import { ReportRows, ReportSummary, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { ReportPanels, ReportLink } from '@/components/admin/reports/ReportPanels.client';
import { CheckoutGuardPolicy } from './CheckoutGuardPolicy';
import { CheckoutSessionExpireButton } from './CheckoutSessionExpireButton.client';
import { CheckoutWalletLoadDetails } from './CheckoutWalletLoadDetails';

const CHECKOUT_REPORT_TIME_ZONE = 'Europe/Paris';
const time=new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:CHECKOUT_REPORT_TIME_ZONE});
const credit=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2,minimumFractionDigits:2});
const n=new Intl.NumberFormat('fr-FR').format;
const ranges=[['24h','24 h'],['7d','7 j'],['30d','30 j']] as const;
const statuses:Record<CheckoutReportStatus,string>={
  passed:'Payé',abandoned:'Sans reçu · 30 min ou plus',blocked:'Bloqué',challenged:'Vérification',open:'En attente',failed:'Échec',
};
const signals:Record<CheckoutAbandonmentSignal,string>={
  none:'—',passive_open:'Préparation seule',user_cancelled:'Annulé par le client',payment_started_no_receipt:'Démarré sans reçu',
  technical_error:'Erreur technique',redirected_no_receipt:'Redirection sans reçu',
};
function formatDate(value:string) {
  const stamp=new Date(value);
  return Number.isFinite(stamp.getTime()) ? time.format(stamp) : '—';
}
function link(range:CheckoutReportRange,{mode,q,status}:CheckoutFilter,cursor?:string) {
  const params=new URLSearchParams({range});
  if (status) params.set('status',status);
  if (mode) params.set('mode',mode);
  if (q) params.set('q',q);
  if (cursor) params.set('cursor',cursor);
  return '/admin/checkout-report?'+params;
}
type Props={report:CheckoutReport;filter:CheckoutFilter};

function Details({attempt}: {attempt:CheckoutReportRecentAttempt}) {
  return <div className="ar-two">
    <section>
      <ReportRows title={'Demande nº '+attempt.id} rows={[
        ['Compte',<Link key="owner" prefetch={false} href={'/admin/users/'+encodeURIComponent(attempt.userId)}>{attempt.userId}</Link>],
        ['Session Stripe',attempt.stripeCheckoutSessionId],['Décision',attempt.outcome],['Motif',attempt.reason],
        ['CAPTCHA',attempt.captchaPassed?'Validé':attempt.captchaRequired?'Demandé':'Non demandé'],
        ['Reçu de recharge',attempt.hasReceipt?'Oui':'Aucun à ce jour'],
      ]}/>
      {attempt.canExpireCheckoutSession && attempt.stripeCheckoutSessionId &&
        <CheckoutSessionExpireButton attemptId={attempt.id} sessionId={attempt.stripeCheckoutSessionId}/>}
    </section>
    <section>
      <h3>Chronologie · Paris</h3>
      <CheckoutWalletLoadDetails loads={attempt.walletLoads}/>
      {attempt.events.length ? <ol className="co-events">{attempt.events.map((event,i)=>
        <li key={i}><time>{formatDate(event.createdAt)}</time> {event.eventName.replaceAll('_',' ')}</li>)}</ol>:
        <p className="ar-note">Aucune interaction enregistrée.</p>}
    </section>
  </div>;
}

function Attempts({report,filter}:Props) {
  const {range,paging,recent,recentWalletFollowups:delays}=report;
  const hasFilters=filter.status||filter.mode||filter.q||filter.cursor;
  return <>
    <div className="ar-line">
      <Form prefetch={false} scroll={false} className="ar-tools" action="/admin/checkout-report" key={JSON.stringify(filter)}>
        <input type="hidden" name="range" value={range}/>
        <input name="q" type="search" defaultValue={filter.q} aria-label="Compte, session, motif ou numéro" maxLength={160}
          placeholder="Compte, session, motif ou nº" className="ad-input"/>
        <select name="status" defaultValue={filter.status} aria-label="État du paiement" className="ad-input">
          <option value="">Tous les états</option>{Object.entries(statuses).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <select name="mode" defaultValue={filter.mode} aria-label="Parcours de paiement" className="ad-input">
          <option value="">Tous les parcours</option><option value="express_checkout">Portefeuille natif</option><option value="hosted">Page Stripe</option>
        </select>
        <button type="submit" className="ad-icon" aria-label="Filtrer les paiements"><Search size={16}/></button>
        {hasFilters && <Link href={'/admin/checkout-report?range='+range} prefetch={false}>Réinitialiser</Link>}
      </Form>
      <nav className="ar-tools" aria-label="Pages de tentatives">
        {recent.length} sur cette page
        {paging.previous && <Link href={link(range,filter,paging.previous)} prefetch={false} className="ad-icon" aria-label="Page précédente"><ChevronLeft size={16}/></Link>}
        {paging.next && <Link href={link(range,filter,paging.next)} prefetch={false} className="ad-icon" aria-label="Page suivante"><ChevronRight size={16}/></Link>}
      </nav>
    </div>
    <ReportTable key={JSON.stringify(filter)} label="Demandes de paiement" limitHeight noSort={[0,1,2,3,4,5,6]} alignLeft={[0,1,2,5,6]}
      headings={['Heure (Paris)','État','Parcours','Crédit USD','Devise','Signal','Compte']}
      rows={recent.map(attempt=>{
        const state=attempt.status;
        const tone=state==='passed'?'good':state==='blocked'||state==='failed'?'bad':state==='abandoned'?'warn':undefined;
        const id=attempt.userId;
        return {key:String(attempt.id),values:[formatDate(attempt.createdAt),state,attempt.mode==='hosted'?'Stripe':'Natif',
          credit.format(attempt.amountCents/100),attempt.paymentCurrency,signals[attempt.abandonmentSignal],id],
          display:[undefined,<span key="status" className="ad-dot" data-tone={tone}>{statuses[state]}</span>,undefined,undefined,undefined,undefined,
            <Link key="user" prefetch={false} title={id} href={'/admin/users/'+encodeURIComponent(id)}>{id.length>14?id.slice(0,8)+'…'+id.slice(-4):id}</Link>],
          details:<Details attempt={attempt}/>};
      })}/>
    {delays.delayedAccounts>0 && <p className="ar-note">Sur cette page, {delays.delayedAccounts} comptes ont rencontré un délai de chargement.
      Dans les 15 minutes suivantes, {delays.hostedAfterDelay} ont poursuivi sur la page Stripe et {delays.hostedPaidAfterDelay} ont obtenu un reçu.</p>}
    <p className="ar-note">Les indicateurs couvrent toute la période. Les filtres s’appliquent aux lignes. Une préparation automatique peut rester sans paiement.</p>
  </>;
}

function Distribution({report}:{report:CheckoutReport}) {
  const s=report.summary;
  return <div className="ar-two">
    <ReportRows title="Parcours et interventions" rows={[
      ['Sessions Stripe créées',s.sessionsCreated],['Demandes sur page Stripe',s.hosted],['Portefeuille natif',s.express],
      ['En attente',s.open],['Échecs techniques',s.failed],['Bloquées',s.blocked],['Vérification demandée',s.challenged],
      ['Interventions',s.total?((s.challenged+s.blocked)/s.total).toLocaleString('fr-FR',{style:'percent',maximumFractionDigits:1}):null],
      ['CAPTCHA validé',s.captchaPassed],['Filtre Amex sur page Stripe',report.summary.amexBlocked],
      ['Échecs de carte',s.failedCardAttempts],['Sessions expirées après refus',s.failedCardLimitedSessions],
    ]} description="Le filtre Amex inclut les préparations refusées. Les contrôles de sécurité ne prouvent pas une fraude."/>
    <section><h2>Principaux motifs</h2>
      <ReportTable label="Motifs d’intervention ou d’erreur" headings={['Motif','Demandes']}
        rows={report.reasons.map(row=>({key:row.reason,values:[row.reason==='none'?'Non précisé':row.reason.replaceAll('_',' '),row.count]}))}/>
    </section>
  </div>;
}

export function CheckoutReportView({report,range,filter}:{report:CheckoutReport|null;range:CheckoutReportRange;filter:CheckoutFilter}) {
  const s=report?.summary;
  return <div className="ar-report ar-checkout">
    <header className="ad-heading">
      <div><h1>Tentatives de paiement</h1>{report && <p>Relevé du {formatDate(report.paging.until)} · Paris · Tous les comptes</p>}</div>
      <div className="ar-title-actions">
        <nav className="ad-switch" aria-label="Période">{ranges.map(([key,label])=>
          <ReportLink key={key} href={link(key,filter)} aria-current={range===key?'page':undefined}>{label}</ReportLink>)}</nav>
        <ReportLink href={link(range,filter)} className="ad-icon" aria-label="Actualiser"><RefreshCw size={15}/></ReportLink>
        <Link prefetch={false} href="/admin/transactions" className="ad-button">Journal des transactions</Link>
      </div>
    </header>
    {!s||!report ? <p className="ar-empty" role="status">Suivi des paiements indisponible.</p> : <>
      <ReportSummary items={[
        {label:'Demandes',value:n(s.total),tone:'blue',note:n(s.distinctUsers)+' comptes · '+n(s.distinctIps)+' IP distincte'+(s.distinctIps>1?'s':'')},
        {label:'Recharges confirmées',value:n(s.passed),tone:'green',note:'Avec justificatif'},
        {label:'Sans reçu après 30 min',value:n(s.abandoned),tone:'amber',note:'Préparations incluses'},
        {label:'Échecs de carte',value:n(s.failedCardAttempts),tone:s.failedCardAttempts?'red':'purple',note:n(s.failedCardLimitedSessions)+' sessions expirées'},
      ]}/>
      <ReportPanels label="Rapport de paiement" extra={<ReportTools/>} panels={[
        {id:'demandes',label:'Demandes',content:<Attempts report={report} filter={filter}/>},
        {id:'interventions',label:'Interventions et erreurs',content:<Distribution report={report}/>},
        {id:'regles',label:'Règles actives',content:<CheckoutGuardPolicy/>},
      ]}/>
    </>}
  </div>;
}
