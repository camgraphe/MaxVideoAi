import type { CurationDraft } from './playlist-curation';

/** Both the keyboard controls and drag/drop edit display order, not stored rank. */
export function movePlaylistItem<T extends { videoId: string }>(items: T[], videoId: string, offset: number): T[] {
  const from = items.findIndex((item) => item.videoId === videoId);
  const to = Math.max(0, Math.min(items.length - 1, from + offset));
  if (from < 0 || from === to) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export const SELECTION_WINDOW = 48;
export type Placement = { edge: 'first' | 'last' } | { edge: 'before' | 'after'; anchor: string };

export function galleryTail(draft: CurationDraft, opening: readonly string[]) {
  return draft.orderedIds.filter(id => !opening.includes(id));
}

/** The order belongs to the whole destination. A window of loaded posters is never an order. */
export function placeVideos(
  draft: CurationDraft,
  opening: readonly string[],
  ids: readonly string[],
  target: Placement,
  intent: 'insert' | 'move',
): CurationDraft {
  const blocked = new Set([...draft.excludedIds, ...opening]);
  const tail = galleryTail(draft, opening);
  const known = new Set(tail);
  const picked = new Set(ids.filter(id => id && !blocked.has(id)));
  // A move preserves the gallery order, an insertion preserves the order of the clicks.
  const batch = intent === 'move' ? tail.filter(id => picked.has(id)) : [...picked].filter(id => !known.has(id));
  if (!batch.length) return draft;
  const moving = new Set(batch);
  const remaining = tail.filter(id => !moving.has(id));
  let index = target.edge === 'last' ? remaining.length : 0;
  if ('anchor' in target) {
    const anchorIndex = remaining.indexOf(target.anchor);
    if (anchorIndex < 0) return draft;
    index = anchorIndex + (target.edge === 'after' ? 1 : 0);
  }
  remaining.splice(index, 0, ...batch);
  return replaceGalleryTail(draft, opening, remaining);
}

/** Keep legacy slots and any explicit opening IDs also stored in the ordered list. */
export function replaceGalleryTail(draft: CurationDraft, opening: readonly string[], tail: string[]): CurationDraft {
  let index = 0;
  const orderedIds: string[] = [];
  for (const id of draft.orderedIds) {
    if (opening.includes(id)) orderedIds.push(id);
    else if (index < tail.length) orderedIds.push(tail[index++]);
  }
  return { ...draft, orderedIds: orderedIds.concat(tail.slice(index)) };
}

export function sameDraft(a: CurationDraft, b: CurationDraft) {
  const equal = (x: string[], y: string[]) => x === y || (x.length === y.length && x.every((id, i) => y[i] === id));
  return a === b || (a.mode === b.mode && equal(a.orderedIds, b.orderedIds)
    && equal(a.excludedIds, b.excludedIds) && equal(a.openingIds ?? [], b.openingIds ?? []));
}

export function newHistory(draft: CurationDraft) {
  return { draft, past: [] as CurationDraft[], future: [] as CurationDraft[] };
}

type Edit = { type: 'edit' | 'reset'; draft: CurationDraft } | { type: 'undo' | 'redo' };
export function editHistory(state: ReturnType<typeof newHistory>, action: Edit) {
  const { draft, past, future } = state;
  switch (action.type) {
    case 'reset': return newHistory(action.draft);
    case 'edit':
      return sameDraft(draft, action.draft) ? state : {
        draft: action.draft, past: [...past.slice(-49), draft], future: [],
      };
    case 'undo':
      return past.length ? { draft: past[past.length - 1], past: past.slice(0, -1), future: [draft, ...future] } : state;
    case 'redo':
      return future.length ? { draft: future[0], past: [...past, draft], future: future.slice(1) } : state;
  }
}
