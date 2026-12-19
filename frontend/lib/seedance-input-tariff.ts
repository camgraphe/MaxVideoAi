import { isSeedance25Or26EngineId, isSeedance26EngineId } from '@/lib/seedance-model-variants';
/** Normal generation only; Draft/final keep their independent tariffs. */
export function seedanceInputTariffMaximum(modelId: string): number | null {
  return isSeedance25Or26EngineId(modelId) ? 30
    : ['seedance-2-0', 'seedance-2-0-mini', 'seedance-2-0-fast'].includes(modelId) ? 15 : null;
}

export function supportsSeedanceInputTariff(modelId: string, mode: string, billingInputType?: string): boolean {
  return seedanceInputTariffMaximum(modelId) !== null && ['ref2v', 'v2v', 'extend'].includes(mode)
    && billingInputType === 'video_input';
}

/** Domain for a source-priced class. Edit additionally validates its single 4–30s clip. */
export function seedanceInputTariffMinimum(modelId: string): number {
  return isSeedance26EngineId(modelId) ? 2 : Number.MIN_VALUE;
}

export function validateSeedanceInputTariffDuration(modelId: string, seconds: number): number {
  const maximum = seedanceInputTariffMaximum(modelId);
  if (maximum === null || !Number.isFinite(seconds) || seconds < seedanceInputTariffMinimum(modelId) || seconds > maximum) {
    if (isSeedance26EngineId(modelId)) throw new Error('Verified Seedance 2.6 video inputs require 2 to 30 seconds.');
    throw new Error(`Verified input-video duration must be positive and at most ${maximum ?? 0} seconds.`);
  }
  return maximum;
}
