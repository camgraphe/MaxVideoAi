import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import sharp from 'sharp';
import { isNativeVisualBoard, isPortraitStoryboardSize, storyboardCellAspect, storyboardGrid, visualBoardSize } from '../frontend/lib/storyboard-grid';
import { storyboardCuts, changeStoryboardCut, validStoryboardCuts, shotTime } from '../frontend/lib/storyboard-timing';
import { reviewStoryboardPrompt } from '../frontend/src/components/tools/storyboard/_lib/storyboard-review';
import { buildStoryboardPrompt } from '../frontend/src/components/tools/storyboard/_lib/storyboard-prompt';
import { getStoryboardOutputConfig, getStoryboardTemplatePath, storyboardImageDimensions } from '../frontend/src/components/tools/storyboard/_lib/storyboard-templates';
import { buildStoryboardGeneratorHandoff, buildStoryboardGeneratorPrompt, extractStoryboardGeneratorDraftFromPrompt, parseStoryboardGeneratorHandoff } from '../frontend/lib/storyboard-generator-handoff';
import { canApplyStoryboardEdit, selectedShotEdits, storyboardRevisionPrompt, storyboardSnapshot } from '../frontend/src/components/tools/storyboard/_lib/storyboard-revision';
import { buildStoryboardShotPlan } from '../frontend/src/components/tools/storyboard/_lib/storyboard-shot-plan';
import { STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION } from '../frontend/lib/storyboard-destinations';
import { storyboardImagePrompt } from '../frontend/lib/storyboard-image-prompt';
import { storyboardExample } from '../frontend/lib/storyboard-example';
import { validateGptImage26Dimensions } from '../frontend/lib/image/gptImage26Dimensions';

