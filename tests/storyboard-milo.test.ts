import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { createAgentModelCatalogDeps } from '../frontend/src/server/agent-api/model-catalog';
import { buildPromptAssistanceContext } from '../frontend/src/server/prompt-assistance/context';
import { promptResponseParams } from '../frontend/src/server/prompt-assistance/provider';
import { promptSessionScope, promptSessionScopeSchema } from '../frontend/src/lib/prompt-assistance/session';
import { promptAssistanceRequestSchema } from '../frontend/src/lib/prompt-assistance/contract';
import { storyboardCuts } from '../frontend/lib/storyboard-timing';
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
  resolveMedia: (user: string, identity: Parameters<typeof resolveStudioMedia>[1]) => resolveStudioMedia(user, identity, async (_, values) => {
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
