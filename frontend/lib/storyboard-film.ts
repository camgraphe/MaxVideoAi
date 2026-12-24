import { z } from 'zod';
import { toolAssetRefSchema } from '@/lib/toolbox/contract';
import { HAPPYWAN_MAX_DURATION_SEC, isHappyWanEngineId } from './happywan';
import { isGridCount, storyboardGrid } from './storyboard-grid';
import { validBoardJobId } from './storyboard-sequence';
import { isStoryboardDuration, shotTime, validStoryboardTiming } from './storyboard-timing';
import { storyboardImageRef } from './storyboard-reference-identity';

const source = z.string().max(8192).url().refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password && (url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)));
});
const dimension = z.number().int().positive().max(32_768).nullish();
const sheet = z.object({
  imageUrl: source,
  thumbUrl: source.nullish(),
  jobId: z.string().refine(validBoardJobId).nullish(),
  imageRef: toolAssetRefSchema.optional(),
  width: dimension, height: dimension,
  durationSec: z.number().int().refine(isStoryboardDuration),
  frameCount: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  aspectRatio: z.enum(['16:9', '9:16']),
}).strict().refine(item => !item.imageRef || Boolean(storyboardImageRef(item.imageRef, item.jobId)));

export type StoryboardFilmSheet = z.infer<typeof sheet>;
export type StoryboardFilm = { firstDurationSec: number; following: StoryboardFilmSheet[] };
const series = z.object({
  firstDurationSec: z.number().int().refine(isStoryboardDuration),
  following: z.array(sheet).min(1).max(2),
}).strict();

type Head = Omit<StoryboardFilmSheet, 'frameCount'> & {
  frameCount: number;
  engineId: string;
  prompt: string;
  film?: StoryboardFilm;
};

/** The first reference stays in its original slot. A film is admitted as
 * one unit. Never drop a missing sheet and send the remaining timed prompt. */
export function storyboardFilmSheets(head: Head): StoryboardFilmSheet[] | undefined {
  if (!isHappyWanEngineId(head.engineId)) return;
  const parsed = series.safeParse(head.film);
  if (!parsed.success) return;
  const { imageUrl, thumbUrl, jobId, imageRef, width, height, aspectRatio, frameCount } = head;
  const first = sheet.safeParse({ imageUrl, thumbUrl, jobId, imageRef, width, height, frameCount, aspectRatio,
    durationSec: parsed.data.firstDurationSec });
  if (!first.success) return;
  const sheets = [first.data, ...parsed.data.following];
  const duration = sheets.reduce((sum, item) => sum + item.durationSec, 0);
  const owned = Boolean(jobId);
  if (duration !== head.durationSec || duration > HAPPYWAN_MAX_DURATION_SEC ||
    sheets.some(item => item.aspectRatio !== aspectRatio || Boolean(item.jobId) !== owned ||
      (!owned && (item.imageRef || item.thumbUrl))) ||
    new Set(sheets.map(s => s.imageUrl)).size !== sheets.length ||
    (owned && new Set(sheets.map(s => s.jobId)).size !== sheets.length)) return;
  return matchesFilmClock(head.prompt, sheets) ? sheets : undefined;
}

/** A film always comes from a set of approved single-board prompts. After
 * storage round-trips, verify the global clock and image-to-panel mapping. */