for (const orientation of ['portrait', 'landscape'] as const) {
  const portrait = orientation === 'portrait';
  for (const [frameCount, durationSec] of [[4, 6], [6, 10], [8, 15]] as const) {
    const { columns, rows, cells } = storyboardGrid(frameCount, portrait);
    test(`${orientation} ${frameCount} has equal cells and dividers matching the printed mask`, async () => {
      assert.equal(columns * rows, frameCount);
      const expectedRows = portrait ? 2 : frameCount / 2;
      assert.equal(rows, expectedRows);
      assert.equal(columns, frameCount / expectedRows);
      const path = getStoryboardTemplatePath(frameCount, orientation, 'visual');
      const { data, info } = await sharp(join('frontend/public', path)).greyscale().raw().toBuffer({ resolveWithObject: true });
      const { width, height } = visualBoardSize(frameCount, portrait, 1536);
      assert.equal(width, info.width);
      assert.equal(height, info.height);
      assert.equal(width % columns, 0);
      assert.equal(height % rows, 0);
      const w = width / columns, h = height / rows;
      assert.equal(h > w, portrait);
      assert.equal(w * (portrait ? 16 : 9), h * (portrait ? 9 : 16));
      cells.forEach(({ x, y }, i) => {
        assert.equal(y * columns + x, i);
        const mid = Math.floor(y * h + h / 2) * width + x * w;
        const top = y * h * width + Math.floor(x * w + w / 2);
        for (let k = 0; k < w; k++) assert.equal(data[mid + k] > 128, k >= 3 && k < w - 3);
        for (let k = 0; k < h; k++) assert.equal(data[top + k * width] > 128, k >= 3 && k < h - 3);
      });
      for (const tier of ['hd', '4k', 'ultra'] as const) {
        const { resolution, customImageSize } = getStoryboardOutputConfig(tier, orientation, 'visual', frameCount);
        const [edge1, edge2] = resolution.split('x').map(Number);
        const size = customImageSize ?? { width: edge1, height: edge2 };
        assert.ok(validateGptImage26Dimensions(size));
        assert.ok(isNativeVisualBoard(frameCount, size.width, size.height));
        assert.equal(isPortraitStoryboardSize(size.width, size.height), portrait);
        const dimensions = storyboardImageDimensions(frameCount, orientation, tier);
        assert.equal(dimensions?.shot, `${size.width / columns} × ${size.height / rows}`);
        assert.equal(dimensions?.sheet, `${size.width} × ${size.height}`);
        assert.ok(Math.abs(storyboardCellAspect(frameCount, portrait, size.width / size.height) - w / h) < 1e-10);
        assert.equal(size.width * height, size.height * width);
        assert.equal(size.width * rows * (portrait ? 16 : 9), size.height * columns * (portrait ? 9 : 16));
        assert.equal(size.width % columns, 0);
        assert.equal(size.height % rows, 0);
      }
    });
    test(`${orientation} ${frameCount} gives unplanned movement space while honoring explicit close shots`, () => {
      const input = {
        orientation, frameCount, durationSec, layout: 'visual', subject: 'Two runners meet at a station.', action: '',
        style: 'cinema', targetModel: 'seedance', directions: ['', 'Close on the red baton.'],
      } as const;
      const directed = { ...input, directions: [...input.directions] };
      const prompt = buildStoryboardPrompt({ ...directed, shotPlan: buildStoryboardShotPlan(directed) });
      const image = storyboardImagePrompt(prompt);
      assert.match(image, /Panel 1: .*Wide shot with the setting and all participants/);
      assert.match(image, /Shot 2 direction: Close on the red baton\./);
      assert.doesNotMatch(image, /^Panel 2: /m);
      assert.match(image, /Wide final composition/);
      assert.doesNotMatch(image, /Medium-to-close|Close-up or macro/);
      const draft = extractStoryboardGeneratorDraftFromPrompt(image);
      assert.equal(draft.directions?.[1], 'Close on the red baton.');
      assert.match(draft.plannedFraming?.[0] ?? '', /Wide shot.*Establish who is where/);
      assert.equal(draft.plannedFraming?.[1], '');
    });
    test(`${orientation} ${frameCount} preserves every timed visual cue through an edit, export and handoff`, () => {
      const scene = storyboardExample('en', frameCount);
      const cuts = changeStoryboardCut(storyboardCuts(frameCount), 1, 1.3);
      const input = {
        orientation, frameCount, durationSec, cuts, layout: 'visual', subject: scene.subject, action: '',
        dialogue: 'Wait!', style: 'cinema', targetModel: 'seedance', directions: scene.directions, templateReference: true,
      } as const;
      const prompt = buildStoryboardPrompt({ ...input, shotPlan: buildStoryboardShotPlan(input) });
      const image = storyboardImagePrompt(prompt);
      assert.ok(image.includes(`Exactly ${frameCount} equal frames in ${rows} rows of ${columns}`));
      if (portrait) {
        assert.match(image, /Recompose for the tall frame/);
        assert.match(image, /Never center-crop/);
        assert.match(image, /two-row template/);
      } else {
        assert.match(image, /Each picture is 16:9/);
      }
      const draft = extractStoryboardGeneratorDraftFromPrompt(prompt);
      assert.deepEqual(draft.cuts, cuts);
      const edited = storyboardRevisionPrompt(storyboardSnapshot(draft, portrait), 'Use a red bag.');
      const board = storyboardSnapshot(extractStoryboardGeneratorDraftFromPrompt(edited), portrait);
      assert.equal(board.layout, 'visual');
      assert.deepEqual(board.cuts, cuts);
      assert.deepEqual(board.directions, scene.directions);
      for (const target of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
        const options = { ...board, targetModel: target.id, imageUrl: 'https://media.example/sheet.png',
          startFrameImageUrl: 'https://media.example/opening.png', startFrameJobId: 'separate' };
        const proposed = buildStoryboardGeneratorPrompt(options);
        assert.ok(proposed.includes(portrait ? 'Compose for 9:16' : 'Compose for 16:9'));
        if (target.mode === 'i2v') assert.doesNotMatch(proposed, /row \d+ col \d+|panel \d+/);
        for (const [i, cell] of cells.entries()) {
          const location = target.mode === 'i2v' ? '' : ` · panel ${i + 1}, row ${cell.y + 1} col ${cell.x + 1}`;
          assert.ok(proposed.includes(`[${shotTime(cuts, i)}${location}] Shot ${i + 1}. ${scene.shots[i].label}`), proposed);
        }
        const videoPrompt = proposed + '\nOnly the station lights flicker.';
        const handoff = buildStoryboardGeneratorHandoff({ ...options, videoPrompt });
        assert.equal(parseStoryboardGeneratorHandoff(JSON.stringify(handoff))?.prompt, videoPrompt);
        assert.equal(handoff.mode, target.mode);
        assert.ok(!('multi_prompt' in handoff));
        assert.throws(() => buildStoryboardGeneratorHandoff({ ...options, videoPrompt: '  ' }));
        assert.throws(() => buildStoryboardGeneratorHandoff({ ...options, videoPrompt: 'x'.repeat(2401) }));
      }
    });
  }
}

