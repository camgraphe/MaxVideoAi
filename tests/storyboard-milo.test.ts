import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { createAgentModelCatalogDeps } from '../frontend/src/server/agent-api/model-catalog';
import { buildPromptAssistanceContext } from '../frontend/src/server/prompt-assistance/context';
import { preparePromptPerception } from '../frontend/src/server/prompt-assistance/perception';
import { readStoryboardIllustration } from '../frontend/src/server/prompt-assistance/storyboard-illustration';
import { promptResponseParams } from '../frontend/src/server/prompt-assistance/provider';
import { promptSessionScope, promptSessionScopeSchema } from '../frontend/src/lib/prompt-assistance/session';
import { promptAssistanceRequestSchema } from '../frontend/src/lib/prompt-assistance/contract';
import { toolAssetRefSchema } from '../frontend/src/lib/toolbox/contract';
import { storyboardCuts } from '../frontend/lib/storyboard-timing';
import { readStoryboardSuggestion } from '../frontend/src/components/tools/storyboard/_lib/storyboard-conversation';
import { storyboardSnapshot } from '../frontend/src/components/tools/storyboard/_lib/storyboard-revision';
import { getStoryboardOutputConfig } from '../frontend/src/components/tools/storyboard/_lib/storyboard-templates';
import { formatShotList, parseShotList, planningContext, videoContext } from '../frontend/src/components/tools/storyboard/_lib/storyboard-milo';
import { STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION } from '../frontend/lib/storyboard-destinations';
import { resolveStudioMedia } from '../frontend/src/server/studio/media-resolver';

const catalog = { ...createAgentModelCatalogDeps(), listEngines: async () => getBaseEngines(), isModeExecutable: () => true, isEngineExecutable: () => true };
const scene = { count: 6, cuts: storyboardCuts(6), orientation: 'landscape', layout: 'visual',
  scene: 'A courier on the run', action: 'The train starts to move', dialogue: 'Wait!', notes: 'Red bag' } as const;
const board = storyboardSnapshot({ ...scene, subject: scene.scene, durationSec: 10, frameCount: scene.count }, false);
const ref = (id: string) => ({ type: 'job-output', jobId: id, outputId: id + '-output', kind: 'image' } as const);
const boardRef = ref('board-test');
const openingRef = ref('opening-test');
const deps = {
  catalog,
  resolveMedia: (user: string, input: unknown) => resolveStudioMedia(user, input, async (_, values) => {
    const identity = toolAssetRefSchema.parse(input);
    assert.equal(identity.type, 'job-output');
    assert.deepEqual(values, ['owner', identity.jobId, identity.outputId, 'image']);
    return [{ id: identity.outputId, job_id: identity.jobId, job_user_id: user, user_id: user, kind: 'image', status: 'ready',
      mime_type: 'image/png', url: 'https://media.maxvideoai.com/private.png', width: 1920, height: 800 }];
  }),
};
const request = (live: NonNullable<ReturnType<typeof planningContext>['live']>, text = '1. Run') =>
  promptAssistanceRequestSchema.parse({ sessionId: randomUUID(), requestId: randomUUID(), draftRevision: 0,
    locale: 'en', message: 'Polish this shot list', draft: { ...live, text, target: 'prompt' } });

test('Milo planning has its own image scope, bounded list, timing and admitted originals only', async () => {
  const inputs = [{ ref: boardRef, url: 'https://example.com/temporary' }, { url: 'https://example.com/fake' }];
  const context = planningContext('owner', scene, getStoryboardOutputConfig('4k', 'landscape', 'visual', 6), inputs);
  assert.notEqual(context.scopeKey, planningContext('other', scene, getStoryboardOutputConfig('hd', 'portrait'), []).scopeKey);
  assert.doesNotMatch(JSON.stringify(context), /http|temporary/);
  const input = request(context.live!);
  assert.equal(promptSessionScopeSchema.parse(promptSessionScope(input.draft)), 'image:storyboard');
  assert.equal(input.draft.references.length, 1);
  const resolved = await buildPromptAssistanceContext('owner', input, deps);
  assert.equal(resolved.maxChars, 1600);
  assert.equal(resolved.references.length, 1);
  const params = promptResponseParams({ input_json: input, model: 'gpt-6-luna' } as any, resolved as any, []);
  assert.match(params.instructions!, /number and a period/);
  assert.match(JSON.stringify(params.input), /Red bag/);
  assert.doesNotMatch(JSON.stringify(params.input), /private.png|example.com/);
  await assert.rejects(buildPromptAssistanceContext('owner', request(context.live!, 'x'.repeat(1601)), deps), /DRAFT_TOO_LONG/);
  await assert.rejects(buildPromptAssistanceContext('owner', request({ ...context.live!, engineId: 'other' }), deps), /MODEL_UNAVAILABLE/);
  assert.throws(() => request({ ...context.live!, workflow: 'edit' }));
  assert.throws(() => request({ ...context.live!, storyboard: { ...scene, cuts: [0, 1, 3, 5, 6, 8, 8] } }));
});

