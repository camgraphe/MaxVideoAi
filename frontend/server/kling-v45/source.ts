import { createHash } from 'node:crypto';
import { z } from 'zod';
import { KLING_V45_ASPECT_RATIOS, KLING_V45_ENDPOINTS, KLING_V45_ID } from '@/config/fal-engines/kling-v4-5-preview';
import { query, isTransactionQueryExecutor, type QueryExecutor } from '@/lib/db';
import { readFalQueueReceipt } from '@/lib/fal-queue-receipt';
import { resolveFalJobQueue } from '@/server/fal-job-queue';
import { klingPurchaseBinding } from './account';

const frame = z.object({
  name: z.string(), type: z.string(), size: z.number(), kind: z.literal('image'),
  assetId: z.string().min(1), url: z.string().min(1), slotId: z.enum(['image_url', 'end_image_url']),
  width: z.number().optional(), height: z.number().optional(),
});
const snapshot = z.object({
  engineId: z.literal(KLING_V45_ID), inputMode: z.enum(['t2v', 'i2v']), prompt: z.string().min(1),
  core: z.object({ durationSec: z.number().int().min(3).max(45), resolution: z.literal('480p'),
    aspectRatio: z.enum(KLING_V45_ASPECT_RATIOS).nullish() }),
  refs: z.object({ inputs: z.array(frame).max(2).nullish() }),
  falQueueReceiptRequired: z.object({ requestId: z.string().min(1) }),
});
const proof = z.object({ draft_id: z.string().min(1).max(4096).regex(/^\S+$/u),
  draft_expires_at: z.number().int().positive().safe() });
const completedDraft = proof.extend({ video: z.object({ url: z.string().url() }) });
export const draftJobId = z.string().min(1).max(256).regex(/^[A-Za-z0-9._:-]+$/u);

type Row = {
  sourceId: string; outputId: string; outputUrl: string; requestId: string; logId: string; snapshot: unknown;
  receipt: unknown; binding: string | null; cached: unknown; finalJobId: string | null; visibleFinalId: string | null;
};
export type DraftIdentity = { userId: string; draftJobId: string };
export type KlingFinalReservation = {
  draftJobId: string; draftId: string; expiresAt: number; sourceFingerprint: string;
  durationSec: number; mode: 't2v' | 'i2v'; confirmedTotalCents: number; confirmedCurrency: string;
};
type Code = 'DRAFT_UNAVAILABLE' | 'DRAFT_TEMPORARILY_UNAVAILABLE' | 'DRAFT_EXPIRED'
  | 'INVALID_DRAFT_REQUEST' | 'PRICING_REFRESH_REQUIRED';
export class KlingDraftError extends Error {
  constructor(public readonly code: Code, public readonly status = 409) { super(code); }
}
export function draftErrorResponse(error: unknown) {
  const fail = error instanceof KlingDraftError ? error : new KlingDraftError('DRAFT_TEMPORARILY_UNAVAILABLE', 503);
  return { body: { ok: false as const, error: fail.code }, status: fail.status };
}
function unavailable(): never { throw new KlingDraftError('DRAFT_UNAVAILABLE'); }

/** Only a completed original and its own enqueue receipt can establish eligibility.
 * Acquire all three row locks before charging. A public copy has no such association. */
