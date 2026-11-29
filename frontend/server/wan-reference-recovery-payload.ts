import { createHash } from 'node:crypto';
import { mergeOrderedImageProjections } from '@/lib/ordered-image-projections';
import { buildAlibabaVideoPayload } from '@/server/video-providers/alibaba-model-studio/payload';
import { estimateAlibabaProviderCost } from '@/server/video-providers/alibaba-model-studio/cost';
import type { AlibabaVideoPayload } from '@/server/video-providers/alibaba-model-studio/types';

export function wanReferenceRecoveryHash(payload: AlibabaVideoPayload) {
  // Both inputs come from the same canonical builder before any transport URL is minted.
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function restoreWanReferencePurchase(
  job: { prompt: string | null; settings_snapshot: unknown },
  snapshot: unknown,
) {
  const s = record(snapshot);
  const plan = record(s.purchaseRouting);
  if (
    s.engineId !== 'wan-3-prime' ||
    s.mode !== 'ref2v' ||
    s.ownedReferenceImages !== true ||
    typeof s.wanReferenceRecoveryHash !== 'string' ||
    typeof job.prompt !== 'string' ||
    typeof s.audioEnabled !== 'boolean' ||
    typeof s.promptExpansionEnabled !== 'boolean' ||
    typeof s.resolution !== 'string' ||
    typeof s.durationSec !== 'number' ||
    (s.aspectRatio != null && typeof s.aspectRatio !== 'string') ||
    plan.mode !== 'canary' ||
    !Array.isArray(plan.order) ||
    plan.order[0] !== 'videorouter' ||
    plan.order[1] !== 'alibaba_model_studio' ||
    !Array.isArray(plan.candidates)
  )
    return null;

  const refs = record(record(job.settings_snapshot).refs);
  const flat = Array.isArray(refs.referenceImages)
    ? refs.referenceImages.filter((u): u is string => typeof u === 'string')
    : [];
  const attached = (Array.isArray(refs.inputs) ? refs.inputs : [])
    .map(record)
    .filter((i) => i.kind === 'image' && (i.slotId === 'reference_images' || i.slotId === 'reference_image_urls'))
    .map((i) => i.url)
    .filter((u): u is string => typeof u === 'string');
  const referenceImageUrls = mergeOrderedImageProjections(flat, attached);
  if (!referenceImageUrls.length || referenceImageUrls.length !== s.referenceImageCount) return null;
  const config = process.env.WAN_PRIME_PURCHASE_CEILING_USD?.trim();
  const ceiling = Math.min(
    Number(plan.ceilingMicros),
    config ? Math.floor(Number(config) * 1e6) : Number.MAX_SAFE_INTEGER,
  );
  const candidate = plan.candidates.map(record).find((c) => c.provider === 'alibaba_model_studio');
  if (
    !Number.isSafeInteger(ceiling) ||
    !candidate ||
    candidate.excluded !== null ||
    typeof candidate.costMicros !== 'number' ||
    !Number.isSafeInteger(candidate.costMicros) ||
    candidate.costMicros > ceiling
  )
    return null;

  try {
    const input = { engineId: 'wan-3-prime', mode: 'ref2v', durationSec: s.durationSec, resolution: s.resolution };
    const cost = estimateAlibabaProviderCost(input).providerCostUsd;
    if (cost === null || Math.round(cost * 1e6) > Math.min(ceiling, candidate.costMicros)) return null;
    const payload = buildAlibabaVideoPayload({
      ...input,
      prompt: job.prompt,
      referenceImageUrls,
      aspectRatio: typeof s.aspectRatio === 'string' ? s.aspectRatio : null,
      audioEnabled: s.audioEnabled,
      promptExtend: s.promptExpansionEnabled,
    });
    return wanReferenceRecoveryHash(payload) === s.wanReferenceRecoveryHash ? { payload, cost } : null;
  } catch {
    // Legacy settings and unsupported inputs keep the original terminal settlement.
    return null;
  }
}