test('each video workflow sends Milo the selected input fields and the actual timed plan', async () => {
  for (const destination of [...STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION]) {
    const openingOnly = destination.mode === 'i2v';
    const attached = destination.opening || openingOnly;
    const context = videoContext('owner', board, scene.cuts, destination.id, attached, { boardRef, openingRef })!;
    const input = request(context.live!);
    assert.equal(promptSessionScopeSchema.parse(promptSessionScope(input.draft)), 'video:storyboard');
    assert.deepEqual(input.draft.references.map(reference => reference.ref), openingOnly ? [openingRef]
      : destination.opening ? [boardRef, openingRef] : [boardRef]);
    const resolved = await buildPromptAssistanceContext('owner', input, deps).catch(error => {
      throw new Error(destination.id + ' ' + error.message, { cause: error });
    });
    assert.ok(resolved.maxChars <= 2400);
    const params = promptResponseParams({ input_json: input, model: 'gpt-6-luna' } as any, resolved as any, []);
    assert.match(params.instructions!, /one video prompt/);
    const content = (params.input as { content: string }[])[0].content;
    assert.deepEqual(JSON.parse(content).storyboard.cuts, scene.cuts);
  }
});

test('the editor requires an exact ordered list before replacing any directions', () => {
  const lines = ['Track.', 'Wait.', 'Climb.', 'Look back.'];
  assert.deepEqual(parseShotList(formatShotList(4, lines), 4), lines);
  assert.deepEqual(parseShotList(lines.map((line, i) => `Plan 0${i + 1} - ${line}`).join('\n'), 4), lines);
  for (const text of ['Advice', formatShotList(6, lines), formatShotList(4, lines.slice(1)),
    formatShotList(4, lines).replace('2.', '3.'), formatShotList(4, ['x'.repeat(151), ...lines])]) {
    assert.equal(parseShotList(text, 4), null);
  }
});

test('Milo shot edits use the current owned board and a bounded ordered selection in the image workflow only', async () => {
  const update = { ...scene, editShots: [2,5], notes: 'Hold the door open' };
  const draft = planningContext('owner', update, getStoryboardOutputConfig('hd', 'landscape', 'visual', 6), [{ ref: boardRef }]).live!;
  assert.equal(draft.references[0].label, 'Current board');
  assert.deepEqual(draft.references[0].ref, boardRef);
  const input = request(draft);
  const resolved = await buildPromptAssistanceContext('owner', input, deps);
  const params = promptResponseParams({ input_json: input, model: 'gpt-6-luna' } as any, resolved as any, []);
  assert.match(params.instructions!, /storyboard\.editShots/);
  const sent = JSON.parse((params.input as { content: string }[])[0].content);
  assert.deepEqual(sent.storyboard.editShots, [2, 5]);
  for (const editShots of [[], [0], [1,1], [1,8], [5,2], [2.4]]) {
    assert.throws(() => request({ ...draft, storyboard: { ...update, editShots } }));
  }
  assert.throws(() => request({ ...draft, storyboard: { ...update, preceding: true } }));
  const video = videoContext('owner', board, scene.cuts, 'happywan', false, { boardRef })!.live!;
  assert.throws(() => request({ ...video, storyboard: update }));
});

