import assert from 'node:assert/strict';
import test from 'node:test';
import { statSync } from 'node:fs';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { getMediaInputEligibility } from '../frontend/lib/media-input-eligibility';
import { identifiedStoryboardSample, sampleFromHandoff, storyboardSampleSheet } from '../frontend/lib/storyboard-sample-sheet';
import { storyboardVideoResolution, STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION, storyboardHasNativeSound, getStoryboardDestination } from '../frontend/lib/storyboard-destinations';
import { buildStoryboardGeneratorHandoff, buildStoryboardGeneratorHandoffUrl, parseStoryboardGeneratorHandoff } from '../frontend/lib/storyboard-generator-handoff';
import { buildWorkspaceStoryboardHandoffState } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-storyboard-handoff';

const engines = listFalEngines().map(({ engine }) => engine);
const board = {
  imageUrl: 'https://media.example/board.png', thumbUrl: 'https://media.example/thumb.webp',
  startFrameImageUrl: 'https://media.example/opening.png', startFrameJobId: 'opening',
  subject: 'Courier at the station', directions: ['Track the yellow coat', 'Cut to the train'],
  dialogue: 'Wait!', durationSec: 10, frameCount: 6, orientation: 'landscape',
} as const;

for (const destination of STORYBOARD_DESTINATIONS) {
  test(`Storyboard can open every format with an original reference in ${destination.id}`, () => {
    const engine = engines.find((entry) => entry.id === destination.id);
    assert.ok(engine);
    assert.equal(getRuntimeModelById(destination.id)?.publication.app.published, true, 'the workspace must offer this model publicly');
    assert.equal(engine.status, 'live');
    assert.equal(engine.availability, 'available');
    assert.equal(engine.label, destination.label);
    for (const orientation of ['portrait', 'landscape'] as const) {
      for (const [durationSec, frameCount] of [[6, 4], [10, 6], [15, 8]]) {
        const payload = buildStoryboardGeneratorHandoff({
          ...board, directions: [...board.directions], targetModel: destination.id, orientation, durationSec, frameCount,
        });
        const restored = parseStoryboardGeneratorHandoff(JSON.stringify(payload));
        assert.ok(restored);
        const { form, inputAssets, prompt } = buildWorkspaceStoryboardHandoffState(restored, engines, null);
        assert.equal(form.mode, 'ref2v');
        assert.equal(form.engineId, engine.id);
        assert.equal(form.durationSec, durationSec);
        assert.equal(form.aspectRatio, orientation === 'portrait' ? '9:16' : '16:9');
        assert.equal(inputAssets[destination.field]?.[0]?.url, board.imageUrl);
        assert.equal(inputAssets[destination.field]?.[0]?.previewUrl, board.thumbUrl);
        assert.equal(inputAssets.image_url?.[0]?.url, destination.opening ? board.startFrameImageUrl : undefined);
        assert.ok(prompt.includes(destination.cue));
        assert.match(prompt, /Track the yellow coat/);
        assert.match(prompt, /Wait!/);
        const boardOnly = buildStoryboardGeneratorHandoff({ ...payload, startFrameImageUrl: null, orientation });
        assert.deepEqual(Object.keys(buildWorkspaceStoryboardHandoffState(boardOnly, engines, null).inputAssets), [destination.field]);
      }
    }
  });
}

test('sound direction follows the actual video form and no switch is offered on native-only models', () => {
  for (const destination of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const engine = engines.find(row => row.id === destination.id)!;
    assert.equal(storyboardHasNativeSound(destination.id), engine.modeCaps?.[destination.mode]?.audioToggle === false);
    if (storyboardHasNativeSound(destination.id)) continue;
    for (const requested of [true, false]) {
      const transfer = buildStoryboardGeneratorHandoff({
        ...board, directions: [], targetModel: destination.id, dialogue: requested ? 'Silent' : 'Hello!',
        generateAudio: requested,
      });
      const restored = parseStoryboardGeneratorHandoff(JSON.stringify(transfer))!;
      assert.equal(restored.audioEnabled, requested);
      assert.equal(buildWorkspaceStoryboardHandoffState(restored, engines, null).form.audio, requested);
    }
  }
});

