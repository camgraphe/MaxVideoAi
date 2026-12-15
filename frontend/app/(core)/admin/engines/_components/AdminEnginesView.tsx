import Link from 'next/link';
import Image from 'next/image';
import { Layers3 } from 'lucide-react';
import { getPartnerBrandMark } from '@/lib/brand-partners';
import { ReportSummary, ReportRows, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportTable, type ReportRow } from '@/components/admin/reports/ReportTable.client';
import { ReportPanels } from '@/components/admin/reports/ReportPanels.client';
import { ReportTimeline } from '@/components/admin/reports/ReportTimeline.client';
import { ReportPeriod, ReportInterval } from '@/components/admin/reports/ReportPeriod';
import {
  type AdminEnginesViewModel, type EngineConfigSnapshot, formatCurrency, formatNumber, formatDuration,
  needsConfigAttention, summarizeConfig, percent,
} from '../_lib/admin-engines-view-model';

const search = 'Rechercher un modèle';
const unavailable = <p role="status" className="ar-empty">Données indisponibles pour ce relevé.</p>;

function ModelName({id,label}:{id:string;label:string}) {
  const icon=getPartnerBrandMark({id})?.light.src;
  return <span className="ar-model" title={id}>{icon ? <Image unoptimized src={icon} width={18} height={18} alt=""/> :
    <Layers3 size={15}/>}{label}</span>;
}

function buildCommercialColumns(model:AdminEnginesViewModel):ReportRow[] {
  return model.commercialRows.map(row=>{
    const params=new URLSearchParams({engineId:row.id,from:model.range.from,to:model.range.to});
    const users=row.usage?.distinctUsers30d ?? (model.hasUsage && !row.completed ? 0 : null);
    const charges=row.usage?.rendersAmount30dUsd ?? (model.hasUsage && !row.completed ? 0 : null);
    const remaining = row.total==null ? null : row.total-row.completed-row.failed-row.canceled;
    return {
      key:row.id, values:[row.label,row.total,row.completed,row.failed,row.rate,users,charges],
      display:[<ModelName key="title" {...row}/>,undefined,undefined,
        row.failed ? <span key="failed" className="ar-failure">{formatNumber(row.failed)}</span> : undefined,
        row.rate==null?undefined:percent(row.rate),undefined,charges==null?undefined:formatCurrency(charges)],
      details:<>
        <div className="ar-line"><strong>{row.id}</strong>
          <div className="ar-tools">
            {row.latestFailure && <Link prefetch={false} href={'/admin/jobs?jobId='+encodeURIComponent(row.latestFailure)}>Dernier échec</Link>}
            <Link prefetch={false} href={'/admin/jobs?'+params}>Générations de la période, équipe comprise →</Link>
          </div>
        </div>
        <div className="ar-two">
          <ReportRows rows={[[ 'Annulations',row.canceled],['Autres statuts',remaining],
            ['Part des générations terminées',row.usage?percent(row.usage.shareOfTotalRenders30d):null]]}/>
          <ReportRows rows={[[ 'Débit moyen par compte',row.usage?formatCurrency(row.usage.avgSpendPerUser30d):null],
            ['Part des débits',row.usage?percent(row.usage.shareOfTotalRevenue30d):null]]}/>
        </div>
      </>,
    };
  });
}

function buildOperationalColumns(ops:NonNullable<AdminEnginesViewModel['operations']>):ReportRow[] {
  return ops.events.map(row=>({key:row.engineId+'/'+row.mode,
    values:[row.engineLabel,row.mode,row.acceptedCount,row.rejectedCount,row.completedCount,row.failedCount]}));
}

function Performance({operations}:AdminEnginesViewModel) {
  if (!operations) return unavailable;
  return <>
    <section>
      <h2>Délais observés</h2>
      <ReportTable label="Délais observés" limitHeight searchable={search} headings={['Modèle','Mesures','Moyenne','95ᵉ percentile']}
        rows={operations.durations.map(row=>({key:row.engineId,values:[row.engineLabel,row.observedSampleCount??null,row.averageDurationMs,row.p95DurationMs],
          display:[undefined,undefined,formatDuration(row.averageDurationMs),formatDuration(row.p95DurationMs)]}))}/>
      <p className="ar-note">Du lancement à la première fin confirmée dans le journal FAL, attente comprise. Seules les demandes mesurables entrent dans le calcul.</p>
    </section>
    <details className="ar-info"><summary>Événements techniques par mode</summary>
      <p className="ar-note">Une demande peut produire plusieurs événements. Les volumes de ce journal ne s’additionnent pas.</p>
      <ReportTable label="Événements techniques" searchable={search} limitHeight alignLeft={[0,1]} rows={buildOperationalColumns(operations)}
        headings={['Modèle','Mode','Acceptations','Rejets','Fins','Erreurs']}/>
    </details>
  </>;
}

