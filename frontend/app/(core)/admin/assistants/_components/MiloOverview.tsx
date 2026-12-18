import { adminTimestamp } from '@/lib/admin/timestamp';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ReportPanels, ReportLink } from '@/components/admin/reports/ReportPanels.client';
import { ReportRows, ReportSummary, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { ADMIN_TIME_ZONE } from '@/lib/admin/reporting-window';
import { miloRanges, type MiloRange } from '@/server/admin-assistant-review/contracts';
import type { MiloCounts, MiloMetrics } from '@/server/admin-assistant-review/milo-metrics';
import type { MiloCosts } from '@/server/admin-assistant-review/milo-costs';
import { STUDIO_SOL_CREDITS_PER_DOLLAR } from '@/lib/studio/assistance-contract';
import { MiloSources, SourcesLine } from './MiloSources';

const count = new Intl.NumberFormat('fr-FR').format;
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('fr-FR', { timeZone: ADMIN_TIME_ZONE, day: 'numeric', month: 'short' });
const until = adminTimestamp(ADMIN_TIME_ZONE, 'day');
const rate = (part: number, base: number) => base ? percent.format(part / base) : '—';
const resolved = (row: MiloCounts) => row.complete + row.partial + row.failed;
const dollars = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay:'narrowSymbol' }).format;
function cost(row: MiloCosts['total'] | NonNullable<MiloCosts['workspaces']>[number]) {
  const { minUsd, maxUsd } = row;
  if ('priced' in row && !row.priced && row.unpriced) return '—';
  const usd = (n: number) => n > 0 && n < 0.01 ? '< 0,01 $' : dollars(n);
  return usd(minUsd) === usd(maxUsd) ? usd(minUsd) : `${usd(minUsd)} – ${usd(maxUsd)}`;
}

type Available = Extract<MiloMetrics, { status: 'available' }>;
type Props = { metrics: MiloMetrics; period: MiloRange; href: (period: MiloRange) => string; children?: ReactNode; initial?:string };

export function MiloOverview({ metrics, period, href, children, initial }: Props) {
  return <section className="ar-report">
    <header className="ad-heading">
      <div>
        <h1>Milo et Studio</h1>
        <p>{date.format(new Date(metrics.from))} – {until.format(new Date(metrics.to))} · Madrid · Hors admin</p>
      </div>
      <div className="ar-title-actions">
        <nav className="ad-switch" aria-label="Période de Milo">
          {miloRanges.map(value => <ReportLink key={value} href={href(value)} aria-current={period === value ? 'page' : undefined}>
            {value.slice(0, -1)} j
          </ReportLink>)}
        </nav>
        <Link prefetch={false} href="/admin/studio" className="ad-button">Journal Studio</Link>
      </div>
    </header>
    {metrics.status === 'unavailable' ? <>
      <p className="ar-alert">Les indicateurs de Milo sont indisponibles pour cette période. Les demandes sont chargées séparément.</p>
      {children}
    </> : <MiloSummary metrics={metrics} initial={initial}>{children}</MiloSummary>}
  </section>;
}