test('mismatched destination, slot, engine, opening or unavailable mode cannot silently turn into another video task', () => {
  assert.equal(getStoryboardDestination('kling-v4-5-preview'), undefined);
  const original = buildStoryboardGeneratorHandoff({ ...board, directions: [], targetModel: 'happywan' });
  for (const tampered of [
    { engineId: 'kling-v4' }, { targetModel: 'wan-3' }, { referenceFieldId: 'image_urls' },
    { startFrameImageUrl: board.startFrameImageUrl, startFrameFieldId: 'image_url' }, { mode: 'i2v' },
  ]) assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...original, ...tampered })), null);
  const engine = engines.find(({ id }) => id === original.engineId)!;
  assert.throws(() => buildWorkspaceStoryboardHandoffState(original, [{ ...engine, modes: ['i2v'] }], null));
});

test('all eight shots and speech survive long briefs on every destination', () => {
  for (const { id } of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const prompt = buildStoryboardGeneratorHandoff({
      ...board, targetModel: id, subject: 'Café. '.repeat(400), action: 'Look around. '.repeat(200),
      directions: Array.from({ length: 8 }, (_, i) => `Frame ${i + 1} ` + '動'.repeat(220)),
      dialogue: '« Ne pars pas ! » ' + 'She keeps running. '.repeat(80), frameCount: 8,
    }).prompt;
    assert.ok(prompt.length <= 2400);
    for (let i = 1; i <= 8; i++) assert.ok(prompt.includes(`Shot ${i}. Frame ${i}`));
    assert.match(prompt, /« Ne pars pas ! »/);
    assert.match(prompt, /Look around/);
    assert.match(prompt, /Café/);
  }
});

test('localised sound directions distinguish silence, direct speech and sound design', () => {
  const audible = (dialogue: string) => buildStoryboardGeneratorHandoff({
    ...board, directions: [], targetModel: 'happywan', dialogue,
  }).audioEnabled;
  for (const dialogue of ['Sans son', 'Pas de dialogue.', 'Sin sonido.', 'Sin diálogo', 'No audio.']) {
    assert.equal(audible(dialogue), false, dialogue);
  }
  for (const dialogue of ['Sans dialogue, bruit de pluie', 'Sin diálogo, solo música', 'No speech. Ambient rain.',
    'Elle parle face caméra, sans voix off.', 'Habla a cámara, sin voz en off.']) {
    assert.equal(audible(dialogue), true, dialogue);
  }
});

test('the preview and video handoff honour the last board revision without a first frame on an incompatible engine', async () => {
  const { buildStoryboardGeneratorPrompt, extractStoryboardGeneratorDraftFromPrompt } = await import('../frontend/lib/storyboard-generator-handoff');
  const { storyboardSnapshot, storyboardRevisionPrompt } = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-revision');
  const scene = storyboardSnapshot({ ...board, directions: [...board.directions] }, false);
  const edit = storyboardRevisionPrompt(scene, 'Give the courier a red coat.\nUse a blue train.');
  const restored = storyboardSnapshot(extractStoryboardGeneratorDraftFromPrompt(edit), false);
  assert.deepEqual(restored.directions.slice(0, 2), [...board.directions]);
  for (const { id, opening } of STORYBOARD_DESTINATIONS) {
    const draft = { ...board, ...restored, targetModel: id };
    const preview = buildStoryboardGeneratorPrompt(draft);
    assert.equal(preview, buildStoryboardGeneratorHandoff(draft).prompt);
    assert.match(preview, /Give the courier a red coat\. Use a blue train/);
    assert.equal(preview.includes('attached clean first frame'), opening);
  }
});

const opening = {
  ...board, jobId: 'sheet', directions: [...board.directions], targetModel: STORYBOARD_OPENING_DESTINATION.id,
  startFrameRef: { type: 'job-output', jobId: 'opening', outputId: 'output-a', kind: 'image' },
  startFrameThumbUrl: 'https://media.example/first.webp', startFrameWidth: 2048, startFrameHeight: 1152,
} as const;

