import { creatorCreditGenerationEligible } from '@/lib/creator-credit-engines';
import { type QueryExecutor, type TransactionQueryExecutor } from '@/lib/db';
import { reserveWalletChargeInExecutor } from '@/lib/wallet';
import type { Currency } from '@/lib/currency';
import { lockInitialJobReservation, runInitialJobTransaction, type WalletReservation } from '@/server/generations/initial-job-reservation';
import { validateInitialVideoFunding } from './initial-video-job-funding';
import { reserveInitialSeedanceFinal, type SeedanceFinalReservation } from './initial-seedance-final';
import { lockQuotedCustomerTariffRevision, CustomerTariffRevisionError } from '@/server/pricing/customer-tariff-revision';
import { lockQuotedRecastPolicy } from '@/server/pricing/recast-reservation-policy';

import { validateCapturedDirectJobQuote, DirectPaymentQuoteError } from '@/server/pricing/direct-payment-quotes';

const DISPLAY_CURRENCY = 'USD';

export type PaymentMode = 'wallet' | 'direct' | 'platform' | 'mcp_trial';

export type GenerationFunding =
  | { kind: 'wallet'; reservation: 'reserve' | 'already_reserved' }
  | { kind: 'mcp_trial'; entitlementUserId: string; quoteId: string };

export class VideoInitialJobError extends Error {
  status: number;
  body: Record<string, unknown>;
  metricKind: 'rejected' | 'failed';
  metricCode: string;
  metricMeta?: Record<string, unknown>;

  constructor(
    message: string,
    options: {
      status: number;
      body: Record<string, unknown>;
      metricKind: 'rejected' | 'failed';
      metricCode: string;
      metricMeta?: Record<string, unknown>;
    }
  ) {
    super(message);
    this.name = 'VideoInitialJobError';
    this.status = options.status;
    this.body = options.body;
    this.metricKind = options.metricKind;
    this.metricCode = options.metricCode;
    this.metricMeta = options.metricMeta;
  }
}

export type PendingReceipt = {
  userId: string;
  amountCents: number;
  currency: string;
  description: string;
  jobId: string;
  snapshot: unknown;
  auditPricingSnapshot?: unknown;
  applicationFeeCents: number | null;
  vendorAccountId: string | null;
  stripePaymentIntentId?: string | null;
  stripeChargeId?: string | null;
};

export type ExistingVideoJobRow = {
  engine_id?: string | null;
  job_id: string;
  user_id: string | null;
  status: string | null;
  video_url: string | null;
  thumb_url: string | null;
  provider_job_id: string | null;
  progress: number | null;
  message: string | null;
  batch_id: string | null;
  group_id: string | null;
  iteration_index: number | null;
  iteration_count: number | null;
  render_ids: unknown;
  hero_render_id: string | null;
  stripe_payment_intent_id?: string | null;
};

type ExistingVideoChargeRow = {
  id: number;
  user_id: string;
  amount_cents: number;
  currency: string | null;
  surface: string | null;
  billing_product_key: string | null;
  creator_applied_cents: number;
  creator_engine: string | null;
  creator_resolution: string | null;
};

export type ProvisionalVideoJobInsert = {
  jobId: string;
  userId: string;
  engineId: string;
  engineLabel: string;
  durationSec: number;
  prompt: string;
  thumbUrl: string;
  aspectRatio: string | null;
  hasAudio: boolean;
  canUpscale: boolean;
  previewFrame: string;
  batchId: string | null;
  groupId: string | null;
  iterationIndex: number | null;
  iterationCount: number | null;
  renderIdsJson: string | null;
  heroRenderId: string | null;
  localKey: string | null;
  message: string | null;
  etaSeconds: number | null;
  etaLabel: string | null;
  provider: string;
  finalPriceCents: number;
  pricingSnapshotJson: string;
  costBreakdownJson: string | null;
  settingsSnapshotJson: string;
  currency: string;
  vendorAccountId: string | null;
  paymentStatus: string;
  stripePaymentIntentId: string | null;
  stripeChargeId: string | null;
  visibility: 'public' | 'private';
  indexable: boolean;
};

type CreateVideoInitialJobBaseParams = {
  /** Trusted route selection, never read from request settings or snapshot metadata. */
  billingProduct?: 'character-recast';
  /** Output resolution validated for the provider by the web route or the stored quote. */
  videoOutputResolution?: string | null;
  creatorCreditsOnly?: boolean;
  seedanceFinal?: SeedanceFinalReservation;
  auditPricingSnapshot?: unknown;
  jobId: string;
  userId: string;
  pendingReceipt: PendingReceipt | null;
  preferredCurrency: Currency | null;
  resolvedCurrencyLower: string;
  jobInsert: ProvisionalVideoJobInsert;
};

