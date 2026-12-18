import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { getAgentModelDetails } from '../frontend/src/server/agent-api/model-details';
import { recommendAgentModels } from '../frontend/src/server/agent-api/model-recommendations';
import { listPublicAgentGenerationEngines } from '../frontend/src/server/agent-api/model-catalog';
import { calculateAgentProjectBudget } from '../frontend/src/server/agent-api/project-budget';
import { AgentApiError } from '../frontend/src/server/agent-api/errors';
import type { AgentAccountStatus, AgentModelDetails } from '../frontend/src/server/agent-api/types';
import { createMaxVideoAiMcpServer, type MaxVideoAiMcpServices } from '../frontend/src/server/mcp/server';
import { auditableMcpToolName, handleMcpHttpRequest } from '../frontend/src/server/mcp/http-handler';

const principal = { userId: 'owner-user', clientId: 'private-oauth-client', emailVerified: true, authMethod: 'oauth' as const };
const quoteId = '11111111-1111-4111-8111-111111111111';
const account: AgentAccountStatus = {
  accountId: principal.userId, clientId: principal.clientId, emailVerified: true,
  wallet: { amountCents: 500, pendingCents: 25, currency: 'USD' },
  trial: { status: 'disabled' },
  spendingLimits: { perGenerationCents: null, dailyCents: null, webApprovalAboveCents: null },
  accountUrl: 'https://maxvideoai.com/account/connections',
  destinations: {
    connections: { type: 'open_url', purpose: 'account_connections', label: 'Connections', url: 'https://maxvideoai.com/account/connections' },
    billing: { type: 'open_url', purpose: 'billing', label: 'Add credits', url: 'https://maxvideoai.com/billing' },
    library: { type: 'open_url', purpose: 'media_library', label: 'Library', url: 'https://maxvideoai.com/app/library' },
    videoWorkspace: { type: 'open_url', purpose: 'video_workspace', label: 'Video', url: 'https://maxvideoai.com/app' },
    imageWorkspace: { type: 'open_url', purpose: 'image_workspace', label: 'Image', url: 'https://maxvideoai.com/app/image' },
    support: { type: 'open_url', purpose: 'support', label: 'Support', url: 'https://maxvideoai.com/contact' },
  },
};
const details: AgentModelDetails = {
  id: 'minimax-h3', label: 'MiniMax H3', slug: 'minimax-h3', surface: 'video',
  availability: 'available', generationEnabled: true, lifecycle: 'current', successor: null,
  recommendedByDefault: true, prelaunch: false, modes: [], guidance: null, promptingSources: [],
  links: { model: 'https://maxvideoai.com/models/minimax-h3', pricing: 'https://maxvideoai.com/pricing', examples: null },
  catalogUpdatedAt: '2026-09-29T00:00:00.000Z',
};

// Database/provider calls are replaced at the injected service boundary; the SDK,
// registered schemas, profile selection and result serialization remain real.
function services(): MaxVideoAiMcpServices {
  const unused = async (): Promise<never> => { throw new Error('Unexpected external operation'); };
  return {
    getAccountStatus: async () => account, listModels: async () => [], getModelDetails: async () => details,
    recommendModels: async () => ({ recommendations: [], nextAction: 'clarify_requirements' }),
    calculateProjectBudget: unused, prepareGeneration: unused,
    confirmGeneration: async () => { throw new AgentApiError('INSUFFICIENT_FUNDS', 'Add funds before confirming this generation.', false, { type: 'open_url', url: 'https://maxvideoai.com/billing' }); },
    getGenerationStatus: unused, listRecentGenerations: unused, createTopupLink: unused,
    listMedia: unused, createReferenceUploadLink: unused, importReferenceFiles: unused,
    listAudioCapabilities: unused, prepareAudioGeneration: unused, confirmAudioGeneration: unused,
    prepareMontage: unused, createStudioMontage: unused,
    readStudioTimeline: unused, editStudioTimeline: unused, prepareStudioExport: unused, confirmStudioExport: unused, getStudioExport: unused,
  };
}
async function connected(distributionProfile: 'direct' | 'openai-directory', extra = {}, overrides: Partial<MaxVideoAiMcpServices> = {}) {
  const server = createMaxVideoAiMcpServer(principal, { ...services(), ...overrides }, {
    paidGeneration: true, referenceUploads: false, distributionProfile, ...extra,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: 'directory-contract', version: '1.0.0' });
  await client.connect(clientTransport);
  return { client, close: async () => { await client.close(); await server.close(); } };
}
function payload(result: Awaited<ReturnType<Client['callTool']>>) {
  const value = result.structuredContent as Record<string, unknown>;
  const text = (result.content as Array<{ type: string; text?: string }>).find((part) => part.type === 'text')?.text;
  assert.deepEqual(JSON.parse(text!), value, 'text fallback must match the profile result without lost fields');
  return value;
}

test('directory output schema accepts successful export confirmations as well as errors', async () => {
  for (const profile of ['direct', 'openai-directory'] as const) {
    let calls = 0;
    const accepted = {ok: true as const, export: {id: 'owned-export', status: 'queued' as const, progress: 0, message: null, artifact: null}, reused: false};
    const c = await connected(profile, {studioExports: true}, {
      confirmStudioExport: async () => { calls++; return accepted; },
    });
    try {
      await c.client.listTools(); // The SDK caches output validators during discovery.
      const result = await c.client.callTool({name: 'confirm_studio_export', arguments: {projectId: 'project', quoteId, confirmed: true}});
      assert.equal(result.isError, undefined);
      assert.deepEqual(payload(result), accepted);
      assert.equal(calls, 1, 'One accepted confirmation must not appear failed to the SDK client.');
    } finally { await c.close(); }
  }
});

