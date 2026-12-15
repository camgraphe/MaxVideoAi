import Link from 'next/link';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { formatCurrency,formatDateTime,truncateId } from '../_lib/admin-user-detail-format';
import type { AdminUserUsage } from '../_lib/admin-user-detail-types';

export function AdminUserUsageSection({usage,userId}:{usage:AdminUserUsage|null;userId:string}) {
  const id=encodeURIComponent(userId);
  return <>
    <div className="ar-line"><h2>Dernières générations</h2>
      <div className="ar-tools">
        <Link prefetch={false} href={'/admin/assistants?userId='+id+'#revues'}>Demandes Milo ↗</Link>
        <Link prefetch={false} href={'/admin/jobs?userId='+id}>Tout voir ↗</Link>
      </div>
    </div>
    {!usage?<p className="ar-alert">Historique des générations indisponible.</p>:<>
      <RecentJobsTable rows={usage.recentJobs}/>
      <EngineMixPanel rows={usage.engineBreakdown}/>
    </>}
  </>;
}

function RecentJobsTable({rows}:{rows:AdminUserUsage['recentJobs']}) {
  return <ReportTable label="Dernières générations" headings={['Date · Madrid','Modèle','État','Génération','Prix final']} alignLeft={[0,1,2,3]}
    limitHeight empty="Aucune génération enregistrée." rows={rows.map(job=>{
      const href='/admin/jobs?jobId='+encodeURIComponent(job.jobId);
      return {key:job.jobId,values:[job.createdAt,job.engineLabel,job.status,job.jobId,job.amountUsd],
        display:[<Link prefetch={false} key="open" href={href}>{formatDateTime(job.createdAt)} ↗</Link>,
          undefined,<JobStatusBadge key="state" status={job.status}/>,
          <Link prefetch={false} key="job" href={href} title={job.jobId}>{truncateId(job.jobId)}</Link>,
          job.amountUsd==null?'—':formatCurrency(job.amountUsd)]};
    })}/>;
}

function JobStatusBadge({status}:{status:string|null}) {
  const names:Record<string,string>={completed:'Terminée',failed:'Échec',error:'Erreur',queued:'En file',pending:'En attente',running:'En cours',processing:'En cours',cancelled:'Annulée'};
  return <span className="ad-dot" data-tone={status==='completed'?'good':status==='failed'||status==='error'?'bad':undefined}>
    {status?names[status]??status:'Inconnu'}
  </span>;
}

function EngineMixPanel({rows}:{rows:AdminUserUsage['engineBreakdown']}) {
  return <details className="ar-info">
    <summary>Utilisation par modèle · {rows.length}</summary>
    <ReportTable label="Modèles utilisés" headings={['Modèle','Générations terminées','Prix finaux cumulés']}
      rows={rows.map((entry,i)=>({
        key:entry.engineLabel+i,values:[entry.engineLabel,entry.renderCount,entry.spendUsd],
        display:[undefined,undefined,formatCurrency(entry.spendUsd)],
      }))}/>
  </details>;
}
