'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, XCircle } from 'lucide-react';

type CheckoutSessionExpireButtonProps = {
  attemptId: number;
  sessionId: string;
};

export function CheckoutSessionExpireButton({ attemptId, sessionId }: CheckoutSessionExpireButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirmed,setConfirmed]=useState(false);
  const [done,setDone]=useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleExpire() {
    if (pending || done || !confirmed) return;

    setPending(true);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/checkout-sessions/expire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId, sessionId }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error ?? 'Impossible de clôturer la session.');
      }
      setMessage('Session clôturée.');
      setDone(true);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Échec de la clôture.');
    } finally {
      setPending(false);
      setConfirmed(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {confirmed && <>
        <p>Clôturer définitivement la session impayée nº {attemptId} ? Le lien de paiement cessera de fonctionner.</p>
        <button type="button" className="ad-button" disabled={pending} onClick={()=>setConfirmed(false)}>Annuler</button>
      </>}
      {!done && <button
        type="button"
        onClick={()=>confirmed?void handleExpire():setConfirmed(true)}
        disabled={pending}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-error-border bg-error-bg px-2.5 text-xs font-semibold text-error transition hover:bg-error-bg/80 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
        {confirmed?'Confirmer la clôture':'Clôturer la session'}
      </button>}
      {message ? <span role="status" className="max-w-[160px] text-[11px] leading-4 text-text-muted">{message}</span> : null}
    </div>
  );
}
