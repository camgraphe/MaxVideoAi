import { HAPPYWAN_DEFAULT_DURATION_SEC, isHappyWanMode, parseHappyWanOutputDuration, type HappyWanEngineId } from '@/lib/happywan';
import type { Mode } from '@/types/engines';
import { normalizeGeneratedAudioFlag, normalizeGenerationControls } from './request-option-normalizers';

function invalidOption(field: string, message: string) {
  return { ok: false as const, status: 400, body: { ok: false, error: 'ENGINE_CONSTRAINT', field, message } };
}

export function normalizeHappyWanRequestOptions(params: {
  body: Record<string, unknown>;
  engineId: HappyWanEngineId;
  mode: Mode;
  rawDurationOption: number | string | null;
}) {
  const { body, engineId, mode, rawDurationOption } = params;
  if (!isHappyWanMode(mode)) return invalidOption('mode', 'Choose a supported HappyWan generation mode.');

  const controls = normalizeGenerationControls(body, engineId);
  if (!controls.ok) return { ok: false as const, status: 400, body: { ok: false, error: controls.error } };
  if (controls.multiPrompt) return invalidOption('multiPrompt', 'Use a single prompt for HappyWan.');
  if ([body.audio, body.generate_audio].some(value => value != null && typeof value !== 'boolean')) {
    return invalidOption('audio', 'Choose whether to generate audio.');
  }
  const audioEnabled = normalizeGeneratedAudioFlag(body) ?? true;

  if (mode === 'v2v') {
    if (rawDurationOption !== null) return invalidOption('durationOption', 'HappyWan editing uses the duration of the selected source video.');
    return { ok: true as const, controls, audioEnabled, durationSec: undefined };
  }

  const rawDuration = body.durationSec ?? body.duration;
  const durationSec = parseHappyWanOutputDuration(rawDurationOption ?? rawDuration ?? HAPPYWAN_DEFAULT_DURATION_SEC);
  if (durationSec === undefined || (rawDuration !== undefined && parseHappyWanOutputDuration(rawDuration) !== durationSec)) {
    return invalidOption('durationSec', 'Choose a whole number between 2 and 45 seconds.');
  }
  return { ok: true as const, controls, audioEnabled, durationSec };
}
