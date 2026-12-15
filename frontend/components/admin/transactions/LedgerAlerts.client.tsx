'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { TransactionAnomalies } from '@/server/admin-transactions/types';
import { AdminDrawer } from '../AdminDrawer.client';
import { formatMoney, ledgerDate } from './presentation';

export type LedgerAlertsData = {
  large: Pick<TransactionAnomalies['largeRefunds'][number], 'receiptId'|'amountCents'|'currency'|'createdAt'>[];
  invalid: Pick<TransactionAnomalies['invalidCharges'][number], 'receiptId'|'createdAt'>[];
  frequent: Pick<TransactionAnomalies['frequentRefundUsers'][number], 'userId'|'refundCount'>[];
};

export function LedgerAlerts({ data }: { data: LedgerAlertsData | null }) {
  const [open, setOpen] = useState(false);
  if (!data) return <small>Alertes indisponibles</small>;
  const { large, invalid, frequent } = data;
  if (!large.length && !invalid.length && !frequent.length) return null;
  return <>
    <button className="tx-warning" type="button" onClick={() => setOpen(true)}>Points à vérifier</button>
    {open && <AdminDrawer title="Points à vérifier" subtitle="Ensemble du journal" onClose={() => setOpen(false)}>
      <p>Jusqu’à 10 résultats par liste, tous filtres confondus. Un remboursement fréquent peut signaler un problème de génération.</p>
      {invalid.length > 0 && <section><h3>Débits nuls ou négatifs</h3>
        {invalid.map(row => <p key={row.receiptId}>
          <Link prefetch={false} href={'/admin/transactions?receipt='+row.receiptId}>Reçu #{row.receiptId}</Link> · {ledgerDate(row.createdAt,'full')}</p>)}
        <Link prefetch={false} href="/admin/transactions?type=attention">Voir les débits à vérifier</Link>
      </section>}
      {frequent.length > 0 && <section><h3>Au moins 3 remboursements en 30 jours</h3>
        {frequent.map(row => <p key={row.userId??'unknown'}>{row.refundCount} · {row.userId ?
          <Link prefetch={false} href={`/admin/transactions?type=refund&q=${encodeURIComponent(row.userId)}`}>{row.userId}</Link> : 'Sans compte'}</p>)}
      </section>}
      {large.length > 0 && <section><h3>Remboursements de 50 000 centimes ou plus</h3>
        {large.map(row => <p key={row.receiptId}>
          <Link prefetch={false} href={'/admin/transactions?receipt='+row.receiptId}>Reçu #{row.receiptId}</Link> · {formatMoney(row.amountCents,row.currency)} · {ledgerDate(row.createdAt,'date')}</p>)}
      </section>}
    </AdminDrawer>}
  </>;
}
