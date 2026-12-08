export const HAPPYWAN_ENGINE_IDS = ['happywan', 'happywan-prime'] as const;
export type HappyWanEngineId = (typeof HAPPYWAN_ENGINE_IDS)[number];

export const HAPPYWAN_MODES = ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'] as const;
export type HappyWanMode = (typeof HAPPYWAN_MODES)[number];

export const HAPPYWAN_MIN_DURATION_SEC = 2;
export const HAPPYWAN_MAX_DURATION_SEC = 45;
export const HAPPYWAN_DEFAULT_DURATION_SEC = 5;
export const HAPPYWAN_DURATION_OPTIONS = Array.from(
  { length: HAPPYWAN_MAX_DURATION_SEC - HAPPYWAN_MIN_DURATION_SEC + 1 },
  (_, index) => index + HAPPYWAN_MIN_DURATION_SEC,
);
export const HAPPYWAN_RESOLUTIONS = ['480p', '720p', '1080p'] as const;
const fixedAspectRatios = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const;
export const HAPPYWAN_ASPECT_RATIOS = ['auto', ...fixedAspectRatios] as const;
export const HAPPYWAN_PROVIDER_ASPECT_RATIOS = ['adaptive', ...fixedAspectRatios] as const;
export const HAPPYWAN_PROMPT_MAX_CHARS = 20_000;
export const HAPPYWAN_VIDEO_FPS = { min: 24, max: 60 } as const;
export const HAPPYWAN_REFERENCE_LIMITS = { image: 50, video: 10, audio: 10 } as const;
export const HAPPYWAN_MAX_REFERENCES = HAPPYWAN_REFERENCE_LIMITS.image + HAPPYWAN_REFERENCE_LIMITS.video + HAPPYWAN_REFERENCE_LIMITS.audio;

const endpointSuffix = {
  t2v: 'text-to-video', i2v: 'image-to-video', ref2v: 'reference-to-video', v2v: 'edit-video', extend: 'extend-video',
} as const;

export function isHappyWanEngineId(engineId: unknown): engineId is HappyWanEngineId {
  return engineId === 'happywan' || engineId === 'happywan-prime';
}

export function isHappyWanMode(mode: string): mode is HappyWanMode {
  return HAPPYWAN_MODES.some((candidate) => candidate === mode);
}

export function happyWanFalEndpoint(engineId: HappyWanEngineId, mode: HappyWanMode): string {
  const namespace = engineId === 'happywan-prime' ? 'alibaba/happy-wan/prime' : 'alibaba/happy-wan';
  return `${namespace}/${endpointSuffix[mode]}`;
}

export function isHappyWanSourceDuration(seconds: unknown): seconds is number {
  return typeof seconds === 'number' && Number.isFinite(seconds)
    && seconds >= HAPPYWAN_MIN_DURATION_SEC && seconds <= HAPPYWAN_MAX_DURATION_SEC;
}

export function parseHappyWanOutputDuration(seconds: unknown): number | undefined {
  const duration = typeof seconds === 'string' && /^\d+s?$/u.test(seconds.trim())
    ? Number(seconds.trim().replace(/s$/u, '')) : seconds;
  return isHappyWanSourceDuration(duration) && Number.isInteger(duration) ? duration : undefined;
}

/** Count every reference position, including the primary source and repeated clips. */
export function getHappyWanInputVideoDurationSec(references: readonly { kind?: string; durationSec?: number | null }[]): number {
  const total = references.reduce((sum, reference) => {
    if (reference.kind !== 'video') return sum;
    if (!isHappyWanSourceDuration(reference.durationSec)) throw new Error('Verified HappyWan video duration is required.');
    return sum + reference.durationSec;
  }, 0);
  if (total > HAPPYWAN_MAX_DURATION_SEC + 1e-8) throw new Error('HappyWan input videos must total at most 45 seconds.');
  return Math.min(total, HAPPYWAN_MAX_DURATION_SEC);
}

const frames = { start_image_url: { kind: 'image', maxCount: 1 }, end_image_url: { kind: 'image', maxCount: 1 } } as const;
const source = { kind: 'video', maxCount: 1 } as const;
const referenceSlots = (maxVideos: number) => ({
  reference_image_urls: { kind: 'image', maxCount: HAPPYWAN_REFERENCE_LIMITS.image },
  reference_video_urls: { kind: 'video', maxCount: maxVideos },
  reference_audio_urls: { kind: 'audio', maxCount: HAPPYWAN_REFERENCE_LIMITS.audio },
} as const);
const sourceSlots = { video_url: source, ...referenceSlots(HAPPYWAN_REFERENCE_LIMITS.video - 1) };

type HappyWanMediaField = Readonly<{
  kind: 'image' | 'video' | 'audio'; maxCount: number;
}>;
const mediaFields: Record<HappyWanMode, Readonly<Partial<Record<string, HappyWanMediaField>>>> = {
  t2v: {}, i2v: frames, ref2v: referenceSlots(HAPPYWAN_REFERENCE_LIMITS.video), v2v: sourceSlots, extend: sourceSlots,
};

type HappyWanMediaInput = { slotId?: string; kind?: string; url?: string };

export function getHappyWanMediaSlots(mode: HappyWanMode, inputs: readonly HappyWanMediaInput[]):
  | { slots: Map<string, string[]> }
  | { field: string; message: string } {
  const slots = new Map<string, string[]>();
  for (const input of inputs) {
    const url = input.url?.trim();
    if (!url) continue;
    const slot = input.slotId?.trim() ?? '';
    const field = Object.hasOwn(mediaFields[mode], slot) ? mediaFields[mode][slot] : undefined;
    if (!field || field.kind !== input.kind) return { field: slot || 'inputs', message: 'This media field or kind is unavailable in the selected HappyWan mode.' };
    const urls = slots.get(slot) ?? [];
    if (urls.length >= field.maxCount) return { field: slot, message: `Use at most ${field.maxCount} inputs in this field.` };
    urls.push(url);
    slots.set(slot, urls);
  }
  if (mode === 'i2v' && !slots.size) return { field: 'start_image_url', message: 'Add a first or last image frame.' };
  if (mode === 'ref2v' && !slots.size) return { field: 'references', message: 'Add an image, video or audio reference.' };
  if ((mode === 'v2v' || mode === 'extend') && !slots.has('video_url')) return { field: 'video_url', message: 'Select a source video.' };
  return { slots };
}
