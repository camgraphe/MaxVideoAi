'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
export type PublicVideoOption = { id:string; engineLabel:string | null; thumbUrl:string | null; videoUrl:string | null; prompt?:string };

type Result = { items:PublicVideoOption[]; total:number; nextCursor:string | null };

export function PublicVideoPicker({onCancel,onChoose}:{onCancel:()=>void;onChoose:(video:PublicVideoOption)=>void}) {
  const [query,setQuery] = useState('');
  const [cursors,setCursors] = useState<string[]>([]);
  const [result,setResult] = useState<Result|null>(null);
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);
  const cursor = cursors.at(-1) ?? '';
  useEffect(()=>{
    const controller = new AbortController();
    setResult(null);
    setError(false);
    const timer = setTimeout(async()=>{
      try {
        const params = new URLSearchParams({ q:query, cursor });
        const response = await authFetch('/api/admin/videos/public?'+params, {signal:controller.signal});
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }, query ? 240 : 0);
    return ()=>{clearTimeout(timer);controller.abort();};
  }, [query,cursor,retry]);
  return <div className="ad-public-form">
    <button className="ad-button" type="button" onClick={onCancel}>Annuler le choix</button>
    <input type="search" className="ad-input" aria-label="Recherche de vidéos publiques" maxLength={200}
      placeholder="Prompt, modèle ou identifiant" value={query} onChange={event=>{setQuery(event.target.value); setCursors([]);}}/>
    {error ? <button className="ad-button" type="button" onClick={()=>setRetry(retry+1)}>Recherche indisponible · Réessayer</button>
      : result ? <>
        <div className="ar-line"><span role="status">{result.total.toLocaleString('fr-FR')} résultats</span>
          <div className="ar-tools">
            <button type="button" className="ad-button" disabled={!cursor} onClick={()=>setCursors(cursors.slice(0,-1))}>Précédent</button>
            <button type="button" className="ad-button" disabled={!result.nextCursor}
              onClick={()=>{if(result.nextCursor) setCursors([...cursors,result.nextCursor]);}}>Suivant</button>
          </div>
        </div>
        <ul className="ad-public-options">{result.items.map(video=><li key={video.id}>
          <button type="button" onClick={()=>onChoose(video)}>
            {video.thumbUrl ? <Image alt="" unoptimized src={video.thumbUrl} width={64} height={36}/> : <span>—</span>}
            <span><strong>{video.prompt || video.id}</strong><small>{video.engineLabel} · {video.id}</small></span>
          </button>
        </li>)}</ul>
      </> : <p role="status">Recherche…</p>}
  </div>;
}
