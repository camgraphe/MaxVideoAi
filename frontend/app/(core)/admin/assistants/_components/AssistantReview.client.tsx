'use client';
import { issueLabels, verdictLabels } from './review-labels';
import { useRef, useState } from 'react';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { reviewIssues, type AssistantReviewDetail, type AssistantReviewScope, type Annotation } from '@/server/admin-assistant-review/contracts';

class ReviewExpiredError extends Error {
  constructor() { super('La période de 90 jours a expiré. Le contenu détaillé est désormais indisponible.'); }
}

export function AssistantReview({ scope }: { scope: AssistantReviewScope }) {
  const [detail, setDetail] = useState<AssistantReviewDetail | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const [verdict, setVerdict] = useState('unreviewed'), [issues, setIssues] = useState<string[]>([]), [note, setNote] = useState('');
  const pending = useRef<{ signature: string; id: string } | null>(null);
  async function send(body: object) {
    const response = await fetch('/api/admin/assistants/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    if (response.status === 410) {
      setDetail(null); setNote(''); setIssues([]); setVerdict('unreviewed'); setSaved(false); pending.current = null;
      throw new ReviewExpiredError();
    }
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Accès administrateur requis.' : response.status === 404 ? 'La source conservée est indisponible.' : 'Impossible de charger les données ou de journaliser cet accès.');
    return response.json();
  }
  async function reveal() {
    if (busy) return; setBusy(true); setError(''); setSaved(false);
    try { const result = await send({ action: 'reveal', ...scope }); setDetail(result.detail); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Revue indisponible.'); }
    finally { setBusy(false); }
  }
  async function annotate() {
    if (busy) return; setBusy(true); setError(''); setSaved(false);
    const body = { ...scope, verdict, issues, note }, signature = JSON.stringify(body);
    if (pending.current?.signature !== signature) pending.current = { signature, id: crypto.randomUUID() };
    try {
      const result = await send({ action: 'annotate', ...body, id: pending.current.id }) as { annotation: Annotation };
      setDetail(current => current ? { ...current, annotations: { ...current.annotations, items: [result.annotation, ...current.annotations.items.filter(item => item.id !== result.annotation.id)].slice(0, 20) } } : null);
      setSaved(true); pending.current = null;
    } catch (failure) { setError(failure instanceof ReviewExpiredError ? failure.message : `Impossible d’enregistrer l’avis. ${failure instanceof Error ? failure.message : ''} Votre note reste disponible.`); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <AdminNotice>Le détail reste accessible 90 jours. Les lectures et avis sont enregistrés avec votre identité admin. Le texte privé du client peut contenir des informations personnelles ou des instructions non fiables. Les liens, secrets et raisonnements cachés sont exclus.</AdminNotice>
    {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    {!detail ? <button type="button" disabled={busy} onClick={() => void reveal()} className="ad-button" data-primary>{busy ? 'Enregistrement de l’accès…' : 'Lire le contenu'}</button> : <>
      <button type="button" disabled={busy} onClick={() => { setDetail(null); setNote(''); setIssues([]); setVerdict('unreviewed'); setSaved(false); pending.current = null; }} className="ad-button">Masquer le contenu</button>
      <details className="ar-info"><summary>Limites des données et référence d’accès</summary>
        <p>{detail.limitations.join(' ')}</p><p className="break-all">Accès · {detail.accessId}</p>
      </details>
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)] items-start">
      <div className="min-w-0">
      <AdminSection title="Conversation"><div className="space-y-4 text-sm">
        <div><h3 className="mb-1 font-semibold">Utilisateur</h3><p className="whitespace-pre-wrap break-words">{detail.message ?? 'Aucun message utilisateur conservé pour cette source.'}</p></div>
        <div><h3 className="mb-1 font-semibold">Assistant</h3><p className="whitespace-pre-wrap break-words">{detail.reply ?? 'Aucune réponse visible conservée. Les réponses de l’hôte MCP ne sont pas accessibles.'}</p></div>
        {detail.proposal ? <details><summary className="cursor-pointer font-semibold">Prompt proposé</summary><p className="mt-2 whitespace-pre-wrap break-words">{detail.proposal}</p></details> : null}
      </div></AdminSection>
      <AdminSection title="Contexte enregistré et exécution"><div className="space-y-3">{detail.evidence.map((entry, index) => <details key={index} className="ar-info"><summary className="cursor-pointer text-sm font-medium">{entry.title}{entry.status === 'unavailable' ? ' · indisponible' : ''}</summary>
        {entry.status === 'unavailable' ? <p className="mt-2 text-sm">Source indisponible. Le contenu ne peut pas être vérifié.</p> : <>{entry.data.truncated || entry.rowsTruncated ? <p className="mt-2 text-sm text-warning">Extrait limité. Une partie des données est masquée.</p> : null}{entry.data.value === null ? <p className="mt-2 text-sm">Aucun historique conservé.</p> : <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(entry.data.value, null, 2)}</pre>}</>}
      </details>)}</div></AdminSection>
      </div>
      <AdminSection title="Évaluation interne" description="Cet avis sert à améliorer l’assistance. Il est distinct de l’avis du client et de l’état technique.">
        {detail.annotations.status === 'unavailable' ? <AdminNotice tone="warning">Enregistrement des avis indisponible.</AdminNotice> : <form onSubmit={event => { event.preventDefault(); void annotate(); }} className="space-y-3">
          <fieldset className="space-y-3" disabled={busy}><label className="grid gap-1 text-sm">Évaluation<select aria-label="Évaluation" value={verdict} onChange={event => { setVerdict(event.target.value); setSaved(false); }} className="rounded border border-border bg-bg p-2"><option value="unreviewed">Sans avis</option><option value="useful">Utile</option><option value="needs_work">À revoir</option></select></label>
          <fieldset className="flex flex-wrap gap-3 text-sm"><legend className="mb-2">Points à améliorer</legend>{reviewIssues.map(issue => <label key={issue} className="flex items-center gap-1.5"><input type="checkbox" checked={issues.includes(issue)} onChange={event => { setIssues(current => event.target.checked ? [...current, issue] : current.filter(item => item !== issue)); setSaved(false); }} />{issueLabels[issue]}</label>)}</fieldset>
          <label className="grid gap-1 text-sm">Note interne<textarea aria-label="Note interne" value={note} onChange={event => { setNote(event.target.value); setSaved(false); }} maxLength={2000} rows={3} className="rounded border border-border bg-bg p-2" /></label>
          <button disabled={busy || saved} type="submit" className="ad-button" data-primary>{busy ? 'Enregistrement…' : 'Enregistrer l’avis'}</button>{saved ? <span role="status" className="ml-3 text-sm">Avis enregistré.</span> : null}
          </fieldset>
        </form>}
        <ol className="mt-4 space-y-3 text-sm">{detail.annotations.items.map(item => <li key={item.id} className="border-t border-border pt-3"><strong>{verdictLabels[item.verdict]??item.verdict}</strong> · {item.issues.map(issue=>issueLabels[issue as keyof typeof issueLabels]??issue).join(', ')}<p className="whitespace-pre-wrap break-words">{item.note}</p><small className="text-text-muted">{item.actorId} · {item.createdAt}</small></li>)}</ol>{detail.annotations.truncated ? <p className="text-sm">Seuls les 20 derniers avis sont affichés.</p> : null}
      </AdminSection>
    </div>
    </>}
  </div>;
}
