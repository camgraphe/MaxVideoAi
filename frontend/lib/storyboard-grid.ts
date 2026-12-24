export type StoryboardLayout = 'visual' | 'annotated';
export type GridCount = 4 | 6 | 8;

export function isGridCount(value: number): value is GridCount {
  return value === 4 || value === 6 || value === 8;
}

/** A portrait describes each shot. Four phone frames per row make a
 * slightly wider-than-tall sheet, even though each frame stays 9:16. */
export function isPortraitStoryboardSize(width: number, height: number) {
  return height > width || (width * 8 === height * 9 && (width === 1296 || width === 2592));
}

/** The first vertical sheets stacked two columns on a narrow 5:12 canvas.
 * Keep using that map for their originals, including retouches and exports. */
export function storyboardGrid(count: GridCount, portrait: boolean, sheetAspect?: number) {
  const legacy = portrait && sheetAspect !== undefined && sheetAspect > 0 && sheetAspect < 0.5;
  const columns = legacy ? 2 : count / 2;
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
  return storyboardGrid(count, isPortraitStoryboardSize(width, height), width / height);
}

/** The size token selects template, HD or higher detail. Choose the raster
 * from the panel ratio and count, independently of the shape of the movie.
 * All new portrait masks have two rows and exact 9:16 cells. */
export function visualBoardSize(count: GridCount, portrait: boolean, size: 1536 | 1920 | 3840) {
  if (portrait && count !== 4) {
    // All four sizes fit the image API's 16-pixel alignment and area limits.
    const unit = count === 6 ? (size === 3840 ? 80 : 48) : (size === 3840 ? 72 : 36);
    return { width: count / 2 * 9 * unit, height: 2 * 16 * unit };
  }
  const short = count === 4 ? size * 9 / 16 : size * 5 / 12;
  return portrait ? { width: short, height: size } : { width: size, height: short };
}

/** Only shapes authored for a current or previously released clean sheet
 * can be cut automatically. A four-shot HD render uses the 2048 preset. */
export function isNativeVisualBoard(count: GridCount, width: number, height: number) {
  if (!isGridCount(count)) return false;
  const edge = Math.max(width, height);
  if (count === 4) return (edge === 3840 || edge === 2048) && Math.min(width, height) === edge * 9 / 16;
  if ((edge === 1920 || edge === 3840) && Math.min(width, height) === edge * 5 / 12) return true;
  return ([1920, 3840] as const).some(size => {
    const sheet = visualBoardSize(count, true, size);
    return sheet.width === width && sheet.height === height;
  });
}

export function visualBoardOrder(count: GridCount, portrait: boolean, sheetAspect?: number) {
  const { columns, rows } = storyboardGrid(count, portrait, sheetAspect);
  return `Exactly ${count} equal frames in ${rows} rows of ${columns}. Read left to right across each row, from the top row to the bottom.`;
}

export const VISUAL_BOARD_MARKER = 'Board layout: visual only.';