function MiloSummary({ metrics, children, initial }: { metrics: Available; children:ReactNode; initial?:string }) {
  const { total, costs } = metrics;
  const finished = resolved(total);
  return <>
    <ReportSummary items={[
      { label:'Comptes Milo', value:count(total.accounts), note:`${count(total.requests)} demandes` },
      { label:'Utilisation', tone:'green', value:rate(total.creatorsUsingMilo,total.activeCreators),
        note:`${count(total.creatorsUsingMilo)} sur ${count(total.activeCreators)} créateurs actifs` },
      { label:'Réponses complètes', tone:'amber', value:rate(total.complete,finished),
        note:`${count(total.complete)} sur ${count(finished)} demandes résolues` },
      { label:'Coût du chat · USD', tone:'purple', value:costs ? cost(costs.total) : null,
        note:costs ? `${count(costs.total.priced)} appels chiffrés · ${count(costs.total.unpriced)} sans prix` : 'Coût fournisseur indisponible' },
    ]}/>
    <SourcesLine data={metrics.sources}/>
    {costs?.launch?.alert && <p className="ar-alert" role="status">
      Seuil du pilote atteint. {dollars(costs.launch.grossUsd)} engagés sur {dollars(costs.launch.limitUsd)}.
      {' '}Il reste {dollars(costs.launch.giftCents / 100)} pour les messages en plus.
    </p>}
    {costs?.launch === null && <p className="ar-alert">Budget de lancement indisponible. Vérifier les dépenses avant d’augmenter les limites.</p>}
    <ReportPanels label="Rapports Milo" initial={initial} extra={<ReportTools/>} panels={[
      { id:'activite', label:'Activité', content:<MiloUsage metrics={metrics}/> },
      { id:'couts', label:'Coûts et crédits', content:<MiloAccounting costs={costs}/> },
      { id:'sources', label:'Web et YouTube', content:<MiloSources data={metrics.sources} costs={costs}/> },
      { id:'qualite', label:'Qualité', content:<MiloQuality metrics={metrics}/> },
      { id:'revues', label:'Revue des demandes', content:children },
    ]}/>
  </>;
}

function MiloUsage({metrics}:{metrics:Available}) {
  const {total,composer,studio,costs} = metrics;
  const launch = costs?.launch;
  return <>
    {!total.requests && <p className="ar-empty">Aucune demande Milo sur cette période.</p>}
    <section>
      <ReportTable label="Réponses par espace" headings={['Espace','Comptes','Demandes','Complètes','Taux','Partielles','Échecs','En suspens','Coût']}
        rows={[composer,studio].map(row=>{
          const name=row.source==='composer'?'Create':'Studio';
          const amount=costs?.workspaces?.find(entry=>entry.workspace===name);
          const ended=resolved(row);
          return {key:name,values:[name,row.accounts,row.requests,row.complete,ended ? row.complete/ended : null,row.partial,
            row.failed,row.requests-ended,amount?.maxUsd ?? null],display:[
            <Link key={name} prefetch={false} href={`/admin/assistants?source=${row.source}#revues`}>{name}</Link>,
            undefined,undefined,undefined,rate(row.complete,ended),undefined,undefined,undefined,amount && cost(amount),
          ]};
        })}/>
      <p className="ar-note">{count(composer.spendingLimits)} demandes bloquées par les limites dans Create.
        {' '}Les réponses Studio qui demandent une suite sont partielles. Le taux exclut les demandes en suspens.</p>
    </section>
    <div className="ar-two">
      <ReportRows title="Fréquence et concentration" rows={[
        ['Utilisation sur au moins deux jours',rate(total.repeatAccounts,total.accounts)],
        ['Part du premier compte',rate(total.largestAccountRequests,total.requests)],
      ]} description={`${count(total.repeatAccounts)} comptes sont revenus. Le plus actif a envoyé ${count(total.largestAccountRequests)} demandes.`}/>
      {launch ? <ReportRows title="Budget du pilote" rows={[
        ['Engagé depuis le lancement',`${dollars(launch.grossUsd)} / ${dollars(launch.limitUsd)}`],
        ['Reste pour les messages en plus',dollars(launch.giftCents/100)],
      ]} description="Depuis le lancement, activité admin, analyses de fichiers et réservations incluses. Web et YouTube sont suivis séparément."/> :
        <ReportRows title="Résultats techniques" rows={[
          ['Réponses partielles',count(total.partial)],['Demandes en échec',count(total.failed)],['En suspens',count(total.requests-resolved(total))],
        ]}/>}
    </div>
    <details className="ar-info"><summary>Comment lire ces chiffres</summary>
      <p>Un créateur actif a soumis une génération terminée avec succès pendant la période.
        Chaque compte apparaît une seule fois dans le total, même s’il utilise les deux espaces. Jours de Madrid.</p>
      <p>Le taux mesure les réponses complètes parmi les réponses complètes, partielles et en échec. La qualité est évaluée séparément.</p>
    </details>
  </>;
}

