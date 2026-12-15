import Link from 'next/link';
import { ReportLink } from '@/components/admin/reports/ReportPanels.client';
import { ReportTools } from '@/components/admin/reports/ReportSummary';
import { requireAdmin } from '@/server/admin';
import { previousMonth, routingPeriod } from '@/server/admin-routing-finance/period';
import { readFinanceSummary } from '@/server/admin-routing-finance/summary';
import { FinanceResults } from './FinanceResults';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Coûts fournisseurs · Admin' };
const path = '/admin/routing/summary';

export default async function RoutingSummaryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    await requireAdmin();
  } catch {
    return null;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') params.append(key, value);
    else for (const item of value ?? []) params.append(key, item);
  }
  const now = new Date();
  const period = routingPeriod(params, now);
  if (!period) return (
    <div role="alert" className="ar-alert">
      Choisissez une période de 31 jours maximum, jusqu’à aujourd’hui inclus (UTC). <Link href={path}>Réinitialiser</Link>
    </div>
  );
  const scope = period.includeAdmin ? '&internal=1' : '';
  const filters = `from=${period.from}&to=${period.to}${scope}`;
  const last = previousMonth(now);
  const today = now.toISOString().slice(0, 10);
  const report = await readFinanceSummary(period).catch((error) => {
    console.error('[admin/routing/summary] report unavailable', error instanceof Error ? error.name : 'error');
    return null;
  });
  return (
    <div className="ar-report">
      <header className="ad-heading">
        <h1>Coûts fournisseurs</h1>
        <ReportTools>
          <Link className="ad-button" prefetch={false} href="/admin/routing?view=replay">Simuler sur 30 jours</Link>
        </ReportTools>
      </header>
      <form key={filters} action={path} aria-label="Période du rapport" className="ad-filter text-xs">
        <label>Du <input type="date" name="from" required defaultValue={period.from} max={today} className="ad-input" /></label>
        <label>au <input type="date" name="to" required defaultValue={period.to} max={today} className="ad-input" /> UTC</label>
        <label className="flex items-center gap-1">
          <input type="checkbox" name="internal" value="1" defaultChecked={period.includeAdmin} />
          Inclure les comptes internes
        </label>
        <button type="submit" className="ad-button" data-primary>Appliquer</button>
        <ReportLink className="p-1" href={path + (scope ? '?internal=1' : '')}>30 jours</ReportLink>
        <ReportLink className="p-1" href={path + `?from=${last.from}&to=${last.to}${scope}`}>Mois dernier</ReportLink>
      </form>
      {report ? <FinanceResults report={report} filters={filters} period={period} now={now.getTime()} />
        : <p role="alert" className="ar-alert">Rapport indisponible. Actualisez pour réessayer.</p>}
    </div>
  );
}
