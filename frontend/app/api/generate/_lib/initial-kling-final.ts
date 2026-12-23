import { type TransactionQueryExecutor } from '@/lib/db';
import { KlingDraftError, parseDraftProof, readDraftSource } from '@/server/kling-v45/source';
import type { CreateVideoInitialJobParams } from './initial-video-job';

/** Lock and claim the exact original in the transaction that creates the paid job.
 * A rollback releases the claim. An uncertain submission keeps it to avoid a second charge. */
export async function reserveInitialKlingFinal(executor: TransactionQueryExecutor, params: CreateVideoInitialJobParams) {
  const final = params.klingFinal;
  if (!final) return;
  const job = params.jobInsert;
  const settings = JSON.parse(job.settingsSnapshotJson);
  if (job.engineId !== 'kling-v4-5-preview' || job.provider !== 'fal' || params.paymentMode !== 'wallet'
    || params.walletReservation !== 'reserve' || job.iterationCount !== 1 || job.jobId === final.draftJobId
    || job.userId !== params.userId || job.jobId !== params.jobId || job.durationSec !== final.durationSec
    || job.finalPriceCents !== final.confirmedTotalCents || job.currency.toUpperCase() !== final.confirmedCurrency
    || settings.core?.resolution !== '1080p' || settings.inputMode !== final.mode
    || settings.klingDraftOrigin?.draftJobId !== final.draftJobId) throw new KlingDraftError('DRAFT_UNAVAILABLE');

  const source = await readDraftSource({ userId: params.userId, draftJobId: final.draftJobId }, executor);
  if (source.row.finalJobId || source.sourceFingerprint !== final.sourceFingerprint
    || source.durationSec !== final.durationSec || source.mode !== final.mode || job.prompt !== source.prompt) {
    throw new KlingDraftError('DRAFT_UNAVAILABLE');
  }
  const proof = parseDraftProof(source.row.cached);
  if (proof.draftId !== final.draftId || proof.expiresAt !== final.expiresAt) throw new KlingDraftError('DRAFT_UNAVAILABLE');
  const updated = await executor.query(`UPDATE fal_queue_log SET payload=jsonb_set(payload,'{klingV45FinalJobId}',to_jsonb($2::text))
    WHERE id=$1 AND job_id=$3 AND provider_job_id=$4 AND NOT (payload ? 'klingV45FinalJobId')
      AND (payload->'klingV45Draft'->>'draft_expires_at')::bigint > extract(epoch FROM clock_timestamp()) * 1000
    RETURNING id`, [source.row.logId, params.jobId, final.draftJobId, source.row.requestId]);
  if (updated.length !== 1) throw new KlingDraftError('DRAFT_UNAVAILABLE');
}
