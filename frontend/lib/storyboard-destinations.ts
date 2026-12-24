export const STORYBOARD_VIDEO_RESOLUTIONS = ['480p', '720p', '1080p', '4k'] as const;
export type StoryboardVideoResolution = typeof STORYBOARD_VIDEO_RESOLUTIONS[number];

// A small projection for the editor. The contract test compares every option
// with Create for this target and mode, including each supported duration.
const cinema = ['720p', '1080p', '4k'] as const;
const preview = ['480p', '720p'] as const;
const video = ['480p', '720p', '1080p'] as const;
// A board is portable. These are video import presets, independent of the image
// quote. The two v1 session keys still open the engines they originally named.
const seedance = { resolutions: STORYBOARD_VIDEO_RESOLUTIONS, mode: 'ref2v', family: 'Seedance', field: 'image_urls', cue: '@Image1', opening: false } as const;
const kling = { resolutions: ['1080p'], mode: 'ref2v', family: 'Kling', field: 'image_urls', cue: '@Image1', opening: true } as const;
const happyWan = { resolutions: video, mode: 'ref2v', family: 'HappyWan', field: 'reference_image_urls', cue: 'Image 1', opening: false } as const;
const wan = { ...happyWan, family: 'Wan' } as const;

export const STORYBOARD_DESTINATIONS = [
  { ...seedance, resolutions: cinema, id: 'seedance-2-6', label: 'Seedance 2.6' },
  { ...seedance, id: 'seedance-2-5', label: 'Seedance 2.5' },
  { ...seedance, resolutions: preview, id: 'seedance-2-5-flash', label: 'Seedance 2.5 Flash' },
  { ...seedance, id: 'seedance-2-0', label: 'Seedance 2.0' },
  { ...seedance, resolutions: preview, id: 'seedance-2-0-fast', label: 'Seedance 2.0 Fast' },
  { ...seedance, resolutions: preview, id: 'seedance-2-0-mini', label: 'Dreamina Seedance 2.0 Mini' },
  { ...happyWan, id: 'happywan', label: 'HappyWan' },
  { ...happyWan, id: 'happywan-prime', label: 'HappyWan Prime' },
  { ...wan, id: 'wan-3', label: 'Wan 3' },
  { ...wan, id: 'wan-3-prime', label: 'Wan 3 Prime' },
  { ...kling, nativeSound: true, resolutions: cinema, id: 'kling-v4', label: 'Kling 4.0' },
  { ...kling, nativeSound: true, resolutions: ['720p'], id: 'kling-v4-flash', label: 'Kling 4.0 Flash' },
  { ...kling, id: 'kling-o3-pro', label: 'Kling 3.0 Omni Pro' },
  { ...kling, id: 'kling-o3-standard', label: 'Kling 3.0 Omni Standard' },
  { ...kling, resolutions: ['4k'], id: 'kling-o3-4k', label: 'Kling 3.0 Omni 4K' },
] as const;

export type StoryboardDestination = (typeof STORYBOARD_DESTINATIONS)[number];
export type StoryboardDestinationId = StoryboardDestination['id'];
// A writing choice, deliberately outside the set of routable engines.
export type StoryboardPreset = StoryboardDestinationId | 'universal';
export type StoryboardPromptTarget = StoryboardVideoTarget['id'] | 'universal';

export function storyboardPreset(value: unknown): StoryboardPreset | undefined {
  return value === 'universal' ? value : getStoryboardDestination(value)?.id;
}
export const DEFAULT_STORYBOARD_DESTINATION = STORYBOARD_DESTINATIONS[0];

export function getStoryboardDestination(key: unknown): StoryboardDestination | undefined {
  const id = key === 'seedance' ? 'seedance-2-0' : key === 'kling' ? 'kling-o3-pro' : key;
  return STORYBOARD_DESTINATIONS.find((destination) => destination.id === id);
}

// This input is one still extracted from a clean sheet or rendered separately. Never send a contact
// sheet as a start image or expose this model in the reference-only list.
export const STORYBOARD_OPENING_DESTINATION = {
  id: 'kling-v4-5-preview', nativeSound: true, family: 'Kling', label: 'Kling 4.5 Preview',
  resolutions: ['480p', '1080p'], mode: 'i2v', field: 'image_url', opening: false,
} as const;

export type StoryboardVideoTarget = StoryboardDestination | typeof STORYBOARD_OPENING_DESTINATION;

export function storyboardHasNativeSound(key: unknown): boolean {
  const target = getStoryboardVideoTarget(key);
  return Boolean(target && 'nativeSound' in target && target.nativeSound);
}

export function getStoryboardVideoTarget(key: unknown): StoryboardVideoTarget | undefined {
  return key === STORYBOARD_OPENING_DESTINATION.id ? STORYBOARD_OPENING_DESTINATION : getStoryboardDestination(key);
}

export function supportsStoryboardResolution(key: unknown, value: unknown): value is StoryboardVideoResolution {
  return getStoryboardVideoTarget(key)?.resolutions.some(option => option === value) === true;
}

export function storyboardVideoResolution(key: StoryboardVideoTarget['id'], preferred?: StoryboardVideoResolution) {
  const values: readonly StoryboardVideoResolution[] = getStoryboardVideoTarget(key)!.resolutions;
  return preferred && values.includes(preferred) ? preferred
    : values.includes('720p') ? '720p' : values.includes('1080p') ? '1080p' : values[0];
}

/** Mirror Create's explicit reference-mode durations, not its automatic mode
 * or durations inherited from source videos. Covered against live engine caps. */
export function storyboardDurationRange(target: StoryboardPromptTarget) {
  switch (target) {
    case 'seedance-2-0':
    case 'seedance-2-0-fast':
    case 'seedance-2-0-mini':
      return { min: 4, max: 15 };
    case 'seedance-2-5':
    case 'seedance-2-5-flash':
    case 'seedance-2-6':
      return { min: 4, max: 30 };
    case 'wan-3':
    case 'wan-3-prime':
      return { min: 2, max: 30 };
    case 'kling-v4-5-preview': return { min: 3, max: 45 };
    case 'kling-v4': return { min: 3, max: 30 };
    case 'kling-v4-flash': return { min: 3, max: 20 };
    case 'kling-o3-pro':
    case 'kling-o3-standard':
    case 'kling-o3-4k':
      return { min: 3, max: 15 };
    case 'happywan':
    case 'happywan-prime':
    case 'universal':
      return { min: 2, max: 45 };
  }
}

export function supportsStoryboardDuration(target: StoryboardPromptTarget, seconds: number) {
  const { min, max } = storyboardDurationRange(target);
  return Number.isInteger(seconds) && seconds >= min && seconds <= max;
}