test('directory profile exposes generation and recovery without a purchase tool, even with other gates open', async (t) => {
  const c = await connected('openai-directory', { referenceUploads: true, audioGeneration: true, montagePreparation: true, studioMontageCreation: true, studioTimelineEditing: true, studioExports: true });
  try {
    const tools = (await c.client.listTools()).tools;
    const instructions = c.client.getInstructions() ?? '';
    assert.ok(Buffer.byteLength(instructions) <= 2000);
    assert.match(Buffer.from(instructions).subarray(0, 1000).toString(), /exact quote.*explicit user approval.*one paid attempt/);
    assert.equal(tools.length, 27);
    assert.match(instructions, /get_account_status before.*render/i);
    assert.match(instructions, /zero.*plan/i);
    const description = (name: string) => tools.find(tool => tool.name === name)!.description!;
    assert.match(description('get_account_status'), /before.*upload.*render/i);
    assert.match(description('get_account_status'), /skip.*planning/i);
    for (const name of ['create_reference_upload_link', 'import_reference_files']) {
      assert.match(description(name), /review_reference_rights.*accepted/);
      assert.match(description(name), /get_account_status/);
    }
    assert.match(description('review_reference_rights'), /before.*import/i);
    assert.match(description('compare_generation_prices'), /calculate_project_budget.*referenceRoles/);
    assert.match(description('compare_generation_prices'), /get_account_status before prepare_generation/);
    const comparison = tools.find(tool => tool.name === 'compare_generation_prices')!;
    const fields = comparison.inputSchema.properties as Record<string, { description?: string }>;
    assert.match(fields.settings.description ?? '', /durationSec.*aspectRatio.*audio.*baselineSettings null/);
    assert.match(fields.baselineSettings.description ?? '', /null for an initial estimate.*baselineModelId/);
    assert.match(fields.candidateModelIds.description ?? '', /exact IDs.*list_models/);
    assert.match(description('calculate_project_budget'), /referenceRoles.*upload/i);
    for (const name of ['compare_generation_prices', 'prepare_audio_generation', 'confirm_audio_generation', 'prepare_montage', 'create_studio_montage', 'get_studio_timeline', 'edit_studio_timeline', 'prepare_studio_export', 'confirm_studio_export', 'get_studio_export']) {
      assert.ok(tools.some(tool => tool.name === name), name);
    }
    assert.equal(tools.some((tool) => tool.description?.includes('create_topup_link')), false);
    for (const name of ['prepare_generation', 'prepare_audio_generation']) {
      const tool = tools.find((item) => item.name === name)!;
      assert.match(tool.description ?? '', /exact (?:generation )?cost/);
      assert.match(tool.description ?? '', /costEstimate.*never.*confirm/i);
      assert.match(tool.description ?? '', /confirmation consumes existing account credits/);
      assert.match(tool.description ?? '', /wait for explicit (?:user )?approval.*before confirm_/);
      assert.match(tool.description ?? '', /insufficient.*pause.*render.*brief.*Purchases are unavailable/i);
      assert.doesNotMatch(tool.description ?? '', /top-up|checkout/);
      assert.deepEqual(tool.annotations, { readOnlyHint: false, destructiveHint: false, openWorldHint: false });
      t.diagnostic(`${name}: ${tool.title}, ${Buffer.byteLength(tool.description ?? '')} description bytes.`);
    }
    for (const tool of tools) assert.ok(Buffer.byteLength(tool.description ?? '') <= 2000);
    t.diagnostic(`Directory metadata: ${Buffer.byteLength(instructions)} instruction bytes, ${tools.length} registered tools, largest descriptor ${Math.max(...tools.map((tool) => Buffer.byteLength(tool.description ?? '')))} bytes.`);
    const denied = await c.client.callTool({ name: 'create_topup_link', arguments: { quoteId } });
    assert.equal(denied.isError, true);
    assert.match(JSON.stringify(denied), /not found/i);
  } finally { await c.close(); }
});

test('the full directory exposes 48 tools with explicit effects and bounded instructions', async t => {
  const unexpected = () => { throw new Error('Discovery must not perform an operation'); };
  const c = await connected('openai-directory', {
    referenceUploads:true, audioGeneration:true, montagePreparation:true, studioMontageCreation:true,
    studioTimelineEditing:true, studioExports:true, creatorTools:true, characterStudio:true, characterBuilder:true,
  }, {
    creatorTools: { list:unexpected, prepare:unexpected, confirm:unexpected, status:unexpected, readDocument:unexpected,
      editDocument:unexpected, prepareExport:unexpected, prepareStudio:unexpected, exportText:unexpected },
    characterStudio:unexpected, characterBuilder:unexpected,
  });
  try {
    const {tools} = await c.client.listTools();
    const instructions = c.client.getInstructions() ?? '';
    assert.equal(tools.length, 48);
    assert.deepEqual(tools.filter(tool => auditableMcpToolName({params:{name:tool.name}}) !== tool.name)
      .map(tool => tool.name), [], 'Every registered directory tool must be covered by the audit allowlist');
    assert.equal(auditableMcpToolName({params:{name:'unregistered_sensitive_text'}}), null);
    assert.match(instructions, /Never replace a named model without approval/);
    assert.match(Buffer.from(instructions).subarray(0,1000).toString(), /get_account_status before.*render/i);
    assert.match(Buffer.from(instructions).subarray(0,1000).toString(), /review_reference_rights before.*import/i);
    assert.ok(Buffer.byteLength(instructions) <= 2000);
    assert.match(Buffer.from(instructions).subarray(0,1000).toString(), /exact quote.*explicit user approval.*One paid attempt/);
    assert.ok(!tools.some(tool => tool.name === 'create_topup_link'));
    for (const tool of tools) {
      assert.ok(Buffer.byteLength(tool.description ?? '') <= 2000, tool.name);
      for (const hint of ['readOnlyHint','destructiveHint','openWorldHint'] as const) {
        assert.equal(typeof tool.annotations?.[hint], 'boolean', tool.name + ' ' + hint);
      }
    }
    t.diagnostic('Full profile instruction bytes ' + Buffer.byteLength(instructions));
    t.diagnostic('Description bytes ' + tools.map(tool => tool.name + '=' + Buffer.byteLength(tool.description ?? '')).join(' '));
  } finally { await c.close(); }
});

test('directory account response keeps usable entitlements and destinations without internal IDs or billing, without mutating services', async () => {
  const c = await connected('openai-directory');
  try {
    const value = payload(await c.client.callTool({ name: 'get_account_status', arguments: {} }));
    assert.equal('clientId' in value, false);
    assert.equal('accountId' in value, false);
    assert.deepEqual(value.wallet, { amountCents: 500, pendingCents: 25, currency: 'USD' });
    assert.deepEqual(value.spendingLimits, { perGenerationCents: null, dailyCents: null, webApprovalAboveCents: null });
    const destinations = value.destinations as Record<string, unknown>;
    assert.equal('billing' in destinations, false);
    assert.equal((destinations.library as { url: string }).url, 'https://maxvideoai.com/app/library');
    assert.equal(account.clientId, 'private-oauth-client');
    assert.equal(account.destinations.billing.url, 'https://maxvideoai.com/billing');
  } finally { await c.close(); }
});

test('only the directory offers planning at zero with the returned trial state and no purchase handoff', async () => {
  for (const profile of ['direct', 'openai-directory'] as const) {
    for (const available of [false, true]) {
      const trial = available
        ? {status:'available' as const, preset:{engineId:'example', surface:'video' as const, mode:'t2v' as const, durationSec:5, resolution:'720p', aspectRatios:['16:9'], audioOptional:true, outputCount:1 as const}}
        : {status:'disabled' as const};
      const status = {...account, wallet:{...account.wallet, amountCents:0}, trial};
      const c = await connected(profile, {}, { getAccountStatus: async () => status });
      try {
        await c.client.listTools();
        const value = payload(await c.client.callTool({name:'get_account_status', arguments:{}}));
        if (profile === 'direct') {
          assert.deepEqual(value, status);
          continue;
        }
        assert.deepEqual(value.trial, trial);
        assert.match(String(value.renderGuidance), /0 credits.*prompt/i);
        assert.doesNotMatch(JSON.stringify(value), /billing|checkout|purchase|top.?up|private-oauth-client/i);
        assert.equal(String(value.renderGuidance).includes('preset'), available);
      } finally { await c.close(); }
    }
  }
});