function Costs({spend}:AdminEnginesViewModel) {
  if (!spend) return unavailable;
  const priced=spend.reduce((sum,row)=>sum+row.available,0);
  const known=spend.reduce((sum,row)=>sum+(row.amount??0),0);
  return <>
    <div className="ar-line"><h2>{priced ? formatCurrency(known)+' de coûts renseignés' : 'Aucun coût renseigné'}</h2>
      <Link href="/admin/routing" prefetch={false}>Détail du routage →</Link>
    </div>
    <ReportTable label="Coûts fournisseurs" searchable={search} limitHeight
      headings={['Modèle','Tentatives','Avec coût','Sans coût','Sans tentative','Coût connu']}
      rows={spend.map(row=>({key:row.id,values:[row.label,row.attempts,row.available,row.attempts-row.available,row.untracked,row.amount],
        display:[<ModelName key="title" {...row}/>,undefined,undefined,undefined,undefined,formatCurrency(row.amount)]}))}/>
    <p className="ar-note">Tentatives rattachées aux demandes de la période, y compris les reprises. Les demandes sans tentative enregistrée sont comptées à part. Les coûts manquants restent inconnus.</p>
  </>;
}

function ConfigInlineSummary({row}:{row:EngineConfigSnapshot}) {
  return <span className="ad-dot" data-tone={!row.active?'bad':needsConfigAttention(row)?'warn':'good'}>
    {!row.active?'Désactivé':row.availability!=='available'?row.availability:row.status==='live'?'Disponible':row.status}
  </span>;
}

function AdminEngineConfigurationPanel({ config }:AdminEnginesViewModel) {
  if (!config) return unavailable;
  const summary=summarizeConfig(config);
  const amount=(value:number|null,code:string)=>value==null?'—':formatCurrency(value/100,code);
  return <>
    <div className="ar-line"><h2>{summary.active} actifs sur {summary.total} · {summary.attention} à vérifier</h2>
      <Link href="/admin/pricing" prefetch={false}>Tarification →</Link></div>
    <p className="ar-note">Catalogue actuel, en lecture seule. Les réglages existants restent actifs. Les tarifs par défaut varient selon le mode et les options.</p>
    <ReportTable label="Configuration des modèles" alignLeft={[0,1,2]} searchable={search} limitHeight
      headings={['Modèle','Accès','Latence','Durée max.','Par seconde','Forfait']}
      rows={config.map(row=>({
        key:row.engineId,values:[row.engineLabel,row.active?row.availability+' '+row.status:'Désactivé',row.latencyTier??null,
          row.maxDurationSec,row.perSecondCents,row.flatCents],
        display:[<ModelName key="title" id={row.engineId} label={row.engineLabel}/>,<ConfigInlineSummary key="state" row={row}/>,undefined,
          row.maxDurationSec==null?undefined:row.maxDurationSec+' s',amount(row.perSecondCents,row.currency),amount(row.flatCents,row.currency)],
        details:<div className="ar-two">
          <ReportRows title={row.engineId} rows={[[ 'État',row.status],['Disponibilité',row.availability],
            ['Résolutions',row.resolutions.join(', ')||null],['Réglage spécifique',row.adjusted?'Oui':'Non']]}/>
          <ReportRows title="Référence du catalogue" rows={[[ 'Résolutions',row.baseline.resolutions.join(', ')||null],
            ['Par seconde',amount(row.baseline.perSecondCents,row.baseline.currency)],['Forfait',amount(row.baseline.flatCents,row.baseline.currency)]]}/>
        </div>,
      }))}/>
  </>;
}

export function AdminEnginesView({model}:{model:AdminEnginesViewModel}) {
  const {range,excludeInternal,timeline}=model;
  return <div className="ar-report">
    <header className="ad-heading">
      <div><h1>Modèles</h1><ReportInterval range={range}/></div>
      <ReportPeriod path="/admin/engines" range={range} excludeInternal={excludeInternal}/>
    </header>
    <ReportSummary items={model.overviewCards}/>
    <ReportPanels label="Rapports par modèle" extra={<ReportTools/>} panels={[
      {id:'activite',label:'Activité',content:<>
        {!model.hasActivity && <p role="status" className="ar-alert">Bilan des générations indisponible.</p>}
        {!model.hasUsage && <p role="status" className="ar-alert">Débits et comptes indisponibles.</p>}
        {(model.hasActivity || model.hasUsage) && <ReportTable label="Activité des modèles" limitHeight searchable={search}
          headings={['Modèle','Demandes','Terminées','Échecs','Taux d’échec','Comptes','Débits']} rows={buildCommercialColumns(model)}/>}
        <p className="ar-note">Taux d’échec sur les demandes terminées ou échouées. Comptes distincts et débits USD de la période pour les générations terminées. Ouvrez une ligne pour le détail.</p>
      </>},
      {id:'evolution',label:'Évolution',content:timeline ? <ReportTimeline title="Demandes par date de création"
        labels={['Demandes','Échecs']} zone="Europe/Madrid" end={range.to} data={timeline}/> : unavailable},
      {id:'delais',label:'Délais et événements',content:<Performance {...model}/>},
      {id:'couts',label:'Coûts',content:<Costs {...model}/>},
      {id:'configuration',label:'Configuration',content:<AdminEngineConfigurationPanel {...model}/>},
    ]}/>
  </div>;
}