test('a dialogue proposal has its own recovery scope and only fits the selected shot in the storyboard workflow', async () => {
  const voice = { shot: 2, speaker: 'June', direction: 'She calls out to the conductor.', sound: 'Train whistle' };
  const cuts = [0, 2.4, 3.5, 5, 6.5, 8, 10];
  const config = getStoryboardOutputConfig('4k', 'landscape', 'visual', 6);
  const plan = planningContext('owner', scene, config, []);
  const line = planningContext('owner', { ...scene, cuts, voice }, config, [{ ref: boardRef, board: true }]);
  assert.notEqual(line.scopeKey, plan.scopeKey);
  const input = request(line.live!, 'Hold that train!');
  assert.equal(input.draft.references[0].label, 'Current board');
  assert.equal(promptSessionScopeSchema.parse(promptSessionScope(input.draft)), 'image:storyboard-voice');
  const resolved = await buildPromptAssistanceContext('owner', input, deps);
  assert.equal(resolved.maxChars, 240);
  const params = promptResponseParams({ input_json: input, model: 'gpt-6-luna' } as any, resolved as any, []);
  assert.match(params.instructions!, /single spoken line/);
  assert.match(params.instructions!, /storyboard\.cuts\[shot\]/);
  assert.doesNotMatch(params.instructions!, /number and a period/);
  const sent = JSON.parse((params.input as { content: string }[])[0].content);
  assert.deepEqual(sent.storyboard.voice, voice);
  assert.deepEqual(sent.storyboard.cuts, cuts);
  await assert.rejects(buildPromptAssistanceContext('owner', request(line.live!, 'x'.repeat(241)), deps), /DRAFT_TOO_LONG/);
  for (const bad of [{ shot: 0 }, { shot: 7 }, { speaker: 'x'.repeat(61) }, { url: 'https://example.com' }]) {
    assert.throws(() => request({ ...line.live!, storyboard: { ...scene, voice: { ...voice, ...bad } } }));
  }
  assert.throws(() => request({ ...line.live!, storyboard: { ...scene, voice, editShots: [1] } }));
  const video = videoContext('owner', board, cuts, 'happywan', false, { boardRef })!.live!;
  assert.throws(() => request({ ...video, storyboard: { ...scene, voice } }));
});

test('the director sees verified images, role, selection, cues, timing and chosen format in one request', async () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    const portrait = orientation === 'portrait';
    const editor = { aspectRatio: portrait ? '9:16' as const : '16:9' as const,
      videoTarget: 'happywan', seconds: 15, firstSecond: 15, boards: 3, selected: [2, 5],
      pendingEdit: 'Move the camera back to keep both actors in view.',
      videoPrompt: '[0–3 s · panel 1] She looks up.', sound: true, resolution: '1080p',
      cues: [null, { speaker: 'June', line: 'Attendez !', sound: 'Train whistle', silent: false }, null, null, null, null],
      state: 'saved' as const };
    const plan = { ...scene, orientation, editor, cuts: [0, 3, 5.1, 7.7, 9.8, 12, 15], board: 2 };
    const context = planningContext('owner', plan, getStoryboardOutputConfig('4k', orientation, 'visual', 6),
      [{ ref: boardRef, board: true }, { ref: ref('costume') }, { ref: ref('location') }]);
    const input = request(context.live!);
    const resolved = await buildPromptAssistanceContext('owner', input, deps);
    assert.equal(resolved.maxChars, 2400);
    assert.deepEqual(resolved.storyboardExport, { target:'HappyWan', input:'whole storyboard', seconds:{min:2,max:45} });
    assert.deepEqual(resolved.references.map(r => r.purpose), ['current board', 'visual reference', 'visual reference']);
    const images = await Promise.all((['original', 'key', 'gate'] as const).map(part => readStoryboardIllustration(6, portrait, part)));
    const reads: string[] = [];
    const perceived = await preparePromptPerception('owner', input, 'gpt-6-luna', resolved, {
      enabled: true, resolve: deps.resolveMedia,
      image: async media => {
        assert.equal(media.ref.type, 'job-output');
        reads.push(media.ref.jobId);
        return images[reads.length - 1]!;
      },
    });
    assert.deepEqual(reads, ['board-test', 'costume', 'location']);
    assert.ok(images.every(src => src?.startsWith('data:image/webp;base64,')));
    const params = promptResponseParams({ input_json: input, model: 'gpt-6-luna' } as any, perceived.context,
      [{role: 'user', content: 'Keep her red bag.'}, { role: 'assistant', content: 'I will.' }], perceived.content);
    assert.match(params.instructions!, /9:16/);
    assert.match(params.instructions!, /16:9/);
    assert.match(params.instructions!, /reverse shot/);
    assert.match(params.instructions!, /9:16 use two rows of 4 vertical/);
    assert.match(params.instructions!, /16:9 use four rows of 2 horizontal/);
    assert.match(params.instructions!, /keep both actors and their shared action visible/i);
    assert.match(params.instructions!, /Preserve the environment/);
    assert.match(params.instructions!, /pendingEdit/);
    assert.match(params.instructions!, /SILENCE 3/);
    assert.match(params.instructions!, /AUDIO 3/);
    assert.match(params.instructions!, /previous board/);
    assert.match(params.instructions!, /three 15 s boards/);
    assert.match(params.instructions!, /copy all other shot lines verbatim/);
    assert.match(params.instructions!, /Never say you redrew/);
    const history = params.input as any[];
    assert.equal(history[0].content, 'Keep her red bag.');
    const content = history.at(-1).content;
    const sent = JSON.parse(content[0].text);
    assert.deepEqual(sent.storyboard, plan);
    assert.equal(sent.modelContext.referencePerception, 'provided_content');
    assert.doesNotMatch(content[0].text, /private\.png|board-test-output/);
    assert.equal(content[1].text.endsWith('(current board)'), true);
    assert.deepEqual(content.filter((item: any) => item.type === 'input_image').map((item: any) => item.image_url), images);
    const offline = await preparePromptPerception('owner', input, 'gpt-6-luna', resolved, { enabled: false });
    assert.deepEqual(offline.content, []);
    assert.equal(offline.context.referencePerception, 'metadata_only');
    await assert.rejects(preparePromptPerception('owner', input, 'gpt-6-luna', resolved, {
      enabled: true, resolve: async () => { throw new Error('MEDIA_NOT_AVAILABLE'); },
      image: async () => { throw new Error('Deleted content must never reach the provider.'); },
    }), /MEDIA_NOT_AVAILABLE/);
    for (const invalid of [{ seconds: 14 }, { selected: [7] }, { aspectRatio: portrait ? '16:9' : '9:16' },
      { illustration: 'key' }, { cues: editor.cues.slice(1) }, { pendingEdit: 'x'.repeat(1201) },
      { state: 'draft' }, { state: 'example' }]) {
      assert.throws(() => request({ ...context.live!, storyboard: { ...plan, editor: { ...editor, ...invalid } } } as never));
    }
    const next = request(planningContext('owner', { ...plan, preceding: true, editor: { ...editor, pendingEdit: undefined, state: 'draft' } },
      getStoryboardOutputConfig('4k', orientation, 'visual', 6), [{ ref: boardRef }]).live!);
    assert.equal((await buildPromptAssistanceContext('owner', next, deps)).references[0].purpose, 'previous board');
  }
});

