import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { AdminJobAuditRecord as Job } from '@/server/admin-job-audit';
import { displayMeta, formatCurrency, formatDate, needsReview, outcomeMeta, shorten } from './job-audit-formatters';
import { JobAuditExpandedDetails } from './JobAuditExpandedDetails';

type Props={jobs:Job[];refresh:()=>Promise<boolean>};

export function JobAuditRows({jobs,refresh}:Props) {
  const [selected,setSelected]=useState<string|null>(null);
  const index=jobs.findIndex(job=>job.jobId===selected);
  const current=jobs[index];
  return <>
    <table aria-label="Générations">
      <thead><tr>{['Date','Génération','Modèle','Type','Résultat','Compte','Net',''].map((col,i)=>
        <th key={i} scope="col" className={col==='Net'?'ad-num':undefined}>{col||<span className="sr-only">Détails</span>}</th>)}</tr></thead>
      <tbody>{jobs.map(job=>{
        const {label,tone}=outcomeMeta(job.outcome);
        const open=()=>setSelected(job.jobId);
        return <tr key={job.jobId} data-job-id={job.jobId} data-selectable data-selected={current===job||undefined}
          onClick={event=>{
            if (!(event.target as Element).closest('a,button')&&!window.getSelection()?.toString()) open();
          }}>
          <td title={formatDate(job.createdAt)}>{formatDate(job.createdAt,true)}</td>
          <td>
            <button type="button" className="ad-clip ad-job-id" title={job.jobId} aria-label={'Détail de '+job.jobId} onClick={open}>
              {shorten(job.jobId)}
            </button>
          </td>
          <td><span className="ad-clip" title={job.engineLabel??undefined}>{job.engineLabel||'—'}</span></td>
          <td>{displayMeta(job)}</td>
          <td><span className="ad-dot" data-tone={tone}>{label}</span>
            {job.hiddenByUser && <small> · Masquée par le client</small>}
            {job.archived && <small> · Ancienne</small>}
            {needsReview(job)&&job.outcome!=='failed_action_required' && <small className="text-warning"> · À vérifier</small>}
          </td>
          <td>{job.userId?<Link prefetch={false} title={job.userId} href={'/admin/users/'+encodeURIComponent(job.userId)}>{shorten(job.userId)}</Link>:'—'}</td>
          <td className="ad-num">{job.externalImport&&!job.chargeCount?'—':formatCurrency(job.netChargeCents,job.currency)}</td>
          <td><button type="button" aria-label={'Ouvrir '+job.jobId} onClick={open}><ChevronRight size={14}/></button></td>
        </tr>;
      })}</tbody>
    </table>
    {current && <JobAuditExpandedDetails job={current} refresh={refresh} close={()=>setSelected(null)}
      previous={index>0?()=>setSelected(jobs[index-1].jobId):undefined}
      next={index<jobs.length-1?()=>setSelected(jobs[index+1].jobId):undefined}/>}
  </>;
}
