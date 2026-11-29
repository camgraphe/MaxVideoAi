import { query, isDatabaseConfigured, type QueryExecutor } from '@/lib/db';
import { type PurchaseCandidate, type PurchaseStrategy } from '@/lib/video-purchase-decision';
import { projectRoutingAttempt, type AttemptEvidence, type RoutingAttempt } from './attempt-diagnostics';
export type RoutingJob = {
  job_id: string;
  engine_id: string;
  provider: string | null;
  status: string;
  created_at: string;
  attempts: RoutingAttempt[];
  purchase_mode: string | null;
  strategy: PurchaseStrategy | null;
  ranked: string[] | null;
  candidates: PurchaseCandidate[] | null;
  ceiling_micros: string | null;
};
export async function recentRoutingJobs(): Promise<RoutingJob[] | null> {
  if (!isDatabaseConfigured()) return null;
  return loadRecentRoutingJobs(query);
}

export async function loadRecentRoutingJobs(execute: QueryExecutor['query']): Promise<RoutingJob[]> {
  const rows = await execute<Omit<RoutingJob, 'attempts'> & { attempts: AttemptEvidence[] }>(`WITH recent AS (
    SELECT id, job_id, engine_id, provider, status, created_at FROM app_jobs
    WHERE surface = 'video' ORDER BY created_at DESC, id DESC LIMIT 24
  ) SELECT recent.job_id, recent.engine_id, recent.provider, recent.status, recent.created_at,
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
    ) ledger ON true ORDER BY recent.created_at DESC,recent.id DESC`);
  return rows.map(row => ({ ...row, attempts: row.attempts.map(projectRoutingAttempt) }));
}
