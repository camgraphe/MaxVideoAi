'use client';

import { useState } from 'react';
import { ChevronDown, Link2, Trash2 } from 'lucide-react';
import { REVIEWED_HAPPYWAN_EXAMPLE, type MarketingMediaItem } from '@/lib/marketing-media';
import { MediaCover, MediaLinks } from './MediaPreview.client';

const states={copying:'Copie en cours',ready:'Disponible',failed:'Copie incomplète',deleting:'Suppression incomplète',deleted:'Supprimée'};
const day=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Madrid'});

export function LibraryRow({item,busy,preview,place,retry,change,addHappyWanExample}:{
  item:MarketingMediaItem;busy:string|null;preview:()=>void;place:()=>void;retry:()=>void;
  change:(value:'visibility'|'delete')=>Promise<void>;addHappyWanExample:()=>Promise<void>;
}) {
  const [confirm,setConfirm]=useState<'visibility'|'delete'|null>(null);
  const ready=item.state==='ready';
  const visible=item.visibility==='public';
  const removable=!item.placements.length&&!item.copyActive;
  const again=item.state==='failed'||item.state==='copying'&&!item.copyActive;
  const legacy=item.videoId===REVIEWED_HAPPYWAN_EXAMPLE.videoId&&item.sourceKind==='fal'&&ready&&visible&&item.indexable;
  const label=visible?'Rendre privée':'Publier sur le site';
  const details=item.placements.length+' emplacement'+(item.placements.length===1?'':'s');
  return <article className="ml-row">
    <div className="ml-main">
      <button type="button" onClick={preview} disabled={!item.videoUrl} aria-label={'Prévisualiser '+item.engineLabel}>
        <MediaCover item={item}/>
      </button>
      <div className="ml-info">
        <span><strong>{item.engineLabel||'Vidéo'}</strong>
          <span className="ad-dot" data-tone={ready?(visible?'good':undefined):'warn'}>{ready?visible?'Publique':'Privée':states[item.state]}</span></span>
        <span title={item.prompt}>{item.prompt||'Sans prompt'}</span>
        <small title={item.videoId}>{item.videoId} · {day.format(new Date(item.createdAt))} · {(item.sizeBytes/1048576).toLocaleString('fr-FR',{maximumFractionDigits:1})} Mo</small>
      </div>
      <div className="ml-actions">
        {ready && <>
          {visible&&item.indexable&&<button type="button" className="ad-button" data-primary onClick={place} disabled={!!busy}>Placer</button>}
          <button type="button" className="ad-button" disabled={!!busy} onClick={()=>setConfirm('visibility')}>{label}</button>
        </>}
        {again && (item.sourceKind==='byteplus'?<span>Réessayez avec le manifeste BytePlus d’origine.</span>:
          <button className="ad-button" type="button" disabled={!!busy} onClick={retry}>
            {item.sourceKind==='import'||item.sourceKind==='fal'?'Réessayer l’import':'Réessayer la copie'}</button>)}
        <button className="ad-icon" type="button" disabled={!!busy||!removable} onClick={()=>setConfirm('delete')}
          aria-label={item.state==='deleting'?'Réessayer la suppression':'Supprimer la copie'}
          title={removable?'Supprimer la copie':'Retirez la vidéo de tous ses emplacements et dépubliez-la avant suppression.'}><Trash2 size={15}/></button>
      </div>
    </div>
    <div className="ml-secondary">
      <details>
        <summary><Link2 size={14}/>{details}<ChevronDown size={13}/></summary>
        <MediaLinks item={item}/>
      </details>
      {ready && <a href={'/app?from='+encodeURIComponent(item.videoId)}>Reprendre les réglages</a>}
      {ready && visible && <a href={'/admin/video-seo?videoId='+encodeURIComponent(item.videoId)}>Fiche vidéo</a>}
      {legacy && <button type="button" disabled={!!busy} onClick={()=>void addHappyWanExample()}>
        {busy==='happywan-placement'?'Ajout…':'Ajouter à HappyWan Examples'}
      </button>}
    </div>
    {item.error && <p className="ar-alert">{item.error}</p>}
    {confirm && <div className="ml-confirm">
      <span>{confirm==='delete'?'Supprimer la copie du site ? L’original personnel sera conservé.':visible?
        'Retirer cette vidéo du site ? Ses emplacements peuvent être affectés.':'Publier cette vidéo avec ses réglages et ses références ? L’approbation SEO reste séparée.'}</span>
      <button type="button" className="ad-button" disabled={!!busy} onClick={()=>setConfirm(null)}>Annuler</button>
      <button type="button" className="ad-button" data-primary disabled={!!busy||(confirm==='delete'&&!removable)}
        onClick={()=>{void change(confirm);setConfirm(null);}}>{confirm==='delete'?'Confirmer la suppression':'Confirmer'}</button>
    </div>}
  </article>;
}
