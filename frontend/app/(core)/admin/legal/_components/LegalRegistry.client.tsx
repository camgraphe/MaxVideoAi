'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { safeDocumentUrl, type DocumentRecord } from '@/lib/admin/legal-document';
import { documentLabel } from '../_lib/labels';

const date = new Intl.DateTimeFormat('fr-FR', { timeZone:'UTC', dateStyle:'medium', timeStyle:'short' });
function formatDate(value: string | null) {
  return value ? date.format(new Date(value)) : '—';
}

export function LegalRegistry({ documents, reconsent }: {
  documents: DocumentRecord[]; reconsent: {mode:string; graceDays:number};
}) {
  const [selected, select] = useState<DocumentRecord | null>(null);
  const [updated, setUpdated] = useState<DocumentRecord | null>(null);
  const router = useRouter();
  return <>
    <div className="ad-grid">
      <table aria-label="Registre des documents">
        <thead><tr><th>Document</th><th>Version</th><th>Publication · UTC</th><th>Titre public</th><th aria-label="Actions"/></tr></thead>
        <tbody>
          {documents.map(doc => <tr key={doc.key}>
            <td><button className="font-semibold" type="button" onClick={() => select(doc)}>{documentLabel(doc.key)}</button></td>
            <td>{doc.version}</td>
            <td>{formatDate(doc.publishedAt)}</td>
            <td>{safeDocumentUrl(doc.url) ? <a href={doc.url} target="_blank" rel="noopener noreferrer">{doc.title} ↗</a> : doc.title}</td>
            <td className="ad-num">
              <Link className="mr-4" href={`/admin/legal/export?doc=${doc.key}`}>Consentements</Link>
              <button type="button" aria-label={'Modifier · '+documentLabel(doc.key)} onClick={() => select(doc)}>Modifier</button>
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {updated && <p className="mt-3 text-sm text-success" role="status">{documentLabel(updated.key)} · version {updated.version} enregistrée.</p>}
    <div className="ar-two mt-7">
      <ReportRows title="Nouvelle demande d’accord" rows={[
        ['Mode', reconsent.mode === 'hard' ? 'Blocage immédiat' : 'Délai de grâce'],
        ...(reconsent.mode !== 'hard' ? [['Délai configuré',reconsent.graceDays+' j'] as [string,string]] : []),
        ['Documents chargés',documents.length+' / 3'],
      ]} description="Le comportement dépend de la version déjà acceptée et des règles propres au document."/>
      <section>
        <h2>Historique</h2>
        <p className="ar-note">Une modification de version peut déclencher une nouvelle demande d’accord. La modification du registre ne réécrit pas le texte de la page publique.</p>
        <Link className="inline-block mt-3 text-sm" href="/admin/audit?action=LEGAL_DOCUMENT_UPDATE">Voir les modifications consignées →</Link>
      </section>
    </div>
    {selected && <DocumentEditor document={selected} close={() => select(null)}
      saved={doc => { setUpdated(doc); select(null); router.refresh(); }}/>}
  </>;
}

function DocumentEditor({ document: original, close, saved }: {
  document: DocumentRecord; close: () => void; saved: (doc: DocumentRecord) => void;
}) {
  const [version, setVersion] = useState(original.version);
  const [title, setTitle] = useState(original.title);
  const [url, setUrl] = useState(original.url);
  const [published, setPublished] = useState(original.publishedAt?.slice(0,19) ?? '');
  const [step, setStep] = useState<'edit'|'check'|'discard'>('edit');
  const [busy, setBusy] = useState(false);
  const [error,setError] = useState('');
  const changedDate = published !== original.publishedAt?.slice(0,19);
  const dirty = changedDate || version !== original.version || title !== original.title || url !== original.url;
  const valid = title.trim() && version.trim() && safeDocumentUrl(url.trim()) && published && Number.isFinite(Date.parse(published+'Z'));
  const publishedAt = changedDate && valid ? new Date(published+'Z').toISOString() : original.publishedAt;
  const dismiss = () => {
    if (busy) return;
    if (step === 'check' || step === 'discard') setStep('edit');
    else if (dirty) setStep('discard');
    else close();
  };
  async function save() {
    if (step !== 'check' || !valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/legal/documents/'+original.key, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ version, title, url, publishedAt, previous:original }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok || !data.document) throw new Error(data?.error || 'Enregistrement impossible.');
      saved(data.document);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Enregistrement impossible.');
      setBusy(false);
    }
  }
  return <AdminDrawer title={documentLabel(original.key)} subtitle="Registre des documents" onClose={dismiss} busy={busy}>
    {step === 'discard' ? <>
      <h3>Abandonner les modifications en cours ?</h3>
      <div className="ad-filter">
        <button type="button" className="ad-button" onClick={() => setStep('edit')}>Reprendre</button>
        <button type="button" className="ad-button" onClick={close}>Abandonner</button>
      </div>
    </> : step === 'check' ? <>
      <h3>Vérifier la modification</h3>
      <dl>
        <dt>Version</dt><dd>{original.version} → {version.trim()}</dd>
        <dt>Titre public</dt><dd>{title}</dd>
        <dt>Adresse</dt><dd>{url}</dd>
        <dt>Date · UTC</dt><dd>{formatDate(publishedAt)}</dd>
      </dl>
      {version.trim() !== original.version && <p className="ar-alert mt-4">Cette nouvelle version peut demander aux utilisateurs de confirmer à nouveau leur accord.</p>}
      <div className="ad-filter mt-4">
        <button type="button" className="ad-button" data-primary disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Confirmer la modification'}</button>
        <button type="button" className="ad-button" disabled={busy} onClick={dismiss}>Retour</button>
      </div>
      {error && <p className="ar-alert mt-3" role="alert">{error}</p>}
    </> : <form className="grid gap-4 text-sm" onSubmit={event => {
      event.preventDefault();
      if (valid && dirty) {setError(''); setStep('check');}
    }}>
      <label>Version<input className="ad-input w-full mt-1" required maxLength={160} value={version} onChange={event => setVersion(event.target.value)}/></label>
      <label>Titre public<input className="ad-input w-full mt-1" required maxLength={500} value={title} onChange={event => setTitle(event.target.value)}/></label>
      <label>Adresse publique<input className="ad-input w-full mt-1" required maxLength={2048} value={url} onChange={event => setUrl(event.target.value)}/></label>
      {!safeDocumentUrl(url.trim()) && <p className="ar-alert">Entrez un chemin du site commençant par / ou une adresse HTTPS.</p>}
      <label>Publication · UTC<input className="ad-input w-full mt-1" required type="datetime-local" step="1" value={published} onChange={event => setPublished(event.target.value)}/></label>
      <div className="ad-filter">
        <button type="submit" className="ad-button" data-primary disabled={!valid || !dirty}>Vérifier</button>
        <button type="button" className="ad-button" onClick={dismiss}>Annuler</button>
      </div>
    </form>}
  </AdminDrawer>;
}
