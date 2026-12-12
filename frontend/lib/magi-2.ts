export const MAGI_2_ID = 'magi-2';
export const MAGI_2_MODES = ['t2v', 'i2v', 'fl2v', 'ref2v', 'v2v'] as const;
export type Magi2Mode = (typeof MAGI_2_MODES)[number];

export const MAGI_2_ASPECT_RATIOS = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const;
export const MAGI_2_RESOLUTION = '1080p';
export const MAGI_2_MIN_DURATION = 4;
export const MAGI_2_MAX_DURATION = 30;
export const MAGI_2_DEFAULT_DURATION = 5;
export const MAGI_2_PROMPT_LIMIT = 15_000;
export const MAGI_2_REFERENCE_LIMITS = { image: 10, video: 5, audio: 5 } as const;
export const MAGI_2_SUPPLIER_CENTS_PER_SECOND = 8;

export function isMagi2Mode(mode: string): mode is Magi2Mode {
  return MAGI_2_MODES.some((candidate) => candidate === mode);
}

export function isMagi2Duration(seconds: number): boolean {
  return Number.isInteger(seconds) && seconds >= MAGI_2_MIN_DURATION && seconds <= MAGI_2_MAX_DURATION;
}
