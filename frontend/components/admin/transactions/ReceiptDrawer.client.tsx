'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminDrawer } from '../AdminDrawer.client';
import type { AdminTransactionRecord as Receipt, VideoPurchase } from '@/server/admin-transactions/types';
import { isMiloPackTransaction, isMissingJobRecord } from '@/lib/admin/transaction-review';
import { TransactionVideoPurchase } from './TransactionVideoPurchase';
import { TransactionSource } from './TransactionSource';
import { allowsCreditReturn, entryName, entryState, formatMoney, ledgerDate, mediaName, signedValue } from './presentation';

const status: Record<string,string> = {
  paid_wallet:'Portefeuille débité', paid:'Payé', refunded_wallet:'Portefeuille recrédité', refunded:'Remboursé',
  failed:'Échec', completed:'Terminée', pending:'En attente', running:'En cours', canceled:'Annulée',
};

function JobDetails({ row, purchase }: { row: Receipt; purchase?: VideoPurchase | null }) {
  if (isMiloPackTransaction(row)) return <section><h3>Pack de crédits Milo</h3>
    {row.jobId && <p>Référence · {row.jobId}</p>}</section>;
  if (!row.jobId) return null;
  const missing = isMissingJobRecord(row);
  return <section>
    <h3>Génération liée</h3>
    <dl>
      <dt>Modèle</dt><dd>{mediaName(row)}</dd>
      <dt>Identifiant</dt><dd><Link prefetch={false} href={`/admin/jobs?jobId=${encodeURIComponent(row.jobId)}`}>{row.jobId}</Link></dd>
      <dt>État</dt><dd>{missing ? 'Génération introuvable' : row.jobStatus ? status[row.jobStatus] ?? row.jobStatus : 'Inconnu'}</dd>
      {row.jobPaymentStatus && <><dt>Paiement</dt><dd>{status[row.jobPaymentStatus] ?? row.jobPaymentStatus}</dd></>}
      {row.jobCreatedAt && <><dt>Lancée le</dt><dd>{ledgerDate(row.jobCreatedAt,'full')}</dd></>}
      {row.jobStatus === 'failed' && row.jobMessage && <><dt>Motif de l’échec</dt><dd>{row.jobMessage}</dd></>}
      {row.jobVideoUrl && /^(https?:\/\/|\/[^/])/i.test(row.jobVideoUrl) ?
        <><dt>Résultat</dt><dd><a href={row.jobVideoUrl} target="_blank" rel="noreferrer">Ouvrir le média ↗</a></dd></> : null}
    </dl>
    {(row.type === 'charge' || row.type === 'refund') && !missing &&
      <TransactionVideoPurchase key={row.receiptId} receipt={row} initial={purchase}/>}
  </section>;
}

type Props = {
  row: Receipt; purchase?: VideoPurchase | null;
  onClose: () => void; previous?: () => void; next?: () => void;
};

export function ReceiptDrawer({ row, purchase, ...drawer }: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<'idle'|'confirm'|'pending'|'done'|'error'>('idle');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState('');
  const amount = formatMoney(row.amountCents,row.currency);
  const state = entryState(row);
  const account = row.userEmail || row.userId || 'Compte inconnu';
  const busy = phase === 'pending';
  const confirm = phase === 'confirm' || busy;
  const refund = async () => {
    if (phase !== 'confirm' || !allowsCreditReturn(row)) return;
    setPhase('pending');
    try {
      // The exact receipt is authoritative. Never substitute the most recent debit for the job.
      const response = await fetch('/api/admin/transactions/refund', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ receiptId:row.receiptId, note:note.trim() || undefined }),
      });
      if (!response.ok || !(await response.json())?.ok) throw new Error();
      setPhase('done');
    } catch { setPhase('error'); }
    router.refresh();
  };
  return <AdminDrawer title={`Reçu #${row.receiptId}`} subtitle={ledgerDate(row.createdAt,'full')+' · Madrid'}
    label="Reçu" busy={busy} steppingDisabled={confirm} {...drawer}>
    <div className="tx-amount"><strong>{signedValue(row)}</strong>
      <span className="ad-dot" data-tone={state.tone}>{state.label}</span>
    </div>
    <dl>
      <dt>Mouvement</dt><dd>{entryName(row)}</dd>
      <dt>Compte</dt><dd>{row.userId
        ? <Link prefetch={false} href={'/admin/users/'+encodeURIComponent(row.userId)}>{account}</Link>
        : account}</dd>
      {row.userId && <><dt>Historique</dt><dd><Link prefetch={false} href={'/admin/transactions?q='+encodeURIComponent(row.userId)}>Tous ses mouvements</Link></dd></>}
      <dt>Devise du reçu</dt><dd>{row.currency}</dd>
      {row.walletFunded != null && (row.type === 'charge' || row.type === 'refund') &&
        <><dt>Financement</dt><dd>{row.walletFunded ? 'Portefeuille' : 'Hors portefeuille'}</dd></>}
      {row.stripePayment && <><dt>Paiement Stripe</dt><dd>{formatMoney(row.stripePayment.amountCents,row.stripePayment.currency)} · {row.stripePayment.currency}</dd></>}
      <dt>Source</dt><dd><TransactionSource row={row}/></dd>
      {row.type === 'refund' && <><dt>Motif interne</dt><dd>{row.refundReason || 'Non renseigné'}</dd></>}
      <dt>Libellé client</dt><dd>{row.description || 'Non renseigné'}</dd>
    </dl>
    <JobDetails row={row} purchase={purchase}/>
    <section>
      <button type="button" className="ad-button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.origin+'/admin/transactions?receipt='+row.receiptId);
          setCopied('Lien copié');
        } catch { setCopied('Copie impossible'); }
      }}>Copier le lien du reçu</button> <span role="status">{copied}</span>
    </section>
    {phase === 'done' ? <p role="status">Crédits restitués au portefeuille.</p> :
      phase === 'error' ? <p role="alert">Restitution non confirmée. Vérifie le reçu actualisé avant toute nouvelle tentative.</p> :
      allowsCreditReturn(row) ? <section className="tx-return">
        <h3>Restitution des crédits</h3>
        <p>Cette action crédite le portefeuille. Le paiement par carte reste inchangé.</p>
        {confirm ? <>
          <label>Note interne facultative
            <textarea rows={2} className="ad-input" value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)}/>
          </label>
          <p>Restituer <strong>{amount}</strong> à <strong>{account}</strong> pour le reçu #{row.receiptId} ? Cette action est définitive.</p>
          <div><button type="button" className="ad-button" disabled={busy} onClick={event => {
            event.currentTarget.closest('aside')?.focus();
            setPhase('idle');
            setNote('');
          }}>Annuler</button>
            <button type="button" className="ad-button" data-primary disabled={busy} onClick={refund}>
              {busy ? 'En cours…' : 'Confirmer la restitution'}
            </button></div>
        </> : <button type="button" className="ad-button" onClick={event => {
          event.currentTarget.closest('aside')?.focus();
          setPhase('confirm');
        }}>Restituer les crédits</button>}
      </section> : row.type === 'charge' && <p className="tx-scope">{row.hasRefund ? 'Remboursement déjà enregistré.' : 'Restitution manuelle indisponible pour ce reçu.'}</p>}
  </AdminDrawer>;
}
