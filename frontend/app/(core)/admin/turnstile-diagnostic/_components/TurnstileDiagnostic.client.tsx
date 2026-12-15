'use client';

import { useCallback, useRef, useState } from 'react';
import { TurnstileChallenge } from '@/components/ui/TurnstileChallenge';

type DiagnosticRequest = {
  captchaToken: string;
  captchaSiteKey?: string;
  mode: 'hosted' | 'express_checkout';
};

export function TurnstileDiagnostic({ activeSiteKey, widgets }: {
  activeSiteKey: string;
  widgets: Array<{ generation: string; siteKey: string }>;
}) {
  // Retain the rendered widget identity when a tab outlives a deployment.
  const [siteKey, setSiteKey] = useState(activeSiteKey);
  const [legacyPayload, setLegacyPayload] = useState(false);
  const [mode, setMode] = useState<DiagnosticRequest['mode']>('hosted');
  const [loaded, setLoaded] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState(false);
  const [pending, setPending] = useState(false);
  const [canReplay, setCanReplay] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const inFlight = useRef(false);
  // Tokens stay in this tab's memory only; never render or persist them.
  const lastRequest = useRef<DiagnosticRequest | null>(null);
  const onToken = useCallback((value: string | null) => { setToken(value); setCaptchaError(false); }, []);
  const onError = useCallback(() => { setToken(null); setCaptchaError(true); }, []);

  function newChallenge() {
    setToken(null);
    setCaptchaError(false);
    setResult(null);
    setGeneration(value => value + 1);
    setLoaded(true);
  }

  async function submit(replay = false) {
    if (inFlight.current) return;
    const payload = replay ? lastRequest.current : token ? {
      captchaToken: token, mode, ...(legacyPayload ? {} : { captchaSiteKey: siteKey }),
    } : null;
    if (!payload) return;
    inFlight.current = true;
    setPending(true);
    setResult(null);
    setToken(null);
    lastRequest.current = payload;
    setCanReplay(true);
    try {
      const response = await fetch('/api/admin/turnstile-diagnostic', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), cache: 'no-store',
      });
      const body = await response.json();
      setResult(JSON.stringify({ status: response.status, ...body }, null, 2));
    } catch {
      setResult('Diagnostic indisponible. Relancez une vérification.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const buttonClass = 'ad-button';
  return (
    <section className="ar-report max-w-3xl space-y-5 text-sm">
      <header className="ad-heading"><div>
        <h1 className="mb-1">Diagnostic Turnstile</h1>
        <p className="text-sm text-text-secondary">Le test produit des entrées techniques dans le journal. Il ne déclenche aucun paiement ni changement de solde.</p>
        <p className="text-sm text-text-secondary">Garde cet onglet ouvert pour vérifier la compatibilité après une mise à jour. La sélection est conservée jusqu’au rechargement.</p>
      </div></header>
      <fieldset disabled={pending} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="diagnostic-widget">Widget</label>
          <select id="diagnostic-widget" className="ad-input block w-full" value={siteKey} onChange={event => {
            setSiteKey(event.target.value); setLoaded(false); setToken(null); setResult(null);
            lastRequest.current = null; setCanReplay(false);
          }}>
            {widgets.map(widget => <option key={widget.siteKey} value={widget.siteKey}>{widget.generation}: {widget.siteKey}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={legacyPayload} onChange={event => setLegacyPayload(event.target.checked)} />
          Simuler un ancien onglet sans identifiant de widget
        </label>
        <div className="space-y-1">
          <label htmlFor="diagnostic-mode">Mode de paiement</label>
          <select id="diagnostic-mode" className="ad-input block" value={mode} onChange={event => setMode(event.target.value as DiagnosticRequest['mode'])}>
            <option value="hosted">Page hébergée</option>
            <option value="express_checkout">Express</option>
          </select>
        </div>
      </fieldset>
      {loaded ? <TurnstileChallenge siteKey={siteKey} resetGeneration={generation} onToken={onToken} onError={onError} /> : null}
      <p role="status" className="text-sm text-text-secondary">{captchaError ? 'Échec du test. Relance une vérification.' : token ? 'Prêt pour la validation.' : 'Charge une vérification pour démarrer.'}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={buttonClass} disabled={pending} onClick={newChallenge}>{loaded ? 'Nouvelle vérification' : 'Charger la vérification'}</button>
        <button type="button" className={buttonClass} disabled={pending || !token} onClick={() => void submit()}>Valider</button>
        <button type="button" className={buttonClass} disabled={pending || !canReplay} onClick={() => void submit(true)}>Rejouer le dernier test</button>
      </div>
      <p className="text-xs text-text-secondary">Le rejeu reprend la dernière demande sans la modifier. Une demande déjà validée doit être refusée.</p>
      <pre data-testid="diagnostic-result" aria-live="polite" className="overflow-auto border-t border-hairline py-4 text-xs">{pending ? 'Validation…' : result ?? 'Aucun test envoyé.'}</pre>
    </section>
  );
}
