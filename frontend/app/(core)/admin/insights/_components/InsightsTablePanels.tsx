import Link from 'next/link';
import { buildAdminWalletReportHref,buildActivityReceiptsHref } from '@/lib/admin/transaction-history';
import { buildAdminUsersHref } from '@/lib/admin/registration-reporting';
import { periodCaption } from '@/lib/admin/overview-trends';
import type { AdminMetricsComparison } from '@/lib/admin/types';
import type { readMonthlyHistory } from '@/server/admin-metrics/admin-history';
import { ReportTable, type ReportRow } from '@/components/admin/reports/ReportTable.client';
import { buildRecentLedgerRows } from '../_lib/insights-revenue-helpers';
import { summarizeWalletFlow } from '../_lib/insights-series-helpers';

type Props={comparison:AdminMetricsComparison;excludeAdmin:boolean};
const number=new Intl.NumberFormat('fr-FR').format;
const currency=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).format;
const month=new Intl.DateTimeFormat('fr-FR',{month:'short',year:'numeric',timeZone:'Europe/Madrid'});
const day=new Intl.DateTimeFormat('fr-FR',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Madrid'});
const hour=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid',timeZoneName:'shortOffset'});
const dollars=(amount:number|null)=>amount==null?'—':currency(amount/100);

function StripePaymentsPanel({comparison,excludeAdmin}:Props) {
  const {current,previous}=comparison;
  const now=new Map(current.stripePayments.map(p=>[p.currency,p]));
  const before=new Map(previous.stripePayments.map(p=>[p.currency,p]));
  const codes=[...new Set([...now.keys(),...before.keys()])].sort();
  return <section>
    <div className="ar-line"><h2>Paiements Stripe par devise</h2>
      <Link prefetch={false} href={buildAdminWalletReportHref(comparison.range,excludeAdmin,'topup')}>Justificatifs des recharges →</Link></div>
    <p className="ar-note">Paiements bruts pour recharger le portefeuille, avant frais et remboursements. Chaque devise est présentée séparément.</p>
    {comparison.walletAvailable ? <ReportTable label="Paiements Stripe" headings={['Devise','Paiements','Montant','Paiements préc.','Montant préc.']}
      rows={codes.map(code=>{
        const current=now.get(code),prior=before.get(code);
        return {key:code,values:[code,current?.count??0,current?.amountCents??0,prior?.count??0,prior?.amountCents??0],
          display:[undefined,undefined,dollars(current?.amountCents??0),undefined,dollars(prior?.amountCents??0)]};
      })}/> : <p className="ar-empty">Paiements indisponibles.</p>}
    {current.stripePaymentsMissingAmount+previous.stripePaymentsMissingAmount>0 &&
      <p className="ar-alert">Montants non renseignés · {current.stripePaymentsMissingAmount} sur la période, {previous.stripePaymentsMissingAmount} sur la précédente.</p>}
  </section>;
}

export function RevenueBoardTable({comparison,excludeAdmin}:Props) {
  const {current,previous,range,walletAvailable,registrationsAvailable}=comparison;
  const stats=(period:typeof current)=>{
    const data=summarizeWalletFlow(period);
    return [
      registrationsAvailable?period.signupsDaily.reduce((sum,p)=>sum+p.value,0):null,
      period.activeAccountsTotal,
      ...[data.topups.amountCents,data.grossCharges.amountCents,data.refunds.amountCents,
        data.grossCharges.amountCents-data.refunds.amountCents,data.creditReversals.amountCents,
        data.walletBalanceDeltaUsd==null?null:Math.round(data.walletBalanceDeltaUsd*100)].map(n=>walletAvailable?n:null),
    ];
  };
  const labels=['Inscriptions','Comptes actifs','Recharges','Débits bruts','Remboursements','Dépenses nettes','Reprises de crédit','Variation du portefeuille'];
  const links=[buildAdminUsersHref(range,excludeAdmin),undefined,buildActivityReceiptsHref(range,excludeAdmin,'topups'),
    buildActivityReceiptsHref(range,excludeAdmin,'charges'),undefined,undefined,undefined,buildAdminWalletReportHref(range,excludeAdmin)];
  const now=stats(current),before=stats(previous);
  const rows=labels.map((label,i)=>{
    const a=now[i],b=before[i];
    const change=a==null||b==null?null:a-b;
    const percent=change==null||!b||b<0?null:change/b;
    const display=(n:number|null)=>n==null?'—':i<2?number(n):dollars(n);
    const href=links[i];
    return {key:label,values:[label,a,b,change,percent],
      display:[href?<Link key="link" prefetch={false} href={href}>{label}</Link>:undefined,display(a),display(b),
        (change && change>0?'+':'')+display(change),percent==null?'—':percent.toLocaleString('fr-FR',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'})]};
  });
  const funding=current.walletFunding;
  const volume=summarizeWalletFlow(current);
  return <section>
    <div className="ar-line"><h2>Activité et portefeuille · USD</h2>
      <Link href={buildAdminWalletReportHref(range,excludeAdmin)} prefetch={false}>Journal du portefeuille →</Link>
    </div>
    <p className="ar-note">Comparaison avec le {periodCaption(comparison.previousRange,true)} · Madrid</p>
    <ReportTable label="Activité et portefeuille" noSort={[0,1,2,3,4]} headings={['Indicateur','Période','Précédente','Écart','Variation']} rows={rows}/>
    {funding && <p className="ar-note">{number(volume.topups.count)} recharges · {number(volume.grossCharges.count)} débits · {number(volume.refunds.count)} remboursements.
      La variation du portefeuille inclut les recharges et remboursements crédités et déduit les paiements par portefeuille et les reprises de crédit.</p>}
    {!comparison.walletAvailable && <p className="ar-alert">Portefeuille indisponible.</p>}
  </section>;
}

export function WalletReport(props:Props) {
  return <><RevenueBoardTable {...props}/><StripePaymentsPanel {...props}/></>;
}

export function DailyLedgerTable({comparison,excludeAdmin}:Props) {
  const {current,range}=comparison;
  const perHour=range.days===1;
  const dates=buildRecentLedgerRows(current,90);
  const rows:ReportRow[]=dates.map((row,i)=>{
    const period={from:row.date,to:dates[i-1]?.date??range.to};
    const label=(perHour?hour:day).format(new Date(row.date));
    const display=(value:number|null)=>value==null?'—':currency(value);
    return {key:row.date,values:[row.date,row.signups,row.active,row.topupsUsd,row.grossChargesUsd,row.refundsUsd,row.netSpendUsd],
      display:[label,row.signups==null?undefined:<Link key="users" href={buildAdminUsersHref(period,excludeAdmin)} prefetch={false}>{row.signups}</Link>,undefined,
        row.topupsUsd==null?undefined:<Link key="topups" href={buildActivityReceiptsHref(period,excludeAdmin,'topups')} prefetch={false}>{display(row.topupsUsd)}</Link>,
        row.grossChargesUsd==null?undefined:<Link key="charges" href={buildActivityReceiptsHref(period,excludeAdmin,'charges')} prefetch={false}>{display(row.grossChargesUsd)}</Link>,
        display(row.refundsUsd),display(row.netSpendUsd)]};
  });
  return <section>
    <h2>{perHour?'Relevé horaire':'Relevé quotidien'} · USD</h2>
    <p className="ar-note">Ouvrez une valeur pour consulter les comptes, les recharges ou les débits correspondants. Les actifs sont dédupliqués par intervalle.</p>
    <ReportTable label="Relevé de la période" limitHeight headings={[perHour?'Début · Madrid':'Date','Inscrits','Actifs','Recharges','Débits','Remboursés','Dépense nette']} rows={rows}/>
  </section>;
}

export function MonthlyRollupTable({rows,excludeAdmin}:{rows:Awaited<ReturnType<typeof readMonthlyHistory>>;excludeAdmin:boolean}) {
  return <section>
    <h2>Historique mensuel · USD</h2>
    <p className="ar-note">Le dernier mois est en cours. Les mois précédents couvrent des mois civils complets. Les dépenses nettes excluent les reprises de crédit.</p>
    <ReportTable label="Douze derniers mois" headings={['Mois','Inscrits','Actifs','Générations','Recharges','Débits','Remboursés','Dépense nette']}
      rows={rows.map(row=>{
        const window={from:row.start,to:row.end};
        const net=row.charges==null||row.refunds==null?null:row.charges-row.refunds;
        return {key:row.start,values:[row.start,row.signups,row.active,row.renders,row.topups,row.charges,row.refunds,net],
          display:[month.format(new Date(row.start)),row.signups==null?undefined:<Link key="accounts" prefetch={false}
            href={buildAdminUsersHref(window,excludeAdmin)}>{number(row.signups)}</Link>,undefined,undefined,
            row.topups==null?undefined:<Link key="topups" prefetch={false} href={buildActivityReceiptsHref(window,excludeAdmin,'topups')}>{dollars(row.topups)}</Link>,
            row.charges==null?undefined:<Link key="charges" prefetch={false} href={buildActivityReceiptsHref(window,excludeAdmin,'charges')}>{dollars(row.charges)}</Link>,
            dollars(row.refunds),dollars(net)]};
      })}/>
  </section>;
}
