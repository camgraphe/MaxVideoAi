import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { plannedShots, type Shot } from './shot-list';
import { planningPrice } from './planning-price';

export const revision = 'seedance-26/cinema-v2';
const technicalRevision = 'seedance-26/benchmark-v1';

// The standard benchmark has its own file, revision, choices and cost total.
export function makeShotBook(technical = false) {
  const shots = plannedShots().filter(shot => (shot.category === 'score') === technical).map(shot => ({ ...shot, price: planningPrice(shot) }));
  const digest = createHash('sha256').update(JSON.stringify(shots)).digest('hex');
  // Newest compatible export first. Prices always come from the current book.
  // Only the unfilmed phone call changed language. Never inherit approval for it.
  const englishDialogueEdition = 'd1553ced3ec6a03460fabc4f6194cbcfc28be42dace5156bac60faca267bc0b3';
  const prior: Record<string, string[]> = {
    [englishDialogueEdition]: [
      'd49ec3b1a7afc0ae1b26de779c65259037f53590ecfdc458c46413e3e3da100e',
      '6425c3618b75fb42ab39ca92303a4249303c4877301fdff6169cc9783bf987a5',
      'edee5e967e078e72b5bef13b4f35045012c45061644f8dc06c73aafc15cae269',
      '6685d6e6111df12a6cdb1d3e0c393ea4a073e6d9851e8482c0af898d60cb9420',
    ],
    '0f1ffc638fe6fdcff209f7eb4668d6ad87421307b0f426874461be0dee91bb0e': [
      '0947d867cb8f037430106755717ce298d023d908ecb67aae9c3289b88d767331',
      '4028f76ae21b363164d174bb966d06a80dda44556ef548661f4886a2a1e3c382',
    ],
  };
  const previousPrompts: Record<string, string> = {};
  if (digest === englishDialogueEdition) {
    // Match only the untouched earlier text. A reviewer's own edits must survive import.
    previousPrompts.downbeat = shots.find(shot => shot.id === 'downbeat')!.prompt.replace(
      'She speaks one line in natural American English, lips precisely matching, in a daughter’s slightly embarrassed low voice. “Mom, I’m working.”',
      'One brief, very natural line in European French, lips precisely matching, a daughter\'s slightly embarrassed low voice: “Maman, je travaille.”',
    );
  }
  return { revision: technical ? technicalRevision : revision, digest, compatibleDigests: prior[digest] ?? [], previousPrompts, shots };
}

const decision = z.object({
  id: z.string().min(1), status: z.enum(['pending', 'keep', 'edit', 'skip']),
  prompt: z.string(), note: z.string().max(2000),
}).strict();
const schema = z.object({ revision: z.enum([revision, technicalRevision]), digest: z.string(), entries: z.array(decision) }).strict();

export function readSelection(input: unknown, book = makeShotBook()) {
  const parsed = schema.parse(input);
  const items = new Map(parsed.entries.map(d => [d.id, d]));
  if (parsed.revision !== book.revision || (parsed.digest !== book.digest && !book.compatibleDigests.includes(parsed.digest)) || items.size !== book.shots.length || parsed.entries.length !== items.size) {
    throw new Error('Review version mismatch');
  }
  const approved: Shot[] = [];
  for (const shot of book.shots) {
    const item = items.get(shot.id);
    if (!item || (shot.category === 'score' && shot.prompt !== item.prompt)) throw new Error('Review mismatch ' + shot.id);
    if (item.status !== 'keep') continue;
    if (parsed.digest !== book.digest && Object.hasOwn(book.previousPrompts, shot.id)) {
      throw new Error('Review changed prompt ' + shot.id);
    }
    if (!item.prompt.trim() || shot.requires.some(id => items.get(id)?.status !== 'keep')) throw new Error('Review inputs ' + shot.id);
    const twin = shot.twin && items.get(shot.twin);
    if (twin && twin.status === 'keep' && twin.prompt.trim() !== item.prompt.trim()) throw new Error('Comparison prompts differ');
    if (!shot.price && shot.category !== 'later') continue;
    // Keep ownership, settings and rates from the repository. Discard reviewer notes and file metadata.
    approved.push({ ...shot, prompt: item.prompt.trim() });
  }
  return approved;
}

/** Called only after checking the local owner. An unreadable selection never falls back to default briefs. */
export function readLocalSelection(path = process.env.SEEDANCE_26_REVIEW_FILE) {
  if (!path) return null;
  if (!isAbsolute(path) || !path.endsWith('.json') || process.env.VERCEL || process.env.VERCEL_ENV) throw new Error('Local review required');
  const info = statSync(path);
  if (!info.isFile() || info.size > 1_000_000) throw new Error('Invalid review file');
  const input: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const technical = !!input && typeof input === 'object' && 'revision' in input && input.revision === technicalRevision;
  return readSelection(input, makeShotBook(technical));
}
