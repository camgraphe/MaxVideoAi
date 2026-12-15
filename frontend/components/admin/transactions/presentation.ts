import type { AdminTransactionRecord as Receipt } from '@/server/admin-transactions/types';
import { isMiloPackTransaction, needsTransactionReview } from '@/lib/admin/transaction-review';
import { ADMIN_TIME_ZONE } from '@/lib/admin/reporting-window';

const formats = {
  time: new Intl.DateTimeFormat('fr-FR',{timeZone:ADMIN_TIME_ZONE,hour:'2-digit',minute:'2-digit'}),
  date: new Intl.DateTimeFormat('fr-FR',{timeZone:ADMIN_TIME_ZONE,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}),
  full: new Intl.DateTimeFormat('fr-FR',{timeZone:ADMIN_TIME_ZONE,dateStyle:'short',timeStyle:'medium'}),
};
export function ledgerDate(value: string, format: keyof typeof formats) {
  return Number.isFinite(Date.parse(value)) ? formats[format].format(new Date(value)) : '—';
}

const labels = { charge:'Débit', refund:'Remboursement', topup:'Recharge', discount:'Remise', tax:'Taxe' };
export function entryName(row: Receipt) {
  return row.creditReversal ? 'Reprise de crédit' : labels[row.type] ?? row.type;
}
const duration = new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});
export function mediaName(row: Receipt) {
  if (isMiloPackTransaction(row)) return 'Pack de crédits Milo';
  if (!row.jobId) return row.type === 'topup' ? 'Portefeuille' : '—';
  return [row.jobEngineLabel?.trim(), row.jobDurationSec && row.jobDurationSec > 0 ?
    duration.format(row.jobDurationSec) + ' s' : null].filter(Boolean).join(' · ') || '—';
}

const money = new Map<string,Intl.NumberFormat>();
export function formatMoney(cents:number, currency:string) {
  const code = currency.toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return (cents/100).toFixed(2) + ' ' + code;
  if (!money.has(code)) money.set(code, new Intl.NumberFormat('fr-FR',{
    style:'currency',currency:code,currencyDisplay:code === 'USD' ? 'narrowSymbol' : 'symbol',
    minimumFractionDigits:2,maximumFractionDigits:2,
  }));
  return money.get(code)!.format(cents/100);
}
export function signedValue(row: Receipt) {
  const raw = formatMoney(row.amountCents,row.currency);
  if (row.amountCents <= 0) return raw;
  return (row.type === 'charge' ? '− ' : row.type === 'topup' || row.type === 'refund' ? '+ ' : '') + raw;
}
type EntryState = { label:string; tone?: 'good' | 'warn' | 'bad' };
export function entryState(row: Receipt): EntryState {
  if (needsTransactionReview(row)) return {label:'À vérifier',tone:'bad'};
  if (row.type === 'refund') return {label:'Restitué',tone:'warn'};
  if (row.type === 'topup') return {label:'Crédité',tone:'good'};
  if (row.type === 'charge' && row.hasRefund) return {label:'Remboursé',tone:'warn'};
  if (row.type === 'charge' && row.jobStatus === 'failed') return {label:'Échec',tone:'bad'};
  if (row.type === 'charge' && row.jobPaymentStatus === 'paid_wallet') return {label:'Débité'};
  if (row.jobPaymentStatus === 'paid') return {label:'Payé'};
  if (row.jobPaymentStatus === 'refunded_wallet') return {label:'À confirmer',tone:'warn'};
  if (row.jobPaymentStatus === 'pending') return {label:'En attente',tone:'warn'};
  return {label: row.jobPaymentStatus ?? 'Enregistré'};
}
export function allowsCreditReturn(row:Receipt) {
  return row.canRefund && row.amountCents > 0 && !row.creditReversal && !isMiloPackTransaction(row)
    && !row.jobId?.startsWith('studio-assistance:') && row.walletFunded !== false && row.billingProductKey !== 'studio_assistance'
    && Number.isSafeInteger(Number(row.receiptId));
}
