import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryMediaFormat, suggestGalleryOpening } from '../frontend/lib/admin/gallery-presentation';
import { curationItemFormat, validateCurationOpening, type CurationDraft, type CurationItem } from '../frontend/lib/admin/playlist-curation';

const video = (id: string, aspectRatio = '16:9'): CurationItem => ({
  id, aspectRatio, engineId: 'demo', engineLabel: null, prompt: '', thumbUrl: null, videoUrl: '/v.mp4', createdAt: '',
});
const items = [video('one'), video('square', '1:1'), video('two'), video('three'), video('portrait', '9:16'), video('other')];
const draft: CurationDraft = { mode: 'manual', orderedIds: items.map(item => item.id), excludedIds: [] };

test('a square or portrait can have a known format and still be ineligible for a fixed slot', () => {
  const measured = { outputWidth: 834, outputHeight: 1112, aspectRatio: '9:16' };
  assert.deepEqual(galleryMediaFormat(measured), { label: '3:4', ratio: 0.75 });
  assert.equal(curationItemFormat(measured), null);
  assert.equal(galleryMediaFormat({ aspectRatio: 'square' }).label, '1:1');
  assert.equal(galleryMediaFormat({ aspectRatio: ' 4 / 5 ' }).label, '4:5');
  assert.equal(galleryMediaFormat({ outputWidth: 1280, outputHeight: 704 }).label, '16:9');
  assert.equal(galleryMediaFormat({ outputWidth: 1278, outputHeight: 968 }).label, '1278 × 968');
  assert.equal(galleryMediaFormat({ aspectRatio: 'bad' }).label, 'Format inconnu');
});

test('one click fills the four formats in gallery order and leaves the original selection unchanged', () => {
  const before = structuredClone(draft);
  const openingIds = suggestGalleryOpening(draft, items.slice().reverse());
  assert.deepEqual(openingIds, ['one', 'portrait', 'two', 'three']);
  validateCurationOpening({ ...draft, openingIds }, items);
  assert.deepEqual(draft, before);
  assert.equal(suggestGalleryOpening({ ...draft, openingIds }, items), null);
});

test('assisted completion keeps explicit choices and never adds excluded, missing or unrelated videos', () => {
  const partial: CurationDraft = { ...draft, openingIds: ['', '', 'one', ''], excludedIds: ['two'] };
  assert.deepEqual(suggestGalleryOpening(partial, items), ['three', 'portrait', 'one', 'other']);
  assert.deepEqual(partial.openingIds, ['', '', 'one', '']);
  assert.equal(suggestGalleryOpening({ ...partial, orderedIds: items.slice(0, 5).map(v => v.id) }, items), null);
  assert.equal(suggestGalleryOpening(partial, items.filter(v => v.id !== 'portrait')), null);
  assert.equal(suggestGalleryOpening({ ...draft, openingIds: ['', 'square', '', ''] }, items), null);
  assert.equal(suggestGalleryOpening({ ...draft, openingIds: ['one', '', 'one', ''] }, items), null);
});

test('the public examples layout promotes the portrait without duplicating media or reordering model pages', async () => {
  const { galleryPreviewOrder } = await import('../frontend/components/admin/playlists/PlacementFirstPage');
  const preview = {
    items, token: '', revision: '',
    effective: {
      catalogLayout: true, total: items.length, currentTotal: items.length, firstPageIds: draft.orderedIds,
      addedCount: 0, removedCount: 0, warnings: [], suppressedSourceSlugs: [], openingFormats: [],
    },
  };
  const page = galleryPreviewOrder(preview);
  assert.deepEqual(page.opening.map(item => item.id), ['one', 'portrait', 'two', 'three']);
  assert.deepEqual(page.rest.map(item => item.id), ['square', 'other']);
  assert.deepEqual(galleryPreviewOrder({ ...preview, items: items.slice(0, -1) }).opening, []);
  const model = galleryPreviewOrder({ ...preview, effective: { ...preview.effective, catalogLayout: false } });
  assert.deepEqual(model.opening, []);
  assert.deepEqual(model.rest.map(item => item.id), draft.orderedIds);
});
