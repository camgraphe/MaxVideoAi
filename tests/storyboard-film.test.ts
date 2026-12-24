import assert from 'node:assert/strict';
import test from 'node:test';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { buildStoryboardGeneratorHandoff, buildStoryboardGeneratorPrompt, parseStoryboardGeneratorHandoff } from '../frontend/lib/storyboard-generator-handoff';
import { STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION, storyboardDurationRange, storyboardVideoResolution } from '../frontend/lib/storyboard-destinations';
import { storyboardFilmPrompt, storyboardFilmSheets, type StoryboardFilmSheet } from '../frontend/lib/storyboard-film';
import { sampleFromHandoff, storyboardSampleSheet } from '../frontend/lib/storyboard-sample-sheet';
import { buildWorkspaceStoryboardHandoffState } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-storyboard-handoff';

const engines = listFalEngines().map(({engine}) => engine);
const cuts = [0, 2.1, 4, 7, 9.5, 12, 15];
const origin = 'https://maxvideoai.com';
function film(portrait: boolean, owner = false, number = 3) {
  const sheets: StoryboardFilmSheet[] = [];
  const orientation = portrait ? 'portrait' : 'landscape';
  const parts = Array.from({length: number}, (_, index) => {
    const sample = storyboardSampleSheet(6, portrait, false, index === 1 ? 'key' : index === 2 ? 'gate' : undefined);
    const jobId = 'board-' + index;
    sheets.push({ imageUrl: origin + sample.src, width: sample.width, height: sample.height,
      aspectRatio: portrait ? '9:16' : '16:9', frameCount: 6, durationSec: 15,
      ...(owner && { jobId, imageRef: { type:'job-output', outputId: jobId + '-output', jobId, kind: 'image' } }) });
    const suggested = buildStoryboardGeneratorPrompt({ targetModel:'happywan', cuts, orientation, frameCount: 6,
      durationSec: 15, subject:'Last train', layout:'visual', directions:['Look up.', 'Turn slowly.'],
      soundByShot: index === 1 ? ['', 'June: “Ne pars pas !”'] : [], exactAudio: true });
    const prompt = index === 2 ? suggested.replace('Turn slowly.', 'Look at the switch.') + '\nEnd on a wide shot.' : suggested;
    return { portrait, cuts, suggested, prompt };
  });
  const videoPrompt = storyboardFilmPrompt(parts)!;
  const options = { ...sheets[0], orientation, videoPrompt, durationSec: 15 * number, generateAudio: true,
    resolution:'1080p' as const, film: { firstDurationSec: 15, following: sheets.slice(1) } };
  return { sheets, parts, videoPrompt, options };
}

test('two and three boards transfer in order with exact cuts, dialogue and manual wording', () => {
  for (const targetModel of ['happywan','happywan-prime'] as const) {
    for (const portrait of [false,true]) for (const owner of [false,true]) for (const count of [2,3]) {
      const { sheets, videoPrompt, options } = film(portrait,owner,count);
      assert.equal(videoPrompt.match(/^\[/gm)?.length, 6 * count);
      assert.match(videoPrompt, /\[15–17\.1 s · Image 2, panel 1, row 1 col 1\] Shot 7/);
      assert.match(videoPrompt, /June: “Ne pars pas !”/);
      assert.doesNotMatch(videoPrompt, /uploaded storyboard reference/);
      if (count === 3) {
        assert.match(videoPrompt, /\[32\.1–34 s · Image 3, panel 2, row 1 col 2\] Shot 14\. Look at the switch/);
        assert.match(videoPrompt, /End on a wide shot\.$/);
        assert.ok(videoPrompt.includes('[42–45 s · Image 3, panel 6, ' + (portrait ? 'row 2 col 3' : 'row 3 col 2')));
      }
      const payload = buildStoryboardGeneratorHandoff({ ...options, targetModel });
      const restored = parseStoryboardGeneratorHandoff(JSON.stringify(payload))!;
      assert.ok(restored);
      assert.equal(storyboardFilmSheets(restored)?.length, count);
      assert.equal(Boolean(sampleFromHandoff(restored, origin)), !owner);
      const { prompt, form, inputAssets } = buildWorkspaceStoryboardHandoffState(restored, engines, null);
      assert.deepEqual(inputAssets.reference_image_urls.map(asset => asset?.url), sheets.map(sheet => sheet.imageUrl));
      assert.deepEqual(inputAssets.reference_image_urls.map(asset => asset?.ref), sheets.map(sheet => sheet.imageRef));
      assert.equal(prompt, videoPrompt);
      assert.equal(form.durationSec, count * 15);
      assert.equal(form.engineId, targetModel);
      assert.equal(form.aspectRatio, portrait ? '9:16' : '16:9');
      assert.equal(form.resolution, '1080p');
      assert.equal(form.mode, 'ref2v');
      assert.equal(form.audio, true);
    }
  }
});

test('a second-sheet camera change follows its film shot and keeps local edit numbers scoped to the sheet', () => {
  const { parts } = film(true, true);
  const revised = buildStoryboardGeneratorPrompt({ targetModel:'happywan', cuts:parts[1].cuts, orientation:'portrait',
    frameCount:6, durationSec:15, layout:'visual', directions:['', 'Wide shot — A hand grips a wrist.'],
    revision:'Only shots 2. Move the camera back. Prior change: Only shots 3. Use a red bag.' });
  parts[1] = { ...parts[1], suggested:revised, prompt:revised };
  const joined = storyboardFilmPrompt(parts)!;
  assert.match(joined, /Image 2, panel 2, row 1 col 2\] Shot 8\. Wide shot — A hand grips a wrist\./);
  assert.match(joined, /Image 2 edit notes \(shot numbers here refer to panels 1–6 of Image 2\).*Only shots 2\. Move the camera back\. Prior change: Only shots 3\. Use a red bag/);
  parts[1].prompt = revised.replace('Only shots 2.', 'Only the background.');
  assert.match(storyboardFilmPrompt(parts)!, /Last board edit: Only the background\./, 'leave manual rewrites alone');
});

