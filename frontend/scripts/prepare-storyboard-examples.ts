/** pnpm --prefix frontend exec tsx scripts/prepare-storyboard-examples.ts */
import { join } from 'node:path';
import sharp from 'sharp';
import { storyboardExample } from '../lib/storyboard-example';
import { storyboardGrid, type GridCount } from '../lib/storyboard-grid';
import { storyboardSampleSheet } from '../lib/storyboard-sample-sheet';

/** Only the two alternative horizontal shot counts use the horizontal stills.
 * A wide source cannot retain its staging when cropped into a 9:16 shot. */
async function prepareLandscape(count: 4 | 8) {
  const { width, height, src } = storyboardSampleSheet(count, false);
  const { columns, rows, cells } = storyboardGrid(count, false);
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

// --continue <key.png> <gate.png> prepares the two wide sequels.
async function prepareContinuation(part: 'key' | 'gate', path: string) {
  if (!path) throw new Error('Two original High Tide sheets are required.');
  const { width: fullWidth, height: fullHeight } = await sharp(path).metadata();
  if (!fullWidth || !fullHeight || Math.abs(fullWidth / fullHeight - 2.4) > 0.02) throw new Error('Expected a 3×2 sheet.');
  const inset = Math.ceil(fullWidth / 190);
  const { width, height, src } = storyboardSampleSheet(6, false, false, part);
  const { columns, rows, cells } = storyboardGrid(6, false);
  const w = width / columns;
  const h = height / rows;
  const tiles = await Promise.all(cells.map(async cell => {
    const area = {
      left: Math.round(cell.x * fullWidth / columns) + inset,
      top: Math.round(cell.y * fullHeight / rows) + inset,
      width: Math.floor(fullWidth / columns) - 2 * inset,
      height: Math.floor(fullHeight / rows) - 2 * inset,
    };
    const input = await sharp(path).extract(area).resize(w, h).png().toBuffer();
    return { input, left: cell.x * w, top: cell.y * h };
  }));
  await sharp({ create: { width, height, channels: 3, background: '#000' } })
    .composite(tiles).webp({ quality: 89 }).toFile(join('public', src));
}

// Native sheets are authored as one picture. Allow subpixel raster rounding
// only. Never recrop a hero or a wide frame to fill a vertical cell.
async function nativeSheet(path: string, width: number, height: number) {
  if (!path) throw new Error('Supply an original sheet at the requested ratio.');
  const { width: w, height: h } = await sharp(path).metadata();
  if (!w || !h || Math.abs(w - h * width / height) > 2) throw new Error(`Unexpected sheet aspect at ${path}`);
  return sharp(path).resize(width, height, { fit: 'fill' }).removeAlpha();
}

async function preparePortrait(path: string, count: GridCount, part?: 'key' | 'gate') {
  const { width, height, src } = storyboardSampleSheet(count, true, false, part);
  const sheet = await nativeSheet(path, width, height);
  return sheet.webp({ quality: 89 }).toFile(join('public', src));
}

// As in the editor, one small two-up image replaces only frames 3 and 5.
// Lossless encoding keeps every decoded pixel in the other four frames.
async function rescuePortrait(pairPath: string) {
  const { src, width, height } = storyboardSampleSheet(6, true);
  const target = storyboardSampleSheet(6, true, true);
  const { columns, rows, cells } = storyboardGrid(6, true);
  const w = width / columns;
  const h = height / rows;
  const pair = await nativeSheet(pairPath, w * 2, h);
  const pictures = await pair.png().toBuffer();
  const tiles = await Promise.all([2, 4].map(async (index, i) => ({
    input: await sharp(pictures).extract({ top: 0, left: w * i, width: w, height: h }).png().toBuffer(),
    top: h * cells[index].y, left: w * cells[index].x,
  })));
  await sharp(join('public', src)).composite(tiles).webp({ lossless: true, effort: 6 }).toFile(join('public', target.src));
}

async function prepare() {
  const [action, ...args] = process.argv.slice(2);
  if (action === '--continue') {
    await prepareContinuation('key', args[0]);
    return prepareContinuation('gate', args[1]);
  }
  if (action === '--portrait-sheets') {
    const [opening, pair, key, gate, four, eight] = args;
    await preparePortrait(opening, 6);
    await rescuePortrait(pair);
    await preparePortrait(key, 6, 'key');
    await preparePortrait(gate, 6, 'gate');
    if (four) await preparePortrait(four, 4);
    if (eight) await preparePortrait(eight, 8);
    return;
  }
  if (action === '--retouch-only') return rescuePortrait(args[0]);
  if (action) throw new Error('Unknown storyboard example preparation command.');
  await prepareLandscape(4);
  await prepareLandscape(8);
}
void prepare().catch(error => { console.error(error); process.exitCode = 1; });