export async function readDraftSource(input: DraftIdentity, executor: QueryExecutor = { query }) {
  if (!input.userId || !draftJobId.safeParse(input.draftJobId).success) unavailable();
  const lock = isTransactionQueryExecutor(executor) ? ' FOR UPDATE OF j, o, q' : '';
  const rows = await executor.query<Row>(`
    SELECT j.job_id AS "sourceId", j.provider_job_id AS "requestId", j.settings_snapshot AS snapshot,
      o.id::text AS "outputId", COALESCE(o.storage_url,o.url) AS "outputUrl",
      q.id::text AS "logId", q.payload->'falQueueReceipt' AS receipt,
      q.payload->>'klingPurchaseBinding' AS binding, q.payload->'klingV45Draft' AS cached,
      q.payload->>'klingV45FinalJobId' AS "finalJobId",
      (SELECT f.job_id FROM app_jobs f WHERE f.user_id=j.user_id AND f.engine_id=j.engine_id
        AND f.job_id=q.payload->>'klingV45FinalJobId' AND COALESCE(f.hidden,FALSE)=FALSE
        AND f.settings_snapshot->'klingDraftOrigin'->>'draftJobId'=j.job_id) AS "visibleFinalId"
    FROM app_jobs j
    JOIN job_outputs o ON o.job_id=j.job_id AND o.user_id=j.user_id
      AND o.kind='video' AND o.position=0 AND o.status='ready' AND COALESCE(o.storage_url,o.url)=j.video_url
    JOIN fal_queue_log q ON q.job_id=j.job_id AND q.engine_id=j.engine_id AND q.provider_job_id=j.provider_job_id
      AND q.provider='fal' AND q.status='enqueue' AND q.payload ? 'falQueueReceipt'
    WHERE j.job_id=$1 AND j.user_id=$2 AND j.engine_id='kling-v4-5-preview' AND j.provider='fal'
      AND j.surface='video' AND j.status='completed' AND COALESCE(j.hidden,FALSE)=FALSE
      AND j.settings_snapshot->'core'->>'resolution'='480p'
    LIMIT 2${lock}`, [input.draftJobId, input.userId]);
  const row = rows[0];
  if (rows.length !== 1 || !row || row.sourceId !== input.draftJobId || !row.outputId || !row.outputUrl) unavailable();
  const parsed = snapshot.safeParse(row.snapshot);
  if (!parsed.success || parsed.data.falQueueReceiptRequired.requestId !== row.requestId) unavailable();
  const { inputMode: mode, prompt, core, refs } = parsed.data;
  const inputs = refs.inputs ?? [];
  if (mode === 't2v' ? inputs.length : !inputs.some(i => i.slotId === 'image_url')
    || new Set(inputs.map(i => i.slotId)).size !== inputs.length) unavailable();
  const endpoint = KLING_V45_ENDPOINTS[mode];
  if (readFalQueueReceipt(row.receipt, row.requestId).endpoint !== endpoint) unavailable();
  if (row.finalJobId && row.visibleFinalId !== row.finalJobId) unavailable();
  if (!row.finalJobId && (!row.binding || row.binding !== klingPurchaseBinding())) {
    throw new KlingDraftError('DRAFT_TEMPORARILY_UNAVAILABLE', 503);
  }
  const sourceFingerprint = createHash('sha256').update(JSON.stringify([input.userId, row.sourceId, row.logId,
    row.requestId, row.outputId, row.outputUrl, row.binding, row.receipt, parsed.data])).digest('hex');
  return { ...input, row, endpoint, sourceFingerprint, durationSec: core.durationSec, mode, prompt,
    aspectRatio: mode === 't2v' ? core.aspectRatio ?? '16:9' : undefined, inputs };
}
type DraftSource = Awaited<ReturnType<typeof readDraftSource>>;

export function parseDraftProof(data: unknown, now = Date.now()) {
  const parsed = proof.safeParse(data);
  if (!parsed.success || parsed.data.draft_expires_at > now + 15 * 86400_000) unavailable();
  if (parsed.data.draft_expires_at <= now) throw new KlingDraftError('DRAFT_EXPIRED');
  return { draftId: parsed.data.draft_id, expiresAt: parsed.data.draft_expires_at };
}

/** A read never posts to the provider. Only a completion or an authorized
 * submission may cache the private result. The public snapshot gets a date only. */
export async function resolveDraftProof(source: DraftSource, persist: boolean, readQueue = resolveFalJobQueue) {
  const { row } = source;
  if (row.finalJobId) unavailable();
  if (row.cached != null) return parseDraftProof(row.cached);
  const queue = await readQueue({ engineId: KLING_V45_ID, jobId: row.sourceId,
    requestId: row.requestId, legacyModel: source.endpoint }, { signal: AbortSignal.timeout(8000) });
  const result = await queue.result();
  const parsed = completedDraft.safeParse(result.data);
  if (!parsed.success || result.requestId !== row.requestId) unavailable();
  const value = parseDraftProof(parsed.data);
  if (persist) {
    await query(`WITH saved AS (
      UPDATE fal_queue_log SET payload=jsonb_set(payload,'{klingV45Draft}',$4::jsonb)
      WHERE id=$1 AND job_id=$2 AND provider_job_id=$3 AND provider='fal' AND engine_id='kling-v4-5-preview'
        AND status='enqueue' AND NOT (payload ? 'klingV45Draft') RETURNING job_id)
      UPDATE app_jobs j SET settings_snapshot=jsonb_set(settings_snapshot,'{klingDraftExpiresAt}',to_jsonb($5::text))
        FROM saved WHERE j.job_id=saved.job_id AND j.user_id=$6 AND j.provider_job_id=$3 AND j.status='completed'`,
      [row.logId, row.sourceId, row.requestId, JSON.stringify(proof.parse(parsed.data)),
        new Date(value.expiresAt).toISOString(), source.userId]);
  }
  return value;
}

export async function captureKlingDraft(input: DraftIdentity) {
  const source = await readDraftSource(input);
  if (!source.row.finalJobId && !source.row.cached) await resolveDraftProof(source, true);
}