test('both MCP profiles carry a spoken portrait from live model facts to a photo-only estimate without uploads', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-18T02:00:00Z') });
  const catalog = {
    listEngines: async () => listFalEngines().filter(entry => entry.category === 'video').map(entry => entry.engine),
    surfaceByEngineId: () => 'video' as const,
  };
  const engines = await listPublicAgentGenerationEngines(catalog);
  for (const profile of ['direct', 'openai-directory'] as const) {
    let prices = 0;
    const c = await connected(profile, {}, {
      getAccountStatus: async () => { throw new Error('Planning does not require the wallet'); },
      recommendModels: input => recommendAgentModels(input, catalog),
      getModelDetails: id => getAgentModelDetails(id, catalog),
      calculateProjectBudget: (input, owner) => calculateAgentProjectBudget(input, owner, {
        listPublicEngines: async () => engines,
        computeCatalogRevision: () => 'mcp-catalog-v2:fixture',
        getMembershipStatus: async () => ({ pricing: {
          tier: 'member', source: 'app_receipts_rolling_30d', spent30Cents: 0, thresholdCents: 0, discountPercent: 0,
        } }),
        priceGeneration: async (request, membershipTier) => {
          prices++;
          assert.equal(request.references.length, 2);
          assert.equal(request.settings.audio, true);
          const pricingSnapshot = { totalCents: 417, currency: 'EUR', membershipTier };
          return { priceCents: pricingSnapshot.totalCents, currency: pricingSnapshot.currency, membershipTier, pricingSnapshot };
        },
      }),
    });
    try {
      const tools = (await c.client.listTools()).tools;
      const budget = tools.find(tool => tool.name === 'calculate_project_budget')!;
      assert.match(budget.description!, /imageOnlyBudgetRole/);
      assert.match(JSON.stringify(budget.inputSchema), /reference_image/);
      assert.equal(budget.annotations?.readOnlyHint, true);
      const recommend = async (input: Record<string, unknown>) => {
        const result = payload(await c.client.callTool({ name: 'recommend_models', arguments: { surface: 'video', ...input } }));
        return (result.recommendations as Array<{ model: { id: string } }>)[0]?.model.id;
      };
      for (const name of ['recommend_models', 'list_models']) {
        const filter = tools.find(tool => tool.name === name)!.inputSchema.properties?.maxDurationSec;
        assert.match(JSON.stringify(filter), /single clip.*finished film/);
      }
      const minute = payload(await c.client.callTool({ name: 'recommend_models', arguments: {
        surface:'video', mode:'ref2v', referenceImages:true, audio:true, useCase:'character_scene', maxDurationSec:60,
      }}));
      assert.deepEqual(minute.recommendations, []);
      assert.equal(minute.nextAction, 'clarify_requirements');
      assert.match(String(minute.message), /single clip.*total.*calculate_project_budget.*continuous/i);
      assert.equal(await recommend({ mode: 'v2v', useCase: 'source_edit' }), 'happywan');
      assert.equal(await recommend({ mode: 'v2v', useCase: 'source_edit', audio: false, referenceImages: false }), 'happywan');
      const edit = payload(await c.client.callTool({ name: 'recommend_models', arguments: {
        surface: 'video', useCase: 'source_edit', referenceImages: false, audio: false,
      }}));
      const options = edit.recommendations as Array<{ model: { modes: string[] } }>;
      assert.ok(options.length);
      for (const {model} of options) assert.deepEqual(model.modes, ['v2v']);
      for (const field of ['audio', 'referenceImages']) {
        assert.match(JSON.stringify(tools.find(t => t.name === 'recommend_models')!.inputSchema.properties?.[field]), /optional/i);
        assert.match(JSON.stringify(tools.find(t => t.name === 'list_models')!.inputSchema.properties?.[field]), /capability/i);
      }
      const id = await recommend({ mode: 'ref2v', audio: true, referenceImages: true, useCase: 'character_scene' });
      assert.equal(id, 'happywan');
      const facts = payload(await c.client.callTool({ name: 'get_model_details', arguments: { id } })) as unknown as AgentModelDetails;
      assert.equal(facts.modes.find(mode => mode.mode === 'v2v')?.inheritsSourceFraming, true);
      assert.match(tools.find(t => t.name === 'get_model_details')!.description!, /inheritsSourceFraming/);
      for (const name of ['list_models', 'recommend_models', 'prepare_generation', 'compare_generation_prices']) {
        assert.match(JSON.stringify(tools.find(t => t.name === name)!.inputSchema), /inheritsSourceFraming/, name);
      }
      const role = facts.modes.find(mode => mode.mode === 'ref2v')?.imageOnlyBudgetRole;
      assert.equal(role, 'reference_image');
      assert.ok(facts.modes.every(mode => mode.mode === 'ref2v' || !mode.imageOnlyBudgetRole));
      const calc = async (referenceRoles: string[], purpose: string) => c.client.callTool({
        name: 'calculate_project_budget',
        arguments: { proposals: [{ name: purpose, lines: [{
          purpose, engineId: id, mode: 'ref2v', referenceRoles, clipCount: 2, attemptsPerClip: 1,
          settings: { resolution: '720p', aspectRatio: '16:9', durationSec: 30, audio: true },
        }] }] },
      });
      for (const purpose of ['Garder le visage et changer le décor', 'Keep the speaker and change the setting']) {
        const result = await calc([role, role], purpose);
        assert.equal(result.isError, undefined);
        const estimate = payload(result);
        assert.equal(estimate.quoteRequired, true);
        const [proposal] = estimate.proposals as Array<{ name: string; total: unknown; intendedOutputDurationSec: number; lines: Array<{ referenceAssumption: string }> }>;
        assert.equal(proposal.name, purpose);
        assert.equal(proposal.lines[0].referenceAssumption, 'images_only');
        assert.equal(proposal.intendedOutputDurationSec, 60);
        assert.deepEqual(proposal.total, { amountCents: 834, currency: 'EUR' });
        assert.doesNotMatch(JSON.stringify(estimate), /quoteId|assetId|project-pricing|PRIVATE/);
      }
      const ambiguous = await calc(['reference'], 'Unknown media');
      assert.equal(ambiguous.isError, true);
      assert.match(JSON.stringify(payload(ambiguous)), /REFERENCE_REQUIRED/);
      assert.equal(prices, 2);
    } finally { await c.close(); }
  }
});

test('directory model details preserve live capabilities and the informational pricing page', async () => {
  const c = await connected('openai-directory');
  try {
    const descriptor = (await c.client.listTools()).tools.find((tool) => tool.name === 'get_model_details')!;
    assert.match(descriptor.description!, /promptingSources contains reviewed official provider guides/);
    assert.match(descriptor.description!, /empty list means this response contains no reviewed guide/);
    assert.doesNotMatch(descriptor.description!, /substitute web search/);
    assert.match(JSON.stringify(descriptor.outputSchema), /inheritsSourceFraming/);
    const value = payload(await c.client.callTool({ name: 'get_model_details', arguments: { id: 'minimax-h3' } }));
    assert.deepEqual(value.links, details.links);
    assert.equal(value.generationEnabled, true);
    assert.equal(details.links.pricing, 'https://maxvideoai.com/pricing');
  } finally { await c.close(); }
});

