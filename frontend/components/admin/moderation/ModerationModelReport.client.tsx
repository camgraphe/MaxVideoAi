'use client';

import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { isCreatorModerationSurface, type ModerationModelRow, type ModerationSurface } from '@/lib/admin/moderation-filters';

type Props = {
  surface: ModerationSurface;
  onView: (engineId: string, days: number) => void;
  disabled: boolean;
};

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const number = new Intl.NumberFormat('fr-FR');

export function ModerationModelReport({ surface, onView, disabled }: Props) {
  const [days, setDays] = useState(7);
  const [byErrors, setByErrors] = useState(false);
  const [data, setData] = useState<ModerationModelRow[] | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ surface, days: String(days), report: 'models' });
    setData(null);
    setError(false);
    void authFetch(`/api/admin/videos/pending?${params}`, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok || !payload.ok || !Array.isArray(payload.rows)) throw new Error();
        if (!controller.signal.aborted) setData(payload.rows);
      }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [surface, days, refresh]);

  const rows = byErrors ? data?.slice().sort((a, b) => b.failed - a.failed) : data;
  return <section className="review-report" aria-label="Bilan des générations par modèle">
    <div>
      <strong>Fiabilité technique</strong>
      <select aria-label="Période du bilan" value={days} onChange={event => setDays(Number(event.target.value))}>
        <option value="1">24 heures</option><option value="7">7 jours</option><option value="30">30 jours</option>
      </select>
      <button type="button" aria-pressed={byErrors} onClick={() => setByErrors(!byErrors)}>Échecs en premier</button>
    </div>
    {error ? <p role="alert">Bilan indisponible. <button type="button" onClick={() => setRefresh(refresh + 1)}>Réessayer</button></p> :
      !rows ? <p role="status">Calcul sur la période…</p> :
      !rows.length ? <p>Aucune génération sur cette période.</p> :
        <div className="review-scroll">
          <table>
            <thead><tr><th>Modèle</th><th>Total</th><th>Terminées</th><th>Échecs</th><th>Annulées</th><th>Autres</th><th>Réussite</th><th>Explorer</th></tr></thead>
            <tbody>{rows.map(row => {
              const finished = row.completed + row.failed;
              const rate = finished ? row.completed / finished : null;
              return <tr key={row.engineId || row.label}>
                <th scope="row" title={row.engineId ?? undefined}>{row.label}</th>
                <td>{number.format(row.total)}</td><td>{number.format(row.completed)}</td>
                <td>{row.failed && row.latestFailure ? <a title="Ouvrir l’échec le plus récent" target="_blank" rel="noopener" href={`/admin/jobs?jobId=${encodeURIComponent(row.latestFailure)}`}>{number.format(row.failed)} ↗</a> : row.failed}</td>
                <td>{number.format(row.canceled)}</td>
                <td>{number.format(row.total - finished - row.canceled)}</td>
                <td>{rate === null ? '—' : <><meter min={0} max={1} value={rate} aria-label="Réussite technique"/>{percent.format(rate)}</>}</td>
                <td>{row.engineId && row.completed ? <button type="button" disabled={disabled} onClick={() => onView(row.engineId!, days)}>Examiner →</button> : '—'}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
    <p>Pour ce type de création, tous comptes et visibilités confondus. Le taux mesure les générations terminées parmi les réussites et échecs.
      Les autres statuts incluent les traitements en cours. Un clic sur les échecs ouvre le plus récent dans un nouvel onglet.</p>
    {isCreatorModerationSurface(surface) ? <p>Le bilan porte sur les tâches du modèle rattachées à l’outil. Les erreurs de finalisation de l’outil en sont exclues.</p> : null}
  </section>;
}
