import { position } from '@/server/admin-register-position';
import { routingQuery } from './routing-query';
import { routingFilters, type RoutingFilters } from './routing-filters';
import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { generationIssues } from '@/lib/generation-issue-guidance';
import { query, isDatabaseConfigured, type QueryExecutor } from '@/lib/db';
import { type PurchaseStrategy } from '@/lib/video-purchase-decision';
import { projectRoutingAttempt, type AttemptEvidence, type RoutingAttempt } from './attempt-diagnostics';
export type RoutingJob = {
  job_id: string;
  engine_id: string;
  provider: string | null;
  status: string;
  created_at: string;
  attempts: RoutingAttempt[];
  failureReason: string | null;
  purchase_mode: string | null;
  strategy: PurchaseStrategy | null;
  ranked: string[] | null;
  candidates: {provider:string; costMicros:number|null; excluded:string|null}[] | null;
  ceiling_micros: string | null;
};
const pageSize = 100;
export async function recentRoutingJobs(filters:RoutingFilters) {
  if (!isDatabaseConfigured()) return null;
  return loadRoutingPage(query,filters);
}

export async function loadRoutingPage(execute: QueryExecutor['query'], filters = routingFilters({})) {
  const { where, values, order, boundary } = routingQuery(filters);
  type Evidence = { id:string; stamp:string; attempts: AttemptEvidence[]; diagnostic: string | null; code: string | null };
  const rows = await execute<Omit<RoutingJob, 'created_at' | 'attempts' | 'failureReason'> & Evidence>(`WITH recent AS (
    SELECT id, job_id, engine_id, provider, status, created_at,
      CASE WHEN status = 'failed' THEN message END AS diagnostic,
      CASE WHEN status = 'failed' THEN settings_snapshot #>> '{providerFailure,failureCode}' END AS code
    FROM app_jobs j
    WHERE ${where} ORDER BY created_at ${order}, id ${order} LIMIT ${pageSize+1}
  ) SELECT recent.id::text AS id, to_char(recent.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp,
    recent.job_id, recent.engine_id, recent.provider, recent.status, recent.diagnostic, recent.code,
    COALESCE(ledger.attempts, '[]'::jsonb) AS attempts,
    primary_attempt.request_snapshot #>> '{purchaseRouting,mode}' AS purchase_mode,
    primary_attempt.request_snapshot #>> '{purchaseRouting,strategy}' AS strategy,
    primary_attempt.request_snapshot #> '{purchaseRouting,order}' AS ranked,
    primary_attempt.request_snapshot #> '{purchaseRouting,candidates}' AS candidates,
    primary_attempt.request_snapshot #>> '{purchaseRouting,ceilingMicros}' AS ceiling_micros
    FROM recent LEFT JOIN provider_attempts primary_attempt ON primary_attempt.job_id = recent.id AND primary_attempt.attempt_index = 1
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object('index', a.attempt_index, 'provider', a.provider, 'status', a.status,
        'errorCode', a.error_code, 'errorClass', a.error_class, 'fallbackProvider', next.provider, 'fallbackStatus', next.status,
        'signedRedirect', a.request_snapshot->>'wanMediaDelivery' = 'signed_redirect',
        'linkCount', a.request_snapshot->'wanMediaLinkCount', 'mediaAccess', a.request_snapshot->'wanMediaAccess')
        ORDER BY a.attempt_index) AS attempts FROM provider_attempts a
      LEFT JOIN provider_attempts next ON next.id = a.fallback_to_attempt_id AND next.job_id = a.job_id
        AND next.attempt_index = a.attempt_index + 1 AND next.provider <> a.provider
      WHERE a.job_id = recent.id
    ) ledger ON true ORDER BY recent.created_at ${order},recent.id ${order}`,values);
  const page = rows.slice(0,pageSize);
  if (boundary?.back) page.reverse();
  const jobs:RoutingJob[] = page.map(row => ({
    job_id:row.job_id, engine_id:row.engine_id, provider:row.provider, status:row.status, created_at:row.stamp,
    purchase_mode:row.purchase_mode, strategy:row.strategy,
    ceiling_micros: row.ceiling_micros && /^\d{1,15}$/.test(row.ceiling_micros) ? row.ceiling_micros : null,
    ranked: Array.isArray(row.ranked) ? row.ranked.filter(item => typeof item === 'string') : null,
    candidates: Array.isArray(row.candidates) ? row.candidates.flatMap(item =>
      typeof item?.provider === 'string' ? [{
        provider:item.provider,
        costMicros:Number.isSafeInteger(item.costMicros) ? item.costMicros : null,
        excluded:typeof item.excluded === 'string' ? item.excluded : null,
      }] : []) : null,
    attempts: row.attempts.map(projectRoutingAttempt),
    failureReason: row.status === 'failed' && !row.attempts.length
      ? getKnownGenerationFailureMessage({failureCode:row.code,message:row.diagnostic,locale:'fr'}) ?? generationIssues.unspecified.fr
      : null,
  }));
  return {
    jobs,
    previous: (boundary?.back ? rows.length > pageSize : !!boundary) ? position(page[0], true) : null,
    next: (boundary?.back || rows.length > pageSize) ? position(page.at(-1), false) : null,
  };
}
