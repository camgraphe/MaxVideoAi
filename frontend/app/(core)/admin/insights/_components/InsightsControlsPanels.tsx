import Link from 'next/link';
import { ChartNoAxesCombined } from 'lucide-react';
import type { MetricsRange } from '@/lib/admin/types';
import { ReportPeriod,ReportInterval } from '@/components/admin/reports/ReportPeriod';
import { ReportTools } from '@/components/admin/reports/ReportSummary';
import { buildInsightsHref, historyViews, type HistoryView } from '../_lib/insights-navigation';
import type { ChartGranularity,FocusMetric } from '../_lib/insights-types';

type Props={range:MetricsRange;view:HistoryView;excludeAdmin:boolean;grain:ChartGranularity;focus?:FocusMetric;compare:boolean};

export function InsightsControls({range,view,excludeAdmin,grain,focus,compare}:Props) {
  const href=buildInsightsHref({range:range.label,days:range.days,excludeAdmin,grain,focus,compare,asOf:range.to});
  const params: Record<string, string> = { view, grain, compare: compare ? '1' : '0' };
  if (focus) params.focus = focus;
  return <>
    <header className="ad-heading">
      <div>
        <h1>Historique</h1>
        {view==='soniox'?<p>Dictée Soniox · 7 derniers jours · Tous les comptes</p>:
          view==='months'?<p>12 mois à fin de relevé · Madrid</p>:<ReportInterval range={range}/>}
      </div>
      {view!=='soniox' && <ReportPeriod path="/admin/insights" range={range} params={params}
        excludeInternal={excludeAdmin} fixedPeriod={view==='months'}/>}
    </header>
    <div className="ar-line ar-navigation">
      <nav className="ar-links" aria-label="Relevés">
        {historyViews.map(([id,label])=><Link aria-current={id===view?'page':undefined} href={href+'&view='+id} key={id} prefetch={false}>
          {id==='daily'&&range.days===1?'Par heure':label}
        </Link>)}
      </nav>
      <ReportTools>
        <Link prefetch={false} href={href.replace('/admin/insights?','/admin?')} className="ad-button">
          <ChartNoAxesCombined size={15}/>Courbes</Link>
      </ReportTools>
    </div>
  </>;
}
