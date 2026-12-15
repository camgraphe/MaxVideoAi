'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { authFetch } from '@/lib/authFetch';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import { PublicVideoPicker, type PublicVideoOption } from '@/components/admin/PublicVideoPicker.client';

export function VideoSeoCandidateForm({initialVideoId = '',existing}:{initialVideoId?:string;existing:string[]}) {
  const router = useRouter();
  const [videoId,setVideoId] = useState(initialVideoId);
  const [pending,startTransition] = useTransition();
  const [saving,setSaving] = useState(false);
  const [open,setOpen] = useState(Boolean(initialVideoId));
  const [picker,setPicker] = useState(!initialVideoId);
  const [video,setVideo] = useState<PublicVideoOption|null>(null);
  const [error,setError] = useState('');
  const existingId = existing.includes(videoId.trim());
  const show = (id:string)=>{
    setOpen(false);
    setVideo(null);
    setVideoId('');
    startTransition(()=>router.replace('/admin/video-seo?video='+encodeURIComponent(id),{scroll:false}));
  };
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id=videoId.trim();
    if (saving || pending || !id) return;
    if (existingId) { show(id); return; }
    setSaving(true);
    setError('');
    try {
      const response = await authFetch('/api/admin/video-seo', {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({videoId:id}),
      });
      const json=await response.json().catch(()=>null);
      if (response.status===409 && json?.existing) { show(id); return; }
      if (!response.ok || !json?.ok) throw new Error(json?.error ?? 'Impossible de créer le brouillon.');
      setOpen(false);
      if (id===initialVideoId) startTransition(()=>router.refresh());
      else show(id);
    } catch (reason) {setError(reason instanceof Error ? reason.message : 'Création impossible.');}
    finally {setSaving(false);}
  }
  function close() {
    setOpen(false);
    setError('');
    if (initialVideoId) router.replace('/admin/video-seo',{scroll:false});
  }
  return <>
    <button className="ad-button" data-primary type="button" disabled={pending} onClick={()=>{setPicker(!videoId);setOpen(true);}}>
      <Plus size={16}/>Ajouter une vidéo
    </button>
    {open && <AdminDrawer title="Ajouter une vidéo" onClose={close} busy={saving || pending}>
      {picker ? <>
        <button type="button" className="ad-button" onClick={()=>setPicker(false)}>Saisir un identifiant</button>
        <PublicVideoPicker onCancel={close} onChoose={item=>{setVideo(item);setVideoId(item.id);setError('');setPicker(false);}}/>
      </> : <form onSubmit={submit} className="vs-new">
        <button type="button" className="ad-button" disabled={saving} onClick={()=>setPicker(true)}>Parcourir les vidéos publiques</button>
        {video && <video controls playsInline preload="none" aria-label="Vidéo choisie" poster={video.thumbUrl ?? undefined} src={video.videoUrl ?? undefined}/>}
        <label>Identifiant vidéo<input value={videoId} disabled={saving} maxLength={200} required className="ad-input" onChange={event=>{
          setVideo(null);setVideoId(event.target.value);setError('');
        }}/></label>
        <p className="ar-note">{existingId?'Une fiche existe déjà pour cette vidéo.':'Le brouillon reste hors sitemap jusqu’à l’approbation et la réussite des contrôles.'}</p>
        <button className="ad-button" data-primary type="submit" disabled={!videoId.trim() || saving || pending}>
          {existingId ? 'Ouvrir la fiche' : saving ? 'Création…':'Créer le brouillon'}
        </button>
        {error && <p role="alert" className="ar-alert">{error}</p>}
      </form>}
    </AdminDrawer>}
  </>;
}
