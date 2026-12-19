export const screenSources = [
  'public UI', 'public comparison', 'public price table', 'public guide', 'local product demo', 'archive',
] as const;

export type LessonScreen = {
  source: (typeof screenSources)[number];
  label?: string;
  /** A reviewed, cropped control is available beside the written instruction. */
  inline?: boolean;
  width: number;
  height: number;
  /** Left, top, width and height in percentages of the entire, uncropped capture. */
  focus: number[];
};

export type ScreenIndex = Record<string, LessonScreen[]>;

export function screenPath(id: string, step: number) {
  return `/academy-media/${id}/step-${step}.webp`;
}
