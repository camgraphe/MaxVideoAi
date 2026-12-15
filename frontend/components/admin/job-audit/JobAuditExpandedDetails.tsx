import Link from 'next/link';
import { useRef, useState } from 'react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import type { AdminJobAuditRecord as Job } from '@/server/admin-job-audit';
import { displayMeta, formatCurrency as money, formatDate, outcomeMeta, technicalStatusBadge } from './job-audit-formatters';
import { AuditMedia } from './AuditMedia.client';

type Props={job:Job;previous?:()=>void;next?:()=>void;close:()=>void;refresh:()=>Promise<boolean>};
type Action='refund'|'restore'|'sync';

export function IntegrityPill({ok,label}:{ok:boolean|null;label:string}) {
  return <span className="ad-dot" data-tone={ok==null?undefined:ok?'good':'warn'}>{label}</span>;
}

export function JobAuditExpandedDetails({job,previous,next,close,refresh}:Props) {
  const [pending,setPending]=useState(false);
  const [action,setAction]=useState<Action|null>(null);
  const [note,setNote]=useState('');
  const [feedback,setFeedback]=useState('');
  const [uncertain,setUncertain]=useState(false);
  const sending=useRef(false);
  const payment:Record<string,string>={paid_wallet:'Payé par crédits',paid:'Payé',paid_card:'Paiement direct',refunded:'Remboursé',pending:'En attente',failed:'Échec',external_not_billed:'Import sans débit'};
  const canRefund=job.paymentStatus?.includes('paid_wallet')&&job.totalChargeCents>0&&!job.isRefunded&&!job.totalRefundCents;
  const canSync=job.providerJobId&&(!job.hasOutput||job.outcome!=='completed');
  const canRestore=job.archived||job.hiddenByUser;
  const reset=()=>{
    setAction(null);setNote('');setFeedback('');setUncertain(false);
  };
  const submit=async()=>{
    if (!action||sending.current || uncertain) return;
    if ((action==='refund'&&!canRefund)||(action==='restore'&&!canRestore)||(action==='sync'&&!canSync)) return;
    sending.current=true;
    setPending(true);
    setFeedback('');
    const url=action==='refund'?'/api/admin/transactions/refund':action==='restore'?'/api/admin/jobs/restore':
      '/api/admin/jobs/'+encodeURIComponent(job.jobId)+'/resync';
    try {
      const response=await fetch(url,{
        method:'POST',
        ...(action==='sync'?{}:{headers:{'Content-Type':'application/json'},
          body:JSON.stringify({jobId:job.jobId,note:action==='refund'?note.trim()||undefined:undefined})}),
      });
      const result=await response.json();
      if (!response.ok||!result?.ok) throw new Error('unconfirmed');
      const updated=await refresh();
      setFeedback((action==='sync'?'Synchronisation effectuée.':action==='restore'?'Génération restaurée.':'Remboursement enregistré.')+
        (updated?'':' Actualisez la liste avant une autre action.'));
      setUncertain(!updated);
    } catch {
      setFeedback('Action non confirmée. Fermez le détail et actualisez le journal avant de réessayer.');
      setUncertain(true);
    } finally {
      setAction(null);setNote('');setPending(false);sending.current=false;
    }
  };

  return <AdminDrawer title={job.engineLabel||'Génération'} subtitle={displayMeta(job)+' · '+formatDate(job.createdAt)}
    busy={pending} steppingDisabled={!!action} onClose={close}
    previous={previous?()=>{reset();previous();}:undefined} next={next?()=>{reset();next();}:undefined}>
    <dl>
      <dt>Génération</dt><dd>{job.jobId}{job.surface==='video' && <> · <Link prefetch={false}
        href={'/admin/routing?view=attempts&q='+encodeURIComponent(job.jobId)}>Tentatives ↗</Link></>}</dd>
      <dt>Compte</dt><dd>{job.userId?<Link prefetch={false} href={'/admin/users/'+encodeURIComponent(job.userId)}>{job.userId} ↗</Link>:'—'}</dd>
      <dt>Résultat</dt><dd>{outcomeMeta(job.outcome).label} · {technicalStatusBadge(job.status)}</dd>
      <dt>Mise à jour</dt><dd>{formatDate(job.updatedAt)}</dd>
      <dt>Durée</dt><dd>{job.durationSec?job.durationSec+' s':'—'}</dd>
      {job.outcome==='in_progress'&&job.progress!=null&&<><dt>Progression</dt><dd>{job.progress} %</dd></>}
      <dt>Fichier</dt><dd>{job.hasOutput?'Référencé':job.isPlaceholderOutput?'Temporaire':'Non renseigné'}
        {job.renderCount>0?' · '+job.renderCount+' rendus':''}</dd>
      {job.externalImport&&<><dt>Origine</dt><dd>Import externe</dd></>}
    </dl>
    {job.hiddenByUser&&<p className="ar-alert">Masquée par le client. Aperçu indisponible.</p>}
    {job.archived&&<p className="ar-note">Ancienne erreur non résolue.</p>}
    {job.failureReason||job.message?<p className="mt-3 text-sm">{job.failureReason||job.message}</p>:null}
    <AuditMedia key={'media-'+job.jobId} job={job}/>
    <section>
      <h3>Facturation</h3>
      <dl>
        <dt>Règlement</dt><dd><IntegrityPill ok={job.outcome==='in_progress'?null:job.paymentOk} label={job.paymentStatus?(payment[job.paymentStatus]??job.paymentStatus):'Non renseigné'}/></dd>
        <dt>Prix attendu</dt><dd>{money(job.finalPriceCents,job.currency)}</dd>
        <dt>Débits ({job.chargeCount})</dt><dd>{money(job.totalChargeCents,job.currency)}</dd>
        <dt>Remboursés ({job.refundCount})</dt><dd>{money(job.totalRefundCents,job.currency)}</dd>
        <dt>Net</dt><dd>{money(job.netChargeCents,job.currency)}</dd>
        {job.isRefunded&&<><dt>Remboursement</dt><dd>{formatDate(job.refundAt)} {job.refundReason}</dd></>}
        {job.receipts.length>0&&<><dt>Reçus</dt><dd className="flex flex-wrap gap-2">
          {job.receipts.map(row=><Link key={row.id} href={'/admin/transactions?receipt='+row.id} prefetch={false}>#{row.id} ↗</Link>)}
        </dd></>}
      </dl>
    </section>
    {(canSync||canRefund||canRestore||feedback)&&<section>
      <h3>Actions d’assistance</h3>
      {feedback&&<p role="status" className={uncertain?'ar-alert':'ar-note'}>{feedback}</p>}
      {!action&&!uncertain&&<div className="ar-tools">
        {canSync&&<button type="button" className="ad-button" onClick={event=>{event.currentTarget.closest('aside')?.focus();setAction('sync');}}>Synchroniser Fal</button>}
        {canRestore&&<button type="button" className="ad-button" onClick={event=>{event.currentTarget.closest('aside')?.focus();setAction('restore');}}>Restaurer la visibilité</button>}
        {canRefund&&<button type="button" className="ad-button" onClick={event=>{event.currentTarget.closest('aside')?.focus();setAction('refund');}}>Rembourser le portefeuille</button>}
      </div>}
      {action&&<div className="space-y-3">
        <p>{action==='sync'?'Redemander le média et la facturation à Fal pour cette génération ?':
          action==='restore'?'Rétablir la visibilité de cette génération, même si le client l’avait masquée ?':
          'Rembourser cette génération sur le portefeuille du compte indiqué ? Débit enregistré · '+money(job.totalChargeCents,job.currency)}</p>
        <p className="text-xs">{job.jobId} · {job.userId}</p>
        {action==='refund'&&<label className="grid gap-1">
          Note facultative visible dans le message de la génération
          <input className="ad-input" value={note} onChange={event=>setNote(event.target.value)} disabled={pending}/>
        </label>}
        <div className="ar-tools">
          <button type="button" className="ad-button" disabled={pending} onClick={event=>{event.currentTarget.closest('aside')?.focus();reset();}}>Annuler</button>
          <button type="button" className="ad-button" data-primary disabled={pending} onClick={submit}>
            {pending?'En cours…':action==='refund'?'Confirmer le remboursement':'Confirmer'}
          </button>
        </div>
      </div>}
    </section>}
    <section>
      <h3>Diagnostic fournisseur</h3>
      <dl>
        <dt>Référence</dt><dd>{job.providerJobId||'—'}</dd>
        <dt>Dernier état</dt><dd><IntegrityPill ok={job.falStatus?job.falOk:null} label={job.falStatus??'Non renseigné'}/></dd>
        <dt>Actualisé le</dt><dd>{formatDate(job.falUpdatedAt)}</dd>
        <dt>Événements Fal</dt><dd>{job.falLogCount}</dd>
        {job.failureAt&&<><dt>Échec</dt><dd>{formatDate(job.failureAt)}</dd></>}
        {job.failureCode&&<><dt>Code</dt><dd>{job.failureCode}</dd></>}
        {job.failureOrigin&&<><dt>Origine</dt><dd>{job.failureOrigin}</dd></>}
      </dl>
    </section>
    <details className="ar-info" key={job.jobId}><summary>Chronologie récente · {job.timeline.length}</summary>
      <ol className="space-y-2 text-sm">{job.timeline.map((event,i)=><li key={i}>
        <small>{formatDate(event.at)} · {event.source==='fal'?'Fal':'Paiement'} · {event.kind}</small>
        <p>{event.summary} {event.details}</p>
      </li>)}</ol>
    </details>
  </AdminDrawer>;
}
