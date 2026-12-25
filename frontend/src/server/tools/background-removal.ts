import { matchesAcceptedToolQuote } from '@/lib/toolbox/quote';
import { requireRemovalQuote, videoRemovalQuoteKey } from './background-removal-quote';
import { ValidationError } from '@fal-ai/client';
import { getBackgroundRemovalToolEngine } from '@/config/tools-background-removal-engines';
import { completeBackgroundRemoval } from './background-removal-complete';
import { getFalClient } from '@/lib/fal-client';
import { receiptsPriceOnlyEnabled } from '@/lib/env';
import { buildBackgroundRemovalProviderInput } from '@/lib/tools-background-removal';
import { prepareBackgroundRemoval } from './background-removal-prepare';
import type { BackgroundRemovalToolRequest, BackgroundRemovalToolResponse } from '@/types/tools-background-removal';
import { BackgroundRemovalToolError } from './background-removal-errors';
export { BackgroundRemovalToolError } from './background-removal-errors';
import {
  BACKGROUND_REMOVAL_TOOL_EVENT_NAME,
  buildBackgroundRemovalPromptSummary,
  buildBackgroundRemovalSettingsSnapshot,
  extractBackgroundRemovalActualCostUsd,
  extractBackgroundRemovalOutput,
  parseBackgroundRemovalRequestId,
} from './background-removal-request-utils';
import { resolveBackgroundRemovalPricingContext } from './background-removal-pricing-context';
import {
  reserveRemoval,
  insertBackgroundRemovalToolEvent,
  recordBackgroundRemovalRefundReceipt,
} from './background-removal-job-persistence';
import {
  buildBackgroundRemovalOutputRetentionMetadata,
  persistBackgroundRemovalOutput,
} from './background-removal-output-persistence';

type RunBackgroundRemovalToolInput = BackgroundRemovalToolRequest & {
  userId: string;
};

function usdToCredits(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.max(1, Math.round(value * 100));
}

function assertAbsoluteVideoUrl(videoUrl: string): void {
  try {
    const parsed = new URL(videoUrl);
    if (parsed.protocol !== 'https:') throw new Error('unsupported protocol');
  } catch {
    throw new BackgroundRemovalToolError('Add a valid HTTPS video URL before removing a background.', {
      status: 422,
      code: 'invalid_video_url',
    });
  }
}