test('Kling 4.5 imports the separate opening and the written shot list without ever attaching the grid', () => {
  const engine = engines.find((entry) => entry.id === opening.targetModel);
  assert.equal(engine?.label, STORYBOARD_OPENING_DESTINATION.label);
  assert.equal(engine?.availability, 'available');
  assert.equal(engine.status, 'live');
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const [durationSec, frameCount] of [[6, 4], [10, 6], [15, 8]]) {
      const [width, height] = orientation === 'portrait' ? [1152, 2048] : [2048, 1152];
      const options = { ...opening, orientation, durationSec, frameCount, startFrameWidth: width, startFrameHeight: height };
      const raw = JSON.stringify(buildStoryboardGeneratorHandoff(options));
      assert.ok(!raw.includes(board.imageUrl) && !raw.includes(board.thumbUrl));
      const handoff = parseStoryboardGeneratorHandoff(raw);
      assert.ok(handoff);
      assert.equal(handoff.version, 2);
      assert.equal(buildStoryboardGeneratorHandoffUrl(handoff), '/app?engine=kling-v4-5-preview&mode=i2v&storyboard=1');
      const { form, inputAssets, prompt } = buildWorkspaceStoryboardHandoffState(handoff, engines, null);
      assert.equal(form.mode, 'i2v');
      assert.equal(form.engineId, opening.targetModel);
      assert.equal(form.durationSec, durationSec);
      assert.deepEqual(Object.keys(inputAssets), ['image_url']);
      assert.equal(inputAssets.image_url?.length, 1);
      const asset = inputAssets.image_url?.[0];
      assert.equal(asset?.url, opening.startFrameImageUrl);
      assert.equal(asset?.previewUrl, opening.startFrameThumbUrl);
      assert.equal(asset?.width, width);
      assert.equal(asset?.height, height);
      assert.deepEqual(asset?.ref, opening.startFrameRef);
      assert.equal(asset?.storyboardJobId, 'opening');
      assert.match(prompt, /Shot 1. Track the yellow coat/);
      assert.match(prompt, /Wait!/);
      assert.doesNotMatch(prompt, /@Image1|panel|storyboard|grid/i);
    }
  }
});

test('missing, reused, incompatible and forged opening handoffs fail closed', () => {
  const valid = buildStoryboardGeneratorHandoff(opening);
  for (const invalid of [
    { startFrameImageUrl: ' ' }, { startFrameImageUrl: board.imageUrl }, { startFrameJobId: opening.jobId },
    { startFrameJobId: 'other' }, { startFrameJobId: undefined, startFrameRef: undefined },
    { startFrameJobId: undefined, startFrameRef: { ...opening.startFrameRef, jobId: opening.jobId } },
  ]) assert.throws(() => buildStoryboardGeneratorHandoff({ ...opening, ...invalid }));
  for (const tampered of [
    { version: 1 }, { jobId: null, imageRef: undefined }, { jobId: 'other' }, { referenceFieldId: 'image_urls' },
    { startFrameImageUrl: board.imageUrl }, { startFrameThumbUrl: board.thumbUrl }, { mode: 'ref2v' },
  ]) assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...valid, ...tampered })), null);
  const knownJob = buildStoryboardGeneratorHandoff({ ...opening, startFrameRef: undefined });
  assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify(knownJob))?.jobId, 'opening');
});

