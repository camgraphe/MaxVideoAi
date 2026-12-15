'use client';

import { useState, useTransition, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, LayoutGrid, List, Play, X } from 'lucide-react';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { VideoThumbnailEditor } from '@/components/admin/VideoThumbnailEditor.client';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { VideoSeoEditorialEditor } from './VideoSeoEditorialEditor.client';
import { VideoSeoRolloutRemovalButton } from './VideoSeoRolloutRemovalButton.client';
import { VideoSeoChecks } from './VideoSeoChecks';
import { searchInventory,statuses,type SeoItem,type SeoReview } from '../_lib/inventory';

export function VideoSeoInventoryTable({ rows,selectedRow }:{rows:SeoItem[];selectedRow:SeoReview|null}) {
  const router = useRouter();
  const [pending,start] = useTransition();
  const [filter,setFilter] = useState('all');
  const [q,setQ] = useState('');
  const [offset,setOffset] = useState(0);
  const [grid,setGrid] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const filtered = searchInventory(rows,filter,q);
  const limit = grid ? 24 : 50;
  const page = Math.min(Math.floor(offset/limit),Math.max(0,Math.ceil(filtered.length/limit)-1));
  const first = page*limit;
  const displayed = filtered.slice(first,first+limit);
  const position = filtered.findIndex(item=>item.id===selectedRow?.entry.id);
  const turn = (next:number) => { setOffset(next); body.current?.scrollTo(0,0); };
  const show = (id?:string) => start(()=>router.replace(id?'/admin/video-seo?video='+encodeURIComponent(id):'/admin/video-seo',{scroll:false}));
  const visit = (n:number) => { turn(n); show(filtered[n].id); };
  return <section className="vs-table">
    <div className="ar-line">
      <div className="ar-tools">
        <input type="search" className="ad-input" aria-label="Rechercher une fiche vidéo" placeholder="Titre, modèle, mot-clé ou ID"
          value={q} onChange={event=>{setQ(event.target.value);turn(0);}}/>
        <select className="ad-input" aria-label="Filtrer les fiches" value={filter} onChange={event=>{setFilter(event.target.value);turn(0);}}>
          <option value="all">Toutes les fiches</option>
          <option value="issues">Avec blocages</option>
          <option value="candidates">Candidatures</option>
          <option value="eligible">Éligibles</option>
          <option value="archives">Désactivées</option>
        </select>
      </div>
      <div className="ar-tools">
        {!grid && <AdminDensity/>}
        <div className="ad-switch">
          <button type="button" aria-label="Liste" onClick={()=>setGrid(false)} aria-pressed={!grid}><List size={15}/></button>
          <button type="button" aria-label="Grille" onClick={()=>setGrid(true)} aria-pressed={grid}><LayoutGrid size={15}/></button>
        </div>
      </div>
    </div>
    <div ref={body} className="ad-grid vs-scroll" aria-busy={pending}>
      {!displayed.length ? <p className="ar-empty">Aucune fiche pour cette sélection.</p>
        : grid ? <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
          {displayed.map(item=><VideoSeoVideoCard item={item} key={item.id} open={()=>show(item.id)}/>)}
        </div> : <table aria-label="Fiches vidéo">
          <thead><tr><th>Vidéo</th><th>Modèle</th><th>État</th><th>Sitemap</th><th>Contrôles</th>
            <th className="ad-num">Complétude</th><th className="ad-num">Différence</th></tr></thead>
          <tbody>{displayed.map(item=><tr key={item.id} onClick={()=>show(item.id)} data-selected={item.id===selectedRow?.entry.id||undefined}>
            <td><button className="vs-link" type="button" title={item.title}>
              <WatchPreview item={item}/><span>{item.title || item.id}</span></button></td>
            <td>{item.engine}</td>
            <td>{statuses[item.status] ?? item.status}</td>
            <td><StatusPill item={item}/></td>
            <td>{item.technical+item.editorial || '—'}</td>
            <td className="ad-num">{item.completeness}/100</td><td className="ad-num">{item.differentiation}/100</td>
          </tr>)}</tbody>
        </table>}
    </div>
    <div className="ad-pager">
      <span role="status">{pending?'Chargement…':filtered.length?`${first+1}–${first+displayed.length} sur ${filtered.length}`:'0 résultat'}</span>
      <div className="ar-tools">
        <button type="button" className="ad-icon" disabled={!page} aria-label="Page précédente" onClick={()=>turn(first-limit)}><ChevronLeft size={16}/></button>
        <button type="button" className="ad-icon" disabled={first+limit>=filtered.length} aria-label="Page suivante" onClick={()=>turn(first+limit)}><ChevronRight size={16}/></button>
      </div>
    </div>
    {selectedRow && <VideoSeoDetailModal inventory={rows} key={selectedRow.entry.id} row={selectedRow} pending={pending} onClose={()=>show()}
      previous={position>0?()=>visit(position-1):undefined} next={position>=0 && position+1<filtered.length?()=>visit(position+1):undefined}/>}
  </section>;
}

