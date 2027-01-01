import { getFalEngineById } from '@/config/falEngines';
import {
  buildManualTariffCoverageScenario,
  type ManualTariffCoverageScenario,
} from '@/lib/pricing-audit/manual-tariff-coverage';
import type { PublicModelQuoteInput } from '@/lib/pricing-public-model-contract';

/** LTX 2.3's tariff keys are billing brackets. Keep the actual input in the pricing context. */
export function ltx23SourceScenario(
  input: PublicModelQuoteInput,
  reviewed: readonly ManualTariffCoverageScenario[],
): ManualTariffCoverageScenario | null {
  const { mode, durationSec, inputAudioDurationSec, hasVideoInput } = input;
  const engine = getFalEngineById(input.modelId)?.engine;
  if (!engine || engine.id !== 'ltx-2-3' || (mode !== 'a2v' && mode !== 'extend')) return null;
  const resolution = engine.resolutions.find(
    (value) => value.toLowerCase() === input.resolution.toLowerCase(),
  );
  if (
    !resolution ||
    !Number.isInteger(durationSec) ||
    input.durationOption !== undefined ||
    input.voiceControl ||
    input.hdr ||
    input.exrExport ||
    input.quality !== undefined ||
    input.inputVideoDurationSec !== undefined ||
    input.inheritedDurationSec !== undefined ||
    input.referenceTokenBudget !== undefined ||
    (hasVideoInput !== undefined && hasVideoInput !== (mode === 'extend')) ||
    (input.audio !== undefined && typeof input.audio !== 'boolean') ||
    (input.aspectRatio !== undefined && !engine.aspectRatios.some((ratio) => ratio === input.aspectRatio)) ||
    (input.referenceImageCount ?? 0) > 1
  )
    return null;
  if (mode === 'a2v') {
    // The generation reader verifies the clip, then passes ceil(measured seconds) to billing.
    const source = engine.inputSchema?.required?.find((field) => field.id === 'audio_url');
    const seconds = inputAudioDurationSec ?? durationSec;
    if (
      !source ||
      source.minDurationSec == null ||
      source.maxDurationSec == null ||
      !Number.isFinite(seconds) ||
      seconds < source.minDurationSec ||
      seconds > source.maxDurationSec ||
      Math.ceil(seconds) !== durationSec
    )
      return null;
  } else {
    const field = engine.inputSchema?.optional?.find(
      (item) => item.id === 'duration' && item.modes?.includes('extend'),
    );
    if (
      !field ||
      field.min == null ||
      field.max == null ||
      durationSec < field.min ||
      durationSec > field.max ||
      inputAudioDurationSec !== undefined
    )
      return null;
  }
  try {
    const scenario = buildManualTariffCoverageScenario(
      {
        engine,
        mode,
        durationSec,
        resolution,
        ...(inputAudioDurationSec !== undefined ? { inputAudioDurationSec } : {}),
        ...(input.audio !== undefined ? { addons: { audio: input.audio } } : {}),
        ...(input.aspectRatio !== undefined ? { aspectRatio: input.aspectRatio } : {}),
        ...(input.referenceImageCount !== undefined
          ? { referenceImageCount: input.referenceImageCount }
          : {}),
      },
      [engine.id, mode, resolution].join(':'),
    );
    return reviewed.some((item) => item.id === scenario.id) ? scenario : null;
  } catch {
    return null;
  }
}

export function ltx23SourceLabel(input: PublicModelQuoteInput, seconds: number): string | undefined {
  if (input.modelId !== 'ltx-2-3' || !['a2v', 'extend'].includes(input.mode)) return;
  const source = input.inputAudioDurationSec ?? input.durationSec;
  return (
    String(source) +
    (input.mode === 'a2v' ? 's source audio' : 's extension') +
    (seconds === source ? '' : ' · ' + seconds + 's price bracket')
  );
}
