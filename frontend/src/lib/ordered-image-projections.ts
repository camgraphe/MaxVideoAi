// The same asset may occupy multiple numbered slots. Flat URLs and attachments can describe those same slots.
export function mergeOrderedImageProjections(direct: string[], attachments: string[]): string[] {
  const remaining = new Map<string, number>();
  direct.forEach(url => remaining.set(url, (remaining.get(url) ?? 0) + 1));
  return [...direct, ...attachments.filter(url => {
    const count = remaining.get(url) ?? 0;
    if (!count) return true;
    remaining.set(url, count - 1);
    return false;
  })];
}
