export type StoryboardLayout = 'visual' | 'annotated';
export type GridCount = 4 | 6 | 8;

export function isGridCount(value: number): value is GridCount {
  return value === 4 || value === 6 || value === 8;
}

/** All panels have the same size, in reading order. x and y are zero based. */
export function storyboardGrid(count: GridCount, portrait: boolean) {
  const columns = portrait ? 2 : count / 2;
  const rows = count / columns;
  const cells = Array.from({ length: count }, (_, index) => ({
    x: index % columns,
    y: Math.floor(index / columns),
  }));
  return { columns, rows, cells };
}

/** Keep panels horizontal (or vertical) even on an eight-panel sheet.
 * The video and the optional full-screen opening keep their own aspect ratio. */
export function visualBoardSize(count: GridCount, portrait: boolean, longEdge: 1536 | 1920 | 3840) {
  const shortEdge = count === 4 ? longEdge * 9 / 16 : longEdge * 5 / 12;
  return portrait ? { width: shortEdge, height: longEdge } : { width: longEdge, height: shortEdge };
}

export function visualBoardOrder(count: GridCount, portrait: boolean) {
  const { columns, rows } = storyboardGrid(count, portrait);
  return `Exactly ${count} equal frames in ${rows} rows of ${columns}. Read left to right across each row, from the top row to the bottom.`;
}

export const VISUAL_BOARD_MARKER = 'Board layout: visual only.';
