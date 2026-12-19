/**
 * Import reviewed, account-free screenshots from the editorial project.
 * Only manifest entries are eligible. URLs, notes, audit data and PNG metadata
 * stay private. The full frame is preserved and its highlight is drawn in CSS.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { screenPath, screenSources, type LessonScreen, type ScreenIndex } from '../../lib/academy/screens';

type Capture = { file: string; label: string; focus: number[] };
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const manifest = 'content/academy/screens.json';

async function main() {
  const args = process.argv.slice(2);
  const input = args.find(arg => arg.startsWith('--source='))?.slice(9);
  const only = args.find(arg => arg.startsWith('--only='))?.slice(7).split(',');
  const write = args.includes('--write');
  if (!input || args.some(arg => !/^--(?:source=.+|only=\d{2}(,\d{2})*|write)$/.test(arg))) {
    throw new Error('From frontend, use --source=<reviewed capture directory> [--only=07,12,31] [--write]');
  }
  const clips: Record<string, Capture[]> = await readJson(join(resolve(input), 'manifest.json'));
  const published: ScreenIndex = await readJson(manifest);
  const catalog: { id: string; steps: unknown[] }[] = await readJson('content/academy/en.json');
  const ids = [...new Set(only ?? Object.keys(clips))].sort();
  let total = 0;
  for (const id of ids) {
    if (!/^\d{2}$/.test(id) || !Array.isArray(clips[id]) || clips[id].length !== catalog.find(item => item.id === id)?.steps.length) {
      throw new Error(`Expected one reviewed screenshot per instruction for ${id}`);
    }
    const screens: LessonScreen[] = [];
    for (const [index, capture] of clips[id].entries()) {
      const expected = `${id}/${index + 1}`;
      if (capture.file !== expected + '.png') throw new Error(`Invalid file for ${expected}`);
      const detail = await readJson(join(input, expected + '.json'));
      if (!screenSources.includes(detail.source) || detail.file !== capture.file ||
          detail.label !== capture.label || JSON.stringify(detail.focus) !== JSON.stringify(capture.focus)) {
        throw new Error(`Unverified capture ${expected}`);
      }
      const image = sharp(join(input, capture.file));
      const { width, height, format } = await image.metadata();
      const [x, y, w, h] = capture.focus;
      if (format !== 'png' || !width || !height || ![x, y, w, h].every(Number.isFinite) ||
          x < 0 || y < 0 || w < 1 || h < 1 || x + w > width || y + h > height) {
        throw new Error(`Invalid frame or focus for ${expected}`);
      }
      const { data, info } = await image.resize({ width: 1920, withoutEnlargement: true })
        .webp({ quality: 87, effort: 5 }).toBuffer({ resolveWithObject: true });
      total += data.length;
      const percent = (n: number, base: number) => Number((100 * n / base).toFixed(4));
      const label = capture.label?.trim();
      screens.push({
        source: detail.source,
        ...(label && label.length <= 90 && !/[$€£@]|https?:|www\.|\b(?:USD|EUR)\b/i.test(label) ? { label } : {}),
        width: info.width, height: info.height,
        focus: [percent(x, width), percent(y, height), percent(w, width), percent(h, height)],
      });
      if (write) {
        const path = join('public', screenPath(id, index + 1));
        await mkdir(join('public', 'academy-media', id), { recursive: true });
        await writeFile(path + '.partial', data);
        await rename(path + '.partial', path);
      }
    }
    published[id] = screens;
  }
  if (write) {
    const ordered = Object.fromEntries(Object.keys(published).sort().map(key => [key, published[key]]));
    await writeFile(manifest + '.partial', JSON.stringify(ordered, null, 2) + '\n');
    await rename(manifest + '.partial', manifest);
  }
  console.info(`${write ? 'Prepared' : 'Dry run'} · ${ids.reduce((sum, id) => sum + clips[id].length, 0)} screens · ${(total / 1024 / 1024).toFixed(1)} MiB`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
