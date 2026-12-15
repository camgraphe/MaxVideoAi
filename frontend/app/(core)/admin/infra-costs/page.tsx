import { boundedRead } from '@/server/admin-overview-read';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { fetchAdminAuditLogs } from '@/server/admin-audit';
import { fetchInfraCostsReport, INFRA_COST_ALERT_ACTION } from '@/server/infra-costs';
import { AdminInfraCostsView } from './_components/AdminInfraCostsView';

export const metadata = { title: 'Infrastructure' };
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminInfraCostsPage() {
  try {
    await requireAdmin();
  } catch (error) {
    console.warn('[admin/infra-costs] access denied', error);
    notFound();
  }

  const signal = AbortSignal.timeout(8500);
  const [report, auditLogs] = await Promise.all([
    fetchInfraCostsReport({ fetchFn: (url, init) => fetch(url, { ...init, signal, cache: 'no-store' }) }),
    boundedRead(() => fetchAdminAuditLogs({ limit: 8, action: INFRA_COST_ALERT_ACTION }), 5000),
  ]);

  return <AdminInfraCostsView report={report} auditLogs={auditLogs} />;
}
