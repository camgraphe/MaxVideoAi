import assert from 'node:assert/strict';
import test from 'node:test';
import { movePlaylistItem } from '../frontend/lib/admin/playlist-order';
import { moveCurationIdToPosition } from '../frontend/lib/admin/playlist-curation';
import type { CurationDraft, CurationOpening } from '../frontend/lib/admin/playlist-curation';
import { editHistory, galleryTail, newHistory, placeVideos, sameDraft } from '../frontend/lib/admin/playlist-order';

test('global curation move preserves all 145 IDs across hydration windows', () => {
  const original = Array.from({ length: 145 }, (_, index) => `video-${index + 1}`);
  const moved = moveCurationIdToPosition(original, 'video-1', 100);
  assert.equal(moved.length, 145);
  assert.equal(moved[99], 'video-1');
  assert.equal(moved[0], 'video-2');
  assert.equal(moved[144], 'video-145');
  assert.deepEqual(original.slice(0, 2), ['video-1', 'video-2']);
  assert.equal(moveCurationIdToPosition(original, 'absent', 100), original);
});
test('keyboard movement preserves identities and metadata without mutating the saved order', () => {
  const saved = [
    { videoId: 'a', pinned: true },
    { videoId: 'b', pinned: false },
    { videoId: 'c', pinned: false },
  ];
  const moved = movePlaylistItem(saved, 'b', -1);
  assert.deepEqual(
    moved.map((item) => item.videoId),
    ['b', 'a', 'c']
  );
  assert.equal(moved[1], saved[0]);
  assert.deepEqual(
    saved.map((item) => item.videoId),
    ['a', 'b', 'c']
  );
  assert.equal(movePlaylistItem(saved, 'a', -1), saved);
  assert.equal(movePlaylistItem(saved, 'absent', 1), saved);
});

const cover: CurationOpening = ['lead', 'portrait', 'right', 'lower'];
const ids = Array.from({ length: 280 }, (_, n) => 'v' + (n + 1));
const draft: CurationDraft = { mode: 'hybrid', openingIds: cover, orderedIds: ids, excludedIds: ['excluded'] };

test('new video batches appear directly below the cover in click order without duplicating selected, excluded or opening videos', () => {
  for (const linked of [true, false]) {
    const source = linked ? { ...draft, orderedIds: [...cover, ...ids] } : draft;
    const result = placeVideos(source, cover, ['new-b', 'v279', 'excluded', 'lead', 'new-a', 'new-b'], { edge: 'first' }, 'insert');
    assert.deepEqual(result, { ...source, orderedIds: [...(linked ? cover : []), 'new-b', 'new-a', ...ids] });
    assert.equal(result.openingIds, source.openingIds);
    assert.deepEqual(galleryTail(source, cover), ids);
  }
});

test('legacy implicit opening is protected and moving across six pages never drops unloaded IDs', () => {
  const source = { ...draft, openingIds: null, orderedIds: [...cover, ...ids] };
  const moved = placeVideos(source, cover, ['v280', 'v49', 'v50', 'portrait', 'stale'], { edge: 'before', anchor: 'v2' }, 'move');
  assert.deepEqual(moved.orderedIds.slice(0, 9), [...cover, 'v1', 'v49', 'v50', 'v280', 'v2']);
  assert.deepEqual(new Set(moved.orderedIds), new Set(source.orderedIds));
  assert.equal(moved.orderedIds.length, 284);
  const add = placeVideos(moved, cover, ['new'], { edge: 'after', anchor: 'v279' }, 'insert');
  assert.equal(add.orderedIds.at(-1), 'new');
  assert.equal(placeVideos(moved, cover, ['v49'], { edge: 'last' }, 'move').orderedIds.at(-1), 'v49');
  for (const anchor of ['unknown', 'v49', 'portrait']) {
    assert.equal(placeVideos(moved, cover, ['v49'], { edge: 'before', anchor }, 'move'), moved);
  }
});

test('undo, redo, branching and reload preserve the complete draft and clear stale history', () => {
  const result = placeVideos(draft, cover, ['new'], { edge: 'first' }, 'insert');
  const start = editHistory(newHistory(draft), { type: 'edit', draft: result });
  const undone = editHistory(start, { type: 'undo' });
  assert.equal(undone.draft, draft);
  assert.deepEqual(editHistory(undone, { type: 'redo' }), start);
  assert.equal(editHistory(undone, { type: 'edit', draft: { ...draft } }), undone);
  const changed = editHistory(undone, { type: 'edit', draft: { ...draft, mode: 'manual' } });
  assert.equal(editHistory(changed, { type: 'redo' }), changed);
  assert.deepEqual(editHistory(changed, { type: 'reset', draft: result }), newHistory(result));
  assert.ok(!sameDraft(draft, result));
});