test('directory funding failure explains unavailable entitlements without a checkout or implicit retry', async () => {
  const c = await connected('openai-directory');
  try {
    const result = await c.client.callTool({ name: 'confirm_generation', arguments: { quoteId, confirmed: true } });
    assert.equal(result.isError, true);
    const error = payload(result).error as Record<string, unknown>;
    assert.equal(error.code, 'INSUFFICIENT_FUNDS');
    assert.equal(error.retryable, false);
    assert.equal(error.nextAction, null);
    assert.match(String(error.message), /entitlements/i);
    assert.doesNotMatch(JSON.stringify(error), /billing|add funds|top.?up|buy|purchase|checkout/i);
  } finally { await c.close(); }
});

test('direct profile still exposes top-up and existing account fields after a directory request', async () => {
  const c = await connected('direct');
  try {
    assert.ok((await c.client.listTools()).tools.some((tool) => tool.name === 'create_topup_link'));
    assert.match((await c.client.listTools()).tools.find((tool) => tool.name === 'get_model_details')!.description!, /do not invent a guide or substitute web search/);
    assert.deepEqual(payload(await c.client.callTool({ name: 'get_account_status', arguments: {} })), account);
    assert.deepEqual(payload(await c.client.callTool({ name: 'get_model_details', arguments: { id: 'minimax-h3' } })), details);
  } finally { await c.close(); }
});

test('HTTP endpoint resolves the server-owned directory profile and rejects unknown configuration', async () => {
  const previous = process.env.MCP_DISTRIBUTION_PROFILE;
  const request = () => new Request('https://api.maxvideoai.com/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', host: 'api.maxvideoai.com' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  const deps = {
    enabled: true, config: {
      apiHost: 'api.maxvideoai.com', resourceUrl: 'https://api.maxvideoai.com/mcp',
      protectedResourceMetadataUrl: 'https://api.maxvideoai.com/.well-known/oauth-protected-resource/mcp',
      accountUrl: 'https://maxvideoai.com/account/connections',
    },
    resolvePrincipal: async () => principal, services: services(),
    runtimeCapabilities: { paidGeneration: true, referenceUploads: false, audioGeneration: false, montagePreparation: false },
  };
  try {
    process.env.MCP_DISTRIBUTION_PROFILE = 'openai-directory';
    const response = await handleMcpHttpRequest(request(), deps);
    assert.equal(response.status, 200);
    const body = await response.text();
    assert.doesNotMatch(body, /create_topup_link/);
    assert.match(body, /confirm_generation/);
    process.env.MCP_DISTRIBUTION_PROFILE = 'invalid-profile';
    assert.equal((await handleMcpHttpRequest(request(), deps)).status, 503);
  } finally {
    if (previous === undefined) delete process.env.MCP_DISTRIBUTION_PROFILE;
    else process.env.MCP_DISTRIBUTION_PROFILE = previous;
  }
});

async function withDirectoryChannel(callback: () => Promise<void>) {
  const values = { NODE_ENV: 'production', MCP_OPENAI_DIRECTORY_ENABLED: 'true', MCP_DISTRIBUTION_PROFILE: 'direct' };
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  try { await callback(); } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
}

const channelDeps = () => ({
  enabled: true,
  config: {
    apiHost: 'api.maxvideoai.com', resourceUrl: 'https://api.maxvideoai.com/mcp',
    protectedResourceMetadataUrl: 'https://api.maxvideoai.com/.well-known/oauth-protected-resource/mcp',
    accountUrl: 'https://maxvideoai.com/account/connections',
  },
  resolvePrincipal: async () => principal, services: services(),
  runtimeCapabilities: { paidGeneration: true, referenceUploads: true, audioGeneration: true, montagePreparation: true },
});

function channelRequest(host: string, method = 'tools/list', params: object = {}, path = '/mcp', extraHeaders = {}) {
  return new Request(`https://${host}${path}`, {
    method: 'POST', headers: { host, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...extraHeaders },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

async function httpPayload(response: Response) {
  if (response.headers.get('content-type')?.includes('application/json')) return response.json();
  const line = (await response.text()).split('\n').find((line) => line.startsWith('data: '));
  assert.ok(line, 'the real transport must return a protocol response');
  return JSON.parse(line.slice(6));
}

test('one deployment serves distinct inventories by exact host, including direct access to the internal route', async () => {
  await withDirectoryChannel(async () => {
    for (const path of ['/mcp', '/api/mcp']) {
      const openai = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com', 'tools/list', {}, path, {
        'x-mcp-distribution-profile': 'direct', 'user-agent': 'Claude',
      }), channelDeps());
      assert.equal(openai.status, 200);
      const directoryTools = (await httpPayload(openai)).result.tools.map((tool: { name: string }) => tool.name);
      assert.ok(directoryTools.includes('confirm_generation'));
      assert.equal(directoryTools.includes('create_topup_link'), false);
      for (const name of ['prepare_audio_generation', 'confirm_audio_generation', 'prepare_montage']) assert.ok(directoryTools.includes(name), name);
      const direct = await handleMcpHttpRequest(channelRequest('api.maxvideoai.com', 'tools/list', {}, path, {
        'x-forwarded-host': 'openai-mcp.maxvideoai.com', 'x-mcp-distribution-profile': 'openai-directory', 'user-agent': 'ChatGPT',
      }), channelDeps());
      assert.equal(direct.status, 200);
      assert.ok((await httpPayload(direct)).result.tools.some((tool: { name: string }) => tool.name === 'create_topup_link'));
    }
  });
});

test('the directory audits permission calls without recording the card challenge or accepting unknown names', async () => {
  await withDirectoryChannel(async () => {
    const events: unknown[] = [];
    const deps = { ...channelDeps(), recordEvent: async (event: unknown) => { events.push(event); return true; } };
    for (const name of ['record_reference_choice', 'unregistered_sensitive_text']) {
      const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com', 'tools/call', {
        name, arguments: { challenge:'never-log-this', accepted:false },
      }), deps);
      assert.equal((await httpPayload(response)).result.isError, true);
    }
    assert.deepEqual(events, [{
      eventType:'tool_call', userId:principal.userId, oauthClientId:principal.clientId,
      tool:'record_reference_choice', outcome:'failure', errorCode:'PARAMETER_INVALID', surface:null, engineId:null,
    }]);
  });
});

