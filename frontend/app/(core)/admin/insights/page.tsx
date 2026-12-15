import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireAdmin } from '@/server/admin';
import { fetchAdminMetricsComparison } from '@/server/admin-metrics';
import { resolveRange } from '@/server/admin-metrics/admin-metrics-helpers';
import { readActivationHistory, readMonthlyHistory } from '@/server/admin-metrics/admin-history';
import { boundedRead } from '@/server/admin-overview-read';
import { ADMIN_EXCLUDED_USER_IDS, resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { parseAdminReportingInstant } from '@/lib/admin/registration-reporting';
import { readAdminRegistrations } from '@/server/admin-registrations';
import type { PageProps } from './_lib/insights-types';
import {
  resolveComparison, resolveCustomDays, resolveFocusParam, resolveGranularity, resolveHistoryView,
} from './_lib/insights-navigation';
import { InsightsControls, ActivationPanel, DailyLedgerTable, MonthlyRollupTable, WalletReport } from './_components/InsightsPanels';
import { SonioxDictationUsagePanel } from './_components/SonioxDictationUsagePanel';

export const dynamic='force-dynamic';

export const metadata = { title: 'Historique' };

export default async function AdminInsightsPage({searchParams}:PageProps) {
  try { await requireAdmin(); } catch { notFound(); }
  const params=await searchParams;
  const excludeAdmin=resolveExcludeAdminParam(params?.excludeAdmin);
  const view=resolveHistoryView(params?.view);
  const now=new Date();
  const requested=parseAdminReportingInstant(params?.asOf);
  const cutoff=requested && requested<=now ? requested : now;
  const range=resolveRange(params?.range,resolveCustomDays(params?.days),cutoff);
  const navigation={
    view,range,excludeAdmin,focus:resolveFocusParam(params?.focus),
    grain:resolveGranularity(params?.grain),compare:resolveComparison(params?.compare),
  };

  async function report() {
    if (view==='soniox') return <SonioxDictationUsagePanel/>;
    if (view==='months') return <MonthlyRollupTable rows={await readMonthlyHistory(range.to,excludeAdmin)} excludeAdmin={excludeAdmin}/>;
    if (view==='activation') return <ActivationPanel data={await readActivationHistory(range,excludeAdmin)} range={range} excludeAdmin={excludeAdmin}/>;
    const comparison=await boundedRead(()=>fetchAdminMetricsComparison(range.label,{
      excludeUserIds: excludeAdmin ? ADMIN_EXCLUDED_USER_IDS : [],
      excludeManualAdminTopups: excludeAdmin,readOnly:true,hourly:range.days===1,customDays:range.days,now:cutoff,
      registrations:boundedRead(readAdminRegistrations,5000),
    }),6500);
    if (!comparison) return <p className="ar-empty" role="status">Relevé indisponible. Réessayez dans un instant.</p>;
    if (view==='daily') return <DailyLedgerTable comparison={comparison} excludeAdmin={excludeAdmin}/>;
    return <WalletReport comparison={comparison} excludeAdmin={excludeAdmin}/>;
  }

  return <div className="ar-report ar-history">
    <InsightsControls {...navigation}/>
    <Suspense key={JSON.stringify(navigation)} fallback={<p role="status" className="ar-empty">Chargement du relevé…</p>}>
      {report()}
    </Suspense>
  </div>;
}
