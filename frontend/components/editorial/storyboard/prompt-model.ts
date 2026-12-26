import type { EditorialBlock } from '@/lib/editorial/schema';
import labels from './prompt-copy.json';

export type Language = keyof typeof labels;
export type Boards = 1 | 2 | 3;
export type Ratio = '9:16' | '16:9';
export type Prompt = Extract<EditorialBlock, { type: 'prompt' }>;
export type Values = Partial<Record<Slot, string>>;

const slots = ['angles', 'topic', 'action', 'detail', 'reveal', 'finish', 'third-start', 'third-action'] as const;
export type Slot = typeof slots[number];

// Matching positions in the three templates share edits. Time ranges remain literal.
export function promptParts(id: string, template: string) {
  const offset = id === 'second-brief' ? 3 : 0;
  return template.split(/(\[(?!\d+–)[^\]\n]+\])/u).map((text, index) => ({
    text, slot: index % 2 ? slots[offset + (index - 1) / 2] : undefined,
  }));
}

export function promptText(id: string, template: string, values: Values) {
  return promptParts(id, template).map(({ text, slot }) => (slot && values[slot]) || text).join('');
}

export function videoTemplate(base: string, count: Boards, ratio: Ratio, locale: Language) {
  const c = labels[locale];
  const [head, character, ...cut] = base.split('\n\n');
  const intro = count === 1 ? c.first : count === 3 ? c.thirdHead : head;
  const direction = count === 1 ? character : [character, ...cut].join('\n\n');
  return intro.replace('9:16', ratio) + '\n\n' + direction + (count === 3 ? '\n' + c.third : '');
}

export function timingRows(count: Boards, locale: Language, original: string[][]) {
  if (count === 2) return original;
  const rows = count === 1
    ? [[0, 2, 1, 1, 1], [2, 3.5, 1, 2, 2], [3.5, 5, 1, 3, 3]]
    : [[18, 20, 2, 6, 12], [20, 22, 3, 1, 13], [22, 23.5, 3, 2, 14]];
  const number = (n: number) => locale === 'en' ? String(n) : String(n).replace('.', ',');
  return rows.map(([start, end, image, panel, shot]) => [
    number(start) + '–' + number(end) + ' s', labels[locale].imageLabel + ' ' + image, String(panel), String(shot),
  ]);
}

export function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
