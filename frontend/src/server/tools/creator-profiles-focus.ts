import { AgentApiError } from '@/server/agent-api/errors';
import { CREATOR_PHOTO_FOCUS_PROFILE } from '@/lib/toolbox/creator-tools';
import { quoteCreatorProviderBillingSnapshot } from '@/server/pricing/quote-creator';
import { CREATOR_FOCUS_ENGINE, CREATOR_FOCUS_FIX_ID, estimateTopazFocusCredits, topazFocusCreditCostCents } from './creator-focus-topaz';
import type { PreparedCreatorProfile } from './creator-profiles';

export const CREATOR_PHOTO_FOCUS_ENGINE = 'toolbox-photo-focus-fix';
export const CREATOR_PHOTO_FOCUS_ENDPOINT = 'topaz/sharpen/image';
export const CREATOR_PHOTO_FOCUS_MAX_BYTES = 20 * 1024 * 1024;
export const isCreatorPhotoFocusEnabled = () => process.env.CREATOR_PHOTO_FOCUS_FIX_ENABLED === '1'
  && Boolean(process.env.FAL_API_KEY?.trim() || process.env.FAL_DIRECT_KEY?.trim() || process.env.FAL_KEY?.trim());

function creatorPhotoFocusSource(prepared: PreparedCreatorProfile) {
  const source = prepared.sources.find(entry => entry.input.role === 'source');
  if (prepared.profile.id !== CREATOR_PHOTO_FOCUS_PROFILE || prepared.input.toolId !== 'video-focus-fix' || source?.facts.kind !== 'image') {
    throw new AgentApiError('PARAMETER_INVALID', 'Choose an owned source photo for focus correction.');
  }
  return source;
}

export function prepareCreatorPhotoFocusProvider(prepared: PreparedCreatorProfile) {
  return { endpoint: CREATOR_PHOTO_FOCUS_ENDPOINT, input: { source: creatorPhotoFocusSource(prepared) } } as const;
}

export function buildPhotoFocusProviderInput(imageUrl: string) {
  return { image_url: imageUrl, model: 'Lens Blur V2', output_format: 'png' };
}

export function quoteCreatorPhotoFocus(prepared: PreparedCreatorProfile) {
  const { facts: { width, height } } = creatorPhotoFocusSource(prepared);
  if (!width || !height) throw new AgentApiError('PARAMETER_INVALID', 'Source dimensions are unavailable.');
  const unitCents = 8, megapixels = width * height / 1_000_000;
  const quantity = Math.ceil(megapixels / 24);
  const vendorSubtotalExactCents = quantity * unitCents;
  return quoteCreatorProviderBillingSnapshot({
    toolId: 'video-focus-fix',
    facts: { engineId: CREATOR_PHOTO_FOCUS_ENGINE, currency: 'USD', vendorSubtotalExactCents, unit: 'image', quantity },
    base: { seconds: 0, rate: unitCents / 100, unit: 'image', amountCents: vendorSubtotalExactCents },
    meta: { profileId: CREATOR_PHOTO_FOCUS_PROFILE, provider: 'fal', providerCostKind: 'list-reference', providerCostSource: 'https://fal.ai/models/topaz/sharpen/image', megapixels },
  });
}

export function creatorFocusSource(prepared: PreparedCreatorProfile) {
  const source = prepared.sources.find(entry => entry.input.role === 'source');
  if (prepared.profile.id !== CREATOR_FOCUS_FIX_ID || prepared.input.toolId !== 'video-focus-fix' || source?.facts.kind !== 'video') {
    throw new AgentApiError('PARAMETER_INVALID', 'Choose an owned source video for focus correction.');
  }
  return { source, strength: prepared.input.settings.strength };
}

/** Account-specific supplier cost basis established by the Topaz release canary. */
export async function quoteCreatorFocusFix(prepared: PreparedCreatorProfile) {
  const { source } = creatorFocusSource(prepared);
  const durationSec = prepared.expectedDurationSec;
  const creditCostCents = topazFocusCreditCostCents();
  if (durationSec == null || creditCostCents == null) throw new AgentApiError('ENGINE_UNAVAILABLE', 'Focus correction pricing is unavailable.');
  const estimate = estimateTopazFocusCredits(source.facts);
  const vendorSubtotalExactCents = Number((estimate.credits * creditCostCents).toFixed(8));
  return quoteCreatorProviderBillingSnapshot({
    toolId: 'video-focus-fix', providerCostBasis: 'estimate',
    facts: { engineId: CREATOR_FOCUS_ENGINE, currency: 'USD', vendorSubtotalExactCents, unit: 'video', quantity: 1 },
    base: { seconds: durationSec, rate: vendorSubtotalExactCents / 100, unit: 'video', amountCents: Math.round(vendorSubtotalExactCents) },
    meta: { profileId: CREATOR_FOCUS_FIX_ID, providerCostKind: 'documented-estimate', provider: 'topaz', estimatedCredits: estimate.credits, frameCount: estimate.frameCount, bitrateKbps: estimate.bitrateKbps, sourceWidth: source.facts.width, sourceHeight: source.facts.height },
  });
}
