export type StoryboardLayout = 'visual' | 'annotated';
export type GridCount = 4 | 6 | 8;

export function isGridCount(value: number): value is GridCount {
  return value === 4 || value === 6 || value === 8;
}

/** Eight exact 16:9 shots would exceed the 3:1 canvas maximum in two
 * rows, so turn the sheet (never the images). Its portrait counterpart
 * has the transposed geometry. Recognize the same ratio on downscaled eight-shot previews. */
export function isPortraitStoryboardSize(width: number, height: number, count?: GridCount) {
  const edge = Math.max(width, height);
  if ((count === 8 || edge === 1296 || edge === 2592) && Math.min(width, height) * 9 === edge * 8) return width > height;
  return height > width;
}

/** Older 5:12 and 12:5 sheets put more images along the long edge.
 * New guides always use two columns of landscape shots or two rows of
 * portrait shots. This also keeps full sheets inside reference limits. */
export function storyboardGrid(count: GridCount, portrait: boolean, sheetAspect?: number) {
  const legacy = sheetAspect !== undefined && sheetAspect > 0 &&
    (portrait ? sheetAspect < 0.5 : sheetAspect > 1.5);
  const columns = portrait !== legacy ? count / 2 : 2;
  const rows = count / columns;
  const cells = Array.from({ length: count }, (_, index) => ({
    x: index % columns,
    y: Math.floor(index / columns),
  }));
  return { columns, rows, cells };
}

/** Display the whole cell at its own ratio, even on archived boards. */
export function storyboardCellAspect(count: GridCount, portrait: boolean, sheetAspect?: number) {
  const template = visualBoardSize(count, portrait, 1536);
  const { columns, rows } = storyboardGrid(count, portrait, sheetAspect);
  return (sheetAspect ?? template.width / template.height) * rows / columns;
}

/** The same map drives the server crop, compact image request and restoration. */
export function storyboardGridFromSize(count: GridCount, width: number, height: number) {
  return storyboardGrid(count, isPortraitStoryboardSize(width, height, count), width / height);
}

/** The size token selects template, HD or higher detail. Choose the raster
 * from the panel ratio and count, independently of the shape of the movie.
 * All new masks use exact video frames in the selected orientation. */
export function visualBoardSize(count: GridCount, portrait: boolean, size: 1536 | 1920 | 3840) {
  if (count !== 4) {
    const unit = count === 6 ? (size === 3840 ? 80 : 48) : (size === 3840 ? 72 : 36);
    const width = 32 * unit, height = (count / 2) * 9 * unit;
    return portrait ? { width: height, height: width } : { width, height };
  }
  const short = size * 9 / 16;
  return portrait ? { width: short, height: size } : { width: size, height: short };
}

/** Only shapes authored for a current or previously released clean sheet
 * can be cut automatically. A four-shot HD render uses the 2048 preset. */
export function isNativeVisualBoard(count: GridCount, width: number, height: number) {
  if (!isGridCount(count)) return false;
  const edge = Math.max(width, height);
  if (count === 4) return (edge === 3840 || edge === 2048) && Math.min(width, height) === edge * 9 / 16;
  if ((edge === 1920 || edge === 3840) && Math.min(width, height) === edge * 5 / 12) return true;
  const portrait = isPortraitStoryboardSize(width, height);
  return ([1920, 3840] as const).some(size => {
    const sheet = visualBoardSize(count, portrait, size);
    return sheet.width === width && sheet.height === height;
  });
}

export function visualBoardOrder(count: GridCount, portrait: boolean, sheetAspect?: number) {
  const { columns, rows } = storyboardGrid(count, portrait, sheetAspect);
  return `Exactly ${count} equal frames in ${rows} rows of ${columns}. Read left to right across each row, from the top row to the bottom.`;
}

export const VISUAL_BOARD_MARKER = 'Board layout: visual only.';