function StatusPill({item}:{item:SeoItem}) {
  return <span className="ad-dot" data-tone={item.sitemap?'good':item.status==='disabled'?undefined:'warn'}>
    {item.sitemap?'Éligible':item.status==='disabled'?'Archive':'Hors sitemap'}
  </span>;
}

function WatchPreview({item}:{item:SeoItem}) {
  return item.thumb ? <Image alt="" src={item.thumb} unoptimized width={192} height={108} loading="lazy" className="object-contain"/>
    : <span aria-hidden className="vs-placeholder"><Play size={14}/></span>;
}

function VideoSeoVideoCard({item,open}:{item:SeoItem;open:()=>void}) {
  return <article className="vs-card">
    <button type="button" onClick={open} title={item.title}>
      <WatchPreview item={item}/><strong>{item.title||item.id}</strong>
      <span><StatusPill item={item}/> · {item.engine}</span>
    </button>
    <VideoSeoRolloutRemovalButton videoId={item.id} title={item.title} seoStatus={item.status} compact/>
  </article>;
}

type DetailProps = {inventory:SeoItem[];row:SeoReview;pending:boolean;onClose:()=>void;previous?:()=>void;next?:()=>void};
function VideoSeoDetailModal({inventory,row,pending,onClose,previous,next}:DetailProps) {
  const [panel,setPanel]=useState('review');
  const [dirty,setDirty]=useState(false);
  const [saving,setSaving]=useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const busy = saving || pending;
  function leave(action?:()=>void) {
    if (!busy && action && (!dirty || window.confirm('Abandonner les modifications de cette fiche ?'))) action();
  }
  useEffect(()=>{
    if (!dirty) return;
    function prevent(event:BeforeUnloadEvent){event.preventDefault();event.returnValue='';}
    window.addEventListener('beforeunload',prevent);
    return ()=>window.removeEventListener('beforeunload',prevent);
  },[dirty]);
  const {dialogRef,onDialogKeyDown}=useAccessibleModal<HTMLElement>({onClose:()=>leave(onClose),closeDisabled:busy});
  return <div className="ad-curtain" onClick={event=>{if(event.target===event.currentTarget)leave(onClose);}}>
    <aside className="ad-drawer vs-review" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="vs-heading"
      ref={dialogRef} onKeyDown={onDialogKeyDown}>
      <header>
        <div><span>{row.entry.engineLabel} · {statuses[row.seoStatus] ?? row.seoStatus}</span>
          <h2 id="vs-heading">{row.editorial?.seoTitle || row.generatedTitle || row.entry.id}</h2></div>
        <button className="ad-icon" disabled={busy || !previous} aria-label="Fiche précédente" onClick={()=>leave(previous)}><ChevronLeft size={16}/></button>
        <button className="ad-icon" disabled={busy || !next} aria-label="Fiche suivante" onClick={()=>leave(next)}><ChevronRight size={16}/></button>
        <button className="ad-icon" disabled={busy} aria-label="Fermer la fiche" onClick={()=>leave(onClose)}><X size={16}/></button>
      </header>
      <div className="vs-tabs ad-switch" role="group" aria-label="Détail vidéo">
        {[['review','Diagnostic'],['content','Texte et SEO'],['image','Vignette']].map(([id,label])=>
          <button type="button" key={id} aria-pressed={panel===id} disabled={busy}
            onClick={()=>{setPanel(id);scroll.current?.scrollTo(0,0);}}>{label}</button>)}
      </div>
      <div className="ad-drawer-body" ref={scroll}>
        {panel==='review' && <>
          <VideoSeoChecks row={row}/>
          {!dirty && <VideoSeoRolloutRemovalButton videoId={row.entry.id} title={row.generatedTitle}
            seoStatus={row.seoStatus} onRemoved={onClose}/>}
        </>}
        <div hidden={panel!=='content'}>
          {row.editorial ? <VideoSeoEditorialEditor inventory={inventory} hasPrompt={row.promptWordCount > 0} editorial={row.editorial} onDirty={setDirty} onSaving={setSaving}/> :
            <p className="ar-note">Aucune fiche éditoriale associée à cette vidéo.</p>}
        </div>
        {panel==='image' && <VideoThumbnailEditor videoId={row.entry.id} title={row.generatedTitle}
          engineLabel={row.video?.engineLabel ?? row.entry.engineLabel} initialThumbUrl={row.video?.thumbUrl ?? null}
          videoUrl={row.video?.videoUrl ?? null} className="max-w-none" onThumbnailUpdated={()=>router.refresh()}/>}
      </div>
    </aside>
  </div>;
}
