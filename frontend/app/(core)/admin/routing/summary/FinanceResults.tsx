import Link from 'next/link';
import { Download } from 'lucide-react';
import { ReportPanels } from '@/components/admin/reports/ReportPanels.client';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { ReportTimeline } from '@/components/admin/reports/ReportTimeline.client';
import { ReportSummary } from '@/components/admin/reports/ReportSummary';
import { PROVIDER_LABELS } from '@/lib/video-purchase-decision';
import type { ReportPeriod } from '@/server/admin-routing-finance/period';
import { financeTimeline, type routingFinanceSummary } from '@/server/admin-routing-finance/summary';

type Report = ReturnType<typeof routingFinanceSummary>;
const money = new Intl.NumberFormat('fr-FR', {style:'currency', currency:'USD', currencyDisplay:'narrowSymbol', maximumFractionDigits:4});
const usd = (micros: number) => money.format(micros / 1_000_000);
const decimal = (cents: number) => (cents / 100).toLocaleString('fr-FR', {minimumFractionDigits:2, maximumFractionDigits:2});
const n = (value: number) => value.toLocaleString('fr-FR');
function supplier(id: string | null) {
  return id && Object.hasOwn(PROVIDER_LABELS,id) ? PROVIDER_LABELS[id as keyof typeof PROVIDER_LABELS] : id || 'Non confirmé';
}

function AccountingFiles({ filters }: {filters:string}) {
  return <>
    <h2>Fichiers comptables</h2>
    <dl className="ar-rows">
      {[
        ['summary','Synthèse','Volumes, coûts estimés et devis de référence'],
        ['purchases','Achats','Par date de création de la génération'],
        ['attempts','Tentatives','Par date d’envoi, échecs et nouvelles tentatives inclus'],
        ['receipts','Mouvements','Par date de comptabilisation du débit ou du remboursement'],
      ].map(([file,label,note]) => <div key={file}>
        <dt><strong>{label}</strong> · {note}</dt>
        <dd><a download className="ad-button" aria-label={label+' CSV'}
          href={'/api/admin/routing/finance?' + filters + '&file=' + file}><Download size={14} /> CSV</a></dd>
      </div>)}
    </dl>
  </>;
}

function Receipts({report}:{report:Report}) {
  const { receipts,spread } = report;
  return <>
    <ReportTable label="Utilisation par devise" headings={['Devise','Écritures','Débits','Remboursements','Utilisation nette']}
      rows={receipts.map(({currency,count,charges,refunds})=>({
        key:currency, values:[currency === 'unspecified' ? 'Non renseignée' : currency,count,charges,refunds,charges-refunds],
        display:[undefined,undefined,decimal(charges),decimal(refunds),decimal(charges-refunds)]
      }))}/>
    <p className="ar-note">Mouvements de génération enregistrés sur la période, y compris les remboursements de créations antérieures.
      Les recharges sont dans <Link prefetch={false} href="/admin/transactions">Transactions</Link>.</p>
    <h2 className="mt-5">Utilisation nette en USD après coût estimé · {spread.jobs ? usd(spread.micros) : '—'}</h2>
    <p className="ar-note">Calcul sur {n(spread.jobs)} livraisons chiffrées avec débits exclusivement en USD sur la période,
      avant autres frais, coûts et remboursements ultérieurs.</p>
  </>;
}

export function FinanceResults({ report, filters, period, now }: {
  report: Report; filters:string; period:ReportPeriod; now:number;
}) {
  const { total:t, routes, days } = report;
  const attempts = '/admin/routing?view=attempts&scope=tracked&'+filters;
  return <>
    <ReportSummary label="Indicateurs de routage vidéo" items={[
      {label:'Coût estimé',value:t.priced ? usd(t.costMicros) : null,note:`${n(t.priced)} sur ${n(t.delivered)} livraisons chiffrées`},
      {label:'Coût moyen',value:t.priced ? usd(t.costMicros/t.priced) : null,note:'Par livraison chiffrée',tone:'purple'},
      {label:'Économies estimées',value:t.comparable ? usd(t.savingsMicros) : null,note:`${n(t.comparable)} devis comparables`,tone:t.savingsMicros < 0 ? 'red' : 'green'},
      {label:'Demandes avec relais',value:n(t.fallbacks),note:
        <Link prefetch={false} href={attempts+'&status=fallback'}>Sur {n(t.jobs)} générations →</Link>,tone:'amber'},
    ]} />
    <ReportPanels label="Rapport de routage" panels={[
      {id:'routes',label:'Par fournisseur',count:routes.length,content:<>
        <ReportTable label="Coûts par fournisseur et modèle" searchable={routes.length>5?'Filtrer par modèle ou fournisseur':undefined}
          alignLeft={[0,1]} limitHeight headings={['Fournisseur','Modèle','Demandes','Livrées','Relais','Chiffrées','Coût estimé','Moyenne','Économies']}
          rows={routes.map(row=>{
            const average=row.priced ? row.costMicros/row.priced : null;
            return {
              key:JSON.stringify([row.engine,row.provider]),
              values:[supplier(row.provider),row.engine,row.jobs,row.delivered,row.fallbacks,row.priced,row.priced ? row.costMicros : null,
                average,row.comparable ? row.savingsMicros : null],
              display:[undefined,<Link key="engine" title="Voir toutes les tentatives de ce modèle" prefetch={false}
                href={attempts+'&engine='+encodeURIComponent(row.engine)}>{row.engine} ↗</Link>,
                undefined,undefined,undefined,undefined,row.priced?usd(row.costMicros):undefined,
                average!==null?usd(average):undefined,row.comparable?usd(row.savingsMicros):undefined],
              details:<p>{n(row.comparable)} livraisons avec devis comparables · référence {row.comparable?usd(row.baselineMicros):'—'}
                {' · '}sélection {row.comparable?usd(row.baselineMicros-row.savingsMicros):'—'}</p>
            };
          })}/>
        <p className="ar-note">Modèles vidéo suivis par le routeur. Un relais correspond à un changement de fournisseur confirmé.
          Les économies comparent les deux devis conservés pour une même livraison. Coûts estimés hors tentatives échouées,
          à rapprocher des factures fournisseurs.</p>
      </>},
      {id:'volume',label:'Évolution',content:<>
        <ReportTimeline title="Demandes vidéo et livraisons" data={financeTimeline(days,period)}
          end={new Date(Math.min(now,Date.parse(period.to)+86_400_000)).toISOString()}
          labels={['Demandes','Livrées']} zone="UTC" />
        <p className="ar-note">Les livraisons sont rattachées au jour de création de la demande. <Link prefetch={false} href={attempts}>Voir les tentatives →</Link></p>
      </>},
      {id:'usage',label:'Débits et remboursements',content:<Receipts report={report}/>},
      {id:'exports',label:'Exports CSV',content:<AccountingFiles filters={filters}/>},
    ]}/>
  </>;
}
