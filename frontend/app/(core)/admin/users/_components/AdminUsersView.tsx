'use client';

import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RefreshCw, Search, X } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { directorySizes, type DirectoryOrder } from '@/lib/admin/directory';
import { resolveRegistrationStatus, type AdminRegistrationPeriod, type RegistrationStatusFilter } from '@/lib/admin/registration-reporting';
import type { AdminUsersController } from '../_hooks/useAdminUsersController';
import { formatNumber, formatDateTime, resolveProvider, type AdminUser } from '../_lib/admin-users-data';

type Props={ controller:AdminUsersController };
const since:Record<AdminRegistrationPeriod,string>={
  all:'Toutes les dates',today:'Aujourd’hui','24h':'24 dernières heures','7d':'7 derniers jours','30d':'30 derniers jours',custom:'Période du rapport',
};
const states:Record<RegistrationStatusFilter,string>={
  all:'Tous les états',confirmed:'Confirmés',unconfirmed:'À confirmer',
  'profile-synced':'Profil synchronisé','confirmed-without-profile':'Confirmés sans profil',
};
const profile:Record<AdminUser['profileState'],string>={
  synced:'Synchronisé',unsynced:'Non synchronisé',missing:'Absent',unavailable:'Indisponible',
};

export function AdminUsersView({ controller:c }:Props) {
  const busy=c.isLoading||c.isRouting;
  const w=c.registration?.window;
  const message=c.unauthorized?'Accès réservé aux administrateurs.':
    c.serviceRoleMissing?'Annuaire Supabase non configuré.':
    c.error||c.fetchError?'L’annuaire est indisponible. Réessayez ou changez la période.':
    c.registration?.profileFilterUnavailable?'Le filtre de profil nécessite une synchronisation disponible.':null;
  return <div className="ad-register ad-users" aria-busy={busy}>
    <AdminPageHeader title="Utilisateurs" actions={<>
      <AdminDensity/>
      <button type="button" className="ad-icon" title="Actualiser" aria-label="Actualiser les comptes"
        onClick={c.handleRefresh} disabled={busy}><RefreshCw size={15}/></button>
    </>}/>
    <div className="ad-user-summary">
      {busy?<UsersMetricSkeleton/>:c.volumeItems.map(({label,value,period})=>{
        const body=<>{label} <strong>{value}</strong></>;
        return period?<button key={label} type="button" onClick={()=>c.setRegistrationPeriod(period)}>{body}</button>:<span key={label}>{body}</span>;
      })}
      {w && <small>{w.from?formatDateTime(w.from)+' – ':'Au '}{formatDateTime(w.to)} · Madrid</small>}
    </div>
    <DirectoryToolbar controller={c}/>
    {message ? <div className="ad-grid-empty" role="alert">{message}
      <button type="button" className="ad-button" onClick={c.handleRefresh}>Réessayer</button></div> :
      busy ? <UsersTableSkeleton/> : c.rows.length ? <UsersTable key={c.usersUrl} controller={c}/> :
      <div className="ad-grid-empty">Aucun utilisateur trouvé
        <button type="button" className="ad-button" onClick={()=>c.currentPage>1?c.goToPage(1):c.clearSearch()}>
          {c.currentPage>1?'Première page':'Effacer la recherche'}
        </button>
        <Link prefetch={false} href="/admin/users">Voir tous les comptes</Link>
      </div>}
    {!message && <DirectoryPagination controller={c}/>}
  </div>;
}

