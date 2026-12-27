import test from 'node:test';
import assert from 'node:assert/strict';
import {studioTaskFixture} from './helpers/studio-task-fixture';
import {createStudioTaskService} from '../frontend/src/server/studio/tasks/service';
import {createStudioTaskConversationAdapter} from '../frontend/src/server/studio/tasks/conversation-adapter';
import {createImageConversationService, type ImageGenerationFactory} from '../frontend/src/server/studio/image-conversation-service';
import {runStudioTaskWorkerOnce} from '../frontend/src/server/studio/tasks/worker';

test('a task completing between the turn and task reads exposes its saved reply on that read', async t => {
  const f = await studioTaskFixture(t);
  const actor = await f.actor();
  const service = createStudioTaskService(actor, {enabled: true, assistancePolicy: f.policy});
  const input = f.input('quick', 'Write a storyboard for a short video.');
  const reply = 'Storyboard\n1. A train stops.\n2. A dog jumps out.';
  const generationFactory = (() => ({
    resolveReferences: async () => [], walletSummary: async () => ({balanceCents: 0, currency: 'USD'}),
    catalog: async () => [], getQuote: async () => null,
  })) as unknown as ImageGenerationFactory;
  const base = createImageConversationService(actor, {enabled: true, generationFactory});
  const older = await base.read();
  await service.enqueue(input);
  let calls = 0;
  let reads = 0;
  let finish = false;
  const adapter = createStudioTaskConversationAdapter(actor, {...base, read: async () => {
    const snapshot = await base.read();
    reads++;
    if (finish) {
      finish = false;
      assert.equal(snapshot.turns.length, 0);
      assert.ok(await runStudioTaskWorkerOnce({
        enabled: true, scope: {...actor, requestId: input.requestId}, assistancePolicy: f.policy,
        serviceOptions: {generationFactory, countInputTokens: async () => 100, createActionResponse: async params => {
          calls++;
          return {id: 'offline-turn', model: params.model!, status: 'completed' as const, service_tier: 'default',
            usage: {input_tokens: 100, input_tokens_details: {cached_tokens: 0}, output_tokens: 50,
              output_tokens_details: {reasoning_tokens: 0}, total_tokens: 150},
            output_text: JSON.stringify({reply}), output: []};
        }},
      }));
    }
    return snapshot;
  }}, true);

  assert.equal((await adapter.read()).turns[0].state, 'thinking');
  assert.equal(reads, 1);
  finish = true;
  const {turns} = await adapter.read();
  assert.equal(turns.length, 1);
  assert.equal(turns[0].task?.state, 'completed');
  assert.equal(turns[0].state, 'ready');
  assert.equal(turns[0].reply, reply);
  assert.ok(reads <= 3, 'at most one extra read for the entire page');
  const previous = reads;
  assert.equal((await adapter.read()).turns[0].reply, reply);
  assert.equal(reads, previous + 1, 'no extra read on a consistent page');
  assert.equal(turns[0].missingStoredTurn, undefined);
  let staleReads = 0;
  const stale = createStudioTaskConversationAdapter(actor, {...base, read: async () => {
    staleReads++;
    return older;
  }}, true);
  const gap = (await stale.read()).turns[0];
  assert.equal(staleReads, 2);
  assert.equal(gap.task?.state, 'completed');
  assert.equal(gap.missingStoredTurn, true);
  assert.equal(gap.reply, null);
  assert.equal(calls, 1);
  assert.equal((await service.read(input.requestId)).reservedCredits, 0);
});
