/** pnpm --prefix frontend exec tsx scripts/prepare-storyboard-examples.ts */
import { join } from 'node:path';
import sharp from 'sharp';
import { storyboardExample } from '../lib/storyboard-example';
import { storyboardGrid } from '../lib/storyboard-grid';
import { storyboardSampleSheet } from '../lib/storyboard-sample-sheet';

async function prepareOtherGrids() {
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

// pnpm --prefix frontend exec tsx scripts/prepare-storyboard-examples.ts --continue <key.png> <gate.png>
// Both original drawings are a 3×2 sheet. Crop inside each gutter, then
// compose from individual panels so portrait order remains left to right.
async function prepareContinuation(part: 'key' | 'gate', path: string) {
  if (!path) throw new Error('Two original High Tide sheets are required.');
  const { width: fullWidth, height: fullHeight } = await sharp(path).metadata();
  if (!fullWidth || !fullHeight || Math.abs(fullWidth / fullHeight - 2.4) > 0.02) throw new Error('Expected a 3×2 sheet.');
  // The anchors preserve eyelines, handoffs and the moving train after the vertical crop.
  const horizontal = part === 'key' ? [.83, .55, .38, .51, .53, .73] : [.92, .50, .56, .51, .38, .32];
  const inset = Math.ceil(fullWidth / 190);
  for (const portrait of [false, true]) {
    const { width, height, src } = storyboardSampleSheet(6, portrait, false, part);
    const { columns, rows, cells } = storyboardGrid(6, portrait);
    const w = width / columns;
    const h = height / rows;
    const tiles = await Promise.all(cells.map(async (cell, i) => {
      const area = {
        left: Math.round(i % 3 * fullWidth / 3) + inset,
        top: Math.round(Math.floor(i / 3) * fullHeight / 2) + inset,
        width: Math.floor(fullWidth / 3) - 2 * inset,
        height: Math.floor(fullHeight / 2) - 2 * inset,
      };
      const cropWidth = Math.min(area.width, Math.round(area.height * w / h));
      const left = area.left + Math.round((area.width - cropWidth) * horizontal[i]);
      const input = await sharp(path).extract({ ...area, left, width: cropWidth })
        .resize(w, h, { fit: 'cover' }).png().toBuffer();
      return { input, left: cell.x * w, top: cell.y * h };
    }));
    await sharp({ create: { width, height, channels: 3, background: '#000' } })
      .composite(tiles).webp({ quality: 89 }).toFile(join('public', src));
  }
}

async function prepare() {
  const offset = process.argv.indexOf('--continue');
  if (offset >= 0) {
    await prepareContinuation('key', process.argv[offset + 1]);
    return prepareContinuation('gate', process.argv[offset + 2]);
  }
  if (!process.argv.includes('--retouch-only')) await prepareOtherGrids();
  // Like the landscape comparison, replace only the two authored cells.
  // Lossless encoding keeps every pixel of the other four frames untouched.
  const source = storyboardSampleSheet(6, true);
  const target = storyboardSampleSheet(6, true, true);
  const { columns, rows, cells } = storyboardGrid(6, true);
  const scene = storyboardExample('en', 6, true);
  const w = target.width / columns;
  const h = target.height / rows;
  const tiles = await Promise.all([2, 4].map(async index => ({
    input: await sharp(join('public', scene.shots[index].src))
      .resize(w, h, { fit: 'cover', position: index === 2 ? 'right' : 'centre' }).png().toBuffer(),
    top: h * cells[index].y, left: w * cells[index].x,
  })));
  await sharp(join('public', source.src)).composite(tiles).webp({ lossless: true }).toFile(join('public', target.src));
}
void prepare().catch(error => { console.error(error); process.exitCode = 1; });
