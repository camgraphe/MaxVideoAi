import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MILO_ASTRA } from '../frontend/src/lib/studio/assistance-contract';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import { handleMcpHttpRequest, type McpHttpHandlerDeps } from '../frontend/src/server/mcp/http-handler';
import {
  readStudioAssistanceStatus,
  chooseStudioAssistance,
} from '../frontend/src/server/studio/assistance-ledger';
import { runPromptAssistanceWorkerOnce } from '../frontend/src/server/prompt-assistance/worker';
import type { PromptRequestScope } from '../frontend/src/server/prompt-assistance/repository';
import { studioAssistancePolicy } from '../frontend/src/server/studio/assistance-policy';
import { studioTaskFixture } from './helpers/studio-task-fixture';

const principal: AgentPrincipal = {
  userId: 'story-editor',
  clientId: 'client-1',
  emailVerified: true,
  authMethod: 'oauth',
};
const url = 'https://api.maxvideoai.com/mcp';
const status = { version: 1, action: 'status' };
const method = 'com.maxvideoai/milo';

async function rpc(
  params: object,
  desktopMilo: McpHttpHandlerDeps['desktopMilo'],
  actor = principal,
  paid = true,
  methodName = method,
) {
  const res = await handleMcpHttpRequest(
    new Request(url, {
      method: 'POST',
      headers: {
        host: 'api.maxvideoai.com',
        authorization: 'Bearer test-token',
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        'mcp-protocol-version': '2025-11-25',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: methodName, params }),
    }),
    {
      enabled: true,
      config: {
        apiHost: 'api.maxvideoai.com',
        resourceUrl: url,
        protectedResourceMetadataUrl: 'https://api.maxvideoai.com/.well-known/oauth-protected-resource/mcp',
        accountUrl: 'https://maxvideoai.com/account/connections',
      },
      resolvePrincipal: async () => actor,
      runtimeCapabilities: { paidGeneration: paid, referenceUploads: false, audioGeneration: false },
      desktopMilo,
    },
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control') ?? '', /private.*no-store/);
  const line = (await res.text()).split('\n').find((row) => row.startsWith('data: '));
  assert.ok(line);
  const packet = JSON.parse(line.slice(6));
  assert.equal(packet.id, 7);
  return packet.result ?? packet.error;
}

test('the text extension is not a public tool and accepts no ambient identity, purchase, upload or account mutation', async () => {
  const deps = {
    enabled: true,
    policy: studioAssistancePolicy({ STUDIO_ASSISTANCE_ENABLED: 'true' }),
    authorize: async () => 'LEGAL_CONSENT_REQUIRED',
  };
  assert.equal((await rpc(status, deps, principal, false)).code, -32601);
  assert.equal((await rpc(status, deps, { ...principal, clientId: null })).error, 'AUTH_REQUIRED');
  assert.equal((await rpc(status, deps, { ...principal, emailVerified: false })).error, 'AUTH_REQUIRED');
  assert.equal((await rpc(status, deps)).error, 'LEGAL_CONSENT_REQUIRED');
  assert.equal((await rpc(status, { enabled: false })).error, 'ASSISTANCE_DISABLED');
  const tools = await rpc({}, deps, principal, true, 'tools/list');
  assert.ok(tools.tools.length);
  assert.doesNotMatch(JSON.stringify(tools), /com\.maxvideoai\/milo/);
  const sizes = tools.tools.map((tool: { description: string }) => Buffer.byteLength(tool.description, 'utf8'));
  assert.ok(Math.max(...sizes) <= 2000);
  console.info(
    `Direct profile with generation enabled: ${sizes.length} descriptions, largest ${Math.max(...sizes)} bytes.`,
  );
  for (const payload of [
    { action: 'purchase_pack' },
    { action: 'choose' },
    { action: 'send', level: 'lite' },
    { ...status, history: ['private'] },
    { ...status, attachments: ['file:///private/project'] },
    { ...status, action: 'generate' },
  ]) {
    assert.deepEqual(await rpc(payload, deps), { version: 1, ok: false, error: 'INVALID_REQUEST' });
  }
});