function MiloAccounting({costs}:{costs:MiloCosts|null}) {
  if (!costs) return <p className="ar-alert">Coûts fournisseur indisponibles.</p>;
  return <>
    <section>
      <h2>Appels de chat facturés</h2>
      <ReportTable label="Appels par niveau" headings={['Niveau','Chiffrés','Sans prix','Coût fournisseur']} rows={costs.levels.map(row=>({
        key:row.level,values:[row.level==='Other'?'Autres':row.level,row.priced,row.unpriced,row.maxUsd],
        display:[undefined,undefined,undefined,cost(row)],
      }))}/>
      <p className="ar-note">Appels soldés créés sur la période, projets supprimés inclus. Une demande peut utiliser plusieurs appels. Analyse et génération de médias exclues. <a href="#sources">Voir les frais Web et YouTube</a></p>
    </section>
    {costs.workspaces===null ? <p className="ar-alert">Détail des crédits par espace indisponible.</p> : !!costs.workspaces.length && <section>
      <h2>Crédits utilisés par espace</h2>
      <ReportTable label="Crédits par espace" headings={['Espace','Inclus','Achetés','Valeur des achats utilisés','Entrée en cache','Coût fournisseur']}
        rows={costs.workspaces.map(row=>({
          key:row.workspace,values:[row.workspace,row.included,row.purchased,row.purchased/STUDIO_SOL_CREDITS_PER_DOLLAR,row.input?row.cached/row.input:null,row.maxUsd],
          display:[undefined,undefined,undefined,dollars(row.purchased/STUDIO_SOL_CREDITS_PER_DOLLAR),rate(row.cached,row.input),cost(row)],
        }))}/>
      <p className="ar-note">Appels chiffrés après remboursements. Les achats sont valorisés au taux de conversion des crédits. Promotions fournisseur exclues. Le cache mesure la part des jetons d’entrée réutilisés.</p>
    </section>}
  </>;
}

function MiloQuality({metrics}:{metrics:Available}) {
  const {total,composer,studio,studioJobs} = metrics;
  const reviewed=total.useful+total.needsWork;
  return <>
    <section>
      <div className="ar-line"><h2>Évaluations internes</h2><a href="#revues">Relire une demande</a></div>
      <p className="ar-note">{reviewed ? `${count(total.useful)} utile${total.useful>1?'s':''} et ${count(total.needsWork)} à revoir.` : 'Aucune demande évaluée.'}
        {' '}Dernier avis par demande. La satisfaction client reste inconnue.</p>
      <ReportTable label="Évaluations par espace" headings={['Espace','Demandes','Utiles','À revoir','Part évaluée']}
        rows={[composer,studio].map(row=>{
          const rated=row.useful+row.needsWork;
          return {key:row.source,values:[row.source==='composer'?'Create':'Studio',row.requests,row.useful,row.needsWork,row.requests?rated/row.requests:null],
            display:[undefined,undefined,undefined,undefined,rate(rated,row.requests)]};
        })}/>
    </section>
    <div className="ar-two">
      <ReportRows title="Create" rows={[['Propositions de prompt ou de script',count(composer.proposals)],['Réponses complètes',count(composer.complete)]]}
        description="L’application d’une proposition et la génération qui suit ne sont pas attribuées ici."/>
      {studioJobs ? <ReportRows title="Studio" rows={[
        ['Générations liées terminées',`${count(studioJobs.completed)} / ${count(studioJobs.linked)}`],
        ['Comptes concernés',count(studioJobs.accounts)],
      ]}/> : <p className="ar-alert">Les résultats des générations liées à Studio sont indisponibles.</p>}
    </div>
  </>;
}
