import { AdminJobAuditTable } from '@/components/admin/JobAuditTable';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { AdminShortcutRail } from '@/components/admin-system/surfaces/AdminShortcutRail';
import type { AdminJobAuditRecord } from '@/server/admin-job-audit';
import { buildFiltersQuery, buildOutcomeShortcuts, type UiFilters } from '../_lib/admin-jobs-helpers';
import { JobFilters } from './JobFilters';

export function AdminJobsDatabaseNotice() {
  return <div><AdminPageHeader title="Générations"/><p className="ar-alert">Connectez la base de données pour consulter les générations.</p></div>;
}

export function AdminJobsAuditView({filters,jobs,nextCursor,error}:{
  filters:UiFilters;jobs:AdminJobAuditRecord[];nextCursor:string|null;error?:string;
}) {
  const filtersQuery=buildFiltersQuery(filters);
  const links=buildOutcomeShortcuts(filters,jobs).map(({label,href,active})=>({label,href,active}));
  return <AdminJobAuditTable key={filtersQuery||'all-jobs'} initialJobs={jobs} initialCursor={nextCursor}
    filtersQuery={filtersQuery} error={error} controls={<>
      <AdminShortcutRail compact items={links}/>
      <JobFilters filters={filters}/>
    </>}/>;
}