export type CreateVideoInitialJobParams = CreateVideoInitialJobBaseParams & (
  | {
      paymentMode: 'wallet';
      walletReservation: WalletReservation;
      funding: Extract<GenerationFunding, { kind: 'wallet' }>;
    }
  | {
      paymentMode: 'direct' | 'platform';
      walletReservation: WalletReservation;
      funding?: never;
    }
  | {
      paymentMode?: never;
      walletReservation?: never;
      funding: Extract<GenerationFunding, { kind: 'mcp_trial' }>;
    }
);

export type VideoInitialJobResult =
  | {
      kind: 'existing_job';
      job: ExistingVideoJobRow;
    }
  | {
      kind: 'created';
      walletChargeReserved: boolean;
    }
  | {
      kind: 'created';
      funding: Extract<GenerationFunding, { kind: 'mcp_trial' }>;
    };

export function buildResponseFromExistingVideoJob(
  existing: ExistingVideoJobRow,
  localKey: string | null
) {
  return {
    ok: true,
    jobId: existing.job_id,
    status: existing.status ?? 'pending',
    videoUrl: existing.video_url,
    thumbUrl: existing.thumb_url,
    providerJobId: existing.provider_job_id,
    progress: existing.progress ?? 0,
    message: existing.message,
    batchId: existing.batch_id,
    groupId: existing.group_id,
    iterationIndex: existing.iteration_index,
    iterationCount: existing.iteration_count,
    renderIds: existing.render_ids,
    heroRenderId: existing.hero_render_id,
    localKey,
  };
}

async function insertProvisionalVideoJob(executor: QueryExecutor, params: ProvisionalVideoJobInsert) {
  await executor.query(
    `INSERT INTO app_jobs (
       job_id,
       user_id,
       surface,
       billing_product_key,
       engine_id,
       engine_label,
       duration_sec,
       prompt,
       thumb_url,
       aspect_ratio,
       has_audio,
       can_upscale,
       preview_frame,
       batch_id,
       group_id,
       iteration_index,
       iteration_count,
       render_ids,
       hero_render_id,
       local_key,
       message,
       eta_seconds,
       eta_label,
       provider,
       video_url,
       status,
       progress,
       provider_job_id,
       final_price_cents,
       pricing_snapshot,
       cost_breakdown_usd,
       settings_snapshot,
       currency,
       vendor_account_id,
       payment_status,
       stripe_payment_intent_id,
       stripe_charge_id,
       visibility,
       indexable,
       provisional
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30::jsonb,$31::jsonb,$32::jsonb,$33,$34,$35,$36,$37,$38,$39,$40
     )`,
    [
      params.jobId,
      params.userId,
      'video',
      null,
      params.engineId,
      params.engineLabel,
      params.durationSec,
      params.prompt,
      params.thumbUrl,
      params.aspectRatio,
      params.hasAudio,
      params.canUpscale,
      params.previewFrame,
      params.batchId,
      params.groupId,
      params.iterationIndex,
      params.iterationCount,
      params.renderIdsJson,
      params.heroRenderId,
      params.localKey,
      params.message,
      params.etaSeconds,
      params.etaLabel,
      params.provider,
      null,
      'pending',
      0,
      null,
      params.finalPriceCents,
      params.pricingSnapshotJson,
      params.costBreakdownJson,
      params.settingsSnapshotJson,
      params.currency,
      params.vendorAccountId,
      params.paymentStatus,
      params.stripePaymentIntentId,
      params.stripeChargeId,
      params.visibility,
      params.indexable,
      true,
    ]
  );
}

async function validateInitialVideoTariffRevision(executor: TransactionQueryExecutor, params: CreateVideoInitialJobParams) {
  try {
    const validate = params.billingProduct === 'character-recast' ? lockQuotedRecastPolicy : lockQuotedCustomerTariffRevision;
    await validate(executor, params.jobInsert.engineId,
      params.auditPricingSnapshot ?? params.pendingReceipt?.auditPricingSnapshot ?? JSON.parse(params.jobInsert.pricingSnapshotJson));
  } catch (error) {
    if (!(error instanceof CustomerTariffRevisionError)) throw error;
    throw new VideoInitialJobError(error.message, { status: 409,
      body: { ok: false, error: error.code, message: error.message }, metricKind: 'rejected', metricCode: error.code });
  }

}

