/** First-party Audio clients must refresh after the commercial policy change. */
export const AUDIO_PRICING_POLICY_HEADER = 'x-maxvideoai-audio-pricing';
export const AUDIO_PRICING_POLICY_REVISION = 'tripled-rounded-sfx-2026-12-14';
export function isCurrentAudioPricingPolicy(headers: { get(name: string): string | null }) {
  return headers.get(AUDIO_PRICING_POLICY_HEADER) === AUDIO_PRICING_POLICY_REVISION;
}