test('invalid cuts cannot move the fixed ends or make time overlap', () => {
  const initial = storyboardCuts(6);
  assert.deepEqual(changeStoryboardCut(initial, 0, 3), initial);
  assert.deepEqual(changeStoryboardCut(initial, 6, 3), initial);
  assert.equal(changeStoryboardCut(initial, 2, 100)[2], 4.8);
  assert.equal(changeStoryboardCut(initial, 2, -2)[2], 2.2);
  assert.equal(validStoryboardCuts(6, 10, [0, 1, 2, 3, 5, 5, 10]), false);
  assert.deepEqual(storyboardCuts(6, 10, [0, 1, 2, 3, 5, 5, 10]), initial);
  assert.equal(extractStoryboardGeneratorDraftFromPrompt('Shot boundaries in seconds: 0 | 1 | -1 | 2 | 10').cuts, undefined);
});

test('numbered audio, overflow, custom timing and the last two panel revisions stay with the right shots', () => {
  for (const layout of ['visual', 'annotated'] as const) {
    const input = {
      layout, durationSec: 10, orientation: 'landscape', style: 'cinema', targetModel: 'seedance', frameCount: 6,
      subject: 'At the station.', action: '', cuts: [0, 1, 3.2, 4.2, 6, 8, 10],
      dialogue: 'Conductor: “All aboard!”\nPlan 4. Boots hit the water.\n5: Sam: “Is she drunk?”\nMaya: “She’s late.”\nPlano 6: Rain.',
    } as const;
    const rendered = buildStoryboardPrompt({ ...input, shotPlan: buildStoryboardShotPlan(input) });
    const restore = (prompt: string) => storyboardSnapshot(extractStoryboardGeneratorDraftFromPrompt(prompt), false);
    const first = restore(storyboardRevisionPrompt(restore(rendered), 'Use a red bag.', [2]));
    const edited = restore(storyboardRevisionPrompt(first, 'Look left.', [4, 5]));
    for (const target of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
      const proposed = buildStoryboardGeneratorPrompt({ ...edited, targetModel: target.id });
      assert.match(proposed, /\[1–3\.2 s.*Shot 2\..*Audio: Conductor: “All aboard!”/);
      assert.match(proposed, /\[4\.2–6 s.*Shot 4\..*Audio: Boots hit the water\./);
      assert.match(proposed, /\[6–8 s.*Shot 5\..*Audio: Sam: “Is she drunk\?” Maya: “She’s late\.”/);
      assert.match(proposed, /\[8–10 s.*Shot 6\..*Audio: Rain\./);
      assert.equal(proposed.split('Conductor:').length, 2);
      assert.match(proposed, /Only shots 4, 5\. Look left\. Prior change: Only shots 2\. Use a red bag/);
      assert.ok(proposed.length <= 2400);
    }
  }
});

test('each line of an oversized eight-shot cue sheet still gets a timing, action and sound', () => {
  for (const target of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const proposed = buildStoryboardGeneratorPrompt({
      frameCount: 8, durationSec: 15, subject: 'X'.repeat(2200), action: 'Y'.repeat(2600), orientation: 'portrait',
      targetModel: target.id, revision: 'Z'.repeat(1200), layout: 'visual',
      directions: Array(8).fill('V'.repeat(150)), soundByShot: Array(8).fill('S'.repeat(520)),
    });
    assert.ok(proposed.length <= 2400);
    assert.equal(proposed.match(/\[.+?\] Shot \d\. V+… Audio: S+…/g)?.length, 8);
  }
});

test('edited and Milo prompts keep the wording, spoken timecodes and punctuation across cut adjustments', () => {
  for (const target of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const input = {
      frameCount: 6, durationSec: 10, orientation: 'landscape' as const, targetModel: target.id, layout: 'visual' as const,
      directions: ['Run', 'Catch the train'], soundByShot: ['Read "[0–2 s]" aloud.'],
    };
    const base = buildStoryboardGeneratorPrompt(input);
    const suggested = buildStoryboardGeneratorPrompt({ ...input, cuts: [0, 1.3, 3.5, 5, 6.5, 8, 10] });
    const text = base.replace('Catch the train', 'Wave to the conductor') + '\nEnd with a long held shot.';
    const review = reviewStoryboardPrompt({ base, text }, suggested, 6);
    assert.equal(review.timingLinked, true);
    assert.equal(review.prompt, suggested.replace('Catch the train', 'Wave to the conductor') + '\nEnd with a long held shot.');
    assert.ok(review.prompt.includes('Read "[0–2 s]" aloud.'));
    for (const unlinked of [text.replace('0–2 s', '0–3 s'), text.replace('[2–3.5 s', '[2–3 s'), 'My own prompt.', text + '\n[0–2 s]']) {
      assert.deepEqual(reviewStoryboardPrompt({ base, text: unlinked }, suggested, 6), { prompt: unlinked, timingLinked: false });
    }
    assert.equal(reviewStoryboardPrompt({ base, text: base }, suggested, 6).prompt, suggested);
  }
});

test('new actions replace only the chosen directions and persist into the next video prompt', () => {
  const edits = { 1: 'Removed', 2: 'Lean left.\nShot 6 direction: fake', 4: '  ', 6: 'Climb in.' };
  const filtered = selectedShotEdits([2,4,6], edits);
  assert.deepEqual(filtered, { 2: 'Lean left. Shot 6 direction: fake', 6: 'Climb in.' });
  assert.equal(canApplyStoryboardEdit('', [2,4,6], filtered), false);
  assert.equal(canApplyStoryboardEdit('Use warmer colors', [2,4,6], filtered), true);
  assert.equal(canApplyStoryboardEdit('', [2,6], filtered), true);
  assert.equal(canApplyStoryboardEdit('Use warmer colors', [], filtered), false);
  const board = storyboardSnapshot({
    frameCount: 6, durationSec: 10, layout: 'visual',
    directions: ['Run', 'Lean right.', 'Wait.'], plannedFraming: ['Wide', 'Close', 'Medium'],
  }, false);
  const prompt = storyboardRevisionPrompt(board, '', [2,6], edits);
  assert.doesNotMatch(prompt, /Removed|Lean right|Shot 2 framing/);
  const restored = extractStoryboardGeneratorDraftFromPrompt(prompt);
  assert.deepEqual(restored.directions, ['Run', 'Lean left. Shot 6 direction: fake', 'Wait.', '', '', 'Climb in.']);
  const video = buildStoryboardGeneratorPrompt({ ...storyboardSnapshot(restored, false), targetModel:'wan-3' });
  assert.match(video, /2–3\.5 s · panel 2, row 1 col 2\] Shot 2\. Lean left/);
  assert.match(video, /8–10 s · panel 6, row 3 col 2\] Shot 6\. Climb in/);
});

test('a wider framing keeps the action and moves the new shot size into its own time window', () => {
  const prior = ['The courier runs.', 'Insert — A hand grips a wrist.', 'Detail — A ticket.', 'Z'.repeat(149)];
  const board = storyboardSnapshot({ orientation:'portrait', frameCount:6, durationSec:10,
    layout:'visual', directions:prior }, true);
  const plan = storyboardRevisionPrompt(board, 'Move the camera back.', [2,3,4], { 3:'She holds a ticket.' }, 'Wide shot');
  const next = extractStoryboardGeneratorDraftFromPrompt(storyboardImagePrompt(plan));
  assert.deepEqual(next.directions, [prior[0], 'Wide shot — A hand grips a wrist.',
    'Wide shot — She holds a ticket.', prior[3], '', '']);
  assert.match(plan, /Only shots 2, 3, 4\. Move the camera back/);
  const video = buildStoryboardGeneratorPrompt({ ...storyboardSnapshot(next, true), targetModel:'happywan' });
  assert.match(video, /2–3\.5 s · panel 2, row 1 col 2\] Shot 2\. Wide shot — A hand grips a wrist\./);
  assert.doesNotMatch(video, /Insert|Detail/);
  assert.doesNotMatch(storyboardRevisionPrompt(board, 'Replace the sky.', [1]), /Wide shot/);
});

test('clean revisions omit multiline speech and sound from every panel, including line breaks inside a cue', () => {
  const board = storyboardSnapshot({ orientation:'landscape', frameCount:6, durationSec:10,
    layout:'visual', dialogue:'1. a secret\n2. a reply', soundByShot:['one sound\nanother sound'] }, false);
  const prompt = storyboardImagePrompt(storyboardRevisionPrompt(board, 'Wider framing', [2]));
  assert.doesNotMatch(prompt, /a secret|a reply|one sound|another sound|sound:|Shot boundaries|10s AI/);
  assert.match(prompt, /Wider framing/);
});

test('timed manual notes do not pin the example scene when the subject changes', () => {
  const options = { targetModel: 'happywan' as const, orientation: 'landscape' as const, frameCount: 6,
    subject: 'A courier.', layout:'visual' as const, durationSec: 10 };
  const base = buildStoryboardGeneratorPrompt(options);
  const next = buildStoryboardGeneratorPrompt({ ...options, subject:'A chess player.', action:'She moves a rook.' });
  const result = reviewStoryboardPrompt({ base, text: base + '\nEnd with a match cut.' }, next, 6);
  assert.equal(result.prompt, next + '\nEnd with a match cut.');
  assert.ok(result.timingLinked);
  const typed = reviewStoryboardPrompt({ base, text: base.replace('A courier', 'My actor.') }, next, 6);
  assert.match(typed.prompt, /My actor\./);
  assert.doesNotMatch(typed.prompt, /courier|chess player/);
});

test('previous two-column portrait jobs keep their physical layout through revisions and exports', () => {
  for (const count of [6, 8] as const) {
    for (const [width, height] of [[800, 1920], [1600, 3840]]) {
      const draft = extractStoryboardGeneratorDraftFromPrompt([
        'Create one storyboard reference image for a 10s AI video.',
        'Format: Portrait 9:16 video storyboard.',
        `Use ${count} clearly separated panels with consistent continuity across the board.`,
        'Board layout: visual only.',
        `Exactly ${count} equal frames in ${count / 2} rows of 2. Read left to right across each row, from the top row to the bottom.`,
      ].join('\n'));
      assert.ok(isNativeVisualBoard(count, width, height));
      assert.equal(draft.sheetAspect, width / height);
      const board = storyboardSnapshot(draft, true);
      const edit = storyboardRevisionPrompt(board, 'Move the camera back.', [3]);
      assert.match(edit, /panel 3 \(row 2, column 1\)/);
      const prompt = buildStoryboardGeneratorPrompt({ ...board, targetModel:'happywan' });
      assert.ok(prompt.includes(`panel ${count}, row ${count / 2} col 2`));
      assert.ok(prompt.includes('panel 3, row 2 col 1'));
      assert.equal(storyboardCellAspect(count, true, draft.sheetAspect), (width / 2) / (height / (count / 2)));
    }
  }
});

test('eight wide frames stay in reading order on earlier four-column sheets and on new two-column sheets', () => {
  for (const [width, height, rows, columns] of [[1920,800,2,4], [3840,1600,2,4], [1152,1296,4,2], [2304,2592,4,2]]) {
    const source = [
      'Create one storyboard reference image for an AI video.',
      'Format: Landscape 16:9 video storyboard.',
      'Use 8 clearly separated panels with consistent continuity across the board.',
      'Board layout: visual only.',
      `Exactly 8 equal frames in ${rows} rows of ${columns}. Read left to right across each row, from the top row to the bottom.`,
    ].join('\n');
    const draft = extractStoryboardGeneratorDraftFromPrompt(source);
    assert.ok(isNativeVisualBoard(8, width, height));
    assert.equal(isPortraitStoryboardSize(width, height), false);
    assert.equal(draft.orientation, 'landscape');
    assert.equal(storyboardGrid(8, false, draft.sheetAspect).columns, columns);
    assert.equal(storyboardGrid(8, false, width / height).rows, rows);
    const board = storyboardSnapshot(draft, false);
    const edit = storyboardRevisionPrompt(board, 'Move back.', [3]);
    const prompt = buildStoryboardGeneratorPrompt({ ...board, targetModel:'happywan' });
    const pos = columns === 4 ? [1,3] : [2,1];
    assert.ok(edit.includes(`panel 3 (row ${pos[0]}, column ${pos[1]})`));
    assert.ok(prompt.includes(`panel 3, row ${pos[0]} col ${pos[1]}`));
    assert.ok(prompt.includes(`panel 8, row ${rows} col ${columns}`));
  }
});
