'use client';

import { createRoot } from 'react-dom/client';
import { fetchWithSession } from '@/lib/session-fetch';
import { ReferenceRightsForm } from './ReferenceRightsForm';
import { referenceRightsCopy, REFERENCE_RIGHTS_VERSION } from '@/lib/reference-rights';

const pending = new Map<string, Promise<void>>();
let acceptedOwner: string | null = null;

function promptForRule(userId: string): Promise<void> {
  const dialog = document.createElement('dialog');
  const lang = document.documentElement.lang.split('-')[0];
  const locale = lang === 'fr' || lang === 'es' ? lang : 'en';
  dialog.setAttribute('aria-label', referenceRightsCopy[locale].title);
  dialog.className = 'm-auto w-[min(28rem,90vw)] rounded-xl border border-border bg-surface p-6 text-text-primary shadow-xl backdrop:bg-black/50';
  document.body.append(dialog);
  const root = createRoot(dialog);
  return new Promise<void>((resolve, reject) => {
    const controller = new AbortController();
    let closed = false;
    function finish(accepted: boolean) {
      if (closed) return;
      closed = true;
      controller.abort();
      dialog.close();
      root.unmount();
      dialog.remove();
      if (accepted) resolve();
      else reject(new DOMException('Canceled', 'AbortError'));
    }
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    window.addEventListener('pagehide', () => finish(false), { once: true, signal: controller.signal });
    root.render(<ReferenceRightsForm locale={locale} userId={userId} onCancel={() => finish(false)} onAccepted={() => finish(true)} />);
    dialog.showModal();
  });
}

type CheckOptions = Pick<RequestInit, 'headers' | 'signal' | 'credentials'> & { canContinue?: () => boolean };

export async function ensureReferenceRights(expectedUserId?: string | null, options: CheckOptions = {}): Promise<string> {
  const { headers, signal, credentials, canContinue } = options;
  if (expectedUserId && acceptedOwner === expectedUserId) return expectedUserId;
  const response = await fetchWithSession('/api/legal/reference-rights', { cache: 'no-store', headers, signal, credentials });
  if (!response.ok) throw new Error('Unable to verify the current account.');
  const { userId, accepted, version } = await response.json();
  if (typeof userId !== 'string' || (expectedUserId && userId !== expectedUserId) || version !== REFERENCE_RIGHTS_VERSION) {
    throw new Error('The active account or reference rules changed.');
  }
  if (!accepted) {
    signal?.throwIfAborted();
    if (canContinue?.() === false) throw new DOMException('Request canceled before acceptance.', 'AbortError');
    let prompt = pending.get(userId);
    if (!prompt) {
      prompt = promptForRule(userId).finally(() => pending.delete(userId));
      pending.set(userId, prompt);
    }
    await prompt;
    // The account may have switched while the dialog was open.
    const current = await fetchWithSession('/api/legal/reference-rights', { cache: 'no-store', signal });
    const receipt = current.ok ? await current.json() : null;
    if (receipt?.userId !== userId || receipt.accepted !== true || receipt.version !== REFERENCE_RIGHTS_VERSION) {
      throw new DOMException('Account or rules changed', 'AbortError');
    }
  }
  acceptedOwner = userId;
  return userId;
}
