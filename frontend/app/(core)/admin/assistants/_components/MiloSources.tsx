import {ReportRows} from '@/components/admin/reports/ReportSummary';
import {ReportTable} from '@/components/admin/reports/ReportTable.client';
import type {MiloCosts} from '@/server/admin-assistant-review/milo-costs';
import type {MiloSources as Data,SourceCost,SourceStats} from '@/server/admin-assistant-review/milo-sources';
import {SourceControl} from './SourceControl.client';

const names={page:'Pages publiques',search:'Recherche Web',youtube:'Vidéos YouTube'};
const supplier={page:'Site direct',search:'OpenAI',youtube:'Google Vertex AI'};
const count=new Intl.NumberFormat('fr-FR').format;
const plural=(n:number,name:string)=>count(n)+' '+name+(n>1?'s':'');
const currency=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:5});
const usd=(n:number)=>n>0 && n<0.00001 ? '< 0,00001 $' : currency.format(n)+' $';
function cost(row:SourceCost & {pending?:number}) {
  if (!row.priced && row.unpriced) return 'Inconnu';
  if (!row.priced && row.pending) return 'En cours';
  const low=usd(row.minUsd),high=usd(row.maxUsd);
  return low===high ? high : low+' – '+high;
}
function total(chat:SourceCost,extra:SourceCost) {
  return cost({minUsd:chat.minUsd+extra.minUsd,maxUsd:chat.maxUsd+extra.maxUsd,
    priced:chat.priced+extra.priced,unpriced:chat.unpriced+extra.unpriced});
}

export function SourcesLine({data}:{data?:Data|null}) {
  if (data===undefined) return null;
  if (!data) return <p className="ar-alert">Suivi Web et YouTube indisponible.</p>;
  const r=data.clients;
  return <p className="ar-note" style={{marginTop:8}}>
    <a href="#sources">Web et YouTube</a> · {plural(r.reads,'lecture')} · {cost(r)} en plus du chat
    {r.unpriced>0 && ` · ${count(r.unpriced)} sans prix`}
    {r.pending>0 && ` · ${count(r.pending)} en cours`}
  </p>;
}

function UsageTable({rows,label}:{rows:SourceStats[]; label:string}) {
  return <ReportTable label={label} headings={['Source','Coût connu','Lectures','Fournisseur','Réussies','Échecs','À vérifier','En cours','Sans prix']}
    alignLeft={[0,3]} rows={rows.map(row=>({
      key:row.kind,
      values:[names[row.kind],row.priced||!row.reads?row.maxUsd:null,row.reads,supplier[row.kind],
        row.ok,row.failed,row.unknown,row.pending,row.unpriced],
      display:[undefined,cost(row)],
    }))}/>;
}

export function MiloSources({data,costs}:{data?:Data|null;costs:MiloCosts|null}) {
  if (!data) return <p className="ar-alert">Le journal des sources est indisponible. Les frais supplémentaires restent à vérifier.</p>;
  const {clients,admin}=data;
  const rows=data.rows.filter(row=>!row.admin);
  const adminRows=data.rows.filter(row=>row.admin);
  const missing=clients.unpriced+(costs?.total.unpriced??0);
  const missingSources=clients.unpriced+admin.unpriced;
  return <>
    <div className="ar-two">
      <ReportRows title="Coût fournisseur connu · clients" rows={[
        ['Chat Milo · Create et Studio',costs?cost(costs.total):null],
        ['Web et YouTube · Studio',cost(clients)],
        ['Total chat et sources',costs?total(costs.total,clients):null],
      ]} description={`Estimation en USD avant crédits offerts, hors génération et analyse des fichiers. ${missing?plural(missing,'appel')+' sans prix. ':''}Les crédits habituels du chat s’appliquent sans supplément Web ou YouTube.`}/>
      <section>
        <h2>Accès dans Studio</h2>
        <dl className="ar-rows">{data.settings.map(setting=>
          <SourceControl key={setting.kind+'-'+setting.revision} setting={setting} canManage={data.canManage} name={names[setting.kind]}/>
        )}</dl>
        <p className="ar-note">Chaque changement s’applique aux nouveaux messages de tous les utilisateurs. Les appels déjà lancés se terminent.</p>
      </section>
    </div>
    {!!(clients.unpriced+admin.unpriced+clients.unknown+admin.unknown) && <p className="ar-alert" role="status">
      Relevé incomplet. {plural(missingSources,'lecture')} sans prix{admin.unpriced>0?`, dont ${count(admin.unpriced)} en admin`:''}.
      {' '}Un appel interrompu peut avoir été facturé.
    </p>}
    <section>
      <h2>Lectures clients</h2>
      <UsageTable rows={rows} label="Lectures clients par source"/>
      <p className="ar-note">Une lecture par message, reprises dédupliquées. « À vérifier » signale une réponse incertaine ou absente après deux minutes.
        {' '}« Sans prix » inclut les lectures terminées ou à vérifier dont le coût manque. Les échecs chiffrés sont inclus dans le coût.</p>
    </section>
    <div className="ar-two">
      <ReportRows title="Détail des appels clients" rows={[
        ['Recherches OpenAI confirmées',count(clients.searches)],
        ['Jetons vidéo Google',count(clients.video)],
        ['Jetons audio Google',count(clients.audio)],
        ['Jetons en entrée et en sortie',count(clients.input)+' / '+count(clients.output)],
      ]} description="Le coût OpenAI inclut les actions de recherche et les jetons. Google facture la vidéo séparément. La lecture directe d’une page n’ajoute aucun frais d’outil."/>
      <ReportRows title="Essais admin · hors chiffres clients" rows={[
        ['Lectures',count(admin.reads)],
        ...adminRows.map((r):[string,string]=>[names[r.kind],`${count(r.reads)} · ${cost(r)}`]),
        ['Total des sources en admin',cost(admin)],
      ]} description={`Sources clients et admin réunies · ${total(clients,admin)}. Seuls les appels passés par Studio figurent ici.`}/>
    </div>
    {admin.reads>0 && <details className="ar-info"><summary>Détail des essais admin</summary>
      <UsageTable rows={adminRows} label="Lectures admin par source"/>
    </details>}
    {data.days.length>0 && <section>
      <h2>Suivi quotidien des clients · Madrid</h2>
      <ReportTable label="Coût quotidien des sources" headings={['Jour','Coût connu','Lectures','Réussies','Échecs','Sans prix']}
        rows={data.days.map(row=>({key:row.day,values:[row.day,row.priced?row.maxUsd:null,row.reads,row.ok,row.failed,row.unpriced],
          display:[row.day.split('-').reverse().join('/'),cost(row)]}))}/>
    </section>}
  </>;
}
