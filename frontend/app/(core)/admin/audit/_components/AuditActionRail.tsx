import Link from 'next/link';
import { ACTION_OPTIONS, buildAuditHref, type AuditFilters } from '../_lib/admin-audit-helpers';

export function AuditActionRail({ filters }: { filters: AuditFilters }) {
  const options = ACTION_OPTIONS.some(item => item.value === filters.action) ? ACTION_OPTIONS
    : [...ACTION_OPTIONS, { value: filters.action, label: filters.action }];
  return <>
    <select name="action" className="ad-input" aria-label="Action" defaultValue={filters.action}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    {filters.action && <Link className="ad-text-link" href={buildAuditHref(filters, { action: '' })}>
      Toutes les actions
    </Link>}
  </>;
}
