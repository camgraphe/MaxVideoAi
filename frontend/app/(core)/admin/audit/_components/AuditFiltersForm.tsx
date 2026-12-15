import Link from 'next/link';
import { AdminFilterBar } from '@/components/admin-system/surfaces/AdminFilterBar';
import { buildAuditHref, describeActiveFilters, type AuditFilters } from '../_lib/admin-audit-helpers';
import { AuditActionRail } from './AuditActionRail';

export function AuditFiltersForm({ filters }: { filters: AuditFilters }) {
  return <AdminFilterBar key={buildAuditHref(filters, {})} action="/admin/audit" method="get" role="search"
    className="al-filters" fieldsClassName="al-fields">
    <input className="ad-input" type="search" name="q" maxLength={160} aria-label="Recherche dans le journal"
      placeholder="Génération, route ou n°" defaultValue={filters.q} />
    <AuditActionRail filters={filters} />
    <input className="ad-input" aria-label="ID de l’administrateur" name="adminId"
      placeholder="ID admin" defaultValue={filters.adminId} />
    <input className="ad-input" aria-label="ID du compte ciblé" name="targetUserId"
      placeholder="ID du compte" defaultValue={filters.targetUserId} />
    <label>Du <input type="date" name="from" className="ad-input" defaultValue={filters.from}/></label>
    <label>au <input type="date" name="to" className="ad-input" defaultValue={filters.to}/></label>
    <button className="ad-button" data-primary>Filtrer</button>
    {describeActiveFilters(filters).length > 0 && <Link className="ad-text-link" href="/admin/audit">Effacer</Link>}
  </AdminFilterBar>;
}
