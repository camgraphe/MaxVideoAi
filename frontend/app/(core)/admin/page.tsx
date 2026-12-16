import { fetchAdminOverview } from '@/server/admin-overview';
import { requireAdmin } from '@/server/admin';
import { resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { parseAdminReportingInstant } from '@/lib/admin/registration-reporting';
import { resolveComparison, resolveCustomDays, resolveFocusParam, resolveGranularity } from './insights/_lib/insights-navigation';
import type { PageProps } from './insights/_lib/insights-types';
import { AdminDashboardView } from './_components/AdminDashboardView';

export const metadata = { title: { absolute: 'Vue d’ensemble · Admin MaxVideoAI' } };
export const dynamic = 'force-dynamic';

export default async function AdminIndexPage({ searchParams }: PageProps) {
  await requireAdmin();
  const params = await searchParams;
  const now = new Date();
  const instant = parseAdminReportingInstant(params?.asOf);
  const cutoff = instant && instant <= now ? instant : undefined;
  const data = await fetchAdminOverview(
    params?.range ?? 'today',
    resolveExcludeAdminParam(params?.excludeAdmin),
    cutoff ?? now,
    resolveCustomDays(params?.days)
  );
  return <AdminDashboardView data={data} focus={resolveFocusParam(params?.focus)}
    format={params?.view === 'bars' || params?.view === 'table' ? params.view : 'lines'}
    weekly={resolveGranularity(params?.grain) === 'weekly'} compare={resolveComparison(params?.compare)} asOf={cutoff?.toISOString()}/>;
}
