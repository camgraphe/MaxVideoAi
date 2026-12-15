import { adminTimestamp } from '@/lib/admin/timestamp';
import type { ReactNode } from 'react';
import { ReportPanels, ReportLink } from '@/components/admin/reports/ReportPanels.client';
import { ReportTools } from '@/components/admin/reports/ReportSummary';
import type { AdminMcpMetrics } from '@/server/admin-mcp-metrics';
import type { AdminMcpOutcomes } from '@/server/admin-mcp-outcomes';
import { McpApplications, McpGenerationOverview, McpSummary } from './McpGenerationOverview';
import { McpTools, McpControls, McpErrors } from './McpReports';
import { ADMIN_MCP_RANGE_OPTIONS, buildAdminMcpHref, describeAvailability, formatMcpNumber as n,
  type AdminMcpRangeLabel } from '../_lib/admin-mcp-helpers';

type AdminMcpViewProps = {
  metrics: AdminMcpMetrics; outcomes: AdminMcpOutcomes; selectedRange: AdminMcpRangeLabel; refresh?: ReactNode;
};
const date = adminTimestamp('UTC');

export function AdminMcpView({ metrics, outcomes, selectedRange, refresh }: AdminMcpViewProps) {
  const { notTracked, unavailable } = describeAvailability(metrics);
  return <div className="ar-report mcp-dashboard">
    <header className="ad-heading">
      <div><h1>Assistants et MCP</h1>
        <p title={date.format(new Date(metrics.range.from))+' – '+date.format(new Date(metrics.range.to))+' UTC'}>
          Relevé du {date.format(new Date(metrics.range.to))} UTC · Admin inclus
        </p>
      </div>
      <div className="ar-title-actions">
        <nav className="ad-switch" aria-label="Période MCP">
          {ADMIN_MCP_RANGE_OPTIONS.map(({value,label})=><ReportLink key={value} href={buildAdminMcpHref(value)} prefetch={false}
            aria-current={selectedRange===value?'page':undefined}>{label}</ReportLink>)}
        </nav>
        {refresh}
      </div>
    </header>
    <McpSummary outcomes={outcomes} activity={metrics.activity} pollingCalls={metrics.pollingCalls}/>
    {metrics.alerts.length > 0 && <p className="ar-alert"><a href="#erreurs">Seuils atteints · {metrics.alerts.length} alerte(s) à vérifier</a></p>}
    <ReportPanels label="Indicateurs MCP" extra={<ReportTools>
      {outcomes.totals ? <span>{n(outcomes.totals.accounts)} comptes au total</span>:null}
    </ReportTools>} panels={[
      {id:'applications',label:'Applications',content:<McpApplications outcomes={outcomes}/>},
      {id:'generations',label:'Générations',content:<McpGenerationOverview outcomes={outcomes}/>},
      {id:'outils',label:'Outils',content:<McpTools metrics={metrics}/>},
      {id:'erreurs',label:'Erreurs',count:metrics.alerts.length,content:<McpErrors metrics={metrics}/>},
      {id:'controles',label:'Contrôles',content:<McpControls metrics={metrics}/>},
    ]}/>
    <details className="ar-info" open={!outcomes.totals || unavailable.length > 0 || undefined}>
      <summary>
        Périmètre et disponibilité
        {unavailable.length > 0 && (unavailable.length === 1 ? ' · 1 mesure indisponible' : ` · ${unavailable.length} mesures indisponibles`)}
        {notTracked.length > 0 && (notTracked.length === 1 ? ' · 1 indicateur non suivi' : ` · ${notTracked.length} indicateurs non suivis`)}
      </summary>
      <p>Du {date.format(new Date(metrics.range.from))} au {date.format(new Date(metrics.range.to))} UTC, fin exclue.
        Les appels d’outils comprennent les consultations de statut. Seules les générations terminées comptent comme prêtes.</p>
      {outcomes.notices.map(reason=><p key={reason}>{reason}</p>)}
      {unavailable.length > 0 && <p className="ar-alert">Lecture indisponible · {unavailable.join(' · ')}</p>}
      {notTracked.length > 0 && <p>Hors du suivi MCP · {notTracked.join(' · ')}</p>}
    </details>
  </div>;
}
