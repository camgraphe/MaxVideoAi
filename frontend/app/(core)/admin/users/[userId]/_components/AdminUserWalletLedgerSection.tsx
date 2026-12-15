import Link from 'next/link';
import { AdminDataTable } from '@/components/admin-system/surfaces/AdminDataTable';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { formatMoney } from '@/components/admin/transactions/presentation';
import { formatCurrency,formatDateTime,truncateId } from '../_lib/admin-user-detail-format';
import type { AdminUserTopup,AdminUserWallet } from '../_lib/admin-user-detail-types';

export function AdminUserWalletLedgerSection({wallet,topups,userId}:{
  wallet:AdminUserWallet|null;topups:AdminUserTopup[]|null;userId:string;
}) {
  const stats=wallet?.stats,card=wallet?.cardStats;
  const usd=(cents:number|undefined)=>formatCurrency((cents??0)/100);
  return <>
    {stats && card && <div className="ar-two">
      <ReportRows title="Portefeuille · USD" rows={[
        ['Recharges',usd(stats.topup)],['Débits',usd(stats.charge)],['Remboursements',usd(stats.refund)],
        ['Reprises de crédit',usd(stats.credit_reversal)],['Dépenses nettes',usd((stats.charge??0)-(stats.refund??0))],
      ]} description="Le solde tient compte des reprises de crédit. Les dépenses nettes les excluent."/>
      <ReportRows title="Paiements directs · USD" rows={[
        ['Débits',usd(card.charge)],['Remboursements',usd(card.refund)],['Dépenses nettes',usd((card.charge??0)-(card.refund??0))],
      ]} description="Paiements par carte qui ne passent pas par le portefeuille."/>
    </div>}
    <div className="ar-line"><h2>Dernières recharges</h2>
      <Link prefetch={false} className="text-sm" href={'/admin/transactions?period=all&q='+encodeURIComponent(userId)}>Toutes les transactions ↗</Link>
    </div>
    {!topups?<p className="ar-alert">Historique des recharges indisponible.</p>:!topups.length?
      <p className="ar-empty">Aucune recharge enregistrée.</p>:
      <AdminDataTable viewportClassName="ad-grid max-h-96">
        <thead><tr>{['Reçu','Date · Madrid','Libellé','Référence Stripe','Montant'].map(label=>
          <th key={label} scope="col" className={label==='Montant'?'ad-num':undefined}>{label}</th>)}</tr></thead>
        <tbody>{topups.map(t=>{
          const ref=t.stripePaymentIntentId??t.stripeChargeId;
          return <tr key={t.id}>
            <td><Link prefetch={false} href={'/admin/transactions?receipt='+t.id}>#{t.id} ↗</Link></td>
            <td>{formatDateTime(t.createdAt)}</td>
            <td><span className="ad-clip max-w-64" title={t.description??undefined}>{t.description??'—'}</span></td>
            <td title={ref??undefined}>{ref?truncateId(ref):'—'}</td>
            <td className="ad-num">{formatMoney(t.amountCents,t.currency)}</td>
          </tr>;
        })}</tbody>
      </AdminDataTable>}
  </>;
}