test('the dedicated HTTP channel projects account data and rejects a purchase call without executing the service', async () => {
  await withDirectoryChannel(async () => {
    const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com', 'tools/call', {
      name: 'get_account_status', arguments: {},
    }), channelDeps());
    assert.equal(response.status, 200);
    const result = (await httpPayload(response)).result;
    const value = payload(result);
    assert.equal('accountId' in value, false);
    assert.equal('clientId' in value, false);
    assert.equal('billing' in (value.destinations as object), false);
    const denied = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com', 'tools/call', {
      name: 'create_topup_link', arguments: { quoteId, distributionProfile: 'direct' },
    }), channelDeps());
    const rejected = (await httpPayload(denied)).result;
    assert.equal(rejected.isError, true);
    assert.match(JSON.stringify(rejected), /not found/i);
  });
});

test('directory preparation retains the published error contract and audits missing reference permission', async () => {
  await withDirectoryChannel(async () => {
    const deps = channelDeps();
    const accountUrl = 'https://maxvideoai.com/account/reference-rights?account=test';
    const audit: Array<string | null> = [];
    deps.services.prepareGeneration = async () => {
      throw new AgentApiError('REFERENCE_RIGHTS_REQUIRED', 'Review reference permissions.', false,
        { type: 'open_url', url: accountUrl });
    };
    const host = 'openai-mcp.maxvideoai.com';
    const { result: { tools } } = await httpPayload(await handleMcpHttpRequest(channelRequest(host), deps));
    for (const name of ['prepare_generation', 'confirm_generation', 'review_reference_rights']) {
      const { outputSchema } = tools.find((tool: { name: string }) => tool.name === name);
      for (const schema of [outputSchema, outputSchema.anyOf[1]]) {
        const codes: string[] = schema.properties.error.properties.code.enum;
        assert.ok(codes.includes('CONFIRMATION_REQUIRED'));
        assert.equal(codes.includes('REFERENCE_RIGHTS_REQUIRED'), name !== 'prepare_generation');
      }
    }

    const response = await handleMcpHttpRequest(channelRequest(host, 'tools/call', {
      name: 'prepare_generation', arguments: { surface: 'image', engineId: 'gpt-image-2', mode: 'i2i',
        prompt: 'A blue poster', references: [{ kind: 'asset', role: 'source', assetId: 'test-image' }] },
    }), { ...deps, recordEvent: async event => { audit.push(event.errorCode); return true; } });
    const { result } = await httpPayload(response);
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.error.code, 'CONFIRMATION_REQUIRED');
    assert.equal(result.structuredContent.error.retryable, false);
    assert.deepEqual(result.structuredContent.error.nextAction, {
      type: 'open_url', url: accountUrl, reason: 'REFERENCE_RIGHTS_REQUIRED',
    });
    assert.equal(result.structuredContent.quoteId, undefined);
    assert.deepEqual(audit, ['REFERENCE_RIGHTS_REQUIRED']);
  });
});

test('the candidate OAuth challenge names its own resource, while disabled and unknown hosts never authenticate', async () => {
  await withDirectoryChannel(async () => {
    const unauthorizedDeps = { ...channelDeps(), resolvePrincipal: async () => { throw new AgentApiError('AUTH_REQUIRED', 'Reconnect.', false); } };
    const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com'), unauthorizedDeps);
    assert.equal(response.status, 401);
    assert.match(response.headers.get('www-authenticate')!, /resource_metadata="https:\/\/openai-mcp.maxvideoai.com\/\.well-known\/oauth-protected-resource\/mcp"/);
    assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform');
    delete process.env.MCP_OPENAI_DIRECTORY_ENABLED;
    const deps = { ...channelDeps(), resolvePrincipal: async (): Promise<never> => { assert.fail('a closed resource must not authenticate'); } };
    for (const host of ['openai-mcp.maxvideoai.com', 'unknown.example', 'openai-mcp.maxvideoai.com:443']) {
      assert.equal((await handleMcpHttpRequest(channelRequest(host), deps)).status, 404);
    }
    const direct = await handleMcpHttpRequest(channelRequest('api.maxvideoai.com'), channelDeps());
    assert.equal(direct.status, 200);
    assert.ok((await httpPayload(direct)).result.tools.some((tool: { name: string }) => tool.name === 'create_topup_link'));
  });
});

test('dual-channel mode fixes both profiles even when the legacy profile variable is removed or changed', async () => {
  await withDirectoryChannel(async () => {
    for (const value of [undefined, 'openai-directory', 'invalid-profile']) {
      if (value === undefined) delete process.env.MCP_DISTRIBUTION_PROFILE;
      else process.env.MCP_DISTRIBUTION_PROFILE = value;
      for (const host of ['api.maxvideoai.com', 'openai-mcp.maxvideoai.com']) {
        const response = await handleMcpHttpRequest(channelRequest(host), channelDeps());
        assert.equal(response.status, 200);
        const names = (await httpPayload(response)).result.tools.map((tool: { name: string }) => tool.name);
        assert.equal(names.includes('create_topup_link'), host === 'api.maxvideoai.com');
      }
    }
  });
});

test('the dedicated HTTP channel rejects a staging primary configuration before authentication', async () => {
  await withDirectoryChannel(async () => {
    const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com'), {
      ...channelDeps(),
      config: {
        apiHost: 'maxvideoai-mcp-staging.vercel.app', resourceUrl: 'https://maxvideoai-mcp-staging.vercel.app/mcp',
        protectedResourceMetadataUrl: 'https://maxvideoai-mcp-staging.vercel.app/.well-known/oauth-protected-resource/mcp',
        accountUrl: 'https://maxvideoai-mcp-staging.vercel.app/account/connections',
      },
      resolvePrincipal: async (): Promise<never> => { assert.fail('an invalid resource must not authenticate'); },
    });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform');
    assert.doesNotMatch(await response.text(), /postgres|supabase|staging-user|client-1/i);
  });
});

test('Vercel previews reject the dedicated HTTP channel before authentication and preserve the primary legacy profile', async () => {
  const previous = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'preview';
    await withDirectoryChannel(async () => {
      const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com'), {
        ...channelDeps(), resolvePrincipal: async (): Promise<never> => { assert.fail('a preview must not authenticate the production-only resource'); },
      });
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform');
      process.env.MCP_DISTRIBUTION_PROFILE = 'openai-directory';
      const primary = await handleMcpHttpRequest(channelRequest('api.maxvideoai.com'), channelDeps());
      assert.equal(primary.status, 200);
      assert.equal((await httpPayload(primary)).result.tools.some((tool: { name: string }) => tool.name === 'create_topup_link'), false);
    });
  } finally {
    if (previous === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous;
  }
});

test('invalid staging activation preserves the primary legacy profile instead of restoring purchase tools', async () => {
  await withDirectoryChannel(async () => {
    process.env.MCP_DISTRIBUTION_PROFILE = 'openai-directory';
    const host = 'maxvideoai-mcp-staging.vercel.app';
    const response = await handleMcpHttpRequest(channelRequest(host), {
      ...channelDeps(), config: {
        apiHost: host, resourceUrl: `https://${host}/mcp`,
        protectedResourceMetadataUrl: `https://${host}/.well-known/oauth-protected-resource/mcp`,
        accountUrl: `https://${host}/account/connections`,
      },
    });
    assert.equal(response.status, 200);
    assert.equal((await httpPayload(response)).result.tools.some((tool: { name: string }) => tool.name === 'create_topup_link'), false);
  });
});


