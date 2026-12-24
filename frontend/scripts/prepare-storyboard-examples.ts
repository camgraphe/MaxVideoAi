/**
 * pnpm --prefix frontend exec tsx scripts/prepare-storyboard-examples.ts
 *   --landscape-sheets opening.png pair.png key.png gate.png four.png eight.png
 * Use --portrait-sheets with original 9:16 artwork for the vertical illustrations.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { GridCount } from '../lib/storyboard-grid';
import { storyboardSampleSheet } from '../lib/storyboard-sample-sheet';
import { storyboardRetouchLayout } from '../lib/storyboard-retouch';
import { storyboardDigest } from '../src/server/images/openai-image-references';
import { applyStoryboardPatch } from '../src/server/images/storyboard-panel-patch';

// Every sheet is authored as one picture. Allow subpixel raster rounding
// only. Never recrop a hero or a wide frame to fill a vertical cell.
async function nativeSheet(path: string, width: number, height: number) {
  if (!path) throw new Error('Supply an original sheet at the requested ratio.');
  const { width: w, height: h } = await sharp(path).metadata();
  if (!w || !h || Math.abs(w - h * width / height) > 2) throw new Error(`Unexpected sheet aspect at ${path}`);
  return sharp(path).resize(width, height, { fit: 'fill' }).removeAlpha();
}

async function prepareSheet(path: string, portrait: boolean, count: GridCount, part?: 'key' | 'gate') {
  const { width, height, src } = storyboardSampleSheet(count, portrait, false, part);
  const sheet = await nativeSheet(path, width, height);
  return sheet.webp({ quality: 89 }).toFile(join('public', src));
}

// Use the editor's actual two-shot layout and compositing path, including
// the gutter protection. Lossless output keeps the other four frames exact.
async function rescue(pairPath: string, portrait: boolean) {
  const sheet = storyboardSampleSheet(6, portrait);
  const source = await readFile(join('public', sheet.src));
  const target = storyboardSampleSheet(6, portrait, true);
  const render = storyboardRetouchLayout(sheet, { frameCount: 6, quantity: 2 });
  if (!render) throw new Error('Invalid paired retouch.');
  const pair = await nativeSheet(pairPath, render.width, render.height);
  const png = await applyStoryboardPatch(source, await pair.png().toBuffer(), {
    parentJobId: sheet.id, digest: storyboardDigest(source), panels: [3, 5], count: 6,
    width: sheet.width, height: sheet.height, render,
  });
  return sharp(png).webp({ lossless: true, effort: 6 }).toFile(join('public', target.src));
}

async function prepare() {
  const [action, opening, pair, key, gate, four, eight] = process.argv.slice(2);
  if (action !== '--portrait-sheets' && action !== '--landscape-sheets') {
    throw new Error('Choose a film orientation and supply the source sheets.');
  }
  const portrait = action === '--portrait-sheets';
  await prepareSheet(opening, portrait, 6);
  await rescue(pair, portrait);
  await prepareSheet(key, portrait, 6, 'key');
  await prepareSheet(gate, portrait, 6, 'gate');
  if (four) await prepareSheet(four, portrait, 4);
  if (eight) await prepareSheet(eight, portrait, 8);
}
void prepare().catch(error => { console.error(error); process.exitCode = 1; });
