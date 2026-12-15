'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminServiceNotice } from '@/server/app-settings';
import { SERVICE_NOTICE_POLLING_INTERVAL_MS } from '@/lib/service-notice-polling';

type Operation = 'publish' | 'withdraw' | 'save' | 'erase';
const actions: Record<Operation, string> = {
  publish: 'Publier', withdraw: 'Retirer la bannière', save: 'Enregistrer le brouillon', erase: 'Effacer le brouillon',
};
const descriptions: Record<Operation, string> = {
  publish: 'Ce texte sera visible sur le site et dans l’espace de création.',
  withdraw: 'Le message disparaîtra du site. Le texte en cours sera conservé en brouillon.',
  save: 'Seuls les administrateurs pourront lire le brouillon.',
  erase: 'Le texte enregistré sera effacé.',
};
const results: Record<Operation, string> = {
  publish: 'Bannière publiée.', withdraw: 'Bannière retirée. Brouillon conservé.',
  save: 'Brouillon enregistré.', erase: 'Brouillon effacé.',
};

export function ServiceNoticeForm({ initialNotice }: { initialNotice: AdminServiceNotice }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialNotice);
  const [text, setText] = useState(initialNotice.message);
  const [confirm, setConfirm] = useState<Operation | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const message = text.trim();
  const dirty = saved.message !== message;

  async function submit(action: Operation) {
    if (busy) return;
    if (action !== 'save' && action !== confirm) {
      setError('');
      setSuccess('');
      setConfirm(action);
      return;
    }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/service-notice', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: action === 'publish', message: action === 'erase' ? '' : message || saved.message, revision: saved.revision }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 409) setConflict(true);
      if (!response.ok || !data?.ok || !data.notice) throw new Error(data?.error || 'Enregistrement impossible.');
      setSaved(data.notice);
      setText(data.notice.message);
      setSuccess(results[action]);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La connexion a échoué. Votre texte est conservé.');
    } finally {
      setConfirm(null);
      setBusy(false);
    }
  }

  return <>
    <div className="ar-line mb-4 text-sm">
      <span className="ad-dot" data-tone={saved.enabled ? 'warn' : undefined}>
        {saved.enabled ? 'Bannière en ligne' : saved.message ? 'Brouillon privé' : 'Aucune bannière en ligne'}
      </span>
      <span className="ar-note">Les onglets déjà ouverts se mettent à jour toutes les {SERVICE_NOTICE_POLLING_INTERVAL_MS / 60_000} minutes.</span>
    </div>
    <div className="ar-two">
      <section>
        <div className="ar-line mb-2">
          <h2><label htmlFor="notice-message">Texte du message</label></h2>
          <span className="ar-note">{text.length} / 500</span>
        </div>
        <textarea id="notice-message" className="ad-input !block !h-auto w-full !whitespace-pre-wrap py-3"
          value={text} maxLength={500} rows={5} disabled={busy}
          placeholder="Indique ce qui est touché et la prochaine mise à jour prévue."
          onChange={event => {
            setText(event.currentTarget.value);
            setConfirm(null);
            setSuccess('');
            if (!conflict) setError('');
          }}/>
        <div className="ar-title-actions mt-3">
          {confirm ? <>
            <p className="ar-alert w-full" role="status">{descriptions[confirm]}</p>
            <button type="button" className="ad-button" data-primary disabled={busy}
              onClick={() => submit(confirm)}>{busy ? 'Enregistrement…' : 'Confirmer'}</button>
            <button type="button" className="ad-button" disabled={busy} onClick={() => setConfirm(null)}>Annuler</button>
          </> : <>
            <button type="button" className="ad-button" data-primary onClick={() => submit('publish')}
              disabled={busy || conflict || !message || (saved.enabled && !dirty)}>{saved.enabled ? 'Publier la modification' : actions.publish}</button>
            {saved.enabled ?
              <button type="button" className="ad-button" disabled={busy || conflict}
                onClick={() => submit('withdraw')}>{actions.withdraw}</button>
              : <>
                <button type="button" className="ad-button" disabled={busy || conflict || !message || !dirty}
                  onClick={() => submit('save')}>{actions.save}</button>
                {saved.message && <button type="button" className="ad-button" disabled={busy || conflict}
                  onClick={() => submit('erase')}>{actions.erase}</button>}
              </>}
            {dirty && !conflict && <button type="button" className="text-sm underline" disabled={busy} onClick={() => {
              setText(saved.message); setError(''); setSuccess('');
            }}>Annuler la saisie</button>}
          </>}
        </div>
        {success && <p className="mt-3 text-sm text-success" role="status">{success}</p>}
        {error && <p className="ar-alert mt-3" role="alert">{error}</p>}
        {conflict && <button type="button" className="ad-button mt-2" onClick={async () => {
          try {
            setBusy(true);
            const response = await fetch('/api/admin/service-notice', { cache: 'no-store' });
            if (!response.ok) throw new Error();
            setSaved(await response.json());
            setError('');
            setConflict(false);
            setSuccess('Version actuelle rechargée. Le texte saisi est conservé pour comparaison.');
            router.refresh();
          } catch {
            setError('Impossible de récupérer la version actuelle.');
          } finally {
            setBusy(false);
          }
        }} disabled={busy}>Recharger sans perdre ma saisie</button>}
      </section>
      <section>
        <h2>Aperçu de la bannière</h2>
        {message ? <p className="break-words border-b border-warning-border bg-warning-bg px-4 py-2 text-center text-sm font-medium text-warning">{message}</p>
          : <p className="ar-note">Le texte apparaîtra ici pendant la saisie.</p>}
        {dirty && saved.message ? <>
          <h3 className="mt-4">{saved.enabled ? 'Actuellement en ligne' : 'Brouillon enregistré'}</h3>
          <p className="break-words text-sm">{saved.message}</p>
        </> : null}
        {dirty && <p className="ar-note mt-3">Modification non enregistrée.</p>}
      </section>
    </div>
  </>;
}
