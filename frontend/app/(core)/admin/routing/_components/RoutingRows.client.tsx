'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import type { RoutingJob } from '../_lib/routing-data';
import { RoutingHistory, modeName, routeStatus, supplier } from './RoutingHistory';

const format = new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const timestamp = (job:RoutingJob)=>job.created_at.slice(0,19).replace('T',' ')+' UTC';

export function RoutingRows({jobs}:{jobs:RoutingJob[]}) {
  const [selected,select] = useState(-1);
  const current = jobs[selected];
  return <>
    <div className="ad-grid" tabIndex={0} role="region" aria-label="Historique du routage">
      <table aria-label="Tentatives vidéo">
        <thead><tr>{['Créée (UTC)','Génération','Modèle','Résultat','Fournisseurs','Essais','Routage',''].map(head=>
          <th key={head} scope="col" className={head==='Essais'?'ad-num':undefined}>{head}</th>)}</tr></thead>
        <tbody>
          {jobs.map((job,index)=>{
            const providers = job.attempts.length ? job.attempts.map(a=>supplier(a.provider)).join(' → ') :
              job.provider ? supplier(job.provider) : 'Non attribué';
            const fallback = job.attempts.some(a=>a.fallbackProvider);
            return <tr key={job.job_id} data-selectable data-selected={current===job||undefined} onClick={()=>select(index)}>
              <td title={timestamp(job)}>{format.format(new Date(job.created_at))}</td>
              <td><button className="ad-clip max-w-[174px] font-medium text-brand" type="button" title={job.job_id}
                onClick={event=>{event.stopPropagation(); select(index);}}>{job.job_id}</button></td>
              <td><span className="ad-clip max-w-[182px]" title={job.engine_id}>{job.engine_id}</span></td>
              <td>{routeStatus(job.status)}</td>
              <td><span className="ad-clip max-w-[220px]" title={providers}>{providers}</span></td>
              <td className="ad-num">{job.attempts.length}</td>
              <td>{modeName(job)}{fallback && ' · Relais'}</td>
              <td><ChevronRight size={14} aria-hidden /></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    {current && <AdminDrawer title={current.engine_id} subtitle={timestamp(current)}
      onClose={()=>select(-1)} previous={selected>0?()=>select(selected-1):undefined}
      next={selected<jobs.length-1?()=>select(selected+1):undefined}>
      <RoutingHistory key={current.job_id} job={current} />
    </AdminDrawer>}
  </>;
}