test('public sheets are available to Milo only by explicit selection of a known illustration', async () => {
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const illustration of ['original','rescue','key','gate'] as const) {
      const config = getStoryboardOutputConfig('4k', orientation, 'visual', 6);
      const plan = { ...scene, orientation, editor: { aspectRatio: orientation === 'portrait' ? '9:16' : '16:9', selected: [], seconds: 10, videoTarget: 'universal', state: 'example', illustration } } as const;
      const live = planningContext('owner', { ...plan, editor: { ...plan.editor, selected: [] } }, config, []).live!;
      const input = request(live);
      const context = await buildPromptAssistanceContext('owner', input, deps);
      const seen = await preparePromptPerception('owner', input, 'gpt-6-luna', context, { enabled: true });
      assert.equal(seen.context.storyboardIllustration, 'provided');
      assert.equal(seen.content.length, 2);
      assert.equal(seen.content[1].type, 'input_image');
      assert.ok(seen.content[1].image_url?.startsWith('data:image/webp;base64,'));
      const disabled = await preparePromptPerception('owner', input, 'gpt-6-luna', context, { enabled: false });
      assert.equal(disabled.context.storyboardIllustration, 'unavailable');
      assert.deepEqual(disabled.content, []);
      for (const invalid of ['https://example.test/secret.jpg', '../private', 'unknown']) {
        assert.throws(() => request({ ...live, storyboard: { ...plan, editor: { ...plan.editor, selected: [], illustration: invalid } } } as never));
      }
    }
  }
});