test('both levels use one durable worker and one credit hold per message without changing Create or sharing history across clients', async (t) => {
  const f = await studioTaskFixture(t);
  for (const name of [
    '85_prompt_assistance',
    '87_milo_runtime_bounds',
    '92_milo_reply_workers',
    '93_milo_output_credit_refunds',
    '96_milo_lite_output_allowance',
    '111_milo_launch',
  ])
    await f.pool.query(readFileSync('neon/migrations/' + name + '.sql', 'utf8'));
  const launch = {
    startedAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 86400000).toISOString(),
  };
  const policy = { ...f.policy, launch };
  let work: PromptRequestScope | undefined;
  const deps = {
    enabled: true,
    workersEnabled: true,
    policy,
    authorize: async () => null,
    schedule: (scope: PromptRequestScope) => {
      work = scope;
    },
  };
  const get = async () => readStudioAssistanceStatus(principal.userId, policy);
  const account = (await rpc(status, deps)).account;
  assert.equal(account.included.remaining, 3000);
  assert.equal(account.maxMessageCredits, 250);
  assert.ok(!JSON.stringify(account).includes(principal.userId));
  const sessionId = randomUUID();
  const base = {
    version: 1,
    sessionId,
    requestId: randomUUID(),
    action: 'send',
    field: 'variation',
    level: 'standard',
    limit: 2000,
    locale: 'en',
    revision: account.revision,
    offer: account.offer,
    maxMessageCredits: 250,
    funding: 'included',
    message: 'Keep the action, make it night.',
    current: 'Two couriers sprint through the station.',
    candidate: '',
    settings: '16:9',
  };
  const read = (id: string) => ({ version: 1, action: 'result', sessionId, requestId: id });
  for (const extra of [
    { history: [] },
    { media: 'file:///private' },
    { userId: 'someone' },
    { level: 'lite' },
    { chargeWallet: true },
    { locale: 'invalid' },
  ]) {
    assert.equal((await rpc({ ...base, ...extra }, deps)).error, 'INVALID_REQUEST');
  }
  for (const extra of [
    { offer: 'x'.repeat(64) },
    { revision: 17 },
    { funding: 'allow_purchased' },
    { maxMessageCredits: 251 },
  ])
    assert.equal((await rpc({ ...base, ...extra }, deps)).error, 'ASSISTANCE_SELECTION_CHANGED');
  assert.equal((await rpc(base, { ...deps, policy: f.policy })).error, 'ASSISTANCE_SELECTION_CHANGED');
  assert.equal((await rpc(base, deps, { ...principal, clientId: 'other-app' })).error, 'ASSISTANCE_SELECTION_CHANGED');
  assert.equal(work, undefined);
  const lost = randomUUID();
  assert.equal((await rpc({ ...read(lost), action: 'recover' }, deps)).state, 'failed');
  assert.equal((await rpc({ ...base, requestId: lost }, deps)).error, 'REQUEST_CLOSED');
  let count = 0;
  let previousBalance = account.included.remaining;
  for (const level of ['standard', 'max']) {
    const input =
      level === 'standard'
        ? base
        : { ...base, level, requestId: randomUUID(), message: 'Keep the lighting and remove the crowd.' };
    const pair = await Promise.all([rpc(input, deps), rpc(input, deps)]);
    assert.deepEqual(
      pair.map((item) => item.state),
      ['pending', 'pending'],
    );
    assert.ok(work);
    assert.notEqual(work.sessionId, input.sessionId);
    assert.notEqual(work.requestId, input.requestId);
    assert.equal(
      (await rpc({ ...input, level: level === 'max' ? 'standard' : 'max' }, deps)).error,
      'REQUEST_CONFLICT',
    );
    assert.equal(
      (await rpc({ ...input, funding: 'allow_purchased' }, deps)).error,
      'ASSISTANCE_SELECTION_CHANGED',
    );
    assert.equal((await rpc({ ...input, requestId: randomUUID() }, deps)).error, 'REQUEST_PENDING');
    const proposed = 'A lone courier runs through a moonlit station.';
    let counted: unknown;
    const run = () =>
      runPromptAssistanceWorkerOnce({
        scope: work,
        enabled: true,
        policy,
        executionDependencies: {
          count: async (params) => {
            counted = params;
            return 16000;
          },
          create: async (params) => {
            count++;
            assert.deepEqual(counted, params);
            assert.equal(params.model, MILO_ASTRA);
            assert.equal(params.reasoning?.effort, level === 'standard' ? 'medium' : 'high');
            assert.equal(params.store, false);
            assert.match(String(params.instructions), /MaxVideoAI Desktop/);
            assert.equal(params.tools, undefined);
            assert.match(JSON.stringify(params.input), /Two couriers/);
            if (level === 'max') assert.match(JSON.stringify(params.input), /moonlit station/);
            return {
              id: randomUUID(),
              model: params.model,
              service_tier: 'default',
              status: 'completed',
              output: [],
              output_text: JSON.stringify({
                kind: 'replacement',
                reply: 'A quieter night version.',
                text: proposed,
                analysisRequest: null,
              }),
              usage: {
                input_tokens: 1000,
                input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
                output_tokens: 1000,
              },
            } as never;
          },
        },
      });
    assert.equal(await run(), true);
    assert.equal(await run(), false);
    const pointer = read(input.requestId);
    const answer = await rpc(pointer, deps);
    assert.equal(answer.state, 'complete', JSON.stringify(answer));
    assert.equal(answer.level, level);
    assert.equal(answer.reply.text, proposed);
    assert.equal(answer.field, 'variation');
    assert.equal(answer.chargedCredits, 40);
    assert.equal(answer.account.included.remaining, previousBalance - 40);
    assert.equal(answer.account.included.reserved, 0);
    previousBalance -= 40;
    assert.deepEqual(await rpc({ ...pointer, action: 'recover' }, deps), answer);
    assert.deepEqual(await rpc(input, deps), answer);
    for (const actor of [
      { ...principal, userId: 'other' },
      { ...principal, clientId: 'client-2' },
    ])
      assert.equal((await rpc(pointer, deps, actor)).error, 'REQUEST_NOT_FOUND');
    assert.equal((await get()).selectedModel, 'gpt-6.1-terra');
    assert.equal((await get()).revision, account.revision);
  }
  assert.equal(count, 2);
  assert.equal((await get()).credits?.purchased.remaining, 0);
  assert.equal((await f.pool.query('SELECT count(*)::int AS n FROM studio_assistance_calls')).rows[0].n, 2);
  const capped = { ...base, requestId: randomUUID(), maxMessageCredits: 1 };
  assert.equal((await rpc(capped, deps)).state, 'pending');
  await runPromptAssistanceWorkerOnce({
    scope: work,
    enabled: true,
    policy,
    executionDependencies: {
      count: async () => 16000,
      create: async () => {
        count++;
        throw Error('No provider call permitted.');
      },
    },
  });
  const refused = await rpc(read(capped.requestId), deps);
  assert.equal(refused.state, 'failed');
  assert.equal(count, 2);
  assert.equal((await get()).credits?.included.remaining, previousBalance);
  await chooseStudioAssistance(
    principal.userId,
    { action: 'select_sol', expectedRevision: account.revision },
    policy,
  );
  assert.equal((await rpc({ ...base, requestId: randomUUID() }, deps)).error, 'ASSISTANCE_SELECTION_CHANGED');
  assert.equal((await get()).selectedModel, 'gpt-6.1-sol');
});