test('rejects a partial, malformed, detached or over-limit film, never imports arbitrary guest assets', () => {
  const { options, parts } = film(false);
  const payload = buildStoryboardGeneratorHandoff({ ...options, targetModel: 'happywan' });
  assert.equal(storyboardFilmPrompt([parts[0], { ...parts[1], prompt: 'A new unrelated scene.' }]), undefined);
  assert.equal(storyboardFilmPrompt([parts[0], { ...parts[1], portrait: true }]), undefined);
  assert.equal(storyboardFilmPrompt([...parts, parts[0]]), undefined);
  for (const prompt of [payload.prompt.replace('15–17.1', '14–17.1'), payload.prompt.replace('Image 2, panel 1', 'Image 1, panel 1'),
    payload.prompt.replace('Shot 7.', 'Shot 8.'), 'The train departs.']) {
    assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...payload, prompt })), null);
  }
  const [two, three] = options.film.following;
  for (const following of [[], [two], [two,two], [two,three,three], [two, { ...three, durationSec: 14 }],
    [two, { ...three, aspectRatio:'9:16' }], [two, { ...three, jobId:'hidden' }], [two,{ ...three, imageUrl:'file:///fake' }],
    [two, { ...three, imageRef:{type:'asset', kind:'image',assetId:'owner'}}]]) {
    assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...payload, film:{ firstDurationSec:15, following } })), null);
  }
  for (const following of [[three, two], [two, { ...three, imageUrl: 'https://evil.example/other.png' }]]) {
    assert.equal(sampleFromHandoff({ ...payload, film: {firstDurationSec:15, following} },origin), null);
  }
  assert.throws(() => buildStoryboardGeneratorHandoff({ ...options, durationSec: 30, targetModel:'wan-3' }));
  assert.throws(() => buildStoryboardGeneratorHandoff({ ...options, videoPrompt:'x'.repeat(20001), targetModel:'happywan' }));
});

test('every selectable duration opens unchanged in the real Create form for both formats', () => {
  for (const target of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const {min, max} = storyboardDurationRange(target.id);
    for (const orientation of ['portrait','landscape'] as const) for (let durationSec=min; durationSec<=max; durationSec++) {
      const send = () => buildStoryboardGeneratorHandoff({ targetModel: target.id, durationSec, orientation,
        frameCount: 6, imageUrl: 'https://media.example/story.png', startFrameJobId:'crop-1',
        startFrameImageUrl: target.mode === 'i2v' ? 'https://media.example/crop.png' : undefined,
        resolution: storyboardVideoResolution(target.id) });
      try {
        const {form} = buildWorkspaceStoryboardHandoffState(send(), engines, null);
        assert.equal(form.durationSec, durationSec);
        assert.equal(form.aspectRatio, orientation === 'portrait' ? '9:16' : '16:9');
      } catch (error) {
        throw new Error(target.id + ' ' + durationSec + 's ' + orientation + ' ' + error, {cause:error});
      }
    }
  }
});

test('a vertical film reads a two-column original and its new three-column sequel in physical order', () => {
  const { options, parts } = film(true, true, 2);
  const old = buildStoryboardGeneratorPrompt({ targetModel:'happywan', cuts, orientation:'portrait',
    frameCount:6, durationSec:15, layout:'visual', width:800, height:1920 });
  const first = { ...parts[0], suggested: old, prompt: old, sheetAspect: 800 / 1920 };
  const videoPrompt = storyboardFilmPrompt([first, parts[1]]);
  assert.ok(videoPrompt?.includes('Image 1, panel 6, row 3 col 2'));
  assert.ok(videoPrompt?.includes('Image 2, panel 6, row 2 col 3'));
  const handoff = buildStoryboardGeneratorHandoff({ ...options, targetModel:'happywan', width:800, height:1920, videoPrompt });
  assert.ok(parseStoryboardGeneratorHandoff(JSON.stringify(handoff)));
  assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...handoff,width:1296,height:1536 })),null);
});

test('a wide film preserves three-column archives alongside new two-column wide sheets', () => {
  const { options, parts } = film(false, true, 2);
  const old = buildStoryboardGeneratorPrompt({ targetModel:'happywan', cuts, orientation:'landscape',
    frameCount:6, durationSec:15, layout:'visual', width:1920, height:800 });
  const first = { ...parts[0], suggested: old, prompt: old, sheetAspect: 1920 / 800 };
  const videoPrompt = storyboardFilmPrompt([first, parts[1]]);
  assert.ok(videoPrompt?.includes('Image 1, panel 6, row 2 col 3'));
  assert.ok(videoPrompt?.includes('Image 2, panel 6, row 3 col 2'));
  const handoff = buildStoryboardGeneratorHandoff({ ...options, targetModel:'happywan', width:1920, height:800, videoPrompt });
  assert.ok(parseStoryboardGeneratorHandoff(JSON.stringify(handoff)));
  assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify({ ...handoff,width:1536,height:1296 })),null);
});
