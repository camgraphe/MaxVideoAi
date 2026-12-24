import { storyboardCueSchema, type StoryboardCues } from '@/lib/storyboard-script';
import { parseShotList } from './storyboard-milo';
import { matchesStoryboardClock } from './storyboard-review';

type Draft = {
  count: number;
  selected: number[];
  directions: string[];
  cues?: StoryboardCues;
  prompt?: string;
};

/** A Milo suggestion is data for the current editor. Applying one never
 * submits a render. Only exact timed prompts can replace the linked prompt. */
export function readStoryboardSuggestion(text: string, draft: Draft) {
  const { count, selected, directions, prompt } = draft;
  if (prompt && /^\[\d+(?:\.\d)?–/m.test(text)) {
    if (text.length > 2400 || !matchesStoryboardClock(prompt, text, count, selected)) return null;
    return { type: 'prompt' as const, prompt: text };
  }
  const lines: string[] = [];
  const voices = new Set<number>();
  const cues = Array.from({ length: count }, (_, i) => draft.cues?.[i] ?? null);
  const allowed = (n: number) => !selected.length || selected.includes(n);
  for (const raw of text.trim().split(/\r?\n/)) {
    const row = raw.trim();
    if (!row) continue;
    const silence = /^SILENCE\s+([1-8])$/i.exec(row);
    if (silence) {
      const n = Number(silence[1]);
      if (n > count || voices.has(n) || !allowed(n)) return null;
      voices.add(n);
      cues[n - 1] = { silent: true, speaker: '', line: '', sound: '' };
      continue;
    }
    if (!/^AUDIO\s/i.test(row)) { lines.push(row); continue; }
    const parts = row.split('|').map(s => s.trim());
    const n = Number(/^AUDIO\s+([1-8])$/i.exec(parts[0])?.[1]);
    if (parts.length !== 4 || (parts[1] && !parts[2]) || !(n > 0 && n <= count) || voices.has(n) || !allowed(n)) return null;
    const cue = storyboardCueSchema.safeParse({ speaker: parts[1], line: parts[2], sound: parts[3], silent: false });
    if (!cue.success) return null;
    voices.add(n);
    cues[n - 1] = cue.data;
  }
  // A scoped answer needn't invent filler for the other empty cells. Also
  // accept complete lists from earlier conversations, fenced to this selection.
  const textRows = lines.join('\n');
  const scoped = lines.length && selected.length ? parseShotList(textRows, count, selected) : null;
  const plan = scoped ?? (lines.length ? parseShotList(textRows, count) : null);
  if (!plan && (lines.length || !voices.size)) return null;
  const changed: number[] = [];
  const next = Array.from({ length: count }, (_, i) => {
    const current = directions[i]?.trim() ?? '';
    if (!plan || !allowed(i + 1)) return current;
    const proposed = plan[scoped ? selected.indexOf(i + 1) : i];
    if (proposed === current) return current;
    changed.push(i + 1);
    return proposed;
  });
  return { type: 'plan' as const, directions: next, changed, voices: [...voices], cues };
}