test('the opening-only prompt recovers both authored and automatic shots from the selected board', async () => {
  const { buildStoryboardPrompt } = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-prompt');
  const { buildStoryboardShotPlan } = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-shot-plan');
  const { extractStoryboardGeneratorDraftFromPrompt } = await import('../frontend/lib/storyboard-generator-handoff');
  const { storyboardSnapshot } = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-revision');
  const brief = { ...board, directions: ['Look through the window'], action: 'Run', style: 'cinema', targetModel: 'kling' } as const;
  const shotPlan = buildStoryboardShotPlan({ ...brief, directions: [...brief.directions] });
  const imagePrompt = buildStoryboardPrompt({ ...brief, shotPlan });
  const snapshot = storyboardSnapshot(extractStoryboardGeneratorDraftFromPrompt(imagePrompt), false);
  const { prompt } = buildStoryboardGeneratorHandoff({ ...opening, ...snapshot });
  assert.match(prompt, /Shot 1. Look through the window/);
  assert.ok(prompt.includes(shotPlan.shots[1].framing.replace(/\.$/, '')));
  assert.match(prompt, /Shot 6\./);
});

test('offered resolution presets reach the real Create form across all models, orientations and timings', () => {
  for (const target of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const engine = engines.find(row => row.id === target.id)!;
    assert.deepEqual(target.resolutions, engine.modeCaps?.[target.mode]?.resolutions ?? engine.resolutions, target.id);
    const chosen = storyboardVideoResolution(target.id);
    assert.ok(target.resolutions.some(value => value === chosen));
    for (const resolution of target.resolutions) {
      for (const orientation of ['portrait', 'landscape'] as const) {
        for (const [durationSec, frameCount] of [[6, 4], [10, 6], [15, 8]]) {
          const options = { ...opening, targetModel: target.id, resolution, orientation, durationSec, frameCount };
          const raw = buildStoryboardGeneratorHandoff(options);
          const handoff = parseStoryboardGeneratorHandoff(JSON.stringify(raw));
          assert.ok(handoff);
          const { form } = buildWorkspaceStoryboardHandoffState(handoff, engines, null);
          assert.equal(form.resolution, resolution, target.id);
          assert.equal(form.durationSec, durationSec);
          assert.equal(form.aspectRatio, orientation === 'portrait' ? '9:16' : '16:9');
          assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...raw, resolution: '8k' })), null);
        }
      }
    }
  }
  assert.equal(storyboardVideoResolution('happywan'), '720p');
  assert.equal(storyboardVideoResolution('kling-o3-pro', '720p'), '1080p');
  assert.equal(storyboardVideoResolution('kling-o3-4k'), '4k');
  assert.throws(() => buildStoryboardGeneratorHandoff({ ...opening, resolution: '720p' }), /resolution/);
});

test('each public sample is an exact original with a supported file type and shape in every reference destination', () => {
  const origin = 'https://maxvideoai.com';
  for (const target of STORYBOARD_DESTINATIONS) {
    const engine = engines.find(row => row.id === target.id)!;
    const field = [...(engine.inputSchema?.required ?? []), ...(engine.inputSchema?.optional ?? [])].find(item => item.id === target.field)!;
    assert.ok(field);
    for (const frameCount of [4, 6, 8] as const) {
      for (const portrait of [true, false]) for (const rescue of frameCount === 6 ? [false, true] : [false]) {
        const sample = storyboardSampleSheet(frameCount, portrait, rescue);
        const { width, height, id, src } = sample;
        assert.match(src, /\/high-tide-v3-/);
        if (!portrait && frameCount === 6 && !rescue) {
          assert.equal(identifiedStoryboardSample(id, origin + '/assets/tools/atelier-v1/high-tide-board.webp', origin), null,
            'an older 3 by 2 sheet must not be used with 2 by 3 panel timings');
        }
        const handoff = buildStoryboardGeneratorHandoff({ frameCount, durationSec: ({ 4: 6, 6: 10, 8: 15 })[frameCount],
          targetModel: target.id, imageUrl: origin + src, width, height, orientation: portrait ? 'portrait' : 'landscape' });
        assert.deepEqual(sampleFromHandoff(handoff, origin), sample);
        assert.equal(sampleFromHandoff({ ...handoff, startFrameImageUrl: origin + src }, origin), null);
        assert.deepEqual(identifiedStoryboardSample(id, handoff.imageUrl, origin), sample);
        assert.equal(identifiedStoryboardSample(id, 'https://elsewhere.invalid' + src, origin), null);
        assert.equal(identifiedStoryboardSample(id, origin + src + '?crop=1', origin), null);
        const eligibility = getMediaInputEligibility({ asset: { kind: 'image', url: 'high-tide.webp',
          mime: 'image/webp', size: statSync('frontend/public' + src).size, width, height }, field, engine, mode: 'ref2v', context: 'file' });
        assert.notEqual(eligibility.status, 'blocked', target.id + ' ' + JSON.stringify(eligibility));
      }
    }
  }
});

