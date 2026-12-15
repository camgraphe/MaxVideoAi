import { ROUTING_TRAFFIC_JOB_LIMIT, type RoutingEngineUsage } from '../_lib/routing-traffic-types';

export function EngineUsage({ engines, sampledJobs, windowMinutes, truncated, labels }: {
  engines: RoutingEngineUsage[];
  sampledJobs: number;
  windowMinutes: number;
  truncated: boolean;
  labels: Map<string, string>;
}) {
  function rows(group: RoutingEngineUsage[]) {
    return group.map(({ engineId, jobs, jobsWithFallback }) => (
      <li key={engineId} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-1">
        <span className="break-words text-sm font-medium">{labels.get(engineId) ?? engineId}</span>
        <span className="text-right text-xs tabular-nums text-text-secondary">
          <strong className="text-text-primary">{jobs} {jobs === 1 ? 'demande' : 'demandes'}</strong>
          {jobsWithFallback > 0 && <> · {jobsWithFallback} avec relais</>}
        </span>
        <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-hairline" aria-hidden="true">
          <span className="block h-full rounded-full bg-brand" style={{ width: `${100 * jobs / sampledJobs}%` }} />
        </span>
      </li>
    ));
  }

  return (
    <section className="mt-5" aria-labelledby="routing-engine-usage">
      <h3 id="routing-engine-usage" className="text-base font-semibold">Modèles de cet échantillon</h3>
      <p className="mt-1 text-sm text-text-secondary">
        {sampledJobs} demande{sampledJobs===1?'':'s'} vidéo sur les {windowMinutes} dernières minutes.
        {' '}Échantillon des {ROUTING_TRAFFIC_JOB_LIMIT} dernières générations, tous médias confondus.{truncated && ' Échantillon limité.'}
      </p>
      {engines.length > 0 && (
        <ol className="mt-4 grid gap-3">{rows(engines.slice(0, 6))}</ol>
      )}
      {engines.length > 6 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-text-secondary">Voir {engines.length - 6} autres modèles</summary>
          <ol start={7} className="mt-3 grid gap-3">{rows(engines.slice(6))}</ol>
        </details>
      )}
    </section>
  );
}