test('directory Audio and Studio exports stop on insufficient entitlements without a commerce handoff', async () => {
  const failure = async (): Promise<never> => { throw new AgentApiError('INSUFFICIENT_FUNDS', 'Add funds at billing.', true, { type: 'open_url', url: 'https://maxvideoai.com/billing' }); };
  const cases = [
    ['prepare_audio_generation', { surface: 'audio', engineId: 'audio-voice', mode: 'voice_only', prompt: 'A line of narration.' }],
    ['confirm_audio_generation', { quoteId, confirmed: true }],
    ['prepare_studio_export', { projectId: 'project', sequenceId: 'sequence', expectedRevision: 0, idempotencyKey: 'export', qualityPreset: 'draft', includeAudio: true }],
    ['confirm_studio_export', { projectId: 'project', quoteId, confirmed: true }],
  ] as const;
  for (const profile of ['direct', 'openai-directory'] as const) {
    const c = await connected(profile, { audioGeneration: true, studioExports: true }, { prepareAudioGeneration: failure, confirmAudioGeneration: failure, prepareStudioExport: failure, confirmStudioExport: failure });
    try {
      if (profile === 'openai-directory') await c.client.listTools();
      for (const [name, args] of cases) {
        const result = await c.client.callTool({ name, arguments: args });
        assert.equal(result.isError, true);
        const error = payload(result).error as Record<string, unknown>;
        assert.equal(error.code, 'INSUFFICIENT_FUNDS', JSON.stringify(result));
        if (profile === 'openai-directory') {
          assert.equal(error.retryable, false);
          assert.equal(error.nextAction, null);
          assert.doesNotMatch(JSON.stringify(error), /billing|add funds|checkout/i);
        } else {
          assert.deepEqual(error.nextAction, { type: 'open_url', url: 'https://maxvideoai.com/billing' });
        }
      }
    } finally { await c.close(); }
  }
});

test('directory widgets declare their origin and shared resources preserve direct HTML and CSP', async () => {
  const direct = await connected('direct', { referenceUploads: true });
  const directory = await connected('openai-directory', { referenceUploads: true });
  try {
    const directResources = (await direct.client.listResources()).resources;
    const resources = (await directory.client.listResources()).resources;
    assert.deepEqual(resources.map((resource) => resource.uri).sort(), [
      'ui://maxvideoai/generation-result-v1.html',
      'ui://maxvideoai/generation-result-v2.html',
      'ui://maxvideoai/generation-result-v3.html',
      'ui://maxvideoai/generation-result-v4.html',
      'ui://maxvideoai/generation-result-v5.html',
      'ui://maxvideoai/generation-result-v6.html',
      'ui://maxvideoai/generation-result-v7.html',
      'ui://maxvideoai/generation-result-v8.html',
      'ui://maxvideoai/generation-result-v9.html',
      'ui://maxvideoai/reference-rights-v1.html',
      'ui://maxvideoai/reference-upload-v1.html',
      'ui://maxvideoai/reference-upload-v2.html',
      'ui://maxvideoai/reference-upload-v3.html',
      'ui://maxvideoai/reference-upload-v4.html',
    ]);
    const shared = resources.filter(resource => resource.uri !== 'ui://maxvideoai/reference-rights-v1.html');
    assert.deepEqual(shared.map(resource => resource.uri), directResources.map(resource => resource.uri));
    for (const resource of resources) {
      assert.equal((resource._meta?.ui as { domain?: string })?.domain, 'https://openai-mcp.maxvideoai.com');
      if (resource.uri === 'ui://maxvideoai/reference-rights-v1.html') continue;
      const a = (await direct.client.readResource({ uri: resource.uri })).contents[0];
      const b = (await directory.client.readResource({ uri: resource.uri })).contents[0];
      assert.equal(b.text, a.text, resource.uri);
      assert.equal((a._meta?.ui as { domain?: string })?.domain, undefined);
      assert.equal((b._meta?.ui as { domain?: string })?.domain, 'https://openai-mcp.maxvideoai.com');
      assert.equal(b._meta?.['openai/widgetDomain'], 'https://openai-mcp.maxvideoai.com');
      assert.deepEqual(b._meta?.['openai/widgetCSP'], a._meta?.['openai/widgetCSP']);
    }
  } finally { await directory.close(); await direct.close(); }
});


test('dedicated HTTP feature switches expose the complete candidate without changing the direct channel', async () => {
  await withDirectoryChannel(async () => {
    const names = async (host: string) => (await httpPayload(await handleMcpHttpRequest(channelRequest(host), channelDeps()))).result.tools.map((tool: { name: string }) => tool.name).sort();
    const directBefore = await names('api.maxvideoai.com');
    const keys = ['MCP_OPENAI_DIRECTORY_MONTAGE_PREPARATION_ENABLED', 'MCP_OPENAI_DIRECTORY_STUDIO_MONTAGE_CREATION_ENABLED', 'MCP_OPENAI_DIRECTORY_STUDIO_TIMELINE_EDITING_ENABLED', 'MCP_OPENAI_DIRECTORY_STUDIO_EXPORTS_ENABLED'];
    const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
    try {
      for (const key of keys) process.env[key] = 'true';
      const candidate = await names('openai-mcp.maxvideoai.com');
      assert.equal(candidate.length, 27);
      assert.ok(candidate.includes('compare_generation_prices'));
      assert.ok(candidate.includes('get_studio_timeline'));
      assert.ok(candidate.includes('confirm_studio_export'));
      assert.deepEqual(await names('api.maxvideoai.com'), directBefore);
      process.env.MCP_OPENAI_DIRECTORY_STUDIO_TIMELINE_EDITING_ENABLED = 'false';
      const partial = await names('openai-mcp.maxvideoai.com');
      assert.equal(partial.includes('get_studio_timeline'), false);
      assert.ok(partial.includes('create_studio_montage'));
      assert.ok(partial.includes('prepare_studio_export'));
      process.env.MCP_OPENAI_DIRECTORY_STUDIO_EXPORTS_ENABLED = 'invalid';
      let authenticated = false;
      const rejected = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com'), { ...channelDeps(), resolvePrincipal: async () => { authenticated = true; return principal; } });
      assert.equal(rejected.status, 503);
      assert.equal(authenticated, false);
    } finally {
      for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    }
  });
});

