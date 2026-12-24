import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultCharacterBuilderState } from '../frontend/src/lib/character-builder';
import { applyCharacterInspiration, CHARACTER_INSPIRATIONS } from '../frontend/src/components/tools/character-builder/_lib/character-studio-state';
import { guestCharacterChoices, parseGuestCharacter, resumeGuestCharacter, guestRecastChoices, parseGuestRecast } from '../frontend/src/components/tools/character-builder/_lib/character-guest-settings';
import { parseGuestAngle } from '../frontend/src/components/tools/angle/_lib/angle-guest-settings';

test('Character returns only public authoring choices, and never overwrites an existing account draft', () => {
  const clean = createDefaultCharacterBuilderState();
  assert.equal(guestCharacterChoices(clean), null);
  for (const { name } of CHARACTER_INSPIRATIONS) {
    const current = applyCharacterInspiration(clean, name);
    const selection = guestCharacterChoices(current);
    const parsed = parseGuestCharacter(JSON.parse(JSON.stringify(selection)));
    assert.ok(parsed, name);
    assert.deepEqual(resumeGuestCharacter(clean, parsed).traits, current.traits);
    const existing = { ...clean, advancedNotes: 'Keep my private direction' };
    assert.equal(resumeGuestCharacter(existing, parsed), existing);
    for (const invalid of [{ characterId: '4' }, { referenceImages: [] }, { pendingRuns: ['run'] }, { quoteId: 'old-quote' },
      { traits: { ageRange: { value: 'bad-value', source: 'manual' } } }]) {
      assert.equal(parseGuestCharacter({ ...selection, ...invalid }), null);
    }
    assert.equal(guestCharacterChoices({ ...current, characterId: '3' }), null);
  }
});

test('Recast can carry text, length and framing but no files, identity, links or purchase tokens', () => {
  const local = {
    version: 1, prompt: 'Hold the close-up', dialogue: 'Sing with me!', method: 'match',
    manualSeconds: 30, aspectRatio: '16:9', resolution: '1080p', portrait: { url: 'https://private.invalid/', name: 'portrait' },
    product: null, audio: null, video: null,
  } as const;
  const settings = guestRecastChoices(local);
  assert.deepEqual(parseGuestRecast(settings), settings);
  assert.equal(parseGuestRecast(local), null);
  assert.ok(!JSON.stringify(settings).includes('private'));
  for (const extra of [{ video: {} }, { price: 10 }, { id: 'media_id' }, { confirmed: true }, { manualSeconds: 31 },
    { method: 'unverified' }, { prompt: 'a'.repeat(2001) }]) assert.equal(parseGuestRecast({ ...settings, ...extra }), null);
});

test('Angle only restores validated controls, including safe and four-view limits', () => {
  const camera = { engineId: 'qwen-multiple-angles', params: { rotation: 315, tilt: 5, zoom: 1.2 }, safeMode: false, generateBestAngles: false };
  assert.deepEqual(parseGuestAngle(camera), camera);
  assert.equal(parseGuestAngle({ ...camera, generateBestAngles: true })?.params.tilt, 0);
  assert.equal(parseGuestAngle({ ...camera, safeMode: true, params: { ...camera.params, zoom: 9 } })?.params.zoom, 3);
  for (const extra of [{ params: { ...camera.params, zoom: 17 } }, { result: true }, { sourceImage: {} },
    { engineId: 'unlisted' }, { userId: 'old' }]) assert.equal(parseGuestAngle({ ...camera, ...extra }), null);
});
