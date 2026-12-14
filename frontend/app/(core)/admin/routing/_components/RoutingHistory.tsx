import Link from 'next/link';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { PROVIDER_LABELS, PURCHASE_STRATEGY_LABELS } from '@/lib/video-purchase-decision';
import type { RoutingJob } from '../_lib/routing-data';
import type { RoutingAttempt } from '../_lib/attempt-diagnostics';

function label(provider: string) {
  return Object.hasOwn(PROVIDER_LABELS, provider)
    ? PROVIDER_LABELS[provider as keyof typeof PROVIDER_LABELS]
    : provider;
}

function AttemptDetails({ attempt, deliveredBy }: { attempt: RoutingAttempt; deliveredBy: string | null }) {
  const { index, provider, status, reason, fallbackProvider, fallbackStatus, linkCount, mediaAccess } = attempt;
  return <li>
    <span className="font-medium">{index}. {label(provider)} · {status}</span>
    {reason && <p>{reason}</p>}
    {fallbackProvider && <p>{fallbackStatus === 'completed' && fallbackProvider === deliveredBy ? 'Recovered by ' : 'Fallback to '}{label(fallbackProvider)}</p>}
    {(linkCount !== null || mediaAccess.length > 0) && <details className="mt-1 text-xs text-text-secondary">
      <summary className="cursor-pointer">Reference links · {mediaAccess.length === 32 ? 'latest 32' : mediaAccess.length} recorded {mediaAccess.length === 1 ? 'request' : 'requests'}</summary>
      {linkCount !== null && <p>{linkCount} temporary {linkCount === 1 ? 'link' : 'links'} prepared for signed redirects.</p>}
      {mediaAccess.length > 0 && <>
        <ul className="my-1 space-y-1">
          {mediaAccess.map((hit, i) => <li key={i}>
            <time dateTime={hit.observedAt}>{hit.observedAt.slice(0, 19).replace('T', ' ')} UTC</time>
            {' · Reference '}{hit.reference}{' · '}{hit.method}{hit.range ? ' with Range' : ''}{' · HTTP '}{hit.status}
            {hit.status === 307 && ' · Storage redirect issued'}
            {hit.status === 404 && ' · Link declined. Check its expiry.'}
            {hit.status === 503 && ' · Storage signing unavailable'}
          </li>)}
        </ul>
        <p>The link records the HTTP response it issued. A completed download requires separate storage evidence.</p>
      </>}
    </details>}
  </li>;
}

export function RoutingHistory({ jobs }: { jobs: RoutingJob[] | null }) {
  return (
    <AdminSection
      title="Recent video routes"
      description="Latest 24 video jobs across all providers. Open a job for its payment and delivery details."
    >
      {!jobs?.length ? (
        <p className="text-sm text-text-secondary">
          {jobs === null
            ? 'Job history is unavailable in this environment.'
            : 'No video jobs have been recorded.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-text-secondary">
              <tr>
                {['Generation', 'Routing decision', 'Actual attempts', 'Job status'].map((h) => (
                  <th className="p-2" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.job_id} className="border-t border-hairline align-top">
                  <td className="p-2">
                    <Link className="underline" href={'/admin/jobs?jobId=' + encodeURIComponent(job.job_id)}>
                      {job.engine_id}
                    </Link>
                    <p className="text-xs text-text-secondary">
                      {new Date(job.created_at).toISOString().slice(0, 16).replace('T', ' ')} UTC
                    </p>
                  </td>
                  <td className="p-2">
                    {job.purchase_mode ? (
                      <>
                        <span className="font-medium">
                          {job.purchase_mode === 'canary' ? 'Canary' : 'Price simulation'}
                          {job.strategy && ' · ' + (PURCHASE_STRATEGY_LABELS[job.strategy] ?? job.strategy)}
                        </span>
                        <p>{job.ranked?.length ? job.ranked.map(label).join(' → ') : 'No eligible route'}</p>
                        {Array.isArray(job.candidates) && (
                          <details className="mt-1 text-xs">
                            <summary className="cursor-pointer">Costs and exclusions</summary>
                            {job.ceiling_micros != null && (
                              <p>Purchase ceiling · ${Number(job.ceiling_micros) / 1e6}</p>
                            )}
                            <ul>
                              {job.candidates.map((c) => (
                                <li key={c.provider}>
                                  {label(c.provider)} ·{' '}
                                  {c.costMicros == null ? 'Cost unavailable' : '$' + c.costMicros / 1e6}
                                  {c.excluded ? ' · ' + c.excluded : ''}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </>
                    ) : (
                      'Established route'
                    )}
                  </td>
                  <td className="p-2">
                    {job.attempts.length ? (
                      <ol className="space-y-2">{job.attempts.map(attempt => (
                        <AttemptDetails key={attempt.index} attempt={attempt} deliveredBy={job.status === 'completed' ? job.provider : null} />
                      ))}</ol>
                    ) : job.provider ? (
                      label(job.provider)
                    ) : (
                      'Awaiting assignment'
                    )}
                  </td>
                  <td className="p-2">
                    {job.status}
                    {job.failureReason && <p className="mt-1 text-xs text-text-secondary">{job.failureReason}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminSection>
  );
}