test('every creator descriptor applies the selected distribution policy to real mapped entitlement failures',async()=>{
  const failure=async():Promise<never>=>{throw new Error('INSUFFICIENT_FUNDS');};
  const creatorTools={list:failure,prepare:failure,confirm:failure,status:failure,readDocument:failure,editDocument:failure,prepareExport:failure,prepareStudio:failure,exportText:failure};
  const cases=[
    ['list_creator_tools',{}],
    ['prepare_creator_tool',{request:{toolId:'subtitles',source:{type:'asset',assetId:'owned',kind:'video'}}}],
    ['confirm_creator_tool',{toolId:'subtitles',operationId:quoteId,confirmed:true}],
    ['get_creator_tool_operation',{toolId:'subtitles',operationId:quoteId}],
    ['get_subtitle_document',{documentId:'owned',revision:1}],
    ['edit_subtitle_document',{documentId:'owned',expectedRevision:1,requestId:quoteId,change:{segments:[]}}],
    ['prepare_subtitle_export',{documentId:'owned',revision:1}],
    ['prepare_studio_subtitles',{projectId:'project',sequenceId:'sequence',expectedRevision:1}],
    ['export_subtitle_text',{documentId:'owned',revision:1,format:'vtt'}],
  ] as const;
  for(const profile of ['direct','openai-directory'] as const){
    const c=await connected(profile,{referenceUploads:true,creatorTools:true,studioTimelineEditing:true},{creatorTools});
    try{for(const [name,args] of cases){
      const result=await c.client.callTool({name,arguments:args});assert.equal(result.isError,true,name);
      const error=payload(result).error as Record<string,unknown>;
      assert.equal(error.code,'INSUFFICIENT_FUNDS',name);
      assert.deepEqual(JSON.parse((result.content as Array<{text:string}>)[0].text),result.structuredContent);
      if(profile==='openai-directory'){assert.equal(error.retryable,false);assert.equal(error.nextAction,null);assert.doesNotMatch(JSON.stringify(error),/add funds|buy|purchase|checkout|billing/i,name);}
      else assert.match(String(error.message),/Add funds/,name);
    }}finally{await c.close();}
  }
});


test('directory audit distinguishes SDK input from output validation for native reference import', async () => {
  await withDirectoryChannel(async () => {
    const deps = channelDeps();
    const audit: Array<string | null> = [];
    // The injected storage service represents a mismatched runtime result. The SDK
    // and the production response audit, not the test, classify that result.
    deps.services.importReferenceFiles = async () => ({
      assets: [{ index: 0, assetId: 'fixture-image', kind: 'image', fileName: 'ref.png',
        mimeType: 'image/png', sizeBytes: 'untyped storage response' as unknown as number }],
      failures: [], library: account.destinations.library,
    });
    const good = { file_id: 'attached-fixture', download_url: 'https://files.example/ref.png' };
    for (const files of [[{ file_id: good.file_id }], [good]]) {
      const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com', 'tools/call', {
        name: 'import_reference_files', arguments: { files },
      }), { ...deps, recordEvent: async event => { audit.push(event.errorCode); return true; } });
      assert.equal(response.status, 200);
      const { result } = await httpPayload(response);
      assert.equal(result.isError, true);
      assert.equal(result.structuredContent, undefined);
    }
    assert.deepEqual(audit, ['PARAMETER_INVALID', 'MCP_OUTPUT_INVALID']);
  });
});


test('a malformed or missing estimate can never create an amount or a purchase handoff', async () => {
  for (const costEstimate of [undefined, { amountCents:-1, currency:'USD' }, { amountCents:125, currency:'private' },
    { amountCents:12.5, currency:'USD' }, {amountCents:0,currency:'USD'}]) {
    const c = await connected('openai-directory', {}, { prepareGeneration: async () => {
      throw new AgentApiError('INSUFFICIENT_FUNDS', 'private', true, {
        reason:'ZERO_CREDIT_BALANCE', balanceCents:0, costEstimate, url:'https://example.invalid',
      });
    }});
    try {
      await c.client.listTools();
      const result = await c.client.callTool({ name:'prepare_generation', arguments:{surface:'image',engineId:'image',mode:'t2i',prompt:'Brief'} });
      const value = payload(result);
      assert.equal(result.isError, true);
      assert.doesNotMatch(JSON.stringify(value), /costEstimate|private|https:|quoteId/);
      assert.match(JSON.stringify(value), /0 credits/);
    } finally { await c.close(); }
  }
});

test('directory zero-credit preparation sends the exact balance and a planning continuation, then audits the block', async () => {
  await withDirectoryChannel(async () => {
    const deps = channelDeps();
    const audit: Array<{ tool: string | null; code: string | null }> = [];
    const blocked = async () => {
      throw new AgentApiError('INSUFFICIENT_FUNDS', 'A private internal message.', true, {
        type: 'continue_planning', reason: 'ZERO_CREDIT_BALANCE', balanceCents: 0,
        costEstimate: { amountCents: 125, currency: 'USD', formattedAmount: 'private internal message', url: 'https://invalid.test' },
        quoteId: 'private-id', canConfirm: true, quoteCreated: true,
        url: 'https://maxvideoai.com/billing',
      });
    };
    deps.services.prepareGeneration = blocked;
    deps.services.prepareAudioGeneration = blocked;
    const cases = [
      { name: 'prepare_generation', arguments: { surface:'video', engineId:'seedance-2-5', mode:'t2v', prompt:'A blue cup' } },
      { name: 'prepare_audio_generation', arguments: { surface:'audio', engineId:'audio-sfx-only', mode:'sfx_only', prompt:'Door closes', settings:{durationSec:8} } },
    ];
    for (const params of cases) {
      const response = await handleMcpHttpRequest(channelRequest('openai-mcp.maxvideoai.com', 'tools/call', params), {
        ...deps, recordEvent: async event => { audit.push({ tool:event.tool, code:event.errorCode }); return true; },
      });
      const { result } = await httpPayload(response);
      assert.equal(response.status, 200);
      assert.equal(result.isError, true);
      assert.ok(result.structuredContent, JSON.stringify({ tool: params.name, content: result.content }));
      const failure = payload(result).error as Record<string, unknown>;
      assert.equal(failure.code, 'INSUFFICIENT_FUNDS');
      assert.match(String(failure.message), /MaxVideoAI balance is 0 credits.*brief/i);
      assert.equal(failure.retryable, false);
      assert.deepEqual(failure.nextAction, {
        type:'continue_planning', reason:'ZERO_CREDIT_BALANCE', balanceCents:0,
        quoteCreated: false, canConfirm: false,
        costEstimate: {amountCents:125, currency:'USD', formattedAmount:'$1.25'},
      });
      assert.match(String(failure.message), /\$1\.25 USD.*estimate|estimate.*\$1\.25 USD/i);
      assert.match(String(failure.message), /no quote/i);
      assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
      assert.doesNotMatch(JSON.stringify(failure), /https?:|billing|checkout|private internal message/i);
      assert.equal(result.structuredContent.quoteId, undefined);
    }
    assert.deepEqual(audit, cases.map(({name}) => ({tool:name, code:'ZERO_CREDIT_BALANCE'})));
  });
});

