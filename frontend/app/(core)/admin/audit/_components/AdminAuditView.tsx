import Link from 'next/link';
import type { fetchAdminAuditLogsPage } from '@/server/admin-audit';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { buildAuditHref, buildAuditMetrics, type AuditFilters } from '../_lib/admin-audit-helpers';
import { AuditFiltersForm } from './AuditFiltersForm';
import { AuditTable } from './AuditTable';

export function AdminAuditDatabaseNotice() {
  return <><header className="ad-heading"><h1>Journal</h1></header>
    <p role="status">Le journal sera disponible une fois la base de données connectée.</p></>;
}

export function AdminAuditView({filters, page, serviceRoleMissing}: {
  filters: AuditFilters;
  page: Awaited<ReturnType<typeof fetchAdminAuditLogsPage>> | null;
  serviceRoleMissing: boolean;
}) {
  return <section className="ad-register al-log">
    <header className="ad-heading">
      <h1>Journal</h1>
      <div className="ar-title-actions">
        <Link className="ad-button" href="/admin/users">Comptes</Link>
        <Link className="ad-button" href="/admin/jobs">Générations</Link>
        <AdminDensity/>
      </div>
    </header>
    <AuditFiltersForm filters={filters}/>
    {!page ? <p className="ar-alert" role="alert">Vérifiez les dates et leur ordre.</p> : <>
      {serviceRoleMissing && <p className="ar-note">Les adresses sont indisponibles. Les identifiants ouvrent les comptes.</p>}
      {page.logs.length ? <>
        <div className="ad-user-summary"><span>Sur cette page</span>
          {buildAuditMetrics(page.logs).map(([label, value]) => <span key={label}>{label} <strong>{value}</strong></span>)}
        </div>
        <AuditTable logs={page.logs} key={buildAuditHref(filters, { cursor: filters.cursor })} filters={filters}/>
        <nav className="ad-pager" aria-label="Pages du journal">
          <span>Heure de Madrid · 100 actions par page</span>
          <div>
            {page.previous && <Link prefetch={false} className="ad-button" href={buildAuditHref(filters, { cursor: page.previous })}>Plus récentes</Link>}
            {page.next && <Link prefetch={false} className="ad-button" href={buildAuditHref(filters, { cursor: page.next })}>Plus anciennes</Link>}
          </div>
        </nav>
      </> : <div className="ad-grid-empty">
        <p>Aucune intervention trouvée.</p><Link href="/admin/audit">Revenir au journal complet</Link>
      </div>}
    </>}
  </section>;
}