function matchesFilmClock(prompt: string, sheets: StoryboardFilmSheet[]) {
  const rows = prompt.split('\n').filter(row => /^\[\d+(?:\.\d)?–/.test(row));
  let index = 0;
  let start = 0;
  for (const [i, sheet] of sheets.entries()) {
    const grid = storyboardGrid(sheet.frameCount, sheet.aspectRatio === '9:16',
      sheet.width && sheet.height ? sheet.width / sheet.height : undefined);
    const cuts = [0];
    for (const [j, cell] of grid.cells.entries()) {
      const row = rows[index++];
      const range = /^\[(\d+(?:\.\d)?)–(\d+(?:\.\d)?) s · /.exec(row);
      if (!range || Number(range[1]) * 10 !== start * 10 + cuts[j] * 10) return false;
      cuts.push((Number(range[2]) * 10 - start * 10) / 10);
      const label = `Image ${i + 1}, panel ${j + 1}, row ${cell.y + 1} col ${cell.x + 1}] Shot ${index}. `;
      if (!row.startsWith(label, range[0].length) || !row.slice(range[0].length + label.length).trim()) return false;
    }
    if (!validStoryboardTiming(sheet.frameCount, cuts) || cuts.at(-1) !== sheet.durationSec) return false;
    start += sheet.durationSec;
  }
  return index === rows.length;
}

type Part = {
  cuts: number[];
  prompt: string;
  suggested: string;
  portrait: boolean;
  sheetAspect?: number;
};

export function filmTimes(durations: number[]) {
  let start = 0;
  return durations.map(seconds => {
    const range = { start, end: start + seconds };
    start += seconds;
    return range;
  });
}

export const STORYBOARD_EDIT_NOTE = 'Follow the revised panels where earlier notes conflict. Last board edit: ';

export function storyboardVideoFraming(portrait: boolean) {
  return portrait
    ? 'Compose for 9:16. Keep the full action and setting in view. Preserve space around faces and hands.'
    : 'Compose for 16:9. Preserve the shot sizes, the setting and room for movement.';
}

/** Preserve the author's directions, dialogue, extra instructions and chosen
 * cuts. Only replace known single-sheet boilerplate and exact time headers.
 * A free-form prompt can still be exported on its own. */
export function storyboardFilmPrompt(parts: Part[]): string | undefined {
  if (parts.length < 2 || parts.length > 3 || parts.some(p => p.portrait !== parts[0].portrait)) return;
  const ranges = filmTimes(parts.map(part => part.cuts.at(-1)!));
  const duration = ranges.at(-1)!.end;
  if (!isStoryboardDuration(duration)) return;
  const lines = [
    `Create one ${duration}s film using the ${parts.length} storyboard references in order. Each time range identifies the image and exact panel.`,
    'Cut to one full-screen shot at a time. Preserve identity, eyelines, screen direction and continuity between boards. Never display the grids, borders, captions, shot numbers or timing marks.',
  ];
  lines.push(storyboardVideoFraming(parts[0].portrait));
  let shot = 0;
  for (const [i, part] of parts.entries()) {
    const count = part.cuts.length - 1;
    if (!isGridCount(count) || !validStoryboardTiming(count, part.cuts)) return;
    const { start, end } = ranges[i];
    const image = 'Image ' + (i + 1);
    const grid = storyboardGrid(count, part.portrait, part.sheetAspect);
    lines.push('', `${image} · ${start}–${end} s · ${grid.columns} columns × ${grid.rows} rows, left to right then top to bottom.`);
    const absolute = part.cuts.map(value => (start * 10 + Math.round(value * 10)) / 10);
    const original = part.suggested.split('\n');
    const stop = original.findIndex(row => row.startsWith('[') || /^(Subject summary|Action summary|Dialogue\/audio summary): /.test(row));
    if (stop < 0) return;
    const boilerplate = new Set(original.slice(0, stop));
    let index = 0;
    for (const row of part.prompt.split('\n')) {
      if (!row.trim() || (!index && boilerplate.has(row))) continue;
      if (!/^\[\d+(?:\.\d)?–/.test(row)) {
        // The generated edit note and its prior revisions use local panel
        // numbers. Scope them to this image without rewriting an author's text.
        lines.push(row.startsWith(STORYBOARD_EDIT_NOTE) && original.includes(row)
          ? `${image} edit notes (shot numbers here refer to panels 1–${count} of ${image}). ${row}`
          : row);
        continue;
      }
      const cell = grid.cells[index];
      if (!cell) return;
      const position = `panel ${index + 1}, row ${cell.y + 1} col ${cell.x + 1}`;
      const marker = `[${shotTime(part.cuts, index)} · ${position}]`;
      if (!row.startsWith(marker)) return;
      const body = row.slice(marker.length).trim().replace(/^Shot \d+\.\s*/, '');
      if (!body) return;
      shot++;
      lines.push(`[${shotTime(absolute, index)} · ${image}, ${position}] Shot ${shot}. ${body}`);
      index++;
    }
    if (index !== count) return;
  }
  return lines.join('\n');
}
