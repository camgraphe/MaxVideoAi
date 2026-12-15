'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, Upload, Plus } from 'lucide-react';
import { authFetch } from '@/lib/authFetch';
import { REVIEWED_HAPPYWAN_EXAMPLE, type MarketingMediaItem } from '@/lib/marketing-media';
import type { PlaylistSummary } from '@/components/admin/playlists/playlist-types';
import { MarketingPublicationImport } from './MarketingPublicationImport.client';
import { MediaPreview, MediaDestinations } from './MediaPreview.client';
import { LibraryRow } from './LibraryRow.client';

function videoIdFromInput(input:string){
  const value=input.trim();
  if(!/^https?:\/\//i.test(value)&&!value.startsWith('/'))return value;
  try {
    const url=new URL(value,'https://maxvideoai.com');
    return url.searchParams.get('from')??url.searchParams.get('videoId')??decodeURIComponent(url.pathname.split('/').filter(Boolean).pop()??'');
  } catch {return value;}
}
async function request(path:string,init?:RequestInit){
  const response=await authFetch(path,init);
  const body=await response.json();
  if(!response.ok||!body.ok)throw new Error(body.error??'Opération impossible. Réessayez.');
  return body;
}
const initial={offset:0,q:'',status:''};
type Filter=typeof initial;

export function MarketingMediaLibrary({initialVideoId=''}:{initialVideoId?:string}) {
  const [videoId,setVideoId]=useState(initialVideoId);
  const [permission,setPermission]=useState(false);
  const [items,setItems]=useState<MarketingMediaItem[]>([]);
  const [filter,setFilter]=useState<Filter>(initial);
  const [query,setQuery]=useState('');
  const [next,setNext]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [notice,setNotice]=useState<string|null>(null);
  const [index,setIndex]=useState<number|null>(null);
  const [destination,setDestination]=useState<MarketingMediaItem|null>(null);
  const [copyVisible,setCopyVisible]=useState(!!initialVideoId);
  const importDisclosure=useRef<HTMLDetailsElement>(null);
  const inflight=useRef<AbortController|null>(null);
  const running=useRef(false);
  const load=useCallback(async({offset,q,status}:Filter)=>{
    inflight.current?.abort();
    const controller=new AbortController();
    inflight.current=controller;
    setLoading(true);
    try {
      const params=new URLSearchParams({offset:String(offset)});
      if (q) params.set('q',q);
      if (status) params.set('status',status);
      const result=await request('/api/admin/marketing-media?'+params,{signal:controller.signal});
      if (controller.signal.aborted) return;
      setItems(result.items);
      setNext(result.nextOffset);
    } catch (e) {
      if(!controller.signal.aborted) {
        setError(e instanceof Error?e.message:'Médiathèque indisponible.');
        setItems([]);
        setNext(null);
      }
    } finally { if(!controller.signal.aborted)setLoading(false); }
  },[]);
  useEffect(()=>{
    void load(filter);
    return ()=>inflight.current?.abort();
  },[filter,load]);
  function navigate(next:Filter) {
    setError(null);
    setNotice(null);
    setIndex(null);
    setDestination(null);
    setFilter(next);
    setQuery(next.q);
  }
  async function run(key:string,work:()=>Promise<void>){
    if (busy||running.current) return;
    running.current=true;
    setBusy(key);
    setError(null);
    setNotice(null);
    try { await work(); }
    catch (e) {setError(e instanceof Error?e.message:'Opération impossible. Réessayez.');}
    finally {running.current=false;setBusy(null);}
  }
  function copy(id:string) {
    return run('copy:'+id,async()=>{
      try {
        await request('/api/admin/marketing-media',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({videoId:id,permissionConfirmed:permission})});
        setNotice('Copie du site enregistrée. L’original est conservé.');
        setVideoId('');
        setPermission(false);
        setCopyVisible(false);
        setQuery('');
        setFilter({...initial});
      } catch(e) {await load(filter);throw e;}
    });
  }
  function change(item:MarketingMediaItem,action:'delete'|'visibility'){
    return run(item.videoId,async()=>{
      const id=encodeURIComponent(item.videoId);
      if (action==='delete') await request('/api/admin/marketing-media/'+id,{method:'DELETE'});
      else await request('/api/admin/videos/'+id+'/visibility',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({visibility:item.visibility==='public'?'private':'public',indexable:item.visibility!=='public'})});
      if(items.length===1&&filter.offset) setFilter({...filter,offset:Math.max(0,filter.offset-20)});
      else await load(filter);
      setNotice(action==='delete'?'Copie supprimée.':'Visibilité mise à jour. L’approbation SEO reste séparée.');
    });
  }
  function addHappyWanExample(){
    return run('happywan-placement',async()=>{
      const {playlists}:{playlists:PlaylistSummary[]}=await request('/api/admin/playlists');
      const collection=playlists.find(row=>row.slug===REVIEWED_HAPPYWAN_EXAMPLE.collectionSlug&&row.isPublic);
      if (!collection) throw new Error('Créez d’abord une collection publique HappyWan Examples dans Pages exemples.');
      const result=await request(`/api/admin/playlists/${encodeURIComponent(collection.id)}/items`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({videoId:REVIEWED_HAPPYWAN_EXAMPLE.videoId,placement:REVIEWED_HAPPYWAN_EXAMPLE.placement}),
      });
      await load(filter);
      setNotice(result.added?'Ajoutée à HappyWan Examples.':'Déjà dans HappyWan Examples.');
    });
  }
  function retry(item:MarketingMediaItem) {
    if(item.sourceKind==='fal'||item.sourceKind==='import'){
      const details=importDisclosure.current;
      if(details){details.open=true;details.querySelector('input')?.focus();}
    } else {
      setVideoId(item.videoId);setPermission(false);setCopyVisible(true);
      document.getElementById('ml-copy')?.scrollIntoView({block:'start'});
    }
  }
  function place(item:MarketingMediaItem){setIndex(null);setDestination(item);}
  const disabled=!!busy||loading;
  const {offset}=filter;
  return <div className="ar-report ml-library">
    <header className="ad-heading">
      <div><h1>Médiathèque</h1><p>Copies indépendantes pour les pages publiques du site</p></div>
      <button className="ad-button" type="button" aria-expanded={copyVisible} onClick={()=>setCopyVisible(!copyVisible)} disabled={!!busy}>
        <Plus size={16}/>Copier une vidéo
      </button>
    </header>
    <div id="ml-copy">
      {copyVisible && <form className="ml-form" onSubmit={event=>{event.preventDefault();void copy(videoIdFromInput(videoId));}}>
        <label>Identifiant ou lien de la vidéo
          <input className="ad-input" value={videoId} disabled={!!busy} required maxLength={2048} placeholder="ID ou lien /app?from=…"
            onChange={event=>{setVideoId(event.target.value);setPermission(false);}}/>
        </label>
        <label><input type="checkbox" checked={permission} disabled={!!busy} onChange={e=>setPermission(e.target.checked)}/>
          J’ai l’autorisation d’utiliser la vidéo, le prompt et les références sur le site. Obligatoire pour les créations d’un autre compte.</label>
        <div className="ar-tools">
          <button type="submit" className="ad-button" data-primary disabled={!!busy||!videoIdFromInput(videoId)}>
            {busy?.startsWith('copy:')?'Copie en cours…':'Créer la copie'}
          </button>
          <span>L’original et ses liens sont conservés.</span>
        </div>
      </form>}
      <details className="ar-info" ref={importDisclosure}>
        <summary><Upload size={15}/>Importer une publication</summary>
        <MarketingPublicationImport disabled={busy!==null&&busy!=='import'}
          onBusyChange={importing=>setBusy(importing?'import':null)}
          onSettled={async imported=>{if(imported){setFilter({...initial});setQuery('');}else await load(filter);}}/>
      </details>
    </div>
    <div className="ar-line ml-bar">
      <form className="ar-tools" onSubmit={e=>{e.preventDefault();navigate({...filter,q:query.trim(),offset:0});}}>
        <input type="search" aria-label="Rechercher dans la médiathèque" className="ad-input" disabled={!!busy}
          value={query} onChange={event=>setQuery(event.target.value)} placeholder="Prompt, modèle, identifiant…" maxLength={200}/>
        <button type="submit" className="ad-icon" aria-label="Chercher" disabled={!!busy}><Search size={16}/></button>
        <select className="ad-input" aria-label="Visibilité ou état" value={filter.status} disabled={!!busy}
          onChange={event=>navigate({status:event.target.value,q:query.trim(),offset:0})}>
          <option value="">Tous les médias</option><option value="public">Publics</option>
          <option value="private">Privés</option><option value="pending">En cours ou à reprendre</option>
        </select>
        {(filter.q||filter.status)&&<button type="button" disabled={!!busy} onClick={()=>navigate(initial)}>Réinitialiser</button>}
      </form>
      <div className="ar-tools">
        {items.length>0&&<span>{offset+1} – {offset+items.length}</span>}
        <button type="button" aria-label="Actualiser" title="Actualiser" className="ad-icon" disabled={disabled}
          onClick={()=>{setError(null);void load(filter);}}><RefreshCw size={15}/></button>
        <button type="button" aria-label="Page précédente" className="ad-icon" disabled={disabled||!offset}
          onClick={()=>navigate({...filter,offset:Math.max(0,offset-20)})}><ChevronLeft size={16}/></button>
        <button type="button" aria-label="Page suivante" className="ad-icon" disabled={disabled||next===null}
          onClick={()=>navigate({...filter,offset:next??0})}><ChevronRight size={16}/></button>
      </div>
    </div>
    {error&&<p role="alert" className="ar-alert">{error}</p>}
    {notice&&<p role="status" className="ar-note">{notice}</p>}
    {loading?<p className="ar-empty">Chargement de la médiathèque…</p>:!items.length&&!error?
      <p className="ar-empty">{filter.q||filter.status?'Aucune vidéo pour ces filtres.':'La médiathèque est vide.'}</p>:null}
    <div className="ml-results" aria-busy={loading}>
      {!loading&&items.map((item,k)=><LibraryRow key={item.videoId} item={item} busy={busy} preview={()=>setIndex(k)}
        place={()=>place(item)} retry={()=>retry(item)} change={action=>change(item,action)} addHappyWanExample={addHappyWanExample}/>)}
    </div>
    {index!=null&&<MediaPreview items={items} index={index} select={setIndex} close={()=>setIndex(null)} place={place}/>}
    {destination&&<MediaDestinations item={destination} close={()=>setDestination(null)}/>}
  </div>;
}
