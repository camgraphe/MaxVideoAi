import type { GridCount } from './storyboard-grid';

const DEFAULT_CUTS = {
  4: [0, 1.5, 3, 4.5, 6],
  6: [0, 2, 3.5, 5, 6.5, 8, 10],
  8: [0, 2, 4, 6, 7.5, 9, 11, 13, 15],
} as const;

export const SHOT_TIMING_KEY = 'Shot boundaries in seconds';
export const MIN_SHOT_TENTHS = 2;
export const STORYBOARD_DURATION = { min: 2, max: 45 } as const;

export function isStoryboardDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= STORYBOARD_DURATION.min && value <= STORYBOARD_DURATION.max;
}

/** The script, never the number of cells or the image prompt, owns the running time. */
export function validStoryboardTiming(count: number, cuts?: readonly number[]): cuts is number[] {
  const end = cuts?.at(-1);
  return isStoryboardDuration(end) && validStoryboardCuts(count, end, cuts);
}

/** Preserve the relative positions of authored cuts. Rounding independent lengths
 * accumulates errors. Clamp absolute boundaries to leave 0.2 s for every remaining shot. */
export function retimeStoryboardCuts(cuts: readonly number[], seconds: number): number[] {
  const count = cuts.length - 1;
  if (!isStoryboardDuration(seconds) || !validStoryboardTiming(count, cuts) ||
      seconds * 10 < count * MIN_SHOT_TENTHS || seconds === cuts[count]) return [...cuts];
  const result = [0];
  let previous = 0;
  for (let i = 1; i < count; i++) {
    const scaled = Math.round(cuts[i] * 10 * seconds / cuts[count]);
    previous = Math.min(seconds * 10 - (count - i) * MIN_SHOT_TENTHS, Math.max(previous + MIN_SHOT_TENTHS, scaled));
    result.push(previous / 10);
  }
  return [...result, seconds];
}

export function validStoryboardCuts(count: number, duration: number, cuts?: readonly number[]): cuts is number[] {
  return Boolean(cuts && cuts.length === count + 1 && cuts[0] === 0 && cuts[count] === duration &&
    cuts.every((time, i) => Number.isSafeInteger(time * 10) &&
      (i === 0 || time * 10 - cuts[i - 1] * 10 >= MIN_SHOT_TENTHS)));
}

/** Absolute cut positions in seconds, including the first and last endpoints. */
export function storyboardCuts(count: GridCount, duration?: number, saved?: readonly number[]): number[] {
  const pattern = DEFAULT_CUTS[count];
  const preset = pattern[pattern.length - 1];
  const total = duration && Number.isFinite(duration) && duration > 0 ? duration : preset;
  if (validStoryboardCuts(count, total, saved)) return [...saved];
  if (total === preset) return [...pattern];
  // Legacy sheets may use another total. Round absolute positions, never accumulate rounding errors.
  return Array.from({ length: count + 1 }, (_, index) => Math.round(index * total * 10 / count) / 10);
}

export type StoryboardPace = 'suggested' | 'even' | 'build' | 'reveal';

/** Scale absolute boundaries to tenths. A preset changes no cues, duration,
 * image or provider settings. Leave short historical clips on their valid map. */
export function storyboardPace(count: GridCount, duration: number, style: StoryboardPace): number[] {
  const pattern = storyboardCuts(count, duration);
  if (style === 'suggested') return pattern;
  const weights = Array.from({ length: count }, (_, i) =>
    style === 'build' ? count * 2 - 2 * i + 2 : style === 'reveal' && i === count - 1 ? 2 : 1);
  const sum = weights.reduce((n, w) => n + w, 0);
  let progress = 0;
  const cuts = [0, ...weights.map(weight => {
    progress += weight;
    return Math.round(10 * duration * progress / sum) / 10;
  })];
  return validStoryboardCuts(count, duration, cuts) ? cuts : pattern;
}

export function changeStoryboardCut(cuts: readonly number[], index: number, time: number) {
  const next = [...cuts];
  if (!Number.isInteger(index) || index <= 0 || index >= cuts.length - 1 || !Number.isFinite(time)) return next;
  const min = cuts[index - 1] * 10 + MIN_SHOT_TENTHS;
  const max = cuts[index + 1] * 10 - MIN_SHOT_TENTHS;
  next[index] = Math.min(max, Math.max(min, Math.round(time * 10))) / 10;
  return next;
}

export function shotTime(cuts: readonly number[], index: number) {
  return `${cuts[index]}–${cuts[index + 1]} s`;
}

export function shotTimingLine(count: GridCount, duration: number, saved?: number[]) {
  return `${SHOT_TIMING_KEY}: ${storyboardCuts(count, duration, saved).join(' | ')}`;
}

export function readStoryboardCuts(line: string | null | undefined, count: number, duration: number): number[] | undefined {
  if (!line || !/^\d+(?:\.\d)?(?: *\| *\d+(?:\.\d)?){4,8}$/.test(line)) return;
  const cuts = line.split('|').map(Number);
  return validStoryboardCuts(count, duration, cuts) ? cuts : undefined;
}

/** A manually written prompt may be free-form. When it retains a complete
 * storyboard clock, it must agree with the duration sent to Create. */
export function consistentStoryboardClock(prompt: string, count: number, seconds: number) {
  const ranges = Array.from(prompt.matchAll(/^\[(\d+(?:\.\d)?)–(\d+(?:\.\d)?) s(?: · panel \d+, row \d+ col \d+)?\]/gm));
  if (ranges.length !== count) return true;
  return ranges.every((match, i) => Number(match[1]) === (i === 0 ? 0 : Number(ranges[i - 1][2]))) &&
    validStoryboardCuts(count, seconds, [0, ...ranges.map(match => Number(match[2]))]);
}
