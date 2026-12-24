import { GPT_IMAGE_26_SIZE_LIMITS, validateGptImage26Dimensions, type GptImage26Dimensions } from './image/gptImage26Dimensions';
import { isGridCount, isNativeVisualBoard, isPortraitStoryboardSize, storyboardGridFromSize, type GridCount } from './storyboard-grid';

export type StoryboardSelection = { frameCount: GridCount; quantity: number };
export type StoryboardRetouchLayout = GptImage26Dimensions & { columns: number; rows: number };

/**
 * The client requests a board of the original size. For one to four selected
 * shots we can render just those cells together, in original reading order.
 * Only native clean sheets use this projection. An unrecognized or older
 * sheet, a larger selection or a full rewrite uses the original sheet path.
 */
export function storyboardRetouchLayout(
  original: { width?: number | null; height?: number | null } | null | undefined,
  selection: StoryboardSelection | undefined,
): StoryboardRetouchLayout | undefined {
  const count = selection?.frameCount;
  const quantity = selection?.quantity;
  if (!count || !isGridCount(count) || !quantity || !Number.isSafeInteger(quantity) ||
      quantity < 1 || quantity >= count || quantity > 4 || !original?.width || !original.height) return;
  const { width, height } = original;
  if (!validateGptImage26Dimensions({ width, height })) return;
  const portrait = isPortraitStoryboardSize(width, height);
  if (!isNativeVisualBoard(count, width, height)) return;
  const grid = storyboardGridFromSize(count, width, height);
  // Stack wide frames and transpose the arrangement for portrait frames.
  // Only legacy eight-shot sheets have near-square frames, whose two-up
  // layout runs along the long axis of the original sheet.
  const legacyEight = count === 8 && (portrait ? grid.rows > 2 : grid.columns > 2);
  const across = quantity === 4 || (quantity === 2 && legacyEight) ? 2 : 1;
  const columns = portrait ? quantity / across : across;
  const rows = quantity / columns;
  const tileWidth = width / grid.columns;
  const tileHeight = height / grid.rows;
  const { minPixels, multipleOf } = GPT_IMAGE_26_SIZE_LIMITS;
  const scale = Math.max(1, Math.sqrt(minPixels / (tileWidth * tileHeight * quantity)));
  const align = (value: number) => Math.ceil(value * scale / multipleOf) * multipleOf;
  const size = { width: align(tileWidth * columns), height: align(tileHeight * rows) };
  if (!validateGptImage26Dimensions(size) || size.width * size.height >= width * height) return;
  return { ...size, rows, columns };
}

/** The request, quote and retry receipt all refer to the same output pixels. */
export function storyboardRenderSize(layout: StoryboardRetouchLayout) {
  return { resolution: 'custom' as const, customImageSize: { width: layout.width, height: layout.height } };
}
