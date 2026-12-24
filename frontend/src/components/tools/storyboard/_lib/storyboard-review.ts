export type ReviewedVideoPrompt = { base: string; text: string };

// Recognize only the numbered line openings written by Storyboard Maker.
// Clocks in dialogue, scene notes and free-form prompts belong to the author.
const RANGE = /^\[\d+(?:\.\d)?–\d+(?:\.\d)? s( · panel \d+, row \d+ col \d+)?\]/gm;

function headers(value: string) {
  return Array.from(value.matchAll(RANGE), match => ({ text: match[0], location: match[1] }));
}

/** Chat replacements must preserve each clock and its exact corresponding cell.
 * A partially detached draft can still be edited manually. It cannot grant Milo
 * permission to overwrite the rest of the film. */
export function matchesStoryboardClock(base: string, proposal: string, count: number, selected: number[]) {
  const opening = headers(base);
  const review = headers(proposal);
  const rows = (value: string) => value.split(/\r?\n/).filter(line => /^\s*\[\d/.test(line));
  const before = rows(base);
  const after = rows(proposal);
  return opening.length === count && review.length === count && before.length === count && after.length === count &&
    opening.every((header, i) => header.text === review[i].text && after[i].slice(header.text.length).trim() &&
      (!selected.length || selected.includes(i + 1) || before[i] === after[i]));
}

export function reviewStoryboardPrompt(edited: ReviewedVideoPrompt | undefined, suggested: string, count: number, changingModel = false) {
  if (!edited || edited.base === edited.text || edited.text === suggested) {
    return { prompt: suggested, timingLinked: true };
  }
  const original = headers(edited.base);
  const review = headers(edited.text);
  const current = headers(suggested);
  if (original.length !== count || review.length !== count || current.length !== count ||
      original.some((label, index) => label.text !== review[index].text || (!changingModel && label.location !== current[index].location))) {
    return { prompt: edited.text, timingLinked: false };
  }
  const updated = edited.text.split('\n');
  // Replace only the generated instructions. Model-specific attachment names,
  // full-screen directions and the first-frame duration belong to the preset.
  // An author who rewrote that block keeps their custom text.
  function instructions(source: string) {
    return source.split('\n').filter((_, index, lines) => index < lines.findIndex(row =>
      row.startsWith('[') || /^(Subject summary|Action summary|Dialogue\/audio summary): /.test(row)));
  }
  const oldIntro = instructions(edited.base);
  const newIntro = instructions(suggested);
  if (oldIntro.length && oldIntro.every((line, i) => line === updated[i])) {
    updated.splice(0, oldIntro.length, ...newIntro);
  }
  // Refresh generated scene summaries only while their original wording is
  // intact. A typed replacement or a deleted summary stays the author's.
  for (const prefix of ['Subject summary: ', 'Action summary: ', 'Dialogue/audio summary: ']) {
    const old = edited.base.split('\n').find(line => line.startsWith(prefix));
    const replacement = suggested.split('\n').find(line => line.startsWith(prefix));
    if (old === replacement) continue;
    if (old) {
      const row = updated.indexOf(old);
      if (row !== -1) updated.splice(row, 1, ...(replacement ? [replacement] : []));
    } else if (replacement && !updated.some(line => line.startsWith(prefix))) {
      const row = updated.findIndex(line => line.startsWith(original[0].text));
      if (row !== -1) updated.splice(row, 0, replacement);
    }
  }
  let index = 0;
  const rows = (value: string) => value.split('\n').filter(line => /^\[\d+(?:\.\d)?–/.test(line));
  const before = rows(edited.base);
  const next = rows(suggested);
  // Retiming and a new voice line can arrive together. Replace fields that
  // still match the old suggestion. Leave the author's directions untouched.
  const prompt = updated.map(line => {
    const i = index;
    if (i >= count || !line.startsWith(original[i].text)) return line;
    index++;
    if (line === before[i]) return next[i];
    const previousAudio = before[i].match(/ Audio: .+$/)?.[0] ?? '';
    const newAudio = next[i].match(/ Audio: .+$/)?.[0] ?? '';
    const body = line.slice(original[i].text.length);
    if (previousAudio !== newAudio && (!previousAudio || body.includes(previousAudio))) {
      return current[i].text + (previousAudio ? body.replace(previousAudio, () => newAudio) : body + newAudio);
    }
    return current[i].text + body;
  }).join('\n');
  return { prompt, timingLinked: true };
}
