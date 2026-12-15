import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { resolveRange } from '@/server/admin-metrics/admin-metrics-helpers';
import { resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { parseAdminReportingInstant } from '@/lib/admin/registration-reporting';
import { resolveCustomDays } from '../insights/_lib/insights-navigation';
import type { PageProps } from '../insights/_lib/insights-types';
import { AdminEnginesView } from './_components/AdminEnginesView';
import { loadAdminEnginesViewModel } from './_lib/admin-engines-view-model';

export const metadata = { title: 'Modèles' };
export const dynamic = 'force-dynamic';

export default async function AdminEnginesPage({ searchParams }: PageProps) {
  try { await requireAdmin(); } catch { notFound(); }
  const params = await searchParams;
  const now = new Date();
  const instant = parseAdminReportingInstant(params?.asOf);
  const range = resolveRange(params?.range ?? '30d', resolveCustomDays(params?.days), instant && instant<=now ? instant : now);
  const model = await loadAdminEnginesViewModel(range, resolveExcludeAdminParam(params?.excludeAdmin));
  return <AdminEnginesView model={model}/>;
}
