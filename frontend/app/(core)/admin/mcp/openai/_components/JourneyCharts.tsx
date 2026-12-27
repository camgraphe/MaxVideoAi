import type { PluginReport } from '@/server/openai-plugin-analytics/types';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { ReportTimeline } from '@/components/admin/reports/ReportTimeline.client';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import s from './plugin.module.css';

export const number = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString('fr-FR');
export const percent = (value: number, base: number) => base ? (value / base).toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: 1 }) : '—';
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short' });
export const stamp = (date: string) => `${day.format(new Date(date))} · ${clock.format(new Date(date))}`;
export function Activation({report:{consent,cohort,cohortLimit,window}}:{report:PluginReport}) {
  if (cohortLimit) return <p className="ar-alert">Plus de 10 000 comptes dans cette cohorte. Choisis une période plus courte pour afficher le parcours.</p>;
  if (!cohort || !consent) return <p className="ar-alert">Parcours indisponible sur cette période. Les autres onglets restent consultables.</p>;
  const stages:[string, number][] = [
    ['Autorisation',consent.grants],['Connexion observée',cohort.connected],['Premier outil utile',cohort.active],
    ['Devis créé',cohort.quoted],['Génération lancée',cohort.submitted],['Média prêt',cohort.ready],
  ];
  return <div className={'ar-two '+s.activation}>
    <section>
      <h2>De l’autorisation au média</h2>
      <ol className={s.steps}>{stages.map(([label,amount])=><li key={label}
        title={label+' · '+percent(amount,consent.grants)+' des autorisations'}>
        <span>{label}</span>
        <span className={s.track}><i style={{width:consent.grants>0?Math.min(100,amount/consent.grants*100)+'%':'0'}} data-has-value={amount>0 || undefined}/></span>
        <strong>{number(amount)}</strong>
      </li>)}</ol>
      <p className="ar-note">{consent.grants>0?
        `Sur les ${number(consent.grants)} comptes ayant donné leur autorisation, ${percent(cohort.active,consent.grants)} ont utilisé un premier outil.` :
        'Aucune nouvelle autorisation dans la période.'}</p>
    </section>
    <ReportTimeline title="Autorisations" labels={['Accordées','Dont activées']} zone={window.utc?'UTC':'Europe/Madrid'} end={window.until}
      data={cohort.timeline.map(d=>({start:d.start,total:d.granted,part:d.active}))}/>
  </div>;
}

export function Paths({report:{consent,cohort,activity,cohortLimit}}:{report:PluginReport}) {
  const median = cohort?.medianSeconds;
  const delay = median==null?'—':median<60?`${number(median)} s`:median<3600?`${number(Math.round(median/60))} min`:`${number(Math.round(median/3600))} h`;
  return <>
    <div className="ar-two">
      <ReportRows title="Autorisations et connexions" rows={[
        ['Autorisations révoquées',number(consent?.revoked)],
        ['Compte créé dans les 10 minutes précédentes',number(consent?.withinTenMinutes)],
        ['Initialisations observées',number(cohort?.initialized)],
        ['Session sans initialisation',number(cohort?.sessionWithoutInit)],
        ['Session sans connexion MCP observée',number(cohort?.sessionWithoutConnection)],
      ]}/>
      <ReportRows title="Délai et retours" rows={[
        ['Premier outil après autorisation · médiane',delay],
        ['Actifs sur les 15 dernières minutes',number(activity?.recent)],
        ['Retour en deuxième semaine',cohort?percent(cohort.returnedWeek,cohort.eligibleWeek):'—'],
        ['Comptes revenus / éligibles',`${number(cohort?.returnedWeek)} / ${number(cohort?.eligibleWeek)}`],
      ]} description={cohort && !cohort.eligibleWeek?'Aucun compte activé en semaine 1 avec 14 jours de recul.':'Retour entre le 7ᵉ et le 14ᵉ jour, parmi les comptes activés en première semaine et observables pendant 14 jours.'}/>
    </div>
    {consent && cohort ? <>
      <ReportTable label="Parcours observés" headings={['Premiers usages dans l’ordre','Comptes','Part de la cohorte']} limitHeight
        rows={cohort.journeys.map(row=>({key:row.path,values:[row.path,row.accounts,row.accounts],
          display:[<span className={s.journey} key="path">{row.path}</span>,undefined,percent(row.accounts,consent.grants)]}))}/>
      <p className="ar-note">Chaque compte de la cohorte figure une fois, selon le premier passage dans chaque usage.</p>
    </> : <p className="ar-alert">{cohortLimit?'Cohorte trop grande. Choisis une période plus courte.':'Relevé de cohorte indisponible.'}</p>}
  </>;
}