test('a crop carried by its asset identity fits the live Kling input for all native clean boards', async () => {
  const { storyboardOpeningCrop } = await import('../frontend/lib/storyboard-opening');
  const { getStoryboardOutputConfig } = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-templates');
  const { needsReferencePreflight } = await import('../frontend/src/lib/reference-rights');
  assert.equal(needsReferencePreflight('/api/tools/storyboard/frame', 'POST', '{}'), true);
  const engine = engines.find(entry => entry.id === opening.targetModel)!;
  const field = engine.inputSchema!.required!.concat(engine.inputSchema!.optional ?? []).find(item => item.id === 'image_url')!;
  const ref = { type: 'asset', kind: 'image', assetId: 'ma_' + '7'.repeat(32) } as const;
  for (const tier of ['hd', '4k', 'ultra'] as const) {
    for (const orientation of ['portrait', 'landscape'] as const) {
      for (const frameCount of [4, 6, 8] as const) {
        const { resolution, customImageSize } = getStoryboardOutputConfig(tier, orientation, 'visual', frameCount);
        const [w, h] = resolution.split('x').map(Number);
        const shape = customImageSize ?? { width: w, height: h };
        const portrait = orientation === 'portrait';
        const geometry = storyboardOpeningCrop(shape, frameCount, portrait);
        assert.ok(geometry);
        const { crop, output, enlarged } = geometry;
        assert.equal(enlarged, false);
        assert.ok(crop.left + crop.width < shape.width / (portrait ? frameCount / 2 : 2));
        assert.ok(crop.top + crop.height < shape.height / (portrait ? 2 : frameCount / 2));
        assert.equal(output.width / output.height, portrait ? 9 / 16 : 16 / 9);
        assert.ok(Math.min(output.width, output.height) >= 300);
        const eligibility = getMediaInputEligibility({ asset: { kind: 'image', url: 'opening.png',
          mime: 'image/png', size: output.width * output.height * 4, ...output }, field, engine, mode: 'i2v', context: 'file' });
        assert.notEqual(eligibility.status, 'blocked', JSON.stringify(eligibility));
        const raw = JSON.stringify(buildStoryboardGeneratorHandoff({
          ...opening, frameCount, durationSec: ({ 4:6, 6:10, 8:15 })[frameCount], orientation,
          startFrameRef: ref, startFrameJobId: null, startFrameWidth: output.width, startFrameHeight: output.height,
        }));
        assert.ok(!raw.includes(board.imageUrl) && !raw.includes(board.thumbUrl));
        const handoff = parseStoryboardGeneratorHandoff(raw);
        assert.ok(handoff);
        const state = buildWorkspaceStoryboardHandoffState(handoff, engines, null);
        const first = state.inputAssets.image_url?.[0];
        assert.equal(first?.assetId, ref.assetId);
        assert.equal(first?.id, ref.assetId);
        assert.deepEqual(first?.ref, ref);
        assert.equal(first?.storyboardJobId, undefined);
        assert.equal(first?.url, opening.startFrameImageUrl);
        assert.equal(state.form.mode, 'i2v');
        assert.equal(storyboardOpeningCrop(shape, frameCount, !portrait), undefined);
      }
    }
  }
  assert.ok(storyboardOpeningCrop({ width: 1920, height: 800 }, 8, false)?.enlarged, 'legacy eight-shot crop still honors the minimum side');
  assert.equal(storyboardOpeningCrop({ width: 1280, height: 720 }, 6, false), undefined);
});
