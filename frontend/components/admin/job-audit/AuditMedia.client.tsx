'use client';

import { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { AdminJobAuditRecord as Job } from '@/server/admin-job-audit';
import { parseModerationSurface } from '@/lib/admin/moderation-filters';
import type { ModerationVideo } from '../moderation/moderation-types';

const Viewer=dynamic(()=>import('../moderation/ReviewViewer.client').then(module=>module.ReviewViewer));

/** Fetch entitled outputs only on request, never use a raw historical provider link for a preview. */
export function AuditMedia({job}:{job:Pick<Job, 'surface'|'jobId'|'outcome'|'hiddenByUser'>}) {
  const [video,setVideo]=useState<ModerationVideo|null>(null);
  const [error,setError]=useState(false);
  const [loading,setLoading]=useState(false);
  const pending=useRef(false);
  if (job.outcome!=='completed'||job.hiddenByUser) return null;
  const surface=parseModerationSurface(job.surface);
  const load=async()=>{
    if (pending.current) return;
    pending.current=true;
    setLoading(true);
    setError(false);
    try {
      const params=new URLSearchParams({jobId:job.jobId,surface,bucket:'all',limit:'1'});
      const response=await fetch('/api/admin/videos/pending?'+params,{cache:'no-store'});
      const result=await response.json();
      const item=result.videos?.find((row:ModerationVideo)=>row.id===job.jobId);
      if (!response.ok||!result.ok||!item) throw new Error('unavailable');
      setVideo(item);
    } catch {setVideo(null);setError(true);}
    finally {pending.current=false;setLoading(false);}
  };
  return <section className="ad-job-preview">
    {!video?<button type="button" className="ad-button" disabled={loading} onClick={event=>{event.currentTarget.closest('aside')?.focus();void load();}}>
      {loading?'Chargement…':error?'Réessayer l’aperçu':'Prévisualiser le résultat'}
    </button>:<>
      <Viewer video={video} surface={surface} items={[video]} onSelect={()=>undefined} refreshing={loading} onRefresh={()=>void load()}/>
      <div className="ar-line mt-2 text-xs">
        <a href={'/admin/moderation?'+new URLSearchParams({surface,bucket:'all',q:job.jobId})}>Ouvrir dans Modération ↗</a>
        <button type="button" disabled={loading} onClick={event=>{event.currentTarget.closest('aside')?.focus();setVideo(null);}}>Masquer l’aperçu</button>
      </div>
    </>}
    {error && <p role="alert" className="ar-note">Aperçu indisponible. Le média peut avoir été retiré ou masqué.</p>}
  </section>;
}
