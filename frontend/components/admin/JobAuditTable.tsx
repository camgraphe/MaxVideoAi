'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import type { AdminJobAuditRecord } from '@/server/admin-job-audit';
import { JobAuditRows } from '@/components/admin/job-audit/JobAuditRows';
import { needsReview } from './job-audit/job-audit-formatters';
import { AdminDensity } from './AdminDensity.client';

type Props={
  initialJobs:AdminJobAuditRecord[];
  initialCursor:string|null;
  filtersQuery:string;
  controls:ReactNode;
  error?:string;
};

export function AdminJobAuditTable({initialJobs,initialCursor,filtersQuery,controls,error}:Props) {
  const [jobs,setJobs]=useState(initialJobs);
  const [cursors,setCursors]=useState<(string|null)[]>([null]);
  const [next,setNext]=useState(initialCursor);
  const [limit,setLimit]=useState(100);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(error??'');
  const [showArchived,setShowArchived]=useState(false);
  const [showHidden,setShowHidden]=useState(false);
  const loading=useRef(false);
  const grid=useRef<HTMLDivElement>(null);

  // The audit can span many days. Only page cursors accumulate, never a growing list of customer records.
  async function load(path=cursors,size=limit) {
    if (loading.current) return false;
    loading.current=true;
    setBusy(true);
    setMessage('');
    const params=new URLSearchParams(filtersQuery);
    params.set('limit',String(size));
    params.set('view','directory');
    const cursor=path.at(-1);
    if (cursor) params.set('cursor',cursor);
    try {
      const response=await fetch('/api/admin/jobs/audit?'+params,{cache:'no-store'});
      const result=await response.json();
      if (!response.ok||!result?.ok||!Array.isArray(result.jobs)) throw new Error('unavailable');
      if (path!==cursors || size!==limit) grid.current?.scrollTo(0,0);
      setCursors(path);
      setLimit(size);
      setJobs(result.jobs);
      setNext(result.nextCursor??null);
      return true;
    } catch {
      setMessage('Actualisation impossible. Les informations visibles peuvent être anciennes.');
      return false;
    } finally {
      loading.current=false;
      setBusy(false);
    }
  }

  const visibleJobs=jobs.filter(job=>(showArchived||!job.archived)&&(showHidden||!job.hiddenByUser));
  const hidden=jobs.filter(job=>job.hiddenByUser).length;
  const archived=jobs.filter(job=>job.archived).length;
  const attention=visibleJobs.filter(needsReview).length;
  return <div className="ad-register ad-jobs" aria-busy={busy}>
    <header className="ad-heading">
      <h1>Générations</h1>
      <div className="ar-tools">
        <Link prefetch={false} href="/admin/engines" className="ad-button">Modèles</Link>
        <Link prefetch={false} href="/admin/moderation" className="ad-button">Modération</Link>
        <AdminDensity/>
        <button type="button" className="ad-icon" aria-label="Actualiser les générations" title="Actualiser" disabled={busy}
          onClick={()=>void load()}><RefreshCw size={15}/></button>
      </div>
    </header>
    {controls}
    {message && <p role="alert" className="ar-alert">{message}</p>}
    <div className="ad-job-status">
      <span role="status">{busy?'Chargement…':`Sur cette page · ${visibleJobs.length} visibles · ${attention} à vérifier`}</span>
      {(hidden>0||showHidden)&&<label><input type="checkbox" checked={showHidden} onChange={event=>setShowHidden(event.target.checked)}/> Afficher les masquées ({hidden})</label>}
      {(archived>0||showArchived)&&<label><input type="checkbox" checked={showArchived} onChange={event=>setShowArchived(event.target.checked)}/> Inclure les anciennes erreurs ({archived})</label>}
    </div>
    <div ref={grid} className="ad-grid" tabIndex={0} role="region" aria-label="Journal des générations">
      {visibleJobs.length>0?<JobAuditRows jobs={visibleJobs} refresh={()=>load()}/>:
        !message&&<div className="ad-grid-empty">{jobs.length?'Aucune ligne visible sur cette page. Vérifiez les options d’affichage ou changez de page.':'Aucune génération ne correspond à ces filtres.'}
          <Link prefetch={false} href="/admin/jobs">Toutes les générations</Link></div>}
    </div>
    <div className="ad-pager">
      <span>Page {cursors.length} · {jobs.length} résultats · Madrid</span>
      <div>
        <select className="ad-input" aria-label="Générations par page" value={limit} disabled={busy} onChange={event=>void load([null],Number(event.target.value))}>
          {[25,50,100,200].map(size=><option key={size} value={size}>{size} / page</option>)}
        </select>
        <button type="button" aria-label="Première page" title="Première page" className="ad-icon" disabled={busy||cursors.length===1} onClick={()=>void load([null])}><ChevronsLeft size={16}/></button>
        <button type="button" aria-label="Page précédente" title="Page précédente" className="ad-icon" disabled={busy||cursors.length===1} onClick={()=>void load(cursors.slice(0,-1))}><ChevronLeft size={16}/></button>
        <button type="button" aria-label="Page suivante" title="Page suivante" className="ad-icon" disabled={busy||!next} onClick={()=>void load([...cursors,next])}><ChevronRight size={16}/></button>
      </div>
    </div>
  </div>;
}
