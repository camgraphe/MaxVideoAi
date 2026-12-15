'use client';
import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';

export function CorrectionForm({articleId,version,digest,locale,blocks,queued}:{
  articleId:string; version:number; digest:string; locale:string; blocks:Array<{id:string;heading?:string}>; queued:boolean;
}) {
  const router = useRouter();
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const request = useRef<{key:string;id:string}|null>(null);
  return <form onSubmit={async event=>{
    event.preventDefault();
    if (busy) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const blockId = String(form.get('blockId')??'');
    const message = String(form.get('message')??'').trim();
    if (message.length<8) { setStatus('Précise la modification en huit caractères au moins.'); return; }
    if (queued && !window.confirm('Cette correction annulera la publication en attente. Continuer ?')) return;
    const key = JSON.stringify([blockId,message]);
    if (request.current?.key!==key) request.current = {key,id:crypto.randomUUID()};
    setBusy(true);
    setStatus('');
    try {
      const response = await fetch(`/api/admin/editorial/${articleId}/corrections`, {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version,digest,locale,requestId:request.current.id,message,...(blockId?{blockId}:{})}),
      });
      if (!response.ok) { setStatus('Demande refusée. Vérifie la version et l’état de publication.'); return; }
      request.current = null;
      element.reset();
      setStatus('Demande enregistrée. La prochaine version devra être relue.');
      router.refresh();
    } catch { setStatus('Connexion interrompue. Réessaie avec la même demande.'); }
    finally { setBusy(false); }
  }}>
    <label>Partie à corriger ({locale.toUpperCase()})
      <select className="ad-input" name="blockId" disabled={busy}>
        <option value="">Article entier</option>
        {blocks.map(block=><option key={block.id} value={block.id}>{block.heading??block.id}</option>)}
      </select>
    </label>
    <label>Modification souhaitée<textarea name="message" required minLength={8} maxLength={3000} disabled={busy}/></label>
    <button disabled={busy} className="ad-button" type="submit">{busy?'Enregistrement…':'Enregistrer la demande'}</button>
    <p role="status">{status}</p>
  </form>;
}
