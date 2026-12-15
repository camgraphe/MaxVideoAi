'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import Image from 'next/image';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import type { PlaylistDestination } from '@/components/admin/playlists/playlist-types';
import { authFetch } from '@/lib/authFetch';
import { searchText } from '@/lib/admin/navigation';
import type { MarketingMediaItem } from '@/lib/marketing-media';

export function MediaCover({item}:{item:MarketingMediaItem}) {
  return <span className="ml-cover">
    {item.thumbUrl && <Image src={item.thumbUrl} alt="" width={136} height={83} unoptimized/>}
    {item.videoUrl && <Play size={16} fill="currentColor"/>}
  </span>;
}

export function MediaPreview({items,index,close,select,place}:{
  items:MarketingMediaItem[];index:number;close:()=>void;select:(index:number)=>void;place:(item:MarketingMediaItem)=>void;
}) {
  const item=items[index];
  const before=items.findLastIndex((row,i)=>i<index&&!!row.videoUrl);
  const after=items.findIndex((row,i)=>i>index&&!!row.videoUrl);
  if (!item) return null;
  return <AdminDrawer title={item.engineLabel||'Vidéo du site'} subtitle={'Médiathèque · '+(index+1)+' / '+items.length}
    previous={before>=0?()=>select(before):undefined} next={after>=0?()=>select(after):undefined} onClose={close}>
    <div className="ml-view">
      <video key={item.videoId} controls playsInline preload="none" poster={item.thumbUrl} src={item.videoUrl} aria-label="Lecture de la vidéo"/>
      <div className="ar-line"><strong>{item.visibility==='public'?'Publique':'Privée'}</strong>
        {item.visibility==='public' && item.indexable && <button className="ad-button" type="button" onClick={()=>place(item)}>Placer sur une page</button>}
      </div>
      <code>{item.videoId}</code>
      <h3>Prompt</h3>
      <p>{item.prompt||'Prompt indisponible.'}</p>
      <h3>Emplacements</h3>
      <MediaLinks item={item}/>
    </div>
  </AdminDrawer>;
}

export function MediaLinks({item}:{item:MarketingMediaItem}) {
  if (!item.placements.length) return <p>Aucun emplacement sur le site.</p>;
  return <ul className="ml-links">{item.placements.map((slot,i)=>
    <li key={i}>{slot.href?<a href={slot.href}>{slot.label} →</a>:slot.label}</li>)}</ul>;
}

export function MediaDestinations({item,close}:{item:MarketingMediaItem;close:()=>void}) {
  const [query,setQuery]=useState('');
  const [pages,setPages]=useState<PlaylistDestination[]|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function read() {
      const result=await authFetch('/api/admin/playlists?view=targets',{signal:controller.signal});
      const data=await result.json();
      if (!result.ok||!data.ok||!Array.isArray(data.destinations)) throw new Error();
      if (!controller.signal.aborted) setPages(data.destinations.filter((p:PlaylistDestination)=>
        p.playlistId&&p.editable&&p.supportsCuration&&['examples','model','family'].includes(p.kind)));
    }
    void read().catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[]);
  const filtered=pages?.filter(page=>searchText(query).split(/\s+/).every(word=>
    searchText([page.label,page.path,page.slug,page.kind==='examples'?'galerie principale':''].join(' ')).includes(word)));
  return <AdminDrawer title="Choisir la page" subtitle={item.engineLabel} onClose={close}>
    <div className="ml-view">
      <div className="ml-summary"><MediaCover item={item}/><span>{item.prompt||item.videoId}</span></div>
      <p>Choisissez la galerie, puis l’emplacement. Vous pourrez vérifier l’aperçu avant d’enregistrer.</p>
      <input type="search" className="ad-input" aria-label="Chercher une page" placeholder="Nom de modèle, famille ou adresse"
        value={query} onChange={event=>setQuery(event.target.value)}/>
      {failed?<p role="alert">Impossible de charger les pages.</p>:!filtered?<p role="status">Chargement…</p>:
        !filtered.length?<p>Aucune page correspondante.</p>:null}
      <ul className="ml-destinations">{filtered?.map(page=><li key={page.id}>
        <a href={'/admin/playlists?'+new URLSearchParams({playlistId:page.playlistId!,videoId:item.videoId})}>
          <div><strong>{page.kind==='examples'?'Galerie principale':page.label}</strong><span>{page.path}</span></div>
          <ArrowRight size={16}/>
        </a>
      </li>)}</ul>
    </div>
  </AdminDrawer>;
}
