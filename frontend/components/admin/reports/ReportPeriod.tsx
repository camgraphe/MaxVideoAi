import { RefreshCw, UsersRound } from 'lucide-react';
import type { MetricsRange, MetricsRangeLabel } from '@/lib/admin/types';
import { CustomPeriod } from './CustomPeriod.client';
import { ReportLink } from './ReportPanels.client';

const periods: [MetricsRangeLabel,string][] = [['today','Aujourd’hui'],['24h','24 h'],['7d','7 j'],['30d','30 j'],['90d','90 j']];
const stamp = new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Madrid',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});

export function ReportPeriod({path,range,excludeInternal,params={},fixedPeriod=false}: {
  path:string; fixedPeriod?:boolean; range:MetricsRange; excludeInternal:boolean; params?:Record<string,string>;
}) {
  function href(label:MetricsRangeLabel, exclude=excludeInternal, refresh=false) {
    const query=new URLSearchParams({...params,range:label,excludeAdmin:exclude?'1':'0'});
    if (label==='custom') query.set('days',String(range.days));
    if (!refresh) query.set('asOf',range.to);
    return path+'?'+query;
  }

  return <div className="ar-title-actions">
    {!fixedPeriod && <div className="ad-switch" role="group" aria-label="Période">
      {periods.map(([value,label])=><ReportLink key={value} href={href(value)}
        aria-current={range.label===value?'page':undefined}>{label}</ReportLink>)}
      <CustomPeriod days={range.days} active={range.label==='custom'} href={href('custom')}/>
    </div>}
    <ReportLink className="ad-button" href={href(range.label,!excludeInternal)}
      title={excludeInternal?'Inclure les comptes internes':'Exclure les comptes internes'}>
      <UsersRound size={15}/>{excludeInternal?'Hors équipe':'Tous les comptes'}
    </ReportLink>
    <ReportLink aria-label="Actualiser le relevé" title="Actualiser le relevé" className="ad-button" href={href(range.label,excludeInternal,true)}>
      <RefreshCw size={15}/>
    </ReportLink>
  </div>;
}

export function ReportInterval({range}:{range:MetricsRange}) {
  return <p>{stamp.format(new Date(range.from))} – {stamp.format(new Date(range.to))} · Madrid</p>;
}