test('Milo can direct the selected shots and preserve speech, remove a cue, or request silence', () => {
  const cue = { speaker:'Lou', line:'À demain.', sound:'Birds.', silent:false };
  const draft = { count:4, selected:[1, 3], directions:['A','B','C','D'], cues:[null,cue,cue,null] };
  const visuals = '1. Track left.\n2. New body.\n3. Reverse.\n4. New end.';
  const edit = readStoryboardSuggestion(visuals + '\nAUDIO 1 | Jo | Attends ! | Train.\nSILENCE 3', draft);
  assert.ok(edit?.type === 'plan');
  assert.deepEqual(edit.changed, [1,3]);
  assert.deepEqual(edit.directions, ['Track left.', 'B','Reverse.','D']);
  assert.deepEqual(edit.cues, [{ speaker:'Jo', line:'Attends !', sound:'Train.', silent:false }, cue,
    { speaker:'', line:'', sound:'', silent:true }, null]);
  const clear = readStoryboardSuggestion('AUDIO 3 | | |', { ...draft, selected:[3] });
  assert.ok(clear?.type === 'plan');
  assert.deepEqual(clear.changed, []);
  assert.deepEqual(clear.cues[2], { speaker:'',line:'',sound:'',silent:false });
  assert.equal(draft.cues[2], cue);
  assert.deepEqual(readStoryboardSuggestion(visuals, { ...draft, selected:[3] })?.type, 'plan');
  const sound = readStoryboardSuggestion('AUDIO 2 | | | Train whistle.', { ...draft, selected:[] });
  assert.ok(sound?.type === 'plan');
  assert.deepEqual(sound.voices, [2]);
  assert.equal(sound.cues[1]?.sound, 'Train whistle.');
  for (const invalid of ['AUDIO 2 | Jo | Hello |', 'SILENCE 2', 'SILENCE 5', 'AUDIO 3 | Jo | |',
    'SILENCE 1\nAUDIO 1 | Jo | Not silent |', 'AUDIO 1 | A | B | C | D', 'AUDIO 1 | A | ' + 'x'.repeat(241) + ' |',
    'AUDIO 1 | Jo | Hello | \nAUDIO 1 | Jo | Hello |', '1. Only one line', '1. One\n3. Two\n2. Three\n4. Four']) {
    assert.equal(readStoryboardSuggestion(invalid, draft), null, invalid);
  }
});

test('a scoped Milo suggestion can fill just the selected frames without inventing the rest', () => {
  const draft = { count: 6, selected: [3], directions: ['', 'Keep the train.', '', '', '', ''] };
  const edit = readStoryboardSuggestion('3. She opens the door.\nAUDIO 3 | Jo | Come in. | Rain', draft);
  assert.ok(edit?.type === 'plan');
  assert.deepEqual(edit.changed, [3]);
  assert.deepEqual(edit.directions, ['', 'Keep the train.', 'She opens the door.', '', '', '']);
  assert.equal(edit.cues[2]?.line, 'Come in.');
  assert.equal(readStoryboardSuggestion('3. Wrong scope.', { ...draft, selected: [] }), null);
  assert.equal(readStoryboardSuggestion('1. Wrong number.', draft), null);
  const group = { ...draft, selected: [2, 5] };
  const pair = readStoryboardSuggestion('2. Close the door.\n5. She turns.', group);
  assert.ok(pair?.type === 'plan');
  assert.deepEqual(pair.directions, ['', 'Close the door.', '', '', 'She turns.', '']);
  for (const bad of ['2. Just one.', '2. One\n2. Again', '5. Later\n2. Before', '2. A\n3. B',
    '2. Good\n5. ' + 'x'.repeat(151), '2. A\n5. B\nSILENCE 3']) {
    assert.equal(readStoryboardSuggestion(bad, group), null, bad);
  }
});

test('Milo cannot replace the wrong clock, cell or an unselected shot in a timed prompt', () => {
  const rows = ['[0–2.1 s · panel 1, row 1 col 1] Wide.', '[2.1–3 s · panel 2, row 1 col 2] Turn.',
    '[3–4.5 s · panel 3, row 2 col 1] Stop.', '[4.5–6 s · panel 4, row 2 col 2] Wait.'];
  const prompt = ['Follow the image.', ...rows].join('\n');
  const draft = { count:4, selected:[2], directions:[], prompt };
  const replacement = prompt.replace('Turn.', 'Turn slowly.');
  assert.deepEqual(readStoryboardSuggestion(replacement, draft), { type:'prompt', prompt:replacement });
  for (const invalid of [prompt.replace('Wide.', 'Zoom.'), replacement.replace('panel 2','panel 1'),
    replacement.replace('2.1–3', '2–3'), replacement.replace('2.1–3','2.1-3'), replacement.replace('Turn slowly.', ''),
    replacement + '\n' + rows[3], replacement.replace(rows[0], ''), replacement + '\n[7-8 s] Another.',
    rows.slice().reverse().join('\n'), replacement + 'X'.repeat(2401)]) {
    assert.equal(readStoryboardSuggestion(invalid, draft), null);
  }
  assert.equal(readStoryboardSuggestion(rows[0], { ...draft, prompt:rows[0] }), null);
});