export async function createInitialVideoJobInExecutor(
  executor: TransactionQueryExecutor,
  params: CreateVideoInitialJobParams
): Promise<VideoInitialJobResult> {
  const includedTrialFunding = validateInitialVideoFunding(params);
  const creatorEngine = params.billingProduct || params.seedanceFinal ? undefined : params.jobInsert.engineId;
  const eligible = creatorCreditGenerationEligible(creatorEngine, params.videoOutputResolution);
  if (params.creatorCreditsOnly === true && (params.paymentMode !== 'wallet' || !eligible)) {
    throw new VideoInitialJobError('This generation cannot use Creator credits.', {
      status: 422, body: { ok: false, error: 'CREATOR_FUNDING_UNAVAILABLE' },
      metricKind: 'rejected', metricCode: 'CREATOR_FUNDING_UNAVAILABLE',
    });
  }
  await lockInitialJobReservation(executor, params.jobId);

  const existingJobs = await executor.query<ExistingVideoJobRow>(
    `SELECT
       job_id,
       user_id,
       engine_id,
       status,
       video_url,
       thumb_url,
       provider_job_id,
       progress,
       message,
       batch_id,
       group_id,
       iteration_index,
       iteration_count,
       render_ids,
       hero_render_id,
       stripe_payment_intent_id
     FROM app_jobs
     WHERE job_id = $1
     LIMIT 1`,
    [params.jobId]
  );

  const existingJob = existingJobs[0];
  if (existingJob) {
    if (existingJob.user_id && existingJob.user_id !== params.userId) {
      throw new VideoInitialJobError('This job id is already in use.', {
        status: 409,
        body: { ok: false, error: 'JOB_ID_CONFLICT', message: 'This job id is already in use.' },
        metricKind: 'rejected',
        metricCode: 'JOB_ID_CONFLICT',
      });
    }
    if (params.paymentMode === 'direct' && existingJob.stripe_payment_intent_id !== params.pendingReceipt?.stripePaymentIntentId) {
      throw new VideoInitialJobError('This job belongs to another payment.', { status: 409,
        body: { ok: false, error: 'PAYMENT_JOB_CONFLICT' }, metricKind: 'rejected', metricCode: 'PAYMENT_JOB_CONFLICT' });
    }
    return { kind: 'existing_job', job: existingJob };
  }

  let walletChargeReserved = false;

  try {
    await reserveInitialSeedanceFinal(executor, params);
  } catch (error) {
    throw new VideoInitialJobError(error instanceof Error ? error.message : 'This Draft is unavailable.', {
      status: 409, body: { ok: false, error: 'SEEDANCE_DRAFT_UNAVAILABLE' },
      metricKind: 'rejected', metricCode: 'SEEDANCE_DRAFT_UNAVAILABLE',
    });
  }


  if (!includedTrialFunding && params.paymentMode === 'wallet') {
    const existingRefunds = await executor.query<{ id: number }>(
      `SELECT id
       FROM app_receipts
       WHERE job_id = $1
         AND type = 'refund'
       LIMIT 1`,
      [params.jobId]
    );

    if (existingRefunds.length) {
      throw new VideoInitialJobError('This request was already refunded.', {
        status: 409,
        body: { ok: false, error: 'JOB_ALREADY_REFUNDED', message: 'This request was already refunded.' },
        metricKind: 'rejected',
        metricCode: 'JOB_ALREADY_REFUNDED',
      });
    }

    const existingCharges = await executor.query<ExistingVideoChargeRow>(
      `SELECT
         id,
         user_id,
         amount_cents,
         currency,
         surface,
         billing_product_key,
         COALESCE((metadata->>'creator_applied_cents')::integer, 0) AS creator_applied_cents,
         metadata->>'creator_engine' AS creator_engine,
         metadata->>'creator_resolution' AS creator_resolution
       FROM app_receipts
       WHERE job_id = $1
         AND type = 'charge'
       ORDER BY created_at DESC
       LIMIT 1`,
      [params.jobId]
    );

    const existingCharge = existingCharges[0] ?? null;
    if (existingCharge) {
      if (existingCharge.user_id !== params.userId) {
        throw new VideoInitialJobError('This job id is already in use.', {
          status: 409,
          body: { ok: false, error: 'JOB_ID_CONFLICT', message: 'This job id is already in use.' },
          metricKind: 'rejected',
          metricCode: 'JOB_ID_CONFLICT',
        });
      }

      const existingCurrency = (existingCharge.currency ?? DISPLAY_CURRENCY).toUpperCase();
      if (
        existingCharge.amount_cents !== params.pendingReceipt?.amountCents ||
        existingCurrency !== DISPLAY_CURRENCY ||
        (existingCharge.surface ?? null) !== 'video' ||
        (existingCharge.billing_product_key ?? null) !== null ||
        (params.creatorCreditsOnly === true && existingCharge.creator_applied_cents !== existingCharge.amount_cents) ||
        (existingCharge.creator_applied_cents > 0 && (!eligible || existingCharge.creator_engine !== creatorEngine
          || existingCharge.creator_resolution !== params.videoOutputResolution))
      ) {
        throw new VideoInitialJobError('This job id conflicts with an existing charge.', {
          status: 409,
          body: { ok: false, error: 'JOB_CHARGE_CONFLICT', message: 'This job id conflicts with an existing charge.' },
          metricKind: 'rejected',
          metricCode: 'JOB_CHARGE_CONFLICT',
        });
      }
      walletChargeReserved = true;
    } else if (params.walletReservation === 'already_reserved') {
      throw new VideoInitialJobError('The reserved wallet charge is missing.', {
        status: 409,
        body: {
          ok: false,
          error: 'JOB_CHARGE_CONFLICT',
          message: 'The reserved wallet charge is missing.',
        },
        metricKind: 'rejected',
        metricCode: 'JOB_CHARGE_CONFLICT',
      });
    } else {
      if (!params.pendingReceipt) {
        throw new VideoInitialJobError('Missing pending receipt for wallet payment.', {
          status: 500,
          body: { ok: false, error: 'Failed to persist job record' },
          metricKind: 'failed',
          metricCode: 'JOB_PERSIST_FAILED',
          metricMeta: { stage: 'persist_provisional' },
        });
      }

      await validateInitialVideoTariffRevision(executor, params);
      const reserveResult = await reserveWalletChargeInExecutor(
        executor,
        {
          userId: params.userId,
          amountCents: params.pendingReceipt.amountCents,
          currency: params.pendingReceipt.currency,
          description: params.pendingReceipt.description,
          jobId: params.jobId,
          surface: 'video',
          videoEngineId: creatorEngine,
          videoOutputResolution: params.videoOutputResolution,
          creatorCreditsOnly: params.creatorCreditsOnly,
          billingProductKey: null,
          pricingSnapshotJson: params.jobInsert.pricingSnapshotJson,
          auditPricingSnapshot: params.pendingReceipt.auditPricingSnapshot,
          applicationFeeCents: params.pendingReceipt.applicationFeeCents,
          vendorAccountId: params.pendingReceipt.vendorAccountId,
          stripePaymentIntentId: null,
          stripeChargeId: null,
        },
        { preferredCurrency: params.preferredCurrency }
      );

      if (!reserveResult.ok) {
        if (reserveResult.errorCode === 'currency_mismatch') {
          const lockedCurrency = (reserveResult.preferredCurrency ?? params.resolvedCurrencyLower).toUpperCase();
          throw new VideoInitialJobError(`Wallet currency locked to ${lockedCurrency}. Contact support to request a change.`, {
            status: 409,
            body: { ok: false, error: `Wallet currency locked to ${lockedCurrency}. Contact support to request a change.` },
            metricKind: 'rejected',
            metricCode: 'WALLET_CURRENCY_MISMATCH',
            metricMeta: { lockedCurrency },
          });
        }

        throw new VideoInitialJobError('Insufficient wallet balance for this run.', {
          status: 402,
          body: {
            ok: false,
            error: 'INSUFFICIENT_WALLET_FUNDS',
            requiredCents: Math.max(0, params.pendingReceipt.amountCents - reserveResult.balanceCents),
            balanceCents: reserveResult.balanceCents,
          },
          metricKind: 'rejected',
          metricCode: 'INSUFFICIENT_WALLET_FUNDS',
          metricMeta: { balanceCents: reserveResult.balanceCents },
        });
      }

      walletChargeReserved = true;
    }
  }

  if (params.paymentMode === 'direct') {
    try {
      await validateCapturedDirectJobQuote(executor, { userId: params.userId, jobId: params.jobId, engineId: params.jobInsert.engineId,
        amountCents: params.jobInsert.finalPriceCents, receipt: params.pendingReceipt });
    } catch (error) {
      if (!(error instanceof DirectPaymentQuoteError)) throw error;
      throw new VideoInitialJobError(error.code === 'JOB_ALREADY_REFUNDED' ? 'This request was already refunded.' : error.message,
        { status: error.status, body: { ok: false, error: error.code }, metricKind: 'rejected', metricCode: error.code });
    }
  } else if (includedTrialFunding || params.paymentMode !== 'wallet') await validateInitialVideoTariffRevision(executor, params);
  await insertProvisionalVideoJob(executor, params.jobInsert);

  if (includedTrialFunding) {
    return { kind: 'created', funding: includedTrialFunding };
  }

  return {
    kind: 'created',
    walletChargeReserved,
  };
}

export async function createAtomicInitialVideoJob(params: CreateVideoInitialJobParams): Promise<VideoInitialJobResult> {
  try {
    return await runInitialJobTransaction((executor) => createInitialVideoJobInExecutor(executor, params));
  } catch (error) {
    if (error instanceof VideoInitialJobError) {
      throw error;
    }

    throw new VideoInitialJobError('Failed to persist job record.', {
      status: 500,
      body: { ok: false, error: 'Failed to persist job record' },
      metricKind: 'failed',
      metricCode: 'JOB_PERSIST_FAILED',
      metricMeta: { stage: 'persist_provisional' },
    });
  }
}
