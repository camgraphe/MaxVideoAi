import type { HistoricalReplayReport } from '../_lib/historical-replay-types';
import { dollars } from '../_lib/route-playback';
import { providerLabel } from '../_lib/traffic-map-model';
import s from './HistoricalReplay.module.css';

export function ReplayBreakdown({ report, labels, onEngine }: {
  report: HistoricalReplayReport; labels: Map<string, string>; onEngine: (value: string) => void;
}) {
  const maximum = Math.max(1, ...report.opportunities.map(row => row.standaloneSavingsMicros));
  const totals = report.totals;
  const renderFlow = (flow: HistoricalReplayReport['flows'][number]) => <li
    key={[flow.historicalProvider,flow.installedProvider,flow.chosenProvider].join('/')} className={s.flow}>
    <div><strong>{providerLabel(flow.historicalProvider)} → {providerLabel(flow.chosenProvider)}</strong>
      <small>Choix installé · {providerLabel(flow.installedProvider)}</small></div>
    <div><strong>{flow.jobs.toLocaleString('fr-FR')} demandes</strong><small>{dollars(flow.savingsMicros)} d’économie estimée</small></div>
  </li>;
  return <div className={s.analysis}>
    {report.flows.length > 0 && <section className={s.flows} aria-label="Transferts entre fournisseurs">
      <h3>De l’historique à la simulation</h3><p>Demandes comparables, regroupées par fournisseur initial et fournisseur simulé.</p>
      <ul>{report.flows.slice(0,4).map(renderFlow)}</ul>
      {report.flows.length > 4 && <details><summary>Autres itinéraires ({report.flows.length - 4})</summary><ul>{report.flows.slice(4).map(renderFlow)}</ul></details>}
    </section>}
    <section aria-label="Autres fournisseurs possibles"><h3>Autres fournisseurs possibles</h3>
      <p>Économies estimées par rapport aux fournisseurs installés. Les gains additionnels suivent l’ordre affiché.</p>
      {report.opportunities.length ? <ol>{report.opportunities.map(row => <li key={row.provider}>
        <div className={s.row}><strong>{providerLabel(row.provider)}</strong><b>{dollars(row.incrementalSavingsMicros)} supplémentaires</b></div>
        <span className={s.bar}><i style={{width: (100 * row.standaloneSavingsMicros / maximum) + '%'}}/></span>
        <small>{dollars(row.standaloneSavingsMicros)} seul · {row.jobsImproved} demandes améliorées seules · {row.incrementalJobs} en plus</small>
      </li>)}</ol> : <p>Aucun autre fournisseur chiffré ne réduit le coût de cette sélection.</p>}
    </section>
    <section aria-label="Profils avec une seule option"><h3>Profils avec une seule option</h3>
      <p>Aucun relais possible avec ces règles. Le gain d’un fournisseur supplémentaire reste inconnu.</p>
      {report.singleRouteProfiles.length ? <ol>{report.singleRouteProfiles.slice(0,5).map(row =>
        <li key={[row.engineId,row.mode,row.resolution,row.provider].join('/')}>
          <div className={s.row}><button className={s.engineButton} type="button"
            onClick={() => onEngine(row.engineId)}>{labels.get(row.engineId) ?? row.engineId}</button><b>{row.jobs} demandes</b></div>
          <small>{[row.mode, row.resolution, providerLabel(row.provider)].filter(Boolean).join(' · ')} · {dollars(row.historicalMicros)} de coût estimé</small>
        </li>)}</ol> : <p>Tous les profils comparables ont plusieurs options.</p>}
    </section>
    <section aria-label="Périmètre de la simulation"><h3>Couverture de la comparaison</h3><p>{totals.comparableJobs.toLocaleString('fr-FR')} comparables · {totals.excludedJobs.toLocaleString('fr-FR')} écartées</p>
      <details><summary>Comparer tous les modèles ({report.coverage.length})</summary>
        <ul>{report.coverage.map(row => <li key={row.engineId}><button className={s.engineButton} onClick={() => onEngine(row.engineId)} type="button">{labels.get(row.engineId) ?? row.engineId}</button>
          <small>{row.comparableJobs} comparables sur {row.jobs}</small></li>)}</ul>
      </details>
      {report.coverageGaps?.length > 0 && <details><summary>Profils payés à qualifier</summary>
        <ol>{report.coverageGaps.slice(0, 8).map(gap => <li key={JSON.stringify([gap.engineId, gap.mode, gap.resolution, gap.aspectRatio, gap.reason])}>
          <div className={s.row}><strong>{labels.get(gap.engineId) ?? gap.engineId}</strong><b>{gap.jobs} demandes</b></div>
          <small>{[gap.mode, gap.resolution, gap.aspectRatio ? 'Cadrage enregistré ' + gap.aspectRatio : '', gap.reason].filter(Boolean).join(' · ')}</small>
        </li>)}</ol>
      </details>}
      {report.excludedReasons.length > 0 && <details><summary>Motifs d’exclusion ({report.excludedReasons.length})</summary>
        <ul>{report.excludedReasons.map(row => <li key={row.reason}><strong>{row.reason}</strong><small>{row.jobs} demandes</small></li>)}</ul>
      </details>}
      <p>Les tâches enregistrées identifient le fournisseur réel. La comparaison applique les tarifs publiés et les frais habituels de VideoRouter. Le format livré ne suffit pas pour déduire le cadrage demandé. Les échecs VideoRouter enregistrés sont écartés pour les demandes concernées.</p>
    </section>
  </div>;
}
