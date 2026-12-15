import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { fetchAdminAuditLogsPage } from '@/server/admin-audit';
import { AdminAuditDatabaseNotice, AdminAuditView } from './_components/AdminAuditView';
import { normalizeFilters, validDates, type SearchParamValue } from './_lib/admin-audit-helpers';
import { safeAuditDetails } from './_lib/safe-audit-details';
import './audit.css';

export const metadata = { title: 'Journal des actions' };
export const dynamic = 'force-dynamic';

export default async function AdminAuditLogPage({ searchParams }: {
  searchParams?: Promise<Record<string, SearchParamValue>>;
}) {
  await requireAdmin().catch(() => notFound());
  if (!process.env.DATABASE_URL) return <AdminAuditDatabaseNotice />;
  const filters = normalizeFilters(await searchParams);
  const page = validDates(filters) ? await fetchAdminAuditLogsPage(filters) : null;

  const displayPage = page && { ...page, logs: page.logs.map(safeAuditDetails) };
  return <AdminAuditView filters={filters} page={displayPage}
    serviceRoleMissing={!process.env.SUPABASE_SERVICE_ROLE_KEY} />;
}
