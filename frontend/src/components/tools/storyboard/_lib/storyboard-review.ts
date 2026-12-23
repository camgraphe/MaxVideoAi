export type ReviewedVideoPrompt = { base: string; text: string };

// Recognize only the numbered line openings written by Storyboard Studio.
// Clocks in dialogue, scene notes and free-form prompts belong to the author.
const RANGE = /^\[\d+(?:\.\d)?–\d+(?:\.\d)? s( · panel \d+, row \d+ col \d+)?\]/gm;

function headers(value: string) {
  return Array.from(value.matchAll(RANGE), match => ({ text: match[0], location: match[1] }));
}

export function reviewStoryboardPrompt(edited: ReviewedVideoPrompt | undefined, suggested: string, count: number) {
  if (!edited || edited.base === edited.text || edited.text === suggested) {
    return { prompt: suggested, timingLinked: true };
  }
  const original = headers(edited.base);
  const review = headers(edited.text);
  const current = headers(suggested);
  if (original.length !== count || review.length !== count || current.length !== count ||
      original.some((label, index) => label.text !== review[index].text || label.location !== current[index].location)) {
    return { prompt: edited.text, timingLinked: false };
  }
  let index = 0;
  const prompt = edited.text.replace(RANGE, () => current[index++].text);
  return { prompt, timingLinked: true };
}
