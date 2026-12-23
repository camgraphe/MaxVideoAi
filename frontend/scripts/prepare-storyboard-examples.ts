/** pnpm --prefix frontend exec tsx scripts/prepare-storyboard-examples.ts */
import { join } from 'node:path';
import sharp from 'sharp';
import { storyboardExample } from '../lib/storyboard-example';
import { storyboardGrid } from '../lib/storyboard-grid';
import { storyboardSampleSheet } from '../lib/storyboard-sample-sheet';

async function prepare() {
  for (const portrait of [false, true]) {
    for (const count of [4, 6, 8] as const) {
      // The published six-shot landscape sheet is an independent authored original.
      if (count === 6 && !portrait) continue;
      const { width, height, src } = storyboardSampleSheet(count, portrait);
      const { columns, rows, cells } = storyboardGrid(count, portrait);
      const w = width / columns;
      const h = height / rows;
      const tiles = await Promise.all(storyboardExample('en', count).shots.map(async (shot, index) => {
        const image = sharp(join('public', shot.src));
        const meta = await image.metadata();
        const scale = Math.max(w / meta.width!, h / meta.height!);
        const resizedWidth = Math.round(meta.width! * scale);
        const resizedHeight = Math.round(meta.height! * scale);
        const position = parseInt(shot.position.split(' ')[1], 10) / 100;
        const input = await image.resize(resizedWidth, resizedHeight, { fit: 'fill' }).extract({
          left: Math.round((resizedWidth - w) / 2), top: Math.round((resizedHeight - h) * position), width: w, height: h,
        }).png().toBuffer();
        return { input, left: cells[index].x * w, top: cells[index].y * h };
      }));
      await sharp({ create: { width, height, channels: 3, background: '#000' } })
        .composite(tiles).webp({ quality: 87 }).toFile(join('public', src));
    }
  }
}
void prepare().catch(error => { console.error(error); process.exitCode = 1; });
