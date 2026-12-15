'use client';

import { useTransition } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChartNoAxesCombined, ChevronRight, CreditCard, Table2 } from 'lucide-react';
import type { AdminTransactionRecord as Receipt } from '@/server/admin-transactions/types';
import { transactionHistoryParams, type TransactionHistoryQuery } from '@/lib/admin/transaction-history';
import { TransactionHistoryControls } from './transactions/TransactionHistoryControls';
import { TransactionSource } from './transactions/TransactionSource';
import { ReceiptDrawer } from './transactions/ReceiptDrawer.client';
import { LedgerAlerts, type LedgerAlertsData } from './transactions/LedgerAlerts.client';
import { entryName, entryState, formatMoney, ledgerDate, mediaName, signedValue } from './transactions/presentation';

type Props = {
  initialTransactions: Receipt[]; filters: TransactionHistoryQuery; nextCursor: string | null;
  previousCursor?: string | null; offset?: number; initialReceipt: Receipt | null; alerts?: LedgerAlertsData | null;
};

function Row({ row, open, current, short }: {
  row: Receipt; open: (row: Receipt) => void; current: boolean; short: boolean;
}) {
  const name = row.userEmail ?? row.userId ?? 'Inconnu';
  const state = entryState(row);
  const model = mediaName(row);
  const date = ledgerDate(row.createdAt, short ? 'time' : 'date');
  const label = entryName(row);
  const amount = signedValue(row);
  return <tr data-selected={current || undefined} data-selectable onClick={event => {
    if (!(event.target as Element).closest('a,button') && !window.getSelection()?.toString()) open(row);
  }}>
    <td className="tx-time" title={ledgerDate(row.createdAt,'full')+' · Madrid'}><time dateTime={row.createdAt}>{date}</time></td>
    <td className="tx-receipt">
      <button type="button" aria-label={`Reçu #${row.receiptId}`} title={`Voir le reçu #${row.receiptId}`}
        className="ad-clip" onClick={() => open(row)}>#{row.receiptId}</button>
    </td>
    <td className="tx-account">
      {row.userId ? <Link prefetch={false} title={name} className="ad-clip" href={'/admin/users/'+encodeURIComponent(row.userId)}>{name}</Link> : name}
    </td>
    <td className="tx-kind-cell">
      <span className="ad-clip" title={row.type === 'refund' ? row.refundReason || row.description || label : label}>{label}</span>
    </td>
    <td className="tx-model" title={model}><span className="ad-clip">{model}</span></td>
    <td className="tx-channel"><TransactionSource row={row}/></td>
    <td className="tx-state" title={state.label}><span className="ad-dot" data-tone={state.tone}>{state.label}</span></td>
    <td className="ad-num tx-credits" data-type={row.type}
      title={amount+' '+row.currency+(row.stripePayment ? ' · Stripe '+formatMoney(row.stripePayment.amountCents,row.stripePayment.currency) : '')}>
      <span className="ad-clip">{row.walletFunded === false && <CreditCard size={13} aria-label="Hors portefeuille"/>}{amount}</span>
    </td>
    <td className="tx-more"><ChevronRight size={13} aria-hidden="true"/></td>
  </tr>;
}

export function AdminTransactionTable({ initialTransactions: rows, initialReceipt, filters, nextCursor, previousCursor, offset, alerts }: Props) {
  const router = useRouter();
  const [pending, navigate] = useTransition();
  const receipt = useSearchParams()?.get('receipt');
  const index = rows.findIndex(row => String(row.receiptId) === receipt);
  const selected = rows[index] ?? (String(initialReceipt?.receiptId) === receipt ? initialReceipt : null);
  const choose = (row?: Receipt) => {
    const url = new URL(window.location.href);
    if (row) url.searchParams.set('receipt', String(row.receiptId));
    else url.searchParams.delete('receipt');
    window.history.replaceState(null, '', url.pathname+url.search);
  };
  const ascending = filters.order === 'asc';
  const short = filters.period === 'today';
  const go = (url:string) => navigate(() => router.push(url, {scroll:false}));
  const order = () => go('/admin/transactions?'+transactionHistoryParams({...filters, cursor:undefined,order:ascending?'desc':'asc'}));
  return <section className="ad-register tx" aria-busy={pending}>
    <header className="ad-heading">
      <div><h1>Transactions</h1>{alerts !== undefined && <LedgerAlerts data={alerts}/>}</div>
      <nav className="ad-switch" aria-label="Suivi des transactions">
        <Link prefetch={false} href="/admin/transactions" aria-current="page"><Table2 size={14}/>Mouvements</Link>
        <Link prefetch={false} href="/admin/checkout-report">Paiements</Link>
        <Link prefetch={false} href="/admin/insights?focus=charges"><ChartNoAxesCombined size={15}/>Statistiques</Link>
      </nav>
    </header>
    {receipt && !selected && <p role="alert">Reçu introuvable. <button onClick={() => choose()}>Fermer</button></p>}
    <TransactionHistoryControls filters={filters} nextCursor={nextCursor} previousCursor={previousCursor} offset={offset}
      count={rows.length} pending={pending} onNavigate={go} onRefresh={() => navigate(() => router.refresh())}>
      <div className="ad-grid" tabIndex={0} role="region" aria-label="Journal des transactions">
        <table aria-label="Mouvements de crédits" data-short={short || undefined}>
          <thead><tr>
            <th className="tx-time" aria-sort={ascending ? 'ascending':'descending'}>
              <button type="button" disabled={pending} onClick={order} title={ascending?'Plus récents en premier':'Plus anciens en premier'}>
                {short?'Heure':'Date'}{ascending?<ArrowUp size={13}/>:<ArrowDown size={13}/>}
              </button>
            </th>
            <th className="tx-receipt">Reçu</th><th className="tx-account">Utilisateur</th><th className="tx-kind-cell">Type</th>
            <th className="tx-model">Modèle</th><th className="tx-channel">Source</th><th className="tx-state">État</th>
            <th className="tx-credits ad-num">Montant</th><th className="tx-more" aria-label="Détail"/>
          </tr></thead>
          <tbody>{rows.map(row => <Row key={row.receiptId} row={row} open={choose} short={short} current={row===selected}/>)}</tbody>
        </table>
        {!rows.length && <div className="ad-grid-empty">
          <p>Aucun mouvement pour cette recherche.</p>
          <Link prefetch={false} href="/admin/transactions">Réinitialiser les filtres</Link>
        </div>}
      </div>
    </TransactionHistoryControls>
    {selected && <ReceiptDrawer key={selected.receiptId} row={selected} onClose={() => choose()}
      previous={index > 0 ? () => choose(rows[index-1]) : undefined}
      next={index >= 0 && rows[index+1] ? () => choose(rows[index+1]) : undefined}
      purchase={String(initialReceipt?.receiptId)===receipt ? initialReceipt?.videoPurchase : undefined}/>}
  </section>;
}
