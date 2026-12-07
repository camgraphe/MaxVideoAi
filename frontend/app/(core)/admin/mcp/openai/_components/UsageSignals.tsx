import type { PluginReport } from '@/server/openai-plugin-analytics/types';
import { number } from './JourneyCharts';
import s from './plugin.module.css';

function Signal({ label, value, tone }: { label: string; value: number | undefined; tone?: 'good' | 'attention' }) {
  return <div className={s.signal} data-tone={tone}><span>{label}</span><strong>{number(value)}</strong></div>;
}

function nextCheck(report: PluginReport) {
  const { consent, cohort, activity, production } = report;
  if (production?.surfaces.some(row => row.failed > 0)) return 'Ouvrir les générations en échec et vérifier si un nouveau média a ensuite été livré.';
  if (consent && cohort && consent.grants > cohort.initialized)
    return 'Tester le retour dans ChatGPT après l’autorisation, puis demander une recommandation de modèle.';
  if (activity?.friction.unobserved) return 'Rejouer le parcours de l’outil en erreur et vérifier que le message permet de reprendre.';
  if (production?.expired) return 'Vérifier comment le devis indique son prix, sa durée de validité et l’action de confirmation.';
  if (production?.readyAccounts) return 'Suivre combien de comptes reviennent créer sur un deuxième jour.';
  return null;
}

export function UsageSignals({ report }: { report: PluginReport }) {
  const { production, activity } = report;
  const friction = activity?.friction;
  const jobs = production?.surfaces.reduce((sum, row) => sum + row.submitted, 0);
  const ready = production?.surfaces.reduce((sum, row) => sum + row.ready, 0);
  const failed = production?.surfaces.reduce((sum, row) => sum + row.failed, 0);
  const pending = production?.surfaces.reduce((sum, row) => sum + row.pending, 0);
  const check = nextCheck(report);
  return <>
    <div className={s.mainGrid}>
      <section className={s.panel}><h2>Jusqu’à la génération</h2>
        <p className={s.note}>Comptes inclus de la fiche officielle · jobs lancés pendant la période.</p>
        <Signal label="Comptes ayant lancé une génération" value={production?.launchAccounts} />
        <Signal label="Comptes avec au moins un média prêt" value={production?.readyAccounts} tone="good" />
        <Signal label="Comptes ayant obtenu des médias sur deux jours distincts" value={production?.repeatDays} tone="good" />
        <div className={s.outcomes}><b>{number(jobs)} jobs</b><span>{number(ready)} prêts</span><span>{number(pending)} en cours</span><span>{number(failed)} en échec ou annulés</span></div>
        <p className={s.note}>Parmi les {number(production?.quotingAccounts)} comptes avec devis sur la période, {number(production?.convertedAccounts)} ont lancé un job associé.</p>
      </section>
      <section className={s.panel}><h2>Après une erreur</h2>
        <p className={s.note}>Les trois compteurs partent du dernier échec d’outil utile de chaque compte.</p>
        <Signal label="Appel au même outil réussi sous 30 min" value={friction?.recovered} tone="good" />
        <Signal label="Sans succès du même outil sous 30 min" value={friction?.unobserved} tone="attention" />
        <Signal label="Encore dans le délai d’observation" value={friction?.observing} />
        <div className={s.outcomes}><b>{number(friction?.affected)} comptes touchés</b><span>{number(friction?.repeated)} avec une répétition sous 30 min sur la période, pour le même outil et le même code d’erreur</span></div>
        <p className={s.note}>Le rapprochement se fait par compte et par outil. Les médias prêts sont comptés dans « Jusqu’à la génération ».</p>
      </section>
    </div>
    {check && <aside className={s.followUp}><b>À vérifier en premier</b><span>{check}</span></aside>}
  </>;
}
