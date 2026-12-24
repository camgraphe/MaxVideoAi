/** The template leaves a thin charcoal divider between stills. Preserve it
 * only when a narrow, continuous band actually spans the grid boundary.
 * Empty or entirely dark scenes must not acquire artificial margins. */
export function storyboardPanelInteriors(data: Buffer, width: number, height: number, columns: number, rows: number) {
  function edges(horizontal: boolean, parts: number) {
    const length = horizontal ? height : width;
    const cross = horizontal ? width : height;
    const radius = Math.max(2, Math.round(length / parts * 0.025));
    const stride = Math.max(1, Math.floor(cross / 256));
    function isGutter(line: number) {
      let dark = 0;
      let total = 0;
      for (let i = 0; i < cross; i += stride) {
        const offset = (horizontal ? line * width + i : i * width + line) * 4;
        if (Math.max(data[offset], data[offset + 1], data[offset + 2]) < 48 && data[offset + 3] > 245) dark++;
        total++;
      }
      return dark >= total * 0.95;
    }
    return Array.from({ length: parts + 1 }, (_, index) => {
      const center = Math.round(length * index / parts);
      const none = { start: center, end: center };
      if (!index || index === parts || center < radius || length - center < radius) return none;
      let start = center, end = center;
      while (center - start < radius && isGutter(start - 1)) start--;
      while (end - center < radius && isGutter(end)) end++;
      return end - start >= 2 && center - start < radius && end - center < radius ? { start, end } : none;
    });
  }
  const vertical = edges(false, columns);
  const horizontal = edges(true, rows);
  return (x: number, y: number) => ({
    left: vertical[x].end,
    top: horizontal[y].end,
    width: vertical[x + 1].start - vertical[x].end,
    height: horizontal[y + 1].start - horizontal[y].end,
  });
}
