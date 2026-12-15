import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { jobAuditListRecord } from '@/server/admin-job-audit/list';
import { fetchRecentJobAudits } from '@/server/admin-job-audit';
import { AdminJobsAuditView, AdminJobsDatabaseNotice } from './_components/AdminJobsAuditView';
import { normalizeFilters, type SearchParamValue } from './_lib/admin-jobs-helpers';

export const metadata = { title: 'Générations' };
export const dynamic = 'force-dynamic';

type PageProps={ searchParams?:Promise<Record<string,SearchParamValue>> };

export default async function AdminJobsAuditPage(props:PageProps) {
  try { await requireAdmin(); } catch { notFound(); }
  const filters=normalizeFilters(await props.searchParams);
  if (!process.env.DATABASE_URL) return <AdminJobsDatabaseNotice/>;
  if (filters.invalid) return <AdminJobsAuditView filters={filters} jobs={[]} nextCursor={null} error="Vérifiez la période de génération."/>;
  const result=await fetchRecentJobAudits({
    limit:100,jobId:filters.jobId||null,userId:filters.userId||null,engineId:filters.engineId||null,
    status:filters.status||null,outcome:filters.outcome||null,surface:filters.surface||null,
    from:filters.fromDate,to:filters.toDate,toExclusive:filters.toExclusive,
  }).catch(error=>{
    console.error('[admin/jobs] audit unavailable',error);
    return null;
  });
  return <AdminJobsAuditView filters={filters} jobs={result?.jobs.map(jobAuditListRecord)??[]} nextCursor={result?.nextCursor??null}
    error={!result?'Historique indisponible. Réessayez dans un instant.':undefined}/>;
}
