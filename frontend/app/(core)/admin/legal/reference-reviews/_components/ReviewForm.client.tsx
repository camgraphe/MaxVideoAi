'use client';

import { useState } from 'react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import type { ReviewRow } from '@/server/reference-rights-review';
import { labels } from '../_lib/review';
import { appendReview } from '../actions';

type Draft = { kind:ReviewRow['kind']; caseRef:string; jobId:string; assetId:string };

export function ReviewForm({ userId, initial }: {userId:string; initial: Draft}) {
  const [values,setValues] = useState(initial);
  const [id,setId] = useState('');
  const [busy,setBusy] = useState(false);
  const [warning,setWarning] = useState('');
  const [status,setStatus] = useState('');
  const rights = values.kind.startsWith('rights_');
  const needsMedia = rights && !values.jobId.trim() && !values.assetId.trim();
  function update(patch: Partial<Draft>) {
    setValues(fields => ({...fields,...patch}));
    setStatus('');
    setWarning('');
    setId('');
  }
  async function save() {
    if (!id || busy) return;
    const form = new FormData();
    for (const [key,value] of Object.entries(values)) form.set(key,value.trim());
    form.set('eventId',id);
    form.set('userId',userId);
    setBusy(true);
    setWarning('');
    try {
      const result = await appendReview(form);
      if (!result.ok) setWarning(result.error ?? 'Vérifiez les identifiants.');
      else {
        setStatus('Événement enregistré pour le dossier '+values.caseRef+'.');
        setId('');
      }
    } catch {
      setWarning('Connexion interrompue. Réessayez sans quitter cette fenêtre.');
    } finally { setBusy(false); }
  }
  return <section>
    <h2>Consigner une vérification</h2>
    <form className="grid gap-3 text-sm" onSubmit={event => {
      event.preventDefault();
      if (!needsMedia && !busy) setId(crypto.randomUUID());
    }}>
      <label>Événement<select className="ad-input w-full mt-1" value={values.kind}
        onChange={event => update({kind:event.target.value as Draft['kind']})}>
        {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Référence du dossier privé<input required pattern={'[A-Za-z0-9][A-Za-z0-9._\\/\\-]{0,119}'} maxLength={120}
        value={values.caseRef} className="ad-input w-full mt-1" onChange={event => update({caseRef:event.target.value})}/></label>
      <p className="ar-note">Saisis uniquement l’identifiant du dossier. Les justificatifs restent dans l’espace privé.</p>
      <label>Identifiant de génération<input value={values.jobId} maxLength={200} className="ad-input w-full mt-1"
        onChange={event => update({jobId:event.target.value})}/></label>
      <label>Identifiant du média<input value={values.assetId} placeholder="ma_…" className="ad-input w-full mt-1"
        onChange={event => update({assetId:event.target.value})}/></label>
      {needsMedia && <p className="ar-note">Une génération ou un média est requis pour ce type de vérification.</p>}
      <div><button type="submit" className="ad-button" data-primary disabled={busy || needsMedia || !!status}>Vérifier la saisie</button></div>
      {status && <p role="status" className="text-success">{status}</p>}
    </form>
    {id && <AdminDrawer title="Confirmer l’événement" subtitle="Droits des médias" busy={busy} onClose={() => setId('')}>
      <dl>
        <dt>Compte</dt><dd>{userId}</dd>
        <dt>Dossier</dt><dd>{values.caseRef}</dd>
        <dt>Décision</dt><dd>{labels[values.kind]}</dd>
        <dt>Génération</dt><dd>{values.jobId || '—'}</dd>
        <dt>Média</dt><dd>{values.assetId || '—'}</dd>
      </dl>
      <p className="ar-note my-4">Cette opération ajoute une entrée à l’historique. La visibilité du média reste inchangée.</p>
      {warning && <p className="ar-alert mb-3" role="alert">{warning}</p>}
      <div className="ad-filter">
        <button type="button" className="ad-button" data-primary disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer l’événement'}</button>
        <button type="button" className="ad-button" disabled={busy} onClick={() => setId('')}>Annuler</button>
      </div>
    </AdminDrawer>}
  </section>;
}