function DirectoryToolbar({controller:c}:Props) {
  return <div className="ad-filter">
    <div className="ad-search">
      <Search size={16}/>
      <input type="search" autoComplete="off" className="ad-input" aria-label="Rechercher un utilisateur"
        value={c.query} maxLength={254} placeholder="E-mail ou identifiant" onChange={event=>c.setQuery(event.target.value)}/>
      {c.query && <button type="button" onClick={c.clearSearch} aria-label="Effacer la recherche"><X size={15}/></button>}
    </div>
    <select aria-label="Date d’inscription" className="ad-input" value={c.period}
      onChange={e=>c.setRegistrationPeriod(e.target.value as AdminRegistrationPeriod)}>
      {Object.entries(since).filter(([id])=>id!=='custom'||c.period==='custom').map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select>
    <select aria-label="État du compte" className="ad-input" value={c.status} onChange={e=>c.setStatus(resolveRegistrationStatus(e.target.value))}>
      {Object.entries(states).map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select>
    <label title="Exclut les comptes internes configurés pour les statistiques" className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={c.excludedInternal} onChange={event=>c.setExcludeInternal(event.target.checked)}/>Hors interne</label>
    {(c.status!=='all'||c.urlQuery||c.period!=='all'||c.sort!=='created'||c.ascending||c.currentPage!==1) &&
      <Link href="/admin/users" className="ad-text-link text-xs" prefetch={false}>Réinitialiser</Link>}
  </div>;
}

function UsersMetricSkeleton() {
  return <span aria-label="Chargement des inscriptions" className="animate-pulse">Inscriptions ···</span>;
}

function UsersTableSkeleton() {
  return <div aria-label="Chargement des comptes" className="ad-grid overflow-hidden">
    {Array.from({length:16},(_,i)=><div key={i} className="ad-user-loading"/>)}
  </div>;
}

function SortHeading({column,controller:c,label}:{column:DirectoryOrder;label:string}&Props) {
  const active=column===c.sort;
  const Icon=active?(c.ascending?ArrowUp:ArrowDown):ArrowUpDown;
  return <th scope="col" aria-sort={active?(c.ascending?'ascending':'descending'):undefined}>
    <button type="button" onClick={()=>c.changeOrder(column)}>{label}<Icon size={12}/></button>
  </th>;
}

function UsersTable({controller:c}:Props) {
  return <div className="ad-grid" tabIndex={0} role="region" aria-label="Comptes">
    <table aria-label="Annuaire des comptes">
      <thead><tr>
        <SortHeading column="email" label="Compte" controller={c}/>
        <SortHeading column="created" label="Inscription" controller={c}/>
        <SortHeading column="login" label="Dernier accès" controller={c}/>
        <SortHeading column="confirmed" label="Confirmation" controller={c}/>
        <th scope="col">Profil</th><th scope="col">Connexion</th><th scope="col">MFA</th><th scope="col">Identifiant</th>
      </tr></thead>
      <tbody>{c.rows.map(user=>{
        const provider=resolveProvider(user.appMetadata);
        return <tr key={user.id} data-user-id={user.id}>
          <td><div className="flex gap-1.5 items-center">
            <Link href={'/admin/users/'+encodeURIComponent(user.id)} prefetch={false} title={user.email??user.id}
              className="ad-clip ad-user-email">{user.email || user.id}</Link>
            {user.isAdmin && <strong className="text-xs">Admin</strong>}
          </div></td>
          <td>{formatDateTime(user.createdAt)}</td>
          <td>{formatDateTime(user.lastSignInAt)}</td>
          <td><InlineBadge user={user}/></td>
          <td>{profile[user.profileState]}</td><td>{provider==='email'?'E-mail':provider??'—'}</td>
          <td className="ad-num">{user.factors}</td>
          <td><span className="font-mono text-xs" title={user.id}><span className="sr-only">{user.id}</span><span aria-hidden="true">…{user.id.slice(-6)}</span></span></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function InlineBadge({user}:{user:AdminUser}) {
  return <span className="ad-dot" data-tone={user.confirmedAt?'good':'warn'} title={formatDateTime(user.confirmedAt)}>
    {user.confirmedAt?'Confirmé':'En attente'}
  </span>;
}

function DirectoryPagination({controller:c}:Props) {
  const count=c.pagination?.totalMatches;
  const pages=count==null?null:Math.max(1,Math.ceil(count/c.perPage));
  const pending=c.isLoading||c.isRouting;
  const start=(c.currentPage-1)*c.perPage;
  return <div className="ad-pager">
    <span role="status">{pending?'Chargement…':<>
      {c.rows.length>0&&`${formatNumber(start+1)}–${formatNumber(start+c.rows.length)} sur `}
      {c.directorySummary}
    </>}</span>
    <div>
      <select aria-label="Comptes par page" className="ad-input" value={c.perPage} onChange={event=>c.changeSize(Number(event.target.value))}>
        {directorySizes.map(n=><option key={n} value={n}>{n} / page</option>)}
      </select>
      <button type="button" className="ad-icon" aria-label="Première page" onClick={()=>c.goToPage(1)} disabled={pending||c.currentPage===1}><ChevronsLeft size={16}/></button>
      <button type="button" className="ad-icon" aria-label="Page précédente" onClick={c.previousPage} disabled={pending||c.currentPage===1}><ChevronLeft size={16}/></button>
      <span>{formatNumber(c.currentPage)} / {formatNumber(pages)}</span>
      <button type="button" className="ad-icon" aria-label="Page suivante" onClick={c.nextPage} disabled={pending||!c.pagination?.nextPage}><ChevronRight size={16}/></button>
      <button type="button" className="ad-icon" aria-label="Dernière page" onClick={()=>c.goToPage(pages??1)} disabled={pending||!pages||c.currentPage>=pages}><ChevronsRight size={16}/></button>
    </div>
  </div>;
}
