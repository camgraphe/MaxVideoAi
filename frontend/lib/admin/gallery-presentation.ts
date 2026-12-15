import { getAspectRatioFromDimensions, parseAspectRatio } from '@/lib/aspect';
import { curationItemFormat, type CurationDraft, type CurationItem, type CurationOpening } from './playlist-curation';

type Sizing = Pick<CurationItem, 'aspectRatio' | 'outputWidth' | 'outputHeight'>;

/** All media can be previewed, while the four opening slots only accept two specific formats. */
export function galleryMediaFormat(item: Sizing) {
  const size = getAspectRatioFromDimensions(item.outputWidth, item.outputHeight)
    ?? parseAspectRatio(item.aspectRatio?.replace(/\s*([:/])\s*/g, '$1'));
  if (!size) return { label: 'Format inconnu', ratio: 16 / 9 };
  const { width, height } = size;
  const ratio = width / height;
  if (!Number.isFinite(ratio) || ratio <= 0) return { label: 'Format inconnu', ratio: 16 / 9 };
  const openingFormat = curationItemFormat(item);
  if (openingFormat) return { label: openingFormat, ratio };
  let divisor = 1;
  if (Number.isSafeInteger(width) && Number.isSafeInteger(height)) {
    let a = width;
    let b = height;
    while (b) [a, b] = [b, a % b];
    divisor = a;
  }
  const compact = width / divisor <= 50 && height / divisor <= 50;
  return { label: compact ? `${width / divisor}:${height / divisor}` : `${width} × ${height}`, ratio };
}

/** Fill only empty slots from the current ordered selection. No external candidates or writes. */
export function suggestGalleryOpening(draft: CurationDraft, loaded: CurationItem[]): CurationOpening | null {
  const next: CurationOpening = draft.openingIds ? [...draft.openingIds] : ['', '', '', ''];
  if (next.every(Boolean)) return null;
  const formats = new Map(loaded.map(item => [item.id, curationItemFormat(item)]));
  const taken = new Set([...draft.excludedIds, ...next]);
  for (let index = 0; index < next.length; index += 1) {
    const required = index === 1 ? '9:16' : '16:9';
    if (next[index]) {
      if (formats.get(next[index]) !== required || draft.excludedIds.includes(next[index])) return null;
      continue;
    }
    const candidate = draft.orderedIds.find(id => !taken.has(id) && formats.get(id) === required);
    if (!candidate) return null;
    next[index] = candidate;
    taken.add(candidate);
  }
  return new Set(next).size === 4 ? next : null;
}
