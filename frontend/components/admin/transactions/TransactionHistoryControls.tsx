'use client';

import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { transactionHistoryParams, type TransactionHistoryQuery, type TransactionFilter } from '@/lib/admin/transaction-history';
import { AdminDensity } from '../AdminDensity.client';
import { ledgerDate } from './presentation';

const filters: Array<[TransactionFilter, string]> = [
  ['all', 'Tous'], ['topup', 'Recharges'], ['charge', 'Débits'], ['refund', 'Remboursements'],
  ['attention', 'À vérifier'], ['failed', 'Échecs sans remboursement enregistré'], ['discount', 'Remises'], ['tax', 'Taxes'],
];

type Props = {
  filters: TransactionHistoryQuery; nextCursor: string | null; previousCursor?: string | null; offset?: number;
  pending: boolean; onNavigate: (url: string) => void; onRefresh: () => void; count?: number; children?: ReactNode;
};

export function TransactionHistoryControls({
  filters: current, nextCursor, previousCursor, offset = 0, pending, onNavigate, onRefresh, count = 0, children,
}: Props) {
  const [query, setQuery] = useState(current.query);
  const navigate = (patch: Partial<TransactionHistoryQuery>) =>
    onNavigate('/admin/transactions?' + transactionHistoryParams({ ...current, cursor: undefined, ...patch }));
  const main = filters.slice(0, 4);
  const secondary = filters.slice(4);
  const mainSelected = main.some(([id]) => id === current.type);
  const report = current.report;
  const period = current.period;
  const submit = () => navigate({ query:query.trim() });
  return <>
    <div className="ad-filter tx-filter">
      <form className="ad-search" role="search" onSubmit={event => {event.preventDefault(); submit();}}>
        <input type="search" aria-label="Rechercher une transaction" className="ad-input" maxLength={200}
          value={query} disabled={pending} placeholder="N° de reçu, identifiant, modèle…"
          title="Tout l’historique filtré · #123 pour un reçu précis, identifiant de compte, génération, modèle ou description"
          onChange={event => {
            setQuery(event.target.value);
            if (!event.target.value && current.query) navigate({query:''});
          }}/>
        <button type="submit" disabled={pending} title="Rechercher" aria-label="Rechercher"><Search size={16}/></button>
      </form>
      <div className="tx-shortcuts" role="group" aria-label="Mouvements">
        {main.map(([type,label]) => <button key={type} type="button" disabled={pending} aria-pressed={type===current.type}
          onClick={() => navigate({ type, query })}>{label}</button>)}
      </div>
      <label className="tx-select" data-more={mainSelected || undefined}>
        <SlidersHorizontal aria-hidden="true" size={16}/>
        <select aria-label="Type de mouvement" title={filters.find(item => item[0] === current.type)?.[1]}
        className="ad-input tx-kind" data-active={!mainSelected || undefined} value={current.type} disabled={pending}
        onChange={event => navigate({type:event.target.value as TransactionFilter, query})}>
        {main.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        {secondary.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <select aria-label="Période des transactions" value={period} disabled={pending} className="ad-input"
        onChange={event => navigate({period:event.target.value as TransactionHistoryQuery['period'], report:undefined, query})}>
        {report ? <option value="report">Relevé</option> : null}
        <option value="today">Aujourd’hui</option><option value="24h">24 heures</option>
        <option value="all">Historique</option>
      </select>
      <AdminDensity/>
      <button className="ad-icon" type="button" disabled={pending} title="Actualiser" aria-label="Actualiser" onClick={onRefresh}>
        <RefreshCw size={15}/>
      </button>
    </div>
    {report ? <p className="tx-scope">
      Du {ledgerDate(report.from, 'full')} au {ledgerDate(report.to,'full')} (fin exclue) · Madrid
      {report.walletOnly ? ' · Portefeuille USD' : report.activityOnly ? ' · Activité USD hors reprises' : ''}
      {report.excludeAdmin ? ' · Hors admin et crédits manuels' : ' · Admin inclus'}
    </p> : null}
    {!mainSelected && <p className="tx-scope">Filtre actif · {filters.find(([id]) => id===current.type)?.[1]}{' '}
      <button type="button" onClick={() => navigate({type:'all'})}>Retirer</button></p>}
    {children}
    <footer className="ad-pager tx-pager">
      <span role="status">{pending ? 'Chargement…' : <>
        <strong>{count ? `${offset+1}–${offset+count}` : '0'}</strong>
        <span className="tx-zone"> · Madrid · <Link prefetch={false} href="/admin/users">Chercher par e-mail</Link></span>
      </>}</span>
      <div>
        <select className="ad-input" aria-label="Lignes par page" disabled={pending} value={current.limit}
          onChange={event => navigate({limit:Number(event.target.value)})}>
          {Array.from(new Set([25,50,100,current.limit])).map(value => <option key={value} value={value}>{value} lignes</option>)}
        </select>
        <button type="button" className="ad-icon" disabled={pending || !current.cursor} title="Première page"
          aria-label="Première page" onClick={() => navigate({})}><ChevronsLeft size={16}/></button>
        <button type="button" className="ad-icon" disabled={pending || !previousCursor} title="Page précédente"
          aria-label="Page précédente" onClick={() => navigate({cursor:previousCursor ?? undefined})}><ChevronLeft size={16}/></button>
        <button type="button" className="ad-icon" disabled={pending || !nextCursor} title="Page suivante"
          aria-label="Page suivante" onClick={() => navigate({cursor:nextCursor ?? undefined})}><ChevronRight size={16}/></button>
      </div>
    </footer>
  </>;
}
