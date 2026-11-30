'use client';

import { useState } from 'react';
import { fetchWithSession } from '@/lib/session-fetch';
import { referenceRightsCopy, REFERENCE_RIGHTS_VERSION } from '@/lib/reference-rights';
import type { AppLocale } from '@/i18n/locales';

type Props = { userId: string; locale: AppLocale; onAccepted?: () => void; onCancel?: () => void };

export function ReferenceRightsForm({ userId, locale, onAccepted, onCancel }: Props) {
  const copy = referenceRightsCopy[locale];
  const [state, setState] = useState<'idle' | 'saving' | 'failed' | 'done'>('idle');
  async function accept() {
    setState('saving');
    try {
      const response = await fetchWithSession('/api/legal/reference-rights', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted: true, userId, locale, version: REFERENCE_RIGHTS_VERSION }),
      });
      if (!response.ok) throw new Error('Acceptance failed');
      setState('done');
      onAccepted?.();
    } catch { setState('failed'); }
  }
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold text-text-primary">{copy.title}</h2>
    {state === 'done' ? <p role="status">{copy.done}</p> : <>
      <p className="text-sm leading-6 text-text-secondary">{copy.rule}</p>
      <a className="text-sm underline" target="_blank" rel="noopener noreferrer"
        href={(locale === 'en' ? '' : '/' + locale) + '/legal/terms#reference-rights'}>{copy.terms}</a>
      {state === 'failed' && <p role="alert">{copy.error}</p>}
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        {onCancel && <button type="button" className="rounded-lg px-3 py-2" onClick={onCancel}>{copy.cancel}</button>}
        <button type="button" className="rounded-lg bg-brand px-4 py-2 font-semibold text-white" disabled={state === 'saving'} onClick={accept}>{copy.accept}</button>
      </div>
    </>}
  </section>;
}