test('native imports report a total failure honestly and keep usable references when only some fail', async t => {
  const files = ['portrait', 'lake'].map(name => ({
    file_id: 'handle-' + name, download_url: 'https://files.example/private-' + name,
  }));
  const library = { type: 'open_url' as const, purpose: 'media_library' as const, label: 'Library', url: 'https://maxvideoai.com/app/library' };
  const assets = [{index: 0, assetId: 'ma_' + '1'.repeat(32), kind: 'image' as const, fileName: 'portrait.png', mimeType: 'image/png', sizeBytes: 512}];
  const failures = files.map((_, index) => ({ index, fileName: null, code: 'REFERENCE_INVALID' }));
  for (const profile of ['direct', 'openai-directory'] as const) {
    let calls = 0;
    const c = await connected(profile, {referenceUploads: true}, {
      importReferenceFiles: async () => {
        calls++;
        if (calls === 1) return {assets: [], failures, library};
        if (calls === 2) return {assets, failures: failures.slice(1), library};
        if (calls === 3) return {assets: [], failures: failures.map(f => ({...f, code:'INTERNAL_ERROR'})), library};
        return {assets: [], failures: [], library};
      },
    });
    t.after(c.close);
    const attempt = () => c.client.callTool({name:'import_reference_files',arguments:{files}});
    const failed = await attempt();
    assert.equal(failed.isError, true, profile);
    const failure = payload(failed);
    assert.deepEqual(failure.assets, []);
    assert.deepEqual(failure.failures, failures);
    assert.deepEqual(failure.library, library);
    assert.equal(failure.ok, false);
    assert.equal((failure.error as any).code, 'REFERENCE_INVALID');
    assert.match((failure.error as any).message, /no.*imported.*fresh/i);
    assert.equal((failure.error as any).retryable, false);
    assert.doesNotMatch(JSON.stringify(failure), /https:\/\/files\.example|handle-|videoImageGuidance/);
    const partial = await attempt();
    assert.equal(partial.isError, undefined);
    const kept = payload(partial);
    assert.deepEqual(kept.assets, assets);
    assert.deepEqual(kept.failures, failures.slice(1));
    assert.match(String(kept.importGuidance), /keep.*only.*failed/i);
    assert.match(String(kept.videoImageGuidance), /visual references/i);
    for (const _ of [1, 2]) {
      const internal = await attempt();
      assert.equal(internal.isError, true);
      assert.equal((payload(internal).error as any).code, 'INTERNAL_ERROR');
    }
    assert.equal(calls, 4);
    const descriptor = (await c.client.listTools()).tools.find(tool => tool.name === 'import_reference_files')!;
    assert.doesNotMatch(String(descriptor._meta?.['openai/toolInvocation/invoked']), /ready|success/i);
  }
});

test('directory missing-frame recovery separates planning, paid uploads and permission before import', async t => {
  const settings = { durationSec: 5, aspectRatio: '1:1', audio: false };
  const prompts = ['Animer cette photo au format carré sans son.', 'Animate this photo as a silent square video.'];
  const original = 'Missing frame on the selected model.';
  const facts = {
    type: 'generation_comparison', frameImageRequired: true, mode: 'i2v', requestedDurationSec: 5,
    validationFailures: [{ modelId: 'happywan', field: 'references', code: 'REFERENCE_REQUIRED' }],
  };
  const overrides: Partial<MaxVideoAiMcpServices> = {
    compareGenerationPrices: async request => {
      if (request.mode === 'ref2v') throw new AgentApiError('REFERENCE_REQUIRED', 'A visual guide is required.', false, {
        type: 'generation_comparison', mode: 'ref2v',
      });
      throw new AgentApiError('REFERENCE_REQUIRED', original, false, facts);
    },
    prepareGeneration: async () => { throw new AgentApiError('REFERENCE_REQUIRED', original, false, {
      type: 'add_frame_image', field: 'references',
    }); },
    getAccountStatus: async () => assert.fail('guidance must never read the wallet'),
  };
  const request = { surface: 'video', mode: 'i2v', settings, references: [] };
  const comparison = 'compare_generation_prices';
  for (const [profile, referenceUploads, paidGeneration] of [
    ['openai-directory', true, true], ['openai-directory', true, false],
    ['openai-directory', false, true], ['openai-directory', false, false], ['direct', true, true],
  ] as const) {
    await t.test([profile, referenceUploads, paidGeneration].join('/'), async () => {
      const c = await connected(profile, { referenceUploads, paidGeneration }, overrides);
      try {
        const invoke = async (name: string, args: Record<string, unknown>) => {
          const result = await c.client.callTool({ name, arguments: args });
          assert.equal(result.isError, true);
          const failure = payload(result).error as {
            code: string; message: string; retryable: boolean; nextAction: Record<string, unknown>;
          };
          assert.equal(failure.code, 'REFERENCE_REQUIRED');
          assert.equal(failure.retryable, false);
          return failure;
        };
        for (const name of paidGeneration ? [comparison, 'prepare_generation'] : [comparison]) {
          for (const prompt of prompts) {
            const error = await invoke(name, {
              ...request, prompt, ...(name === comparison ? {} : { engineId: 'happywan' }),
            });
            assert.ok(!JSON.stringify(error).includes(prompt));
            if (name === comparison) {
              assert.deepEqual(error.nextAction.validationFailures, facts.validationFailures);
            } else {
              assert.equal(error.nextAction.type, 'add_frame_image');
            }
            if (profile === 'direct') {
              assert.equal(error.message, original);
              assert.equal(error.nextAction.requestedSettings, undefined);
              continue;
            }
            assert.deepEqual(error.nextAction.requestedSettings, settings);
            assert.match(error.message, /calculate_project_budget.*referenceRoles/);
            assert.match(error.message, /already imported/i);
            assert.match(error.message, /keep.*settings/i);
            assert.equal(error.message.includes('get_account_status'), paidGeneration && referenceUploads);
            assert.equal(error.message.includes('review_reference_rights'), referenceUploads);
            if (referenceUploads) assert.match(error.message, /review_reference_rights.*wait.*consent/i);
            else assert.doesNotMatch(error.message, /import_reference_files|upload_link/);
          }
        }
        const guide = await invoke(comparison, { ...request, prompt: prompts[0], mode: 'ref2v' });
        assert.equal(guide.message, 'A visual guide is required.');
        assert.deepEqual(guide.nextAction, { type: 'generation_comparison', mode: 'ref2v' });
        if (profile !== 'openai-directory') return;
        const untrusted = await invoke(comparison, {
          ...request, prompt: prompts[0], settings: { ...settings, aspectRatio: 'PRIVATE-FRAME', resolution: 'PRIVATE-HD' },
        });
        assert.doesNotMatch(JSON.stringify(untrusted), /PRIVATE-/);
        assert.deepEqual(untrusted.nextAction.requestedSettings, { durationSec: 5, audio: false });
        const unlisted = await invoke(comparison, {
          ...request, prompt: prompts[0], settings: { ...settings, aspectRatio: '3210:1234', resolution: '9754p' },
        });
        assert.deepEqual(unlisted.nextAction.requestedSettings, { durationSec: 5, audio: false });
        const unset = await invoke(comparison, { ...request, prompt: prompts[1], settings: null });
        assert.equal(unset.nextAction.requestedSettings, undefined);
      } finally { await c.close(); }
    });
  }
});
