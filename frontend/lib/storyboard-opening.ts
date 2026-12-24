import { isNativeVisualBoard, isPortraitStoryboardSize, storyboardGridFromSize, type GridCount } from './storyboard-grid';

/** Preview and server use the same integer window, entirely inside shot 1.
 * Keep a narrow safety area by the template rules. Kling 4.5 derives its
 * shape from the image and requires both sides to be at least 300 pixels. */
export function storyboardOpeningCrop(
  image: { width?: number | null; height?: number | null } | null,
  count: GridCount,
  portrait: boolean,
) {
  const width = image?.width;
  const height = image?.height;
  if (!width || !height || !isNativeVisualBoard(count, width, height) || portrait !== isPortraitStoryboardSize(width, height)) return;
  const { columns, rows } = storyboardGridFromSize(count, width, height);
  const w = width / columns;
  const h = height / rows;
  const [a, b] = portrait ? [9, 16] : [16, 9];
  const padding = Math.ceil(Math.min(w, h) * 0.0125);
  const units = Math.floor(Math.min((w - 2 * padding) / a, (h - 2 * padding) / b));
  const output = Math.max(units, Math.ceil(300 / 9));
  return {
    width, height,
    crop: { left: Math.floor((w - a * units) / 2), top: Math.floor((h - b * units) / 2), width: a * units, height: b * units },
    output: { width: a * output, height: b * output },
    enlarged: output > units,
  };
}

export type StoryboardOpeningCrop = NonNullable<ReturnType<typeof storyboardOpeningCrop>>;
