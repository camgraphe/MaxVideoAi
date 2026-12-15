'use client';

import { useState } from 'react';
import { Check, Download, Flag } from 'lucide-react';
import { qualityCsv, qualityReasons, qualitySummary, type QualityMark, type QualityReason, type QualitySample, type QualitySession } from '@/lib/admin/quality-review';
import type { ModerationSurface, ModerationVideo } from './moderation-types';

type Props = {
  item: ModerationVideo;
  surface: ModerationSurface;
  marks: QualitySession;
  onMark: (id: string, value: QualitySample | null) => void;
};

export function ReviewQuality({ item, surface, marks, onMark }: Props) {
  const mark = marks.get(item.id);
  const options = Object.entries(qualityReasons).filter(([reason]) => {
    if (surface === 'image') return !['motion','audio','sync'].includes(reason);
    if (surface === 'audio') return !['motion','text'].includes(reason);
    return true;
  });
  const choose = (choice: QualityMark) => onMark(item.id, mark?.mark === choice ? null : {
    surface, model: item.engineLabel || item.engineId || 'Inconnu', mark: choice, reason: 'general',
  });
  return <div className="review-rating" role="group" aria-label="Mon avis sur la création">
    <span>Mon avis</span>
    <button type="button" aria-pressed={mark?.mark === 'good'} onClick={() => choose('good')}><Check size={14}/>Réussi</button>
    <button type="button" aria-pressed={mark?.mark === 'issue'} onClick={() => choose('issue')}><Flag size={13}/>À revoir</button>
    {mark?.mark === 'issue' ? <select aria-label="Point à améliorer" value={mark.reason}
      onChange={event => onMark(item.id, { ...mark, reason: event.target.value as QualityReason })}>
      {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select> : null}
  </div>;
}

function save(samples: QualitySession) {
  const date = new Date();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([qualityCsv(samples,date)], { type: 'text/csv;charset=utf-8' }));
  link.download = `revue-qualite-${date.toISOString().slice(0,10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export function useReviewQuality() {
  const [marks,setMarks] = useState<QualitySession>(new Map());
  const onMark = (id: string, value: QualitySample | null) => {
    setMarks(current => {
      const updated = new Map(current);
      if (value) updated.set(id, value);
      else updated.delete(id);
      return updated;
    });
  };
  return { marks, onMark, clear: () => setMarks(new Map()) };
}

export function SessionSummary({ marks, clear }: Pick<ReturnType<typeof useReviewQuality>, 'marks' | 'clear'>) {
  if (!marks.size) return null;
  const rows = qualitySummary(marks);
  return <details className="review-session">
    <summary>Mon bilan · {marks.size} avis <span>Temporaire, jusqu’à la fermeture de cette page</span></summary>
    <div className="review-scroll">
      <table>
        <thead><tr><th>Modèle</th><th>Type</th><th>Réussi</th><th>À revoir</th><th>Points à améliorer</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.surface + ':' + row.model}>
          <th scope="row">{row.model}</th><td>{row.surface}</td><td>{row.good}</td><td>{row.issue}</td>
          <td>{[...row.reasons].map(([key,count]) => qualityReasons[key] + ' × ' + count).join(' · ') || '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <footer>
      <button type="button" className="ad-button" onClick={() => save(marks)}><Download size={14}/>Exporter le bilan CSV</button>
      <button type="button" onClick={() => { if (window.confirm('Effacer les avis de cette session ?')) clear(); }}>Effacer mes avis</button>
      <p>Un avis par création. Le fichier contient les totaux par modèle, sans données client.</p>
    </footer>
  </details>;
}
