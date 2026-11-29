import { query } from '@/lib/db';
import type { VideoProviderKey } from './types';

type QueryFn = <T = unknown>(sql: string, params?: unknown[]) => Promise<T[]>;

const MAX_SNAPSHOT_STRING_LENGTH = 4096;
const MAX_SNAPSHOT_DEPTH = 12;
const BINARY_SNAPSHOT_KEYS = new Set([
  'base64',
  'b64_json',
  'bytes_base64_encoded',
  'bytesbase64encoded',
  'inline_data',
  'inlinedata',
]);
const SECRET_SNAPSHOT_KEYS = new Set([
  'authorization',
  'apikey',
  'accesskey',
  'secretkey',
  'accesstoken',
  'refreshtoken',
  'password',
  'credential',
  'credentials',
  'draftcache',
  'draftcacheurl',
  'trustedfluxdraftcache',
]);
const PRIVATE_IDENTIFIER_KEYS = new Set(['workspaceid', 'workspaceidentifier']);

export type ProviderAttemptStatus =
  | 'submit_started'
  | 'accepted'
  | 'fallback_started'
  | 'polling'
  | 'completed'
  | 'failed'
  | 'polling_stalled';

export type ProviderAttemptRef = {
  id: number;
  attemptIndex: number;
  requestSnapshot?: unknown;
};

function isBinarySnapshotKey(key: string): boolean {
  return BINARY_SNAPSHOT_KEYS.has(key.replace(/[^a-z0-9_]/gi, '').toLowerCase());
}

function normalizedSnapshotKey(key: string): string {
  return key.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function isSignedUrl(value: string): boolean {
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    const keys = new Set(Array.from(url.searchParams.keys(), (key) => normalizedSnapshotKey(key)));
    return ['xamzsignature', 'xamzcredential', 'signature', 'sig', 'token'].some((key) => keys.has(key));
  } catch {
    return false;
  }
}

function sanitizeSnapshotValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (isSignedUrl(value)) return '[redacted signed URL]';
    if (value.length <= MAX_SNAPSHOT_STRING_LENGTH) return value;
    return `[truncated string: ${value.length} chars]`;
  }
  if (typeof value !== 'object') return value;
  if (depth >= MAX_SNAPSHOT_DEPTH) return '[truncated object: max depth reached]';
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeSnapshotValue(item, depth + 1));
  }

  const output: Record<string, unknown> = {};
  Object.entries(value as Record<string, unknown>).forEach(([key, entry]) => {
    const normalizedKey = normalizedSnapshotKey(key);
    if (SECRET_SNAPSHOT_KEYS.has(normalizedKey)) {
      output[key] = '[redacted secret]';
      return;
    }
    if (PRIVATE_IDENTIFIER_KEYS.has(normalizedKey)) {
      output[key] = '[redacted private identifier]';
      return;
    }
    if (isBinarySnapshotKey(key) && typeof entry === 'string') {
      output[key] = `[omitted binary string: ${entry.length} chars]`;
      return;
    }
    output[key] = sanitizeSnapshotValue(entry, depth + 1);
  });
  return output;
}

function snapshotParam(value: unknown): string | null {
  return value === undefined || value === null ? null : JSON.stringify(sanitizeSnapshotValue(value));
}

export class ProviderAttemptAlreadyClaimed extends Error {}

