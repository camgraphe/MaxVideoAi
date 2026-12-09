import Link from 'next/link';
import { ArrowDownToLine, ArrowUpRight, AudioLines, CircleCheck, Clock3, KeyRound, MousePointer2, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import type { Period, PluginReport } from '@/server/openai-plugin-analytics/types';
import { AcquisitionChart, JourneyBars, number, percent, stamp } from './JourneyCharts';
import { UsageSignals } from './UsageSignals';
import s from './plugin.module.css';

const periods: [Period, string][] = [['day','24 h'],['week','7 jours'],['month','30 jours']];
const names: Record<string, string> = {
  get_model_details: 'Fiche modèle', list_models: 'Catalogue des modèles', recommend_models: 'Recommandation',
  compare_generation_prices: 'Comparaison des prix', calculate_project_budget: 'Budget du projet',
  prepare_generation: 'Préparation de génération', confirm_generation: 'Confirmation de génération',
  list_media: 'Bibliothèque', get_account_status: 'État du compte', import_reference_files: 'Import de références',
  prepare_character_builder: 'Création de personnage', list_saved_characters: 'Personnages enregistrés',
};
function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className={s.panel}><h2>{title}</h2>{note && <p className={s.note}>{note}</p>}{children}</section>;
}
function Kpi({ label, value, detail, icon, color }: {label: string; value: number | null | undefined; detail: string; icon: ReactNode; color: string}) {
  return <div className={s.kpi} data-color={color}><div className={s.kpiLabel}>{label}{icon}</div><strong>{number(value)}</strong><small>{detail}</small></div>;
}
const missing = <p className={s.empty}>Source momentanément indisponible.</p>;
export function OpenAiPluginView({ report }: { report: PluginReport }) {
  const { consent, cohort, activity, production, window, excludeInternal } = report;
  const filter = excludeInternal ? '' : '&excludeAdmin=0';
  const activeRate = consent && cohort ? percent(cohort.active, consent.grants) : '—';
  const jobs = production?.surfaces.reduce((sum, item) => sum + item.ready, 0);
  const stages: [string, number][] = cohort && consent ? [
    ['Autorisation accordée',consent.grants], ['Connexion MCP observée',cohort.connected], ['Premier outil utile',cohort.active],
    ['Devis créé',cohort.quoted], ['Génération lancée',cohort.submitted], ['Au moins un média prêt',cohort.ready],
  ] : [];
  const zeroBalance = activity?.zeroBalance;
  const median = cohort?.medianSeconds;
  const delay = median == null ? '—' : median < 60 ? `${number(median)} s` : median < 3600 ?
    `${number(Math.round(median / 60))} min` : `${number(Math.round(median / 3600))} h`;
  return <div className={s.root} lang="fr">
    <AdminPageHeader title="Plugin OpenAI" description={`${stamp(window.from)} → ${stamp(window.until)} · Madrid · Fiche du répertoire ChatGPT`}
      actions={<>
        <nav className={s.switcher} aria-label="Période">{periods.map(([id,label]) =>
          <Link key={id} prefetch={false} aria-current={id === window.period ? 'page' : undefined} href={`?range=${id}${filter}`}>{label}</Link>)}</nav>
        <Link className={s.export} prefetch={false} href={`?range=${window.period}&excludeAdmin=${excludeInternal ? '0' : '1'}`}>
          {excludeInternal ? 'Inclure l’activité interne' : 'Exclure l’activité interne'}
        </Link>
        <a className={s.export} href={`/admin/mcp/openai/export?range=${window.period}${filter}`}><ArrowDownToLine size={16} />Relevé JSON</a>
      </>} />
    <div className={s.kpis}>
      <Kpi label="Comptes liés" value={consent?.linked} detail="Autorisations en cours" color="indigo" icon={<KeyRound />} />
      <Kpi label="Nouveaux comptes" value={consent?.newAccounts} detail="Inscrits puis liés sur la période" color="cyan" icon={<UsersRound />} />
      <Kpi label="Comptes actifs" value={activity?.active} detail="Au moins un outil utile réussi" color="blue" icon={<MousePointer2 />} />
      <Kpi label="Médias prêts" value={jobs} detail="Parmi les jobs lancés sur la période" color="green" icon={<CircleCheck />} />
    </div>
    <div className={s.mainGrid}>
      <Panel title="De l’autorisation au média" note="Nombre de comptes ayant autorisé la fiche sur la période.">
        {stages.length ? <JourneyBars steps={stages} /> : report.cohortLimit ? <p className={s.empty}>Plus de 10 000 comptes. Sélectionner une période plus courte.</p> : missing}
      </Panel>
      <Panel title="Acquisition et activation" note="Chaque compte est placé à la date de son autorisation.">
        {cohort && consent ? <>
          <div className={s.highlight}><strong>{activeRate}</strong><span>ont utilisé un outil <ArrowUpRight size={16} /></span></div>
          <AcquisitionChart data={cohort.timeline} />
        </> : missing}
      </Panel>
    </div>
    <UsageSignals report={report} />
    <div className={s.mainGrid}>
      <Panel title="Usages les plus fréquents" note="Appels des comptes inclus sur la période.">
        {activity ? <>
          {activity.tools.length ? <div className={s.usage}>{activity.tools.slice(0,5).map(tool =>
            <div key={tool.name}><div className={s.stepHead}><span>{names[tool.name] ?? tool.name}</span><strong>{number(tool.calls)}</strong></div>
              <div className={s.track}><div style={{width:`${tool.calls/activity.tools[0].calls*100}%`}} /></div></div>)}</div> :
            <p className={s.empty}>Aucun appel enregistré.</p>}
          <details className={s.details}><summary>Tous les outils · {number(activity.calls)} appels</summary><div className={s.scroll}><table>
            <thead><tr><th>Outil</th><th>Comptes</th><th>Appels</th><th>Erreurs</th></tr></thead>
            <tbody>{activity.tools.map(tool => <tr key={tool.name}><td>{tool.name}</td><td>{tool.accounts}</td><td>{tool.calls}</td><td>{tool.failures}</td></tr>)}</tbody>
          </table></div></details></> : missing}
      </Panel>
      <Panel title="Points à examiner">
        <div className={s.issue}><strong>{consent && cohort ? number(consent.grants-cohort.connected) : '—'}</strong><div><b>Autorisations sans activité MCP observée</b><small>{consent && cohort ? `${cohort.sessionWithoutConnection} avec session OAuth retrouvée · ${consent.grants-cohort.connected-cohort.sessionWithoutConnection} sans session retrouvée.` : 'Une session OAuth seule ne prouve pas un appel au plugin.'}</small></div></div>
        <div className={s.issue}><strong>{number(production?.expired)}</strong><div><b>Devis expirés sans génération</b><small>{number(production?.pending)} devis encore confirmables.</small></div></div>
        <div className={s.issue}>
          <strong>{number(zeroBalance?.affected)}</strong>
          <div>
            <b>Comptes avec solde à zéro signalé</b>
            <small>{zeroBalance
              ? `${number(zeroBalance.resumed)} avec un outil utile réussi sous 30 min · ${number(zeroBalance.unobserved)} sans reprise observée · ${number(zeroBalance.observing)} en observation.`
              : 'Journal indisponible.'}</small>
          </div>
        </div>
        <div className={s.issue}><strong>{number(activity?.failures)}</strong><div><b>Appels bloqués ou en erreur</b><small>{activity ? `${number(activity.calls - activity.failures)} appels réussis sur ${number(activity.calls)}.` : 'Journal indisponible.'}</small></div></div>
        {activity && activity.errors.length > 0 && <details className={s.details} open><summary>Causes signalées</summary><div className={s.scroll}><table><thead><tr><th>Outil / erreur</th><th>Appels</th><th>Comptes</th></tr></thead>
          <tbody>{activity.errors.map(e => <tr key={e.tool+':'+e.code}><td>{names[e.tool] ?? e.tool}<small>{e.code === 'ZERO_CREDIT_BALANCE' ? 'Solde à zéro avant devis' : e.code}</small></td><td>{e.calls}</td><td>{e.accounts}</td></tr>)}</tbody></table></div></details>}
      </Panel>
    </div>
    <Panel title="Parcours observés" note="Premier passage dans chaque usage, dans l’ordre. Chaque compte de la cohorte figure une fois.">
      {cohort && consent ? cohort.journeys.length ? <div className={s.journeys}>{cohort.journeys.map(row =>
        <div key={row.path}><span>{row.path}</span><b>{number(row.accounts)}</b><small>{percent(row.accounts,consent.grants)}</small></div>
      )}</div> : <p className={s.empty}>Aucun compte dans cette cohorte.</p> : missing}
    </Panel>
    <Panel title="Délai et retours"><div className={s.miniGrid}>
      <div><Clock3 /><strong>{delay}</strong><b>Autorisation → premier outil</b><small>Médiane · {number(cohort?.active)} comptes activés</small></div>
      <div><AudioLines /><strong>{number(activity?.recent)}</strong><b>Actifs sur 15 minutes</b><small>Action utile réussie</small></div>
      <div><UsersRound /><strong>{cohort && cohort.eligibleWeek > 0 ? percent(cohort.returnedWeek,cohort.eligibleWeek) : '—'}</strong><b>Retour en deuxième semaine</b><small>{cohort && !cohort.eligibleWeek ? 'Aucun compte activé en semaine 1 avec 14 jours de recul' : `${number(cohort?.returnedWeek)} retours / ${number(cohort?.eligibleWeek)} comptes éligibles`}</small></div>
    </div></Panel>
    <details className={s.method}><summary>Devis, résultats et périmètre de mesure</summary>
      <p>{number(production?.quotes)} devis · {number(production?.quotingAccounts)} comptes avec devis · {number(consent?.revoked)} révocations · {number(consent?.withinTenMinutes)} comptes créés dans les dix minutes précédant leur autorisation.</p>
      {production && production.surfaces.length > 0 && <table><thead><tr><th>Média</th><th>Lancés</th><th>Prêts</th><th>Échecs</th><th>En cours</th></tr></thead>
        <tbody>{production.surfaces.map(row=><tr key={row.surface}><td>{row.surface}</td><td>{row.submitted}</td><td>{row.ready}</td><td>{row.failed}</td><td>{row.pending}</td></tr>)}</tbody></table>}
      <p>Ce rapport suit la fiche officielle à partir de sa publication. Le <Link href="/admin/transactions">registre des transactions</Link> couvre aussi les connexions ChatGPT personnalisées. {excludeInternal ? 'Les comptes internes configurés sont exclus.' : 'Les comptes internes configurés sont inclus.'} Les autorisations reflètent les consentements conservés par Auth.</p>
      <p>Le parcours suit les mêmes comptes après leur consentement. Une connexion MCP est observée à la première initialisation, découverte des outils ou réception d’un appel authentifié. Une action utile est un appel d’outil réussi hors interrogation de statut. Les médias proviennent des jobs rattachés aux devis OAuth. Le retour couvre les jours 7 à 13 révolus parmi les comptes activés en première semaine et observables pendant 14 jours.</p>
    </details>
  </div>;
}
