/** pnpm --prefix frontend exec tsx scripts/prepare-storyboard-grids.ts */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { storyboardGrid, visualBoardSize } from '../lib/storyboard-grid';
import { getStoryboardTemplatePath } from '../src/components/tools/storyboard/_lib/storyboard-templates';

async function prepare() {
  for (const orientation of ['landscape', 'portrait'] as const) {
    for (const count of [4, 6, 8] as const) {
      const file = getStoryboardTemplatePath(count, orientation, 'visual');
      const { columns, rows, cells } = storyboardGrid(count, orientation === 'portrait');
      const { width, height } = visualBoardSize(count, orientation === 'portrait', 1536);
      const canvas = Buffer.alloc(width * height, 28);
      for (const [index, cell] of cells.entries()) {
        const left = cell.x * width / columns + 3;
        const right = (cell.x + 1) * width / columns - 3;
        const top = cell.y * height / rows + 3;
        const bottom = (cell.y + 1) * height / rows - 3;
        for (let row = top; row < bottom; row++) {
          canvas.fill(236 - (index % 2) * 8, row * width + left, row * width + right);
        }
      }
      const pixels = await sharp(canvas, { raw: { width, height, channels: 1 } }).greyscale().png().toBuffer();
      await writeFile(join(process.cwd(), 'public', file), pixels);
    }
  }
}

void prepare().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
