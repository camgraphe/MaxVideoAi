import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { fetchTransactionHistory, fetchTransactionReceipt } from '@/server/admin-transactions/history';
import { parseTransactionHistoryParams, transactionHistoryParams } from '@/lib/admin/transaction-history';
import { AdminTransactionTable } from '@/components/admin/TransactionTable';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { fetchTransactionAnomalies } from '@/server/admin-transactions';
import './transactions.css';

export const metadata = { title: 'Transactions' };
export const dynamic = 'force-dynamic';

function Unavailable({ message }: { message: string }) {
  return <><h1 className="ad-title">Transactions</h1><AdminNotice tone="warning">
    {message} <Link href="/admin/transactions">Revenir au début du journal</Link>
  </AdminNotice></>;
}

async function alerts() {
  try {
    const { largeRefunds, frequentRefundUsers, invalidCharges } = await fetchTransactionAnomalies({readOnly:true});
    return {
      large: largeRefunds.map(({receiptId,amountCents,currency,createdAt}) => ({receiptId,amountCents,currency,createdAt})),
      frequent: frequentRefundUsers.map(({userId,refundCount}) => ({userId,refundCount})),
      invalid: invalidCharges.map(({receiptId,createdAt}) => ({receiptId,createdAt})),
    };
  } catch { return null; }
}

export default async function AdminTransactionsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try { await requireAdmin(); } catch { notFound(); }
  if (!process.env.DATABASE_URL) return <Unavailable message="La base de données est indisponible."/>;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') params.set(key, value);
  }
  let filters;
  try { filters = parseTransactionHistoryParams(params); }
  catch { return <Unavailable message="Filtres invalides."/>; }

  const receipt = params.get('receipt');
  try {
    const [history, initialReceipt, signals] = await Promise.all([
      fetchTransactionHistory(filters),
      receipt && /^[1-9]\d{0,18}$/.test(receipt) ? fetchTransactionReceipt(receipt) : null,
      alerts(),
    ]);
    return <AdminTransactionTable key={transactionHistoryParams(filters).toString()} filters={filters}
      initialTransactions={history.transactions} nextCursor={history.nextCursor} previousCursor={history.previousCursor}
      offset={history.offset} initialReceipt={initialReceipt} alerts={signals}/>;
  } catch (error) {
    console.error('[admin/transactions] history unavailable', error);
    return <Unavailable message="Impossible de charger l’historique."/>;
  }
}
