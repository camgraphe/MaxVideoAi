'use client';

import { useState } from 'react';
import type { Estimate } from './pricing';
import { words, type Language } from './locale';

type Row = { id: string; href: string; name: string; hd: Estimate | null; full: Estimate };

export function Estimates({ locale, rows }: Language & { rows: Row[] }) {
  const [resolution,setResolution] = useState<'hd'|'full'>('hd');
  const t = words(locale);
  return (
    <div className="mv-quotes">
      <div>
        <h3>{t('5-second estimates', 'Prix pour 5 s', 'Costo por 5 s')}</h3>
        <div className="mv-switch" role="group" aria-label={t('Resolution', 'Résolution', 'Resolución')}>
          <button type="button" aria-pressed={resolution === 'hd'} onClick={() => setResolution('hd')}>720p</button>
          <button type="button" aria-pressed={resolution === 'full'} onClick={() => setResolution('full')}>1080p</button>
        </div>
      </div>
      <small>{t('Text to video · 16:9 · Audio on', 'Texte en vidéo · 16:9 · Avec son', 'Texto a video · 16:9 · Con audio')} · USD</small>
      <dl aria-live="polite">
        {rows.map(row => row[resolution] && <div key={row.id}><dt><a href={row.href}>{row.name}</a></dt>
          <dd>{row[resolution]?.amount ?? t('Check in app', 'Voir dans l’appli', 'Ver en la app')}</dd></div>)}
      </dl>
      {rows.some(row => row[resolution]?.sample) && <small>{t('Example rates, Dec 11–12, 2026', 'Tarifs indicatifs des 11 et 12 déc. 2026', 'Precios de ejemplo del 11 y 12 dic. 2026')}</small>}
    </div>
  );
}
