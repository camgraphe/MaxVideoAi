import Link from 'next/link';
import { PROVIDER_LABELS } from '@/lib/video-purchase-decision';
import type { RoutingJob } from '../_lib/routing-data';
import type { RoutingAttempt } from '../_lib/attempt-diagnostics';

export function supplier(provider: string) {
  return Object.hasOwn(PROVIDER_LABELS, provider)
    ? PROVIDER_LABELS[provider as keyof typeof PROVIDER_LABELS] : provider;
}

const money = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',maximumFractionDigits:6});
const costs = (micros:number)=>money.format(micros/1e6);
const statuses:Record<string,string> = {
  completed:'Terminée',failed:'En échec',canceled:'Annulée',cancelled:'Annulée',pending:'En attente',accepted:'Acceptée',
  queued:'En file',processing:'En cours',running:'En cours',submitted:'Envoyée',uncertain:'Non confirmée',
};
export function routeStatus(status:string) {
  return <span className="ad-dot" data-tone={status==='completed'?'good':status==='failed'?'bad':'warn'}>
    {Object.hasOwn(statuses,status) ? statuses[status] : status}
  </span>;
}
export function modeName(job:RoutingJob) {
  return job.purchase_mode ? job.purchase_mode==='canary' ? 'Pilote' : 'Simulation' : 'Standard';
}

function AttemptDetails({ attempt, deliveredBy }: { attempt: RoutingAttempt; deliveredBy: string | null }) {
  const { index, provider, status, reason, fallbackProvider, fallbackStatus, linkCount, mediaAccess } = attempt;
  return <li>
    <div className="flex flex-wrap justify-between gap-1">
      <strong>{index}. {supplier(provider)}</strong>{routeStatus(status)}
    </div>
    {reason && <p className="mt-1">{reason}</p>}
    {fallbackProvider && <p className="mt-1">
      {fallbackStatus === 'completed' && fallbackProvider === deliveredBy ? 'Livraison récupérée par ' : 'Relais vers '}
      {supplier(fallbackProvider)}
    </p>}
    {(linkCount !== null || mediaAccess.length > 0) && <details className="mt-2 text-xs text-text-secondary">
      <summary className="cursor-pointer">Références · {mediaAccess.length === 32 ? '32 dernières' : mediaAccess.length} requête{mediaAccess.length===1?'':'s'}</summary>
      {linkCount !== null && <p>{linkCount} lien{linkCount===1?'':'s'} temporaire{linkCount===1?'':'s'} pour les redirections signées.</p>}
      {mediaAccess.length > 0 && <>
        <ul className="my-1 space-y-1">
          {mediaAccess.map((hit, i) => <li key={i}>
            <time dateTime={hit.observedAt}>{hit.observedAt.slice(0, 19).replace('T', ' ')} UTC</time>
            {' · Référence '}{hit.reference}{' · '}{hit.method}{hit.range ? ' avec Range' : ''}{' · HTTP '}{hit.status}
            {hit.status === 307 && ' · Redirection vers le stockage'}
            {hit.status === 404 && ' · Lien refusé. Vérifiez son expiration.'}
            {hit.status === 503 && ' · Signature du lien indisponible'}
          </li>)}
        </ul>
        <p>La réponse HTTP du lien ne confirme pas le téléchargement complet. Vérifiez les journaux du stockage.</p>
      </>}
    </details>}
  </li>;
}

export function RoutingHistory({ job }: { job: RoutingJob }) {
  return <>
    <dl>
      <dt>Génération</dt><dd><Link prefetch={false} href={'/admin/jobs?jobId='+encodeURIComponent(job.job_id)}>{job.job_id} ↗</Link></dd>
      <dt>Résultat</dt><dd>{routeStatus(job.status)}</dd>
      <dt>Fournisseur</dt><dd>{job.provider ? supplier(job.provider) : 'Non attribué'}</dd>
      <dt>Routage</dt><dd>{modeName(job)}{job.strategy==='lowest-cost' ? ' · Coût minimal' :
        job.strategy==='preserve-fallback' ? ' · Conserver un relais' : ''}</dd>
      {job.purchase_mode && <>
        <dt>Ordre prévu</dt><dd>{job.ranked?.length ? job.ranked.map(supplier).join(' → ') : 'Aucune offre éligible'}</dd>
        {job.ceiling_micros!=null && <><dt>Plafond</dt><dd>{costs(Number(job.ceiling_micros))}</dd></>}
      </>}
    </dl>
    <section>
      <h3>Tentatives · {job.attempts.length}</h3>
      {job.failureReason && <p>{job.failureReason}</p>}
      {job.attempts.length ? <ol className="space-y-5">{job.attempts.map(attempt => (
        <AttemptDetails key={attempt.index} attempt={attempt} deliveredBy={job.status === 'completed' ? job.provider : null} />
      ))}</ol> : !job.failureReason && <p>Aucune tentative enregistrée.</p>}
    </section>
    {!!job.candidates?.length && <section>
      <h3>Devis et exclusions</h3>
      <ul className="space-y-2">{job.candidates.map((c,index) => <li key={index}>
        <div className="flex justify-between gap-2"><strong>{supplier(c.provider)}</strong>
          {c.costMicros == null ? 'Indisponible' : costs(c.costMicros)}</div>
        {c.excluded && <p className="text-xs text-text-secondary">{c.excluded}</p>}
      </li>)}</ul>
    </section>}
  </>;
}