test('an enabled web pack cannot fund an included-only desktop turn after monthly credits run out', async (t) => {
  const f = await studioTaskFixture(t);
  for (const name of [
    '85_prompt_assistance',
    '87_milo_runtime_bounds',
    '92_milo_reply_workers',
    '93_milo_output_credit_refunds',
    '96_milo_lite_output_allowance',
  ])
    await f.pool.query(readFileSync('neon/migrations/' + name + '.sql', 'utf8'));
  const { policy } = f;
  const { userId } = principal;
  const get = async () => readStudioAssistanceStatus(userId, policy);
  const initial = await get();
  await f.pool.query(
    "INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES($1,'topup',1000,'USD')",
    [userId],
  );
  await chooseStudioAssistance(
    userId,
    {
      action: 'purchase_pack',
      tariffVersion: initial.tariff.version,
      amountCents: 200,
      purchaseKey: randomUUID(),
      expectedRevision: initial.revision,
    },
    policy,
  );
  await f.pool.query(
    "UPDATE studio_assistance_credit_lots SET consumed_credits=total_credits WHERE kind='included' AND user_id=$1",
    [userId],
  );
  let scope: PromptRequestScope | undefined;
  const deps = {
    enabled: true,
    workersEnabled: true,
    policy,
    authorize: async () => null,
    schedule: (target: PromptRequestScope) => {
      scope = target;
    },
  };
  const { account } = await rpc(status, deps);
  assert.equal(account.purchased.enabled, true);
  assert.equal(account.included.remaining, 0);
  assert.equal(account.purchased.remaining, 2000);
  const base = {
    action: 'send',
    version: 1,
    sessionId: randomUUID(),
    level: 'standard',
    limit: 24000,
    field: 'edit',
    locale: 'en',
    offer: account.offer,
    revision: account.revision,
    maxMessageCredits: 2000,
    message: 'Move the second marker to eight seconds.',
    current: JSON.stringify({ cut: { markers: [{ id: 'M1' }, { id: 'M2' }] } }),
    candidate: '',
    settings: '',
  };
  let calls = 0;
  const edit = { question: '', edits: [{ op: 'move_marker', marker: 'M2', at: 8 }] };
  for (const funding of ['included', 'allow_purchased', 'included']) {
    const requestId = randomUUID();
    const saved = await rpc({ ...base, funding, requestId }, deps);
    assert.equal(saved.state, 'pending', JSON.stringify(saved));
    assert.ok(scope);
    await runPromptAssistanceWorkerOnce({
      scope,
      enabled: true,
      policy,
      executionDependencies: {
        count: async () => 1500,
        create: async (params) => {
          calls++;
          return {
            id: randomUUID(),
            model: params.model,
            service_tier: 'default',
            status: 'completed',
            output: [],
            output_text: JSON.stringify({
              kind: 'replacement',
              reply: 'Review one marker move.',
              text: JSON.stringify(edit),
              analysisRequest: null,
            }),
            usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 0 }, output_tokens: 1000 },
          } as never;
        },
      },
    });
    const result = await rpc({ action: 'result', version: 1, sessionId: base.sessionId, requestId }, deps);
    if (funding === 'included') {
      assert.equal(result.state, 'failed', JSON.stringify(result));
      assert.equal(result.error, 'included_exhausted');
    } else {
      assert.equal(result.state, 'complete', JSON.stringify(result));
      assert.deepEqual(JSON.parse(result.reply.text), edit);
      assert.ok(result.chargedCredits > 0);
      assert.equal(result.account.purchased.remaining, 2000 - result.chargedCredits);
    }
    assert.equal((await get()).paid.enabled, true);
  }
  assert.equal(calls, 1);
  assert.equal(
    (await f.pool.query("SELECT count(*)::int AS n FROM studio_assistance_calls WHERE mode='paid_sol'")).rows[0]
      .n,
    1,
  );
});
