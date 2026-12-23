// A board is portable. These are video import presets, independent of the image
// quote. The two v1 session keys still open the engines they originally named.
const seedance = { mode: 'ref2v', family: 'Seedance', field: 'image_urls', cue: '@Image1', opening: false } as const;
const kling = { mode: 'ref2v', family: 'Kling', field: 'image_urls', cue: '@Image1', opening: true } as const;
const happyWan = { mode: 'ref2v', family: 'HappyWan', field: 'reference_image_urls', cue: 'Image 1', opening: false } as const;
const wan = { ...happyWan, family: 'Wan' } as const;

export const STORYBOARD_DESTINATIONS = [
  { ...seedance, id: 'seedance-2-6', label: 'Seedance 2.6' },
  { ...seedance, id: 'seedance-2-5', label: 'Seedance 2.5' },
  { ...seedance, id: 'seedance-2-5-flash', label: 'Seedance 2.5 Flash' },
  { ...seedance, id: 'seedance-2-0', label: 'Seedance 2.0' },
  { ...seedance, id: 'seedance-2-0-fast', label: 'Seedance 2.0 Fast' },
  { ...seedance, id: 'seedance-2-0-mini', label: 'Dreamina Seedance 2.0 Mini' },
  { ...happyWan, id: 'happywan', label: 'HappyWan' },
  { ...happyWan, id: 'happywan-prime', label: 'HappyWan Prime' },
  { ...wan, id: 'wan-3', label: 'Wan 3' },
  { ...wan, id: 'wan-3-prime', label: 'Wan 3 Prime' },
  { ...kling, nativeSound: true, id: 'kling-v4', label: 'Kling 4.0' },
  { ...kling, nativeSound: true, id: 'kling-v4-flash', label: 'Kling 4.0 Flash' },
  { ...kling, id: 'kling-o3-pro', label: 'Kling 3.0 Omni Pro' },
  { ...kling, id: 'kling-o3-standard', label: 'Kling 3.0 Omni Standard' },
  { ...kling, id: 'kling-o3-4k', label: 'Kling 3.0 Omni 4K' },
] as const;

export type StoryboardDestination = (typeof STORYBOARD_DESTINATIONS)[number];
export type StoryboardDestinationId = StoryboardDestination['id'];
export const DEFAULT_STORYBOARD_DESTINATION = STORYBOARD_DESTINATIONS[0];

export function getStoryboardDestination(key: unknown): StoryboardDestination | undefined {
  const id = key === 'seedance' ? 'seedance-2-0' : key === 'kling' ? 'kling-o3-pro' : key;
  return STORYBOARD_DESTINATIONS.find((destination) => destination.id === id);
}

// This input is a single, separately rendered opening. Never send a contact
// sheet as a start image or expose this model in the reference-only list.
export const STORYBOARD_OPENING_DESTINATION = {
  id: 'kling-v4-5-preview', nativeSound: true, family: 'Kling', label: 'Kling 4.5 Preview',
  mode: 'i2v', field: 'image_url', opening: false,
} as const;

export type StoryboardVideoTarget = StoryboardDestination | typeof STORYBOARD_OPENING_DESTINATION;

export function storyboardHasNativeSound(key: unknown): boolean {
  const target = getStoryboardVideoTarget(key);
  return Boolean(target && 'nativeSound' in target && target.nativeSound);
}

export function getStoryboardVideoTarget(key: unknown): StoryboardVideoTarget | undefined {
  return key === STORYBOARD_OPENING_DESTINATION.id ? STORYBOARD_OPENING_DESTINATION : getStoryboardDestination(key);
}
