import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { isKlingImageV4EngineId, KLING_IMAGE_V4_ENDPOINTS } from '@/lib/image/kling-image-v4';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isHappyWanEngineId } from '@/lib/happywan';
import { ApiError } from '@fal-ai/client';
import { query } from '@/lib/db';
import { ENV } from '@/lib/env';
import { getFalClient } from '@/lib/fal-client';
import { readFalQueueReceipt } from '@/lib/fal-queue-receipt';
import { createFalQueueReadFetch } from '@/lib/fal-queue-fetch';

/** Read only server-owned enqueue evidence, never caller settings or webhook URLs. */
export async function resolveFalJobQueue(
  job: { jobId: string; engineId: string; requestId: string; legacyModel: string },
  dependencies: { queryFn?: typeof query; client?: ReturnType<typeof getFalClient>; fetchFn?: typeof fetch; signal?: AbortSignal } = {},
) {
  const client = dependencies.client ?? getFalClient();
  const queryFn = dependencies.queryFn ?? query;
  // Legacy requires a matching server-owned ID-only enqueue, not an absent log.
  // The job marker commits with every new V4 accepted association, before logging.
  const isKlingImage = isKlingImageV4EngineId(job.engineId);
  const preview = isKlingV45EngineId(job.engineId);
  const requiresReceipt = isKlingImage || isKlingV4FalQueueEngineId(job.engineId);
  const rows = requiresReceipt
    ? await queryFn<{ receipt: unknown; receipt_present: boolean; receipt_required: boolean; legacy_enqueued: boolean }>(
      `SELECT proof.receipt, proof.id IS NOT NULL AS receipt_present,
           COALESCE(j.settings_snapshot ? 'falQueueReceiptRequired', FALSE) AS receipt_required,
           EXISTS (SELECT 1 FROM fal_queue_log legacy
             WHERE legacy.job_id = j.job_id AND legacy.provider_job_id = j.provider_job_id
               AND legacy.engine_id = j.engine_id AND legacy.provider = 'fal' AND legacy.status = 'enqueue'
               AND NOT (legacy.payload ? 'falQueueReceipt')
               AND NOT (legacy.payload ? 'falQueueReceiptRequired')) AS legacy_enqueued
         FROM app_jobs j
         LEFT JOIN LATERAL (
           SELECT id, payload->'falQueueReceipt' AS receipt FROM fal_queue_log
             WHERE job_id = j.job_id AND provider_job_id = j.provider_job_id AND engine_id = j.engine_id
               AND provider = 'fal' AND status = 'enqueue' AND payload ? 'falQueueReceipt'
             ORDER BY created_at ASC, id ASC LIMIT 1
         ) proof ON TRUE
         WHERE j.job_id = $1 AND j.provider_job_id = $2 AND j.engine_id = $3 AND j.provider = 'fal'`,
      [job.jobId, job.requestId, job.engineId],
    ).catch(() => []) : [];
  const evidence = rows[0];
  // Missing/failed ownership or receipt reads refuse inside status/result so the
  // recovery callers retain their existing pending/retry behavior.
  if (!requiresReceipt || (!isKlingImage && !preview && evidence?.receipt_present === false
    && evidence.receipt_required === false && evidence.legacy_enqueued === true)) {
    const options = { requestId: job.requestId, ...(dependencies.signal ? { abortSignal: dependencies.signal } : {}) };
    return {
      status: async () => {
        const status = await client.queue.status(job.legacyModel, options);
        if (isHappyWanEngineId(job.engineId) && status?.request_id !== job.requestId) {
          throw new Error('Fal queue status does not identify this HappyWan request.');
        }
        return status;
      },
      result: () => client.queue.result(job.legacyModel, options),
    };
  }
  // An invalid new receipt must not silently become a legacy fallback.
  const fetchFn = createFalQueueReadFetch(dependencies.fetchFn);
  const read = async (kind: 'statusUrl' | 'responseUrl'): Promise<Record<string, unknown>> => {
    const receipt = readFalQueueReceipt(evidence?.receipt, job.requestId);
    if (preview !== receipt.endpoint.startsWith('kling/v4.5-preview/')) {
      throw new Error('Fal queue receipt does not match the Kling version.');
    }
    if (isKlingImage && !Object.values(KLING_IMAGE_V4_ENDPOINTS).some(endpoint => endpoint === receipt.endpoint)) {
      throw new Error('Fal queue receipt endpoint does not match the image job.');
    }
    const url = receipt[kind]!;
    const response = await fetchFn(url, {
      method: 'GET', redirect: 'error', headers: { Authorization: `Key ${ENV.FAL_API_KEY}` },
      signal: dependencies.signal ?? AbortSignal.timeout(30_000),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError({status: response.status, message: 'Fal queue read failed.', body});
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid Fal queue response.');
    if (body.request_id !== undefined && body.request_id !== job.requestId) throw new Error('Fal queue response identity mismatch.');
    return body;
  };
  return {
    status: () => read('statusUrl'),
    // Match the existing SDK envelope consumed by completion/webhook owners.
    result: async () => ({ data: await read('responseUrl'), requestId: job.requestId }),
  };
}
