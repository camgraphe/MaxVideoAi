import { getHappyWanMediaSlots, HAPPYWAN_MAX_REFERENCES, isHappyWanMode } from '@/lib/happywan';
import { ownedMediaStorageKeyForUrl } from './storage-read';

const referenceFormats = {
  'image/png': { kind: 'image', maxSize: 20 * 1024 * 1024 },
  'image/jpeg': { kind: 'image', maxSize: 20 * 1024 * 1024 },
  'image/webp': { kind: 'image', maxSize: 20 * 1024 * 1024 },
  'video/mp4': { kind: 'video', maxSize: 100 * 1024 * 1024 },
  'audio/mpeg': { kind: 'audio', maxSize: 15 * 1024 * 1024 },
  'audio/wav': { kind: 'audio', maxSize: 15 * 1024 * 1024 },
  'audio/x-wav': { kind: 'audio', maxSize: 15 * 1024 * 1024 },
} as const;

type ReferenceMime = keyof typeof referenceFormats;
export type HappyWanReviewReference = {
  part: string;
  key: string;
  slotId: string;
  kind: (typeof referenceFormats)[ReferenceMime]['kind'];
  mime: ReferenceMime;
  size: number;
  durationSec: number | null;
};

type RecordedReference = { index: number; slotId: string; kind: string; mime: string; size: number; url: string; durationSec: unknown };

export function happyWanReviewReferenceFormat(mime: string) {
  return Object.hasOwn(referenceFormats, mime) ? referenceFormats[mime as ReferenceMime] : null;
}

export function isHappyWanReviewReferencePart(part: string) {
  const index = part.match(/^reference-(0|[1-9]\d?)$/)?.[1];
  return index !== undefined && Number(index) < HAPPYWAN_MAX_REFERENCES;
}

/** The database has matched each row to the exact ready input and the same owner. */
export function resolveHappyWanReviewReferences(input: RecordedReference[] | null, mode: string | null, userId: string) {
  if (!input?.length || !mode || !isHappyWanMode(mode) || 'field' in getHappyWanMediaSlots(mode, input)) return [];
  return input.flatMap((reference): HappyWanReviewReference[] => {
    const part = `reference-${reference.index}`;
    const format = happyWanReviewReferenceFormat(reference.mime);
    const key = ownedMediaStorageKeyForUrl({ url: reference.url, userId });
    if (!isHappyWanReviewReferencePart(part) || !key || !format || format.kind !== reference.kind
      || !Number.isSafeInteger(reference.size) || reference.size <= 0 || reference.size > format.maxSize) return [];
    const durationSec = typeof reference.durationSec === 'number' && Number.isFinite(reference.durationSec) && reference.durationSec > 0
      ? reference.durationSec : null;
    return [{ part, key, slotId: reference.slotId, kind: format.kind, mime: reference.mime as ReferenceMime, size: reference.size, durationSec }];
  });
}