export async function runBackgroundRemovalToolBase(
  input: RunBackgroundRemovalToolInput
): Promise<BackgroundRemovalToolResponse> {
  assertAbsoluteVideoUrl(input.videoUrl);

  const engine = getBackgroundRemovalToolEngine(input.engineId);
  const engineId = 'bria-video-background-removal-v3' as const;
  const prepared = await prepareBackgroundRemoval(input, input.userId, 'submit');
  const { backgroundColor, outputCodec, videoMetadata } = prepared;
  const preserveAudio = prepared.preserveAudio && prepared.sourceHasAudio !== false;
  const billingProductKey = engine.billingProductKey;
  const priceOnlyReceipts = receiptsPriceOnlyEnabled();
  const { pricing, pricingEstimate } = await resolveBackgroundRemovalPricingContext({
    billingProductKey,
    engine,
    outputCodec,
    videoMetadata,
  });
  if (!matchesAcceptedToolQuote(input.acceptedQuote, pricing)) throw new BackgroundRemovalToolError('The price changed. Review the current quote before running.', { status: 409, code: 'quote_changed' });
  const quoteId = requireRemovalQuote(input.acceptedQuote, videoRemovalQuoteKey(input.userId, input.videoUrl, prepared), pricing);
  const jobId = `tool_background_removal_${quoteId}`;
  const chargedUsd = Number((pricing.totalCents / 100).toFixed(4));
  const chargedCredits = usdToCredits(chargedUsd) ?? 1;
  const settingsSnapshot = buildBackgroundRemovalSettingsSnapshot({
    engine,
    videoUrl: input.videoUrl,
    backgroundColor,
    outputCodec,
    preserveAudio,
    billingProductKey,
    sourceJobId: input.sourceJobId,
    sourceAssetId: input.sourceAssetId,
    metadata: videoMetadata,
  });
  const promptSummary = buildBackgroundRemovalPromptSummary({
    backgroundColor,
    outputCodec,
    preserveAudio,
  });
  const pendingReceipt = await reserveRemoval({
    userId: input.userId, jobId, billingProductKey, pricing, priceOnly: priceOnlyReceipts,
    engineId, engineLabel: engine.label, durationSec: videoMetadata.durationSec,
    description: 'Video background removal', promptSummary, settings: settingsSnapshot,
  });

  const providerInput = buildBackgroundRemovalProviderInput({
    videoUrl: prepared.downloadUrl,
    backgroundColor,
    outputCodec,
    preserveAudio,
  });
  let providerJobId: string | null = null;
  let lastQueueUpdate: unknown = null;
  const startedAt = Date.now();

  try {
    const result = await getFalClient().subscribe(engine.falModelId, {
      input: providerInput,
      mode: 'polling',
      onEnqueue(requestId) {
        providerJobId = providerJobId ?? requestId;
      },
      onQueueUpdate(update) {
        if (update?.request_id) providerJobId = providerJobId ?? update.request_id;
        lastQueueUpdate = update;
      },
    });

    const output = extractBackgroundRemovalOutput(result.data);
    if (!output) {
      throw new BackgroundRemovalToolError('Bria did not return a background-removed video.', {
        status: 502,
        code: 'missing_output',
      });
    }

    const latencyMs = Date.now() - startedAt;
    const requestId = providerJobId ?? parseBackgroundRemovalRequestId(result.data) ?? result.requestId ?? null;
    const providerCostUsd =
      extractBackgroundRemovalActualCostUsd(result.data) ?? extractBackgroundRemovalActualCostUsd(lastQueueUpdate);
    const persistedOutput = await persistBackgroundRemovalOutput({
      output,
      userId: input.userId,
      jobId,
      providerJobId: requestId,
      engineId,
      engineLabel: engine.label,
      outputCodec,
      durationSec: prepared.sourceDuration,
      transparent: backgroundColor === 'Transparent',
      preserveAudio,
    });
    const outputRetention = buildBackgroundRemovalOutputRetentionMetadata(outputCodec);
    const saved = await completeBackgroundRemoval({
      userId: input.userId, jobId, providerJobId: requestId, output: persistedOutput, providerCostUsd,
      metadata: { outputCodec, ...outputRetention },
    });

    await insertBackgroundRemovalToolEvent({
      jobId,
      engineId,
      providerJobId: requestId,
      payload: {
        event: BACKGROUND_REMOVAL_TOOL_EVENT_NAME,
        userId: input.userId,
        status: 'success',
        engine: {
          id: engine.id,
          label: engine.label,
          model: engine.falModelId,
        },
        request: {
          backgroundColor,
          outputCodec,
          preserveAudio,
          sourceJobId: input.sourceJobId ?? null,
          sourceAssetId: input.sourceAssetId ?? null,
        },
        latencyMs,
        pricing: {
          estimatedCostUsd: chargedUsd,
          actualCostUsd: chargedUsd,
          providerCostUsd,
          currency: pricing.currency,
          estimatedCredits: chargedCredits,
          actualCredits: chargedCredits,
          totalCents: pricing.totalCents,
          billingProductKey,
          estimate: pricingEstimate,
        },
      },
    });

    return {
      ok: true,
      jobId,
      engineId,
      engineLabel: engine.label,
      requestId,
      providerJobId: requestId,
      latencyMs,
      pricing: {
        estimatedCostUsd: chargedUsd,
        actualCostUsd: chargedUsd,
        currency: pricing.currency,
        estimatedCredits: chargedCredits,
        actualCredits: chargedCredits,
        totalCents: pricing.totalCents,
        billingProductKey,
        estimate: pricingEstimate,
      },
      output: { ...persistedOutput, ...saved },
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    // Provider errors can echo the private, short-lived URL used to read the source.
    let message = 'Video background removal could not be completed.';
    let status = 502;
    let code = 'provider_error';

    if (error instanceof BackgroundRemovalToolError) {
      message = error.message;
      status = error.status;
      code = error.code;
    } else if (error instanceof ValidationError) {
      message = 'Check your video and export settings, then try again.';
      status = 422;
      code = 'validation_error';
    }

    await recordBackgroundRemovalRefundReceipt(
      pendingReceipt,
      `Refund ${engine.label} background removal run`,
      priceOnlyReceipts,
      { providerJobId, message: 'Video background removal failed.' }
    );

    await insertBackgroundRemovalToolEvent({
      jobId,
      engineId,
      providerJobId,
      payload: {
        event: BACKGROUND_REMOVAL_TOOL_EVENT_NAME,
        userId: input.userId,
        status: 'error',
        engine: {
          id: engine.id,
          label: engine.label,
          model: engine.falModelId,
        },
        request: {
          backgroundColor,
          outputCodec,
          preserveAudio,
        },
        latencyMs,
        pricing: {
          estimatedCostUsd: chargedUsd,
          actualCostUsd: null,
          currency: pricing.currency,
          estimatedCredits: chargedCredits,
          actualCredits: null,
          totalCents: pricing.totalCents,
          billingProductKey,
          estimate: pricingEstimate,
        },
        error: {
          code,
          message,
        },
      },
    });

    throw new BackgroundRemovalToolError(message, {
      status,
      code,
    });
  }
}
