import Link from 'next/link';
import { ReportPanels, ReportLink } from '@/components/admin/reports/ReportPanels.client';
import { ReportSummary, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { ReportTimeline } from '@/components/admin/reports/ReportTimeline.client';
import type { MobileData, MobileSelection, MobileReport, MobileSummary } from '@/server/admin-mobile-report';
import { ADMIN_MCP_RANGE_OPTIONS, type AdminMcpRangeLabel } from '../../mcp/_lib/admin-mcp-helpers';

const platforms = { all:'Toutes', ios:'iOS',android:'Android',unknown:'Non précisée' };
const formats:Record<string,string> = {image:'Image',video:'Vidéo',audio:'Audio',unknown:'Inconnu'};
const origins:Record<string,string> = {create:'Create',studio:'Studio',unknown:'Indéterminé'};
const states = {ready:'Prête',failed:'Échec',pending:'En cours',cancelled:'Annulée',missing:'Introuvable'};
const number = new Intl.NumberFormat('fr-FR');
const stamp = new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const percent = new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:1});

function Results({name,rows,names}: {name:string;rows:MobileSummary[];names?:Record<string,string>}) {
  return <ReportTable label={name} headings={[name,'Comptes','Confirmées','Prêtes','Échecs','Annulées','En cours','Sans dossier']}
    rows={rows.map(row=>({key:row.name,values:[names?.[row.name]??row.name,row.accounts,row.submitted,row.ready,row.failed,row.cancelled,row.pending,row.missing]}))}
    empty="Aucune confirmation enregistrée sur cette période." limitHeight/>;
}

function MobileActivity({report:r,to}: {report:MobileReport;to:Date}) {
  const {totals:t} = r;
  const completed = t.ready+t.failed;
  return <>
    <ReportSummary items={[
      {label:'Comptes actifs',value:number.format(t.accounts),note:'Avec une confirmation'},
      {label:'Générations confirmées',value:number.format(t.submitted),note:`${number.format(t.pending)} en cours`,tone:'purple'},
      {label:'Prêtes',value:number.format(t.ready),tone:'green',
        note:completed?percent.format(t.ready/completed)+' des résultats hors annulations':'Aucun résultat terminé'},
      {label:'Échecs',value:number.format(t.failed),note:`${number.format(t.cancelled)} annulations distinctes`,tone:'amber'},
    ]}/>
    {t.missing>0 && <p className="ar-alert">Confirmations sans génération correspondante · {number.format(t.missing)}. Le résultat reste inconnu.</p>}
    <ReportPanels label="Résultats de l’app" extra={<ReportTools/>} panels={[
      {id:'activite',label:'Activité',content:<>
        {t.submitted>0 && <ReportTimeline title="Confirmations et résultats" zone="UTC" labels={['Confirmées','Dont prêtes']} end={to.toISOString()}
          data={r.trend.map(row=>({start:row.name,total:row.submitted,part:row.ready}))}/>}
        <Results name="Plateforme" rows={r.platforms} names={platforms}/>
      </>},
      {id:'medias',label:'Types et parcours',content:<>
        <Results name="Média" rows={r.media} names={formats}/><Results name="Parcours" rows={r.origins} names={origins}/>
      </>},
      {id:'modeles',label:'Modèles',content:<Results name="Modèle" rows={r.models}/>},
      {id:'recentes',label:'Générations',content:<>
        <p className="ar-note">Les 100 dernières confirmations avec un dossier vérifié, tous états confondus.</p>
        <ReportTable label="Dernières confirmations" headings={['Date UTC','Plateforme','Parcours','Média','Modèle','État','Dossier']}
          alignLeft={[0,1,2,3,4,5,6]} noSort={[6]} limitHeight
          empty="Aucun dossier attribuable sur cette période."
          rows={r.recent.map(item=>({
            key:item.jobId,values:[item.confirmedAt,platforms[item.platform],origins[item.origin],formats[item.media]||item.media,item.model,states[item.outcome],item.jobId],
            display:[stamp.format(new Date(item.confirmedAt)),undefined,undefined,undefined,undefined,
              <span className="ad-dot" key="state" data-tone={item.outcome==='ready'?'good':item.outcome==='failed'?'bad':undefined}>
                {states[item.outcome]}</span>,
              <Link key="job" prefetch={false} title={item.jobId} href={'/admin/jobs?jobId='+encodeURIComponent(item.jobId)}>Ouvrir ↗</Link>],
          }))}/>
      </>},
    ]}/>
  </>;
}

export function MobileReportView({data,range,platform,excludeAdmin,from,to}:
  MobileSelection & {range:AdminMcpRangeLabel;data:MobileData}) {
  const href = (period=range,os:string=platform,exclude=excludeAdmin) => {
    const params = new URLSearchParams({range:period});
    if (os!=='all') params.set('platform',os);
    if (!exclude) params.set('excludeAdmin','0');
    return '/admin/mobile?'+params;
  };
  return <div className="ar-report">
    <header className="ad-heading">
      <div><h1>App mobile</h1><p>Du {stamp.format(from)} au {stamp.format(to)} UTC ·{' '}
        <ReportLink prefetch={false} href={href(range,platform,!excludeAdmin)}>{excludeAdmin?'Hors admin':'Admin inclus'}</ReportLink></p></div>
      <div className="ar-title-actions">
        <nav className="ad-switch" aria-label="Plateforme">
          {Object.entries(platforms).map(([id,name])=><ReportLink key={id} href={href(range,id)}
            prefetch={false} aria-current={platform===id?'page':undefined}>{name}</ReportLink>)}
        </nav>
        <nav className="ad-switch" aria-label="Période de confirmation">
          {ADMIN_MCP_RANGE_OPTIONS.map(({value,label})=><ReportLink key={value} href={href(value)}
            prefetch={false} aria-current={range===value?'page':undefined}>{label}</ReportLink>)}
        </nav>
      </div>
    </header>
    {data.report ? <MobileActivity report={data.report} to={to}/> :
      <p className="ar-alert">{data.unavailable==='schema' ?
        'Le suivi de la plateforme de confirmation est absent de cette base.' :
        'Le suivi des confirmations mobiles est momentanément indisponible.'}</p>}
    <details className="ar-info"><summary>Comment lire ces résultats</summary>
      <p>Les confirmations proviennent de Create mobile ou de Studio avec une plateforme mobile déclarée.
        Une confirmation Create mobile sans précision reste dans « Non précisée ». Les usages web de Studio sont exclus.</p>
      <p>Les comptes sont dédupliqués par ligne et pour le total. La réussite est calculée sur les générations prêtes ou en échec.
        La plateforme est déclarée au moment de la confirmation. Les installations, versions et premières ouvertures ne sont pas mesurées ici.</p>
    </details>
  </div>;
}
