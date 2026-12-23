import assert from 'node:assert/strict';
import test from 'node:test';
import films from '../frontend/config/kling-v4-5-preview-reviewed-films.json';
import { getBaseEnginesByCategory } from '../frontend/src/lib/engines';
import { parsePreflightRequestPayload } from '../frontend/app/api/preflight/_lib/preflight-request';
import { buildKlingV45FalRequest } from '../frontend/src/lib/kling-v4-5-preview';
import { buildVideoSettingsFormState, resolveVideoSettingsSnapshot } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-video-settings';
import { buildVideoSettingsSnapshotFromSharedVideo } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-shared-video-snapshot';
import { importPublicRecipeReferences } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-public-recipe-references';
import { buildWorkspacePreflightRequest } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-preflight-request';

const engine = getBaseEnginesByCategory('video').find(row => row.id === 'kling-v4-5-preview')!;
const slots = ['image_url', 'end_image_url'];

for (const [slot, film] of Object.entries(films)) {
  test('Create can reuse the public Kling 4.5 settings and acquire its own references for ' + slot, async () => {
    const mode = film.mode === 'i2v' ? 'i2v' : 't2v';
    const inputs = film.inputs.map((frame, i) => ({
      url: 'https://media.maxvideoai.com/marketing-media/' + film.copyId + '/' + frame.sha256 + '.' + frame.ext,
      kind: 'image', type: 'image/' + frame.ext, name: 'Frame ' + (i + 1), slotId: slots[i], size: 181000,
    }));
    const settings = buildVideoSettingsSnapshotFromSharedVideo({
      id: film.id, engineId: engine.id, prompt: film.prompt, generationMode: mode,
      recreationSnapshot: {
        schemaVersion: 1, surface: 'video', engineId: engine.id, inputMode: mode, prompt: film.prompt,
        core: { audio: true, iterationCount: 1, durationSec: film.durationSec, durationOption: String(film.durationSec),
          resolution: film.resolution, aspectRatio: mode === 't2v' ? film.aspectRatio : null },
        refs: { inputs, imageUrl: inputs[0]?.url ?? null, endImageUrl: inputs[1]?.url ?? null },
      },
    } as Parameters<typeof buildVideoSettingsSnapshotFromSharedVideo>[0]);
    const resolved = resolveVideoSettingsSnapshot(settings, {
      engines: [engine], engineMap: new Map([[engine.id, engine]]), createLocalId: prefix => prefix,
      createFallbackScene: () => ({ id: 's', prompt: '', duration: 5 }),
      createFallbackKlingElement: () => ({ id: 'e', frontal: null, video: null, references: [] }),
    });
    const form = buildVideoSettingsFormState(resolved);
    assert.equal(resolved.mode, mode);
    assert.equal(resolved.prompt, film.prompt);
    assert.equal(form.resolution, '480p');
    assert.equal(form.durationSec, film.durationSec);
    assert.equal(form.audio, true);
    if (mode === 't2v') assert.equal(form.aspectRatio, film.aspectRatio);
    const owned = inputs.map((_, i) => 'https://media.maxvideoai.com/user-assets/visitor/' + i + '.png');
    const imported: string[] = [];
    if (inputs.length) {
      await assert.rejects(importPublicRecipeReferences(resolved, null, () => true), /PUBLIC_REFERENCE_SIGN_IN/);
    }
    const assets = await importPublicRecipeReferences(resolved, async asset => {
      const i = inputs.findIndex(input => input.url === asset.url);
      assert.ok(i >= 0);
      imported.push(asset.url);
      const { width, height } = film.inputs[i];
      return { id: 'ma_test_frame_' + i, url: owned[i], width, height, size: 181000, mime: 'image/png' };
    }, () => true);
    assert.deepEqual(imported.sort(), inputs.map(input => input.url).sort());
    const request = buildWorkspacePreflightRequest({
      form, selectedEngine: engine, submissionMode: mode, effectiveDurationSec: film.durationSec,
      supportsAudioToggle: false, voiceControlEnabled: false, inputAssets: assets.inputAssets ?? {}, memberTier: 'Member',
    });
    const parsed = parsePreflightRequestPayload(request);
    assert.ok(parsed.ok, JSON.stringify(parsed));
    const submitted = buildKlingV45FalRequest({
      engineId: engine.id, mode, prompt: resolved.prompt, durationSec: form.durationSec, resolution: form.resolution,
      inputs: (request.inputs ?? []).map(input => ({ ...input, type: 'image/png', name: 'Frame', size: 181000 })),
      ...(mode === 't2v' ? { aspectRatio: form.aspectRatio } : {}),
    } as Parameters<typeof buildKlingV45FalRequest>[0]);
    assert.equal(submitted.requestBody.start_image_url, owned[0]);
    assert.equal(submitted.requestBody.end_image_url, owned[1]);
    assert.doesNotMatch(JSON.stringify(submitted.requestBody), /marketing-media|draft_id/);
  });
}