export async function createProviderAttempt(params: {
  claimOnce?: boolean;
  publicJobId: string;
  attemptIndex: number;
  provider: VideoProviderKey;
  providerModel?: string | null;
  status?: ProviderAttemptStatus;
  requestSnapshot?: unknown;
  queryFn?: QueryFn;
}): Promise<ProviderAttemptRef> {
  const queryFn = params.queryFn ?? query;
  const rows = await queryFn<{ id: number; attempt_index: number }>(
    `INSERT INTO provider_attempts (
       job_id,
       attempt_index,
       provider,
       provider_model,
       status,
       started_at,
       request_snapshot
     )
     SELECT id, $2::integer, $3::text, $4::text, $5::text, NOW(), $6::jsonb
       FROM app_jobs
      WHERE job_id = $1
        ${params.claimOnce ? `AND status IN ('pending','queued','running','processing','in_progress')
                             AND provider_job_id IS NULL FOR UPDATE` : ''}
     ON CONFLICT (job_id, attempt_index)
     ${params.claimOnce ? 'DO NOTHING' : `DO UPDATE SET
       provider = EXCLUDED.provider,
       provider_model = EXCLUDED.provider_model,
       status = EXCLUDED.status,
       started_at = COALESCE(provider_attempts.started_at, EXCLUDED.started_at),
       request_snapshot = EXCLUDED.request_snapshot,
       updated_at = NOW()
       WHERE provider_attempts.request_snapshot #>> '{purchaseRouting,mode}' IS DISTINCT FROM 'canary'`}
     RETURNING id, attempt_index`,
    [
      params.publicJobId,
      params.attemptIndex,
      params.provider,
      params.providerModel ?? null,
      params.status ?? 'submit_started',
      snapshotParam(params.requestSnapshot),
    ]
  );
  const row = rows[0];
  if (!row) {
    // Also protect an already claimed routing attempt after a flag change or credential rotation.
    const existing = await queryFn<{ id: number }>(
      `SELECT j.id FROM app_jobs j WHERE j.job_id = $1
          AND (j.provider_job_id IS NOT NULL OR j.status NOT IN ('pending','queued','running','processing','in_progress')
               OR EXISTS (SELECT 1 FROM provider_attempts a WHERE a.job_id = j.id AND a.attempt_index = $2))`,
      [params.publicJobId, params.attemptIndex],
    );
    if (existing.length) throw new ProviderAttemptAlreadyClaimed();
    throw new Error(`Unable to create provider attempt for missing job ${params.publicJobId}.`);
  }
  return { id: Number(row.id), attemptIndex: Number(row.attempt_index) };
}

export async function markProviderAttemptAccepted(params: {
  attemptId: number;
  providerJobId: string;
  responseSnapshot?: unknown;
  queryFn?: QueryFn;
}): Promise<void> {
  const queryFn = params.queryFn ?? query;
  await queryFn(
    `UPDATE provider_attempts
        SET status = CASE WHEN status IN ('completed', 'failed') THEN status ELSE 'accepted' END,
            provider_job_id = $2,
            accepted_at = COALESCE(accepted_at, NOW()),
            response_snapshot = CASE WHEN status IN ('completed', 'failed') THEN response_snapshot
              ELSE COALESCE($3::jsonb, response_snapshot) END,
            updated_at = NOW()
      WHERE id = $1`,
    [params.attemptId, params.providerJobId, snapshotParam(params.responseSnapshot)]
  );
}

export async function markProviderAttemptFailed(params: {
  attemptId: number;
  errorCode?: string | null;
  errorClass?: string | null;
  fallbackEligible?: boolean;
  responseSnapshot?: unknown;
  status?: Extract<ProviderAttemptStatus, 'failed' | 'polling_stalled'>;
  queryFn?: QueryFn;
}): Promise<void> {
  const queryFn = params.queryFn ?? query;
  await queryFn(
    `UPDATE provider_attempts
        SET status = $2,
            finished_at = NOW(),
            error_code = $3,
            error_class = $4,
            fallback_eligible = $5,
            response_snapshot = COALESCE($6::jsonb, response_snapshot),
            updated_at = NOW()
      WHERE id = $1 AND status <> 'completed'`,
    [
      params.attemptId,
      params.status ?? 'failed',
      params.errorCode ?? null,
      params.errorClass ?? null,
      params.fallbackEligible === true,
      snapshotParam(params.responseSnapshot),
    ]
  );
}

export async function markProviderAttemptFinished(params: {
  attemptId: number;
  status: Extract<ProviderAttemptStatus, 'completed' | 'failed' | 'polling' | 'polling_stalled'>;
  responseSnapshot?: unknown;
  providerCostUnits?: number | null;
  providerCostUsd?: number | null;
  queryFn?: QueryFn;
}): Promise<void> {
  const queryFn = params.queryFn ?? query;
  await queryFn(
    `UPDATE provider_attempts
        SET status = $2,
            finished_at = CASE WHEN $2 IN ('completed','failed','polling_stalled') THEN NOW() ELSE finished_at END,
            error_code = CASE WHEN $2 = 'completed' THEN NULL ELSE error_code END,
            error_class = CASE WHEN $2 = 'completed' THEN NULL ELSE error_class END,
            fallback_eligible = CASE WHEN $2 = 'completed' THEN FALSE ELSE fallback_eligible END,
            response_snapshot = COALESCE($3::jsonb, response_snapshot),
            provider_cost_units = $4,
            provider_cost_usd = $5,
            updated_at = NOW()
      WHERE id = $1 AND (status <> 'completed' OR $2 = 'completed')
        AND ($2 <> 'polling' OR fallback_to_attempt_id IS NULL)`,
    [
      params.attemptId,
      params.status,
      snapshotParam(params.responseSnapshot),
      params.providerCostUnits ?? null,
      params.providerCostUsd ?? null,
    ]
  );
}

export async function linkProviderFallbackAttempt(params: {
  fromAttemptId: number;
  toAttemptId: number;
  queryFn?: QueryFn;
}): Promise<void> {
  const queryFn = params.queryFn ?? query;
  await queryFn(
    `UPDATE provider_attempts
        SET fallback_to_attempt_id = $2,
            updated_at = NOW()
      WHERE id = $1`,
    [params.fromAttemptId, params.toAttemptId]
  );
}

export async function findProviderAttemptForJob(params: {
  publicJobId: string;
  provider: VideoProviderKey;
  providerJobId: string;
  queryFn?: QueryFn;
}): Promise<(ProviderAttemptRef & { providerModel: string | null }) | null> {
  const queryFn = params.queryFn ?? query;
  const rows = await queryFn<{ id: number; attempt_index: number; request_snapshot?: unknown; provider_model: string | null }>(
    `SELECT pa.id, pa.attempt_index, pa.request_snapshot, pa.provider_model
       FROM provider_attempts pa
       JOIN app_jobs aj ON aj.id = pa.job_id
      WHERE aj.job_id = $1
        AND pa.provider = $2
        AND pa.provider_job_id = $3
      ORDER BY pa.attempt_index DESC
      LIMIT 1`,
    [params.publicJobId, params.provider, params.providerJobId]
  );
  const row = rows[0];
  return row
    ? { id: Number(row.id), attemptIndex: Number(row.attempt_index), requestSnapshot: row.request_snapshot, providerModel: row.provider_model }
    : null;
}

/** Reconcile only the attempt bound to the job's current provider request. */
export async function syncProviderAttemptTerminalStatus(params: {
  publicJobId: string;
  provider: VideoProviderKey;
  providerJobId: string;
  queryFn?: QueryFn;
}): Promise<void> {
  const queryFn = params.queryFn ?? query;
  await queryFn(
    `UPDATE provider_attempts pa
        SET status = aj.status,
            finished_at = COALESCE(pa.finished_at, NOW()),
            error_code = CASE WHEN aj.status = 'completed' THEN NULL ELSE pa.error_code END,
            error_class = CASE WHEN aj.status = 'completed' THEN NULL ELSE pa.error_class END,
            fallback_eligible = CASE WHEN aj.status = 'completed' THEN FALSE ELSE pa.fallback_eligible END,
            updated_at = NOW()
       FROM app_jobs aj
      WHERE aj.id = pa.job_id
        AND aj.job_id = $1
        AND aj.provider = $2 AND pa.provider = $2
        AND aj.provider_job_id = $3 AND pa.provider_job_id = $3
        AND aj.status IN ('completed', 'failed')
        AND ((pa.status <> aj.status AND pa.status <> 'completed')
          OR (aj.status = 'completed' AND (pa.error_code IS NOT NULL OR pa.error_class IS NOT NULL OR pa.fallback_eligible)))`,
    [params.publicJobId, params.provider, params.providerJobId]
  );
}
