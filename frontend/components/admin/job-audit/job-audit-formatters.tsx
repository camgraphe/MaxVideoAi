import type { AdminJobAuditRecord as Job,AdminJobOutcome } from '@/server/admin-job-audit';
import { formatMoney, ledgerDate } from '../transactions/presentation';

const labels:Record<AdminJobOutcome,[string,'good'|'warn'|'bad'|undefined]>={
  completed:['Terminée','good'],failed_action_required:['À vérifier','bad'],in_progress:['En cours','warn'],
  refunded_failure_resolved:['Remboursée',undefined],unknown:['Inconnu',undefined],
};
const media:Record<string,string>={video:'Vidéo',image:'Image',audio:'Audio',storyboard:'Storyboard',tool:'Outil',
  'background-removal':'Détourage',upscale:'Agrandissement',angle:'Angle',character:'Personnage'};

export function formatCurrency(amountCents:number|null,currency:string) {
  return amountCents===null?'—':formatMoney(amountCents,currency);
}
export function formatDate(value:string|null|undefined,brief=false) {
  return value?ledgerDate(value,brief?'date':'full'):'—';
}

export function outcomeMeta(outcome:AdminJobOutcome) {
  const [label,tone]=labels[outcome]??labels.unknown;
  return {label,tone};
}
export function technicalStatusBadge(status?:string|null) {
  return status?<code className="text-xs">{status}</code>:null;
}
export function displayMeta(job:Job) {
  const type=job.surface??'video';
  return media[type]??type;
}

export function needsReview(job:Job) {
  if (job.outcome==='in_progress') return false;
  if (job.outcome==='refunded_failure_resolved') return !job.paymentOk;
  return job.outcome!=='completed'||!job.paymentOk||!job.falOk||!job.hasOutput;
}

export const shorten=(id:string)=>id.length>17?id.slice(0,7)+'…'+id.slice(-6):id;
