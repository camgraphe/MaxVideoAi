import type { PublicModelQuoteInput } from '../../frontend/lib/pricing-public-model-contract';

// Native audio has no switch. The two ten-second 1080p labels share one quote.
export const klingV45PresetInputs: PublicModelQuoteInput[] = [
  { modelId: 'kling-v4-5-preview', mode: 't2v', durationSec: 10, resolution: '480p' },
  { modelId: 'kling-v4-5-preview', mode: 't2v', durationSec: 8, resolution: '1080p' },
  { modelId: 'kling-v4-5-preview', mode: 't2v', durationSec: 10, resolution: '1080p' },
];
