import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { loadAdminMcpOutcomes } from '@/server/admin-mcp-outcomes';
import { loadAdminMcpMetrics } from '@/server/admin-mcp-metrics';
import { AdminMcpView } from './_components/AdminMcpView';
import { McpTrialControls } from './_components/McpTrialControls';
import { McpLiveRefresh } from './_components/McpLiveRefresh.client';
import { resolveAdminMcpRange } from './_lib/admin-mcp-helpers';

export const metadata = { title: 'Assistants et MCP' };
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type AdminMcpPageProps = {
  searchParams: Promise<{
    range?: string | string[];
    controls?: string;
    trialUserId?: string | string[];
  }>;
};

export default async function AdminMcpPage({ searchParams }: AdminMcpPageProps) {
  try {
    await requireAdmin();
  } catch (error) {
    console.warn('[admin/mcp] access denied', error);
    notFound();
  }

  const params = await searchParams;
  const range = resolveAdminMcpRange(params.range);
  const trialUserId = typeof params.trialUserId === 'string'
    ? params.trialUserId.trim() || null
    : null;

  if (params.controls === 'trial' || trialUserId) {
    return <div className="ar-report">
      <header className="ad-heading">
        <h1>Contrôle des essais</h1>
        <Link prefetch={false} href={`/admin/mcp?range=${range.label}#controles`}>Retour aux contrôles MCP</Link>
      </header>
      <McpTrialControls inspectionUserId={trialUserId} />
    </div>;
  }
  const [metrics, outcomes] = await Promise.all([
    loadAdminMcpMetrics(range.query),
    loadAdminMcpOutcomes(range.query),
  ]);
  return <AdminMcpView outcomes={outcomes} metrics={metrics} selectedRange={range.label} refresh={<McpLiveRefresh/>}/>;
}