test('three-board continuity keeps the chosen board primary and only supplies verified linked frames', async () => {
  for (const portrait of [true,false]) {
    const orientation = portrait ? 'portrait' as const : 'landscape' as const;
    const aspectRatio = portrait ? '9:16' as const : '16:9' as const;
    const config = getStoryboardOutputConfig('4k',orientation,'visual',6);
    const cuts = storyboardCuts(6,15);
    const earlier = { aspectRatio, firstSecond:0, number:1, cuts, directions:['A','B','C','D','E','F'] };
    const later = { ...earlier, firstSecond:30, number:3 };
    const editor = { aspectRatio, selected:[], seconds:15, firstSecond:15, boards:3, videoTarget:'happywan',
      state:'example' as const, illustration:'key' as const, linkedBoards:[
        { ...earlier, illustration:'rescue' as const }, { ...later, illustration:'gate' as const }] };
    const board = { ...scene, orientation, board:2, cuts, editor };
    const live = planningContext('owner', board, config, []).live!;
    const input = request(live);
    const context = await buildPromptAssistanceContext('owner', input, deps);
    const seen = await preparePromptPerception('owner', input, 'gpt-6-luna', context, { enabled:true });
    assert.deepEqual(seen.context.linkedIllustrations, [{number:1, image:'provided'},{number:3,image:'provided'}]);
    const illustrations = await Promise.all((['key','rescue','gate'] as const).map(part => readStoryboardIllustration(6,portrait,part)));
    assert.deepEqual(seen.content.flatMap(row => row.type === 'input_image' ? [row.image_url] : []), illustrations);
    const limited = await preparePromptPerception('owner', input, 'gpt-6-luna', context, { enabled:false });
    assert.deepEqual(limited.context.linkedIllustrations, [{number:1, image:'unavailable'},{number:3,image:'unavailable'}]);
    assert.deepEqual(limited.content,[]);
    const a = editor.linkedBoards[0], b = editor.linkedBoards[1];
    const timed = request({ ...live, storyboard:{ ...board, editor:{ ...editor, filmSeconds:45 } } });
    const params = promptResponseParams({ input_json:timed, model:'gpt-6-luna' } as any, seen.context, [], seen.content);
    assert.match(params.instructions!, /editor\.filmSeconds/);
    const sent = JSON.parse((params.input as any[]).at(-1).content[0].text);
    assert.equal(sent.storyboard.editor.seconds, 15);
    assert.equal(sent.storyboard.editor.filmSeconds, 45);
    for (const invalid of [{filmSeconds:44}, {filmSeconds:45,linkedBoards:undefined},
      {filmSeconds:30,linkedBoards:[b]}, {filmSeconds:60}, {filmSeconds:45,state:'draft'}]) {
      assert.throws(() => request({ ...live, storyboard:{ ...board, editor:{ ...editor, ...invalid } } } as never));
    }
    for (const linkedBoards of [[a,a], [a,{...b,firstSecond:29}], [a,{...b,illustration:'key'}],
      [{...a,slot:1}], [a,{...b,number:4}], [a,{...b,cuts:[0,1,2,3,4]}]]) {
      assert.throws(() => request({ ...live, storyboard:{...board,editor:{...editor,linkedBoards}} } as never));
    }
    const saved = { ...board, editor:{ ...editor, state:'saved' as const, illustration:undefined,
      linkedBoards:[{ ...earlier, slot:1 }] } };
    const missing = request(planningContext('owner',saved,config,[{ref:boardRef,board:true}]).live!);
    await assert.rejects(buildPromptAssistanceContext('owner',missing,deps),/REFERENCE_INVALID/);
    const owned = request(planningContext('owner',saved,config,[{ref:boardRef,board:true},{ref:ref('earlier'),board:true}]).live!);
    const resolved = await buildPromptAssistanceContext('owner',owned,deps);
    assert.deepEqual(resolved.references.map(r=>r.purpose),['current board','board 1 for continuity']);
    const opening = request(planningContext('owner',{ ...board,editor:{ ...saved.editor,linkedBoards:undefined,
      videoTarget:'kling-v4-5-preview' } },config,[{ref:boardRef,board:true}]).live!);
    assert.equal((await buildPromptAssistanceContext('owner',opening,deps)).storyboardExport?.input,'first shot');
  }
});
