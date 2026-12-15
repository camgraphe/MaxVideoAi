'use client';

import Image from 'next/image';
import { useState } from 'react';
import { AdminDrawer } from './AdminDrawer.client';
import { PublicVideoPicker, type PublicVideoOption } from './PublicVideoPicker.client';
import { authFetch } from '@/lib/authFetch';

type Slot = {
  sectionId:string | null; key:string; title:string; subtitle:string; videoId:string | null;
  type:'hero'|'gallery'; video:PublicVideoOption | null;
};

function SlotEditor({ slot, onClose, onSaved }: { slot:Slot; onClose:()=>void; onSaved:(item:Slot)=>void }) {
  const [form,setForm] = useState(slot);
  const [choosing,setChoosing] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const dirty = form.title !== slot.title || form.subtitle !== slot.subtitle || form.videoId !== slot.videoId;
  async function save() {
    if (busy || !dirty) return;
    if (slot.videoId && !form.videoId && !window.confirm('Retirer la vidéo de cet ancien emplacement ?')) return;
    setError('');
    setBusy(true);
    try {
      const url = '/api/admin/homepage' + (slot.sectionId ? '/' + encodeURIComponent(slot.sectionId) : '');
      const changes = {
        ...(slot.sectionId ? {} : { key:slot.key, type:'hero' }),
        ...(slot.videoId === form.videoId ? {} : { videoId:form.videoId }),
        title:form.title.trim() || null, subtitle:form.subtitle.trim() || null,
      };
      const response = await authFetch(url, {
        method:slot.sectionId ? 'PUT' : 'POST',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(changes),
      });
      const { section,ok } = await response.json();
      if (!response.ok || !ok || !section?.id || section.videoId !== form.videoId)
        throw new Error('Cet emplacement a changé ou la vidéo est indisponible. Recharge la page pour vérifier son état.');
      onSaved({ ...form, sectionId:section.id, title:section.title ?? '', subtitle:section.subtitle ?? '' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Échec de l’enregistrement.');
      setBusy(false);
    }
  }
  function close() {
    if (choosing) setChoosing(false);
    else if (!dirty || window.confirm('Abandonner les modifications de cet emplacement ?')) onClose();
  }
  return <AdminDrawer title={choosing ? 'Choisir une vidéo publique' : 'Ancien emplacement'} subtitle={slot.key} busy={busy} onClose={close}>
    {choosing ? <PublicVideoPicker onCancel={()=>setChoosing(false)} onChoose={video=>{
      setForm({ ...form, videoId:video.id, video });
      setChoosing(false);
    }}/> : <div className="ha-form">
      <p className="ar-note">Ces données sont conservées dans l’ancienne configuration. Le film et les vidéos de l’accueil restent inchangés.</p>
      {form.video?.videoUrl ? <video key={form.video.id} src={form.video.videoUrl} poster={form.video.thumbUrl ?? undefined}
        className="ha-video" aria-label="Vidéo associée" preload="none" controls playsInline/> : null}
      <p className="ar-note">{form.video?.engineLabel ?? (form.videoId ? 'Vidéo indisponible' : 'Emplacement libre')} {form.videoId ?? ''}</p>
      <div className="ar-tools">
        <button type="button" className="ad-button" disabled={busy} onClick={()=>setChoosing(true)}>{form.videoId ? 'Remplacer' : 'Choisir une vidéo'}</button>
        {form.videoId && <button type="button" className="ad-button" disabled={busy} onClick={()=>setForm({...form,videoId:null,video:null})}>Retirer la vidéo</button>}
      </div>
      <label>Titre<input className="ad-input" maxLength={300} value={form.title} disabled={busy} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label>Sous-titre<input className="ad-input" maxLength={500} value={form.subtitle} disabled={busy} onChange={e=>setForm({...form,subtitle:e.target.value})}/></label>
      {error && <p role="alert" className="ar-alert">{error}</p>}
      <div className="ar-tools">
        <button type="button" className="ad-button" disabled={busy} onClick={close}>Annuler</button>
        <button type="button" className="ad-button" data-primary disabled={busy || !dirty} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer dans les archives'}</button>
      </div>
    </div>}
  </AdminDrawer>;
}

export function HomepageVideoManager({initialHero,gallery}:{initialHero:Slot[];gallery:Slot[]}) {
  const [hero,setHero] = useState(initialHero);
  const [slot,setSlot] = useState<Slot|null>(null);
  const [message,setMessage] = useState('');
  return <>
    {message && <p role="status">{message}</p>}
    <ul className="ha-archive">
      {[...hero,...gallery].map(item=><li key={item.key}>
        {item.video?.thumbUrl ? <Image alt="" width={76} height={43} unoptimized src={item.video.thumbUrl}/> : <span aria-hidden>—</span>}
        <span><strong>{item.title || 'Sans titre'}</strong><small>{item.key} · {item.video?.engineLabel || (item.videoId ? 'Média indisponible' : 'Vide')}</small></span>
        {item.type === 'hero' ? <button className="ad-button" type="button" aria-label={'Modifier '+item.key}
          onClick={()=>{setSlot(item);setMessage('');}}>Modifier</button> : <small>Archive</small>}
      </li>)}
    </ul>
    {slot && <SlotEditor slot={slot} onClose={()=>setSlot(null)} onSaved={item=>{
      setHero(previous=>previous.map(entry=>entry.key===item.key ? item : entry));
      setSlot(null);
      setMessage(`Emplacement ${item.key} enregistré dans les archives.`);
    }}/>}
  </>;
}
