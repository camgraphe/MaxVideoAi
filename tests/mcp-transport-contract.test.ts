import assert from 'node:assert/strict';
import test from 'node:test';

import { AgentApiError } from '../frontend/src/server/agent-api/errors';
import type { McpAuditEvent } from '../frontend/src/server/agent-api/audit-events';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import {
  handleMcpHttpRequest,
  type McpHttpHandlerDeps,
} from '../frontend/src/server/mcp/http-handler';
import { resolveAgentPrincipal } from '../frontend/src/server/mcp/oauth-adapter';
import { createDefaultMaxVideoAiMcpServices, type MaxVideoAiMcpServices } from '../frontend/src/server/mcp/server';

const principal: AgentPrincipal = {
  userId: 'user-1',
  clientId: 'client-1',
  emailVerified: true,
  authMethod: 'oauth',
};

function deps(overrides: Partial<McpHttpHandlerDeps> = {}): McpHttpHandlerDeps {
  return {
    enabled: true,
    config: {
      apiHost: 'api.maxvideoai.com',
      resourceUrl: 'https://api.maxvideoai.com/mcp',
      protectedResourceMetadataUrl:
        'https://api.maxvideoai.com/.well-known/oauth-protected-resource/mcp',
      accountUrl: 'https://maxvideoai.com/account/connections',
    },
    async resolvePrincipal() {
      return principal;
    },
    ...overrides,
  };
}

function protocolRequest(body: object, extraHeaders: Record<string, string> = {}): Request {
  return new Request('https://api.maxvideoai.com/mcp', {
    method: 'POST',
    headers: {
      authorization: 'Bearer access-token',
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      host: 'api.maxvideoai.com',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

function protocolRequestWithoutAuthorization(body: object): Request {
  return new Request('https://api.maxvideoai.com/mcp', {
    method: 'POST',
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      host: 'api.maxvideoai.com',
    },
    body: JSON.stringify(body),
  });
}

function streamingProtocolRequest(body: ReadableStream<Uint8Array>, extraHeaders: Record<string, string> = {}): Request {
  return new Request('https://api.maxvideoai.com/mcp', {
    method: 'POST',
    headers: {
      authorization: 'Bearer access-token',
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      host: 'api.maxvideoai.com',
      ...extraHeaders,
    },
    body,
    duplex: 'half',
  } as RequestInit & { duplex: 'half' });
}

async function readProtocolPayload(response: Response): Promise<any> {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return response.json();

  assert.match(contentType, /^text\/event-stream/u);
  const dataLines = (await response.text())
    .split('\n')
    .filter((line) => line.startsWith('data: '));
  assert.equal(dataLines.length, 1);
  return JSON.parse(dataLines[0].slice('data: '.length));
}

function stagingProtocolRequest(body: object): Request {
  return new Request('https://maxvideoai-mcp-staging.vercel.app/mcp', {
    method: 'POST',
    headers: {
      authorization: 'Bearer access-token',
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      host: 'maxvideoai-mcp-staging.vercel.app',
    },
    body: JSON.stringify(body),
  });
}

const stagingEnvironment = {
  NODE_ENV: 'production',
  MCP_STAGING_ENABLED: 'true',
  MCP_STAGING_HOST: 'maxvideoai-mcp-staging.vercel.app',
  MCP_API_HOST: 'maxvideoai-mcp-staging.vercel.app',
  MCP_RESOURCE_URL: 'https://maxvideoai-mcp-staging.vercel.app/mcp',
  MCP_STAGING_OPERATIONAL_ENABLED: 'true',
  MCP_STAGING_REFERENCE_CLEANUP_ENABLED: 'true',
  MCP_STAGING_REFERENCE_STORAGE_PREFIX: 'mcp-reference-staging/',
  CRON_SECRET: 'test-only-cleanup-secret',
};

async function withStagingEnvironment<TResult>(callback: () => Promise<TResult>): Promise<TResult> {
  const previous = Object.fromEntries(
    Object.keys(stagingEnvironment).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, stagingEnvironment);
  try {
    return await callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function stagingDeps(overrides: Partial<McpHttpHandlerDeps> = {}): McpHttpHandlerDeps {
  return deps({
    config: {
      apiHost: 'maxvideoai-mcp-staging.vercel.app',
      resourceUrl: 'https://maxvideoai-mcp-staging.vercel.app/mcp',
      protectedResourceMetadataUrl:
        'https://maxvideoai-mcp-staging.vercel.app/.well-known/oauth-protected-resource/mcp',
      accountUrl: 'https://maxvideoai-mcp-staging.vercel.app/account/connections',
    },
    ...overrides,
  });
}

const initializeRequest = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'contract-host', version: '1.0.0' },
  },
};

test('disabled transport is indistinguishable from an absent endpoint', async () => {
  const response = await handleMcpHttpRequest(protocolRequest(initializeRequest), deps({ enabled: false }));

  assert.equal(response.status, 404);
  assert.equal(response.headers.get('www-authenticate'), null);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('unauthenticated requests receive RFC 9728 resource metadata guidance', async () => {
  const response = await handleMcpHttpRequest(
    protocolRequestWithoutAuthorization(initializeRequest),
    deps({
      async resolvePrincipal() {
        throw new AgentApiError('AUTH_REQUIRED', 'Bearer authentication is required.');
      },
    })
  );

  assert.equal(response.status, 401);
  assert.equal(
    response.headers.get('www-authenticate'),
    'Bearer resource_metadata="https://api.maxvideoai.com/.well-known/oauth-protected-resource/mcp"'
  );
  assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.doesNotMatch(await response.text(), /access-token|Bearer authentication is required/);
});

test('rejected bearer credentials receive an actionable challenge without exposing the credential', async () => {
  const response = await handleMcpHttpRequest(
    protocolRequest(initializeRequest),
    deps({
      async resolvePrincipal() {
        throw new AgentApiError('AUTH_REQUIRED', 'private cause: access-token');
      },
    }),
  );
  assert.equal(response.status, 401);
  const challenge = response.headers.get('www-authenticate') ?? '';
  assert.match(challenge, /error="invalid_token"/);
  assert.match(challenge, /error_description="[^"]*Reconnect MaxVideoAI/);
  assert.match(challenge, /resource_metadata="https:\/\/api\.maxvideoai\.com\//);
  const body = await response.text();
  assert.match(body, /Reconnect MaxVideoAI/);
  assert.doesNotMatch(body + challenge, /access-token|private cause|expired|revoked/i);
  assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform');
});

test('the real OAuth adapter produces the stable HTTP and JSON-RPC authentication challenge', async () => {
  const response = await handleMcpHttpRequest(
    protocolRequestWithoutAuthorization(initializeRequest),
    deps({ resolvePrincipal: resolveAgentPrincipal })
  );
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.deepEqual(payload, {
    jsonrpc: '2.0',
    error: { code: -32001, message: 'Authentication required.' },
    id: null,
  });
  assert.equal(
    response.headers.get('www-authenticate'),
    'Bearer resource_metadata="https://api.maxvideoai.com/.well-known/oauth-protected-resource/mcp"'
  );
});

test('authenticated initialize uses uncompressed SSE Streamable HTTP and private caching', async () => {
  const response = await handleMcpHttpRequest(protocolRequest(initializeRequest), deps());
  const payload = await readProtocolPayload(response);

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/event-stream/u);
  assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform');
  assert.equal(response.headers.get('mcp-session-id'), null);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(payload.jsonrpc, '2.0');
  assert.equal(payload.id, 1);
  assert.equal(payload.result.serverInfo.name, 'maxvideoai');
});

test('authenticated tool calls use explicitly injected MCP services', async () => {
  let listModelsCalls = 0;
  const services = {
    async getAccountStatus() { throw new Error('not exercised'); },
    async listModels() {
      listModelsCalls += 1;
      return [];
    },
    async getModelDetails() { throw new Error('not exercised'); },
    async recommendModels() { throw new Error('not exercised'); },
    async calculateProjectBudget() { throw new Error('not exercised'); },
    async prepareGeneration() { throw new Error('not exercised'); },
    async confirmGeneration() { throw new Error('not exercised'); },
    async getGenerationStatus() { throw new Error('not exercised'); },
    async createGenerationDownload() { throw new Error('not exercised'); },
    async listRecentGenerations() { throw new Error('not exercised'); },
    async createTopupLink() { throw new Error('not exercised'); },
    async listMedia() { throw new Error('not exercised'); },
    async createReferenceUploadLink() { throw new Error('not exercised'); },
    async importReferenceFiles() { throw new Error('not exercised'); },
    async listAudioCapabilities() { throw new Error('not exercised'); },
    async prepareAudioGeneration() { throw new Error('not exercised'); },
    async confirmAudioGeneration() { throw new Error('not exercised'); },
  } satisfies MaxVideoAiMcpServices;
  const response = await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'list_models', arguments: {} },
    }),
    deps({ services }),
  );
  const payload = await readProtocolPayload(response);

  assert.equal(response.status, 200);
  assert.equal(listModelsCalls, 1);
  assert.deepEqual(payload.result.structuredContent, { models: [] });
});

test('exact hosted staging exposes the complete operational tool inventory', async () => {
  await withStagingEnvironment(async () => {
    const response = await handleMcpHttpRequest(
      stagingProtocolRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      stagingDeps(),
    );
    const payload = await readProtocolPayload(response);

    assert.equal(response.status, 200);
    assert.deepEqual(payload.result.tools.map((tool: { name: string }) => tool.name).sort(), [
      'calculate_project_budget',
      'compare_generation_prices',
      'confirm_audio_generation',
      'confirm_generation',
      'create_reference_upload_link',
      'create_topup_link',
      'edit_subtitle_document',
      'export_subtitle_text',
      'get_account_status',
      'get_creator_tool_operation',
      'get_generation_download',
      'get_generation_status',
      'get_model_details',
      'get_subtitle_document',
      'import_reference_files',
      'list_audio_capabilities',
      'list_creator_tools',
      'list_media',
      'list_models',
      'list_recent_generations',
      'prepare_audio_generation',
      'prepare_generation',
      'present_generation',
      'recommend_models',
    ]);
  });
});

test('authenticated transport exposes Audio only through an explicit paid Audio capability override', async () => {
  const response = await handleMcpHttpRequest(
    protocolRequest({ jsonrpc: '2.0', id: 12, method: 'tools/list', params: {} }),
    deps({
      runtimeCapabilities: {
        paidGeneration: true,
        referenceUploads: false,
        audioGeneration: true,
      },
    }),
  );
  const payload = await readProtocolPayload(response);
  const tools = new Map(payload.result.tools.map((tool: { name: string; annotations?: unknown }) => [tool.name, tool]));
  assert.deepEqual(
    ['list_audio_capabilities', 'prepare_audio_generation', 'confirm_audio_generation']
      .filter((name) => tools.has(name)),
    ['list_audio_capabilities', 'prepare_audio_generation', 'confirm_audio_generation'],
  );
  assert.deepEqual((tools.get('list_audio_capabilities') as { annotations?: unknown }).annotations, {
    readOnlyHint: true, destructiveHint: false, openWorldHint: false,
  });
  assert.deepEqual((tools.get('prepare_audio_generation') as { annotations?: unknown }).annotations, {
    readOnlyHint: false, destructiveHint: false, openWorldHint: false,
  });
  assert.deepEqual((tools.get('confirm_audio_generation') as { annotations?: unknown }).annotations, {
    readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true,
  });
});

test('Audio operational calls pass through the HTTP audit allowlist without recording arguments', async () => {
  const events: McpAuditEvent[] = [];
  const audioTools = [
    'list_audio_capabilities',
    'prepare_audio_generation',
    'confirm_audio_generation',
  ];
  for (const [index, name] of audioTools.entries()) {
    const response = await handleMcpHttpRequest(
      protocolRequest({
        jsonrpc: '2.0',
        id: 40 + index,
        method: 'tools/call',
        params: { name, arguments: { prompt: 'private Audio prompt', quoteId: 'private-quote' } },
      }),
      deps({
        runtimeCapabilities: {
          paidGeneration: true,
          referenceUploads: false,
          audioGeneration: true,
        },
        async recordEvent(event) {
          events.push(event);
          return true;
        },
      }),
    );
    assert.equal(response.status, 200);
  }

  assert.deepEqual(events.map(({ tool, outcome }) => ({ tool, outcome })), audioTools.map((tool) => ({
    tool,
    outcome: 'failure',
  })));
  assert.doesNotMatch(JSON.stringify(events), /private Audio prompt|private-quote|prompt|quoteId/i);
});

test('operational tool audit records only approved names and coarse failure outcomes', async () => {
  await withStagingEnvironment(async () => {
    const events: McpAuditEvent[] = [];
    const operationalTools = [
      'prepare_generation',
      'confirm_generation',
      'get_generation_status',
      'list_recent_generations',
      'create_topup_link',
      'list_media',
      'create_reference_upload_link',
      'import_reference_files',
    ];
    for (const [index, name] of operationalTools.entries()) {
      const response = await handleMcpHttpRequest(
        stagingProtocolRequest({
          jsonrpc: '2.0',
          id: 20 + index,
          method: 'tools/call',
          params: { name, arguments: { prompt: 'private', rawUrl: 'https://secret.example' } },
        }),
        stagingDeps({
          async recordEvent(event) {
            events.push(event);
            return true;
          },
        }),
      );
      assert.equal(response.status, 200);
    }

    assert.deepEqual(events.map(({ tool, outcome }) => ({ tool, outcome })), operationalTools.map((tool) => ({
      tool,
      outcome: 'failure',
    })));
    assert.doesNotMatch(JSON.stringify(events), /private|secret\.example|prompt|rawUrl/i);
  });
});

test('successful initialize and tools/list responses are audited after SDK handling', async () => {
  const events: McpAuditEvent[] = [];
  const recordEvent = async (event: McpAuditEvent) => {
    events.push(event);
    return true;
  };

  const initializeResponse = await handleMcpHttpRequest(
    protocolRequest(initializeRequest),
    deps({ recordEvent }),
  );
  const toolsListResponse = await handleMcpHttpRequest(
    protocolRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    deps({ recordEvent }),
  );

  assert.equal(initializeResponse.status, 200);
  assert.equal(toolsListResponse.status, 200);
  assert.equal((await readProtocolPayload(initializeResponse)).error, undefined);
  assert.equal((await readProtocolPayload(toolsListResponse)).error, undefined);
  assert.deepEqual(events.map((event) => event.eventType), [
    'connection_initialized',
    'tool_discovery',
  ]);
});

test('successful initialize/list binds the authenticated funnel once while ordinary tool calls do not rebinding-query', async () => {
  const bound: AgentPrincipal[] = [];
  const options = deps({
    async recordConnection(connectionPrincipal) {
      bound.push(connectionPrincipal);
      return 'direct';
    },
    accountStatusDeps: {
      async getWalletSummary() {
        return { balanceCents: 0, currency: 'USD', pendingCents: 0, hasCompletedTopUp: false };
      },
    },
  });

  await handleMcpHttpRequest(protocolRequest(initializeRequest), options);
  await handleMcpHttpRequest(
    protocolRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    options,
  );
  await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'get_account_status', arguments: {} },
    }),
    options,
  );

  assert.deepEqual(bound, [principal, principal]);
});

test('tool audit retains a public error code without recording private diagnostics', async () => {
  const events: McpAuditEvent[] = [];
  const response = await handleMcpHttpRequest(protocolRequest({
    jsonrpc: '2.0', id: 10, method: 'tools/call',
    params: { name: 'get_account_status', arguments: {} },
  }), deps({
    recordEvent: async event => { events.push(event); return true; },
    accountStatusDeps: { async getWalletSummary() {
      throw new AgentApiError('ACCOUNT_RESTRICTED', 'private failure https://secret.invalid/?token=private');
    } },
  }));
  assert.equal(response.status, 200);
  assert.equal(events[0]?.outcome, 'failure');
  assert.equal(events[0]?.errorCode, 'ACCOUNT_RESTRICTED');
  assert.doesNotMatch(JSON.stringify(events), /private|https|token|failure https/);
});

test('tool audit records only the allowlisted name, outcome and failure category without arguments', async () => {
  const events: McpAuditEvent[] = [];
  const recordEvent = async (event: McpAuditEvent) => {
    events.push(event);
    return true;
  };
  const success = await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0', id: 4, method: 'tools/call',
      params: { name: 'get_account_status', arguments: {} },
    }),
    deps({
      recordEvent,
      accountStatusDeps: {
        async getWalletSummary() {
          return { balanceCents: 0, currency: 'USD', pendingCents: 0, hasCompletedTopUp: false };
        },
      },
    }),
  );
  const failed = await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0', id: 5, method: 'tools/call',
      params: { name: 'get_account_status', arguments: {} },
    }),
    deps({
      recordEvent,
      accountStatusDeps: {
        async getWalletSummary() {
          throw new Error('private provider body');
        },
      },
    }),
  );
  await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0', id: 6, method: 'tools/call',
      params: { name: 'unknown_private_tool', arguments: { prompt: 'private' } },
    }),
    deps({ recordEvent }),
  );
  const details = await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0', id: 7, method: 'tools/call',
      params: { name: 'get_model_details', arguments: { id: 'minimax-h3' } },
    }),
    deps({ recordEvent }),
  );
  const projectBudget = await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0', id: 8, method: 'tools/call',
      params: { name: 'calculate_project_budget', arguments: {} },
    }),
    deps({ recordEvent }),
  );
  const priceComparison = await handleMcpHttpRequest(
    protocolRequest({
      jsonrpc: '2.0', id: 9, method: 'tools/call',
      params: { name: 'compare_generation_prices', arguments: {} },
    }),
    deps({ recordEvent }),
  );

  assert.equal(success.status, 200);
  assert.equal(failed.status, 200);
  assert.equal(details.status, 200);
  assert.equal(projectBudget.status, 200);
  assert.equal(priceComparison.status, 200);
  assert.deepEqual(events, [
    {
      eventType: 'tool_call', userId: 'user-1', oauthClientId: 'client-1',
      tool: 'get_account_status', outcome: 'success', surface: null, engineId: null, errorCode: null,
    },
    {
      eventType: 'tool_call', userId: 'user-1', oauthClientId: 'client-1',
      tool: 'get_account_status', outcome: 'failure', surface: null, engineId: null, errorCode: 'INTERNAL_ERROR',
    },
    {
      eventType: 'tool_call', userId: 'user-1', oauthClientId: 'client-1',
      tool: 'get_model_details', outcome: 'success', surface: null, engineId: 'minimax-h3', errorCode: null,
    },
    {
      eventType: 'tool_call', userId: 'user-1', oauthClientId: 'client-1',
      tool: 'calculate_project_budget', outcome: 'failure', surface: null, engineId: null, errorCode: 'PARAMETER_INVALID', diagnosticCode: 'input_shape',
    },
    {
      eventType: 'tool_call', userId: 'user-1', oauthClientId: 'client-1',
      tool: 'compare_generation_prices', outcome: 'failure', surface: null, engineId: null, errorCode: 'PARAMETER_INVALID', diagnosticCode: 'input_shape',
    },
  ]);
  assert.doesNotMatch(JSON.stringify(events), /private|prompt|token|provider/i);
});

test('rejected initialize responses never create success audit events', async () => {
  const events: McpAuditEvent[] = [];
  const response = await handleMcpHttpRequest(
    protocolRequest({ jsonrpc: '2.0', id: 3, method: 'initialize', params: {} }),
    deps({
      async recordEvent(event) {
        events.push(event);
        return true;
      },
    }),
  );
  const payload = await readProtocolPayload(response);

  assert.ok(response.status >= 400 || payload.error, 'the malformed initialize request must be rejected');
  assert.deepEqual(events, []);
});

test('transport rejects a production Host even when forwarded-host names staging', async () => {
  const response = await handleMcpHttpRequest(
    protocolRequest(initializeRequest, {
      host: 'maxvideoai.com',
      'x-forwarded-host': 'api.maxvideoai.com',
    }),
    deps(),
  );
  assert.equal(response.status, 404);
});

test('authenticated account tool uses the resolved staging account URL through default services', async () => {
  const stagingOrigin = 'https://maxvideoai-mcp-staging.vercel.app';
  const response = await handleMcpHttpRequest(
    new Request(`${stagingOrigin}/mcp`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer access-token',
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        host: 'maxvideoai-mcp-staging.vercel.app',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'get_account_status', arguments: {} },
      }),
    }),
    deps({
      config: {
        apiHost: 'maxvideoai-mcp-staging.vercel.app',
        resourceUrl: `${stagingOrigin}/mcp`,
        protectedResourceMetadataUrl:
          `${stagingOrigin}/.well-known/oauth-protected-resource/mcp`,
        accountUrl: `${stagingOrigin}/account/connections`,
      },
      accountStatusDeps: {
        async getWalletSummary() {
          return {
            balanceCents: 0,
            currency: 'USD',
            pendingCents: 0,
            hasCompletedTopUp: false,
          };
        },
      },
    }),
  );
  const payload = await readProtocolPayload(response);

  assert.equal(response.status, 200);
  assert.equal(
    payload.result.structuredContent.accountUrl,
    `${stagingOrigin}/account/connections`,
  );
  assert.deepEqual(payload.result.structuredContent.wallet, {
    amountCents: 0,
    currency: 'USD',
    pendingCents: 0,
  });
});

test('browser HTML negotiation, oversized bodies, wrong hosts, and unsupported methods are rejected safely', async () => {
  const browserRequest = protocolRequest(initializeRequest, { accept: 'text/html' });
  const oversizedRequest = protocolRequest(initializeRequest, { 'content-length': '200000' });
  const wrongHostRequest = new Request('https://maxvideoai.com/api/mcp', {
    method: 'POST',
    headers: {
      authorization: 'Bearer access-token',
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      host: 'maxvideoai.com',
    },
    body: JSON.stringify(initializeRequest),
  });
  const unsupportedRequest = new Request('https://api.maxvideoai.com/mcp', {
    method: 'PUT',
    headers: {
      authorization: 'Bearer access-token',
      accept: 'application/json',
      host: 'api.maxvideoai.com',
    },
  });

  const [browser, oversized, wrongHost, unsupported] = await Promise.all([
    handleMcpHttpRequest(browserRequest, deps()),
    handleMcpHttpRequest(oversizedRequest, deps()),
    handleMcpHttpRequest(wrongHostRequest, deps()),
    handleMcpHttpRequest(unsupportedRequest, deps()),
  ]);

  assert.equal(browser.status, 406);
  assert.equal(oversized.status, 413);
  assert.equal(wrongHost.status, 404);
  assert.equal(unsupported.status, 405);
  assert.equal((await unsupported.json()).error.code, -32600);
});

test('JSON-only POST negotiation remains rejected by the Streamable HTTP transport', async () => {
  const response = await handleMcpHttpRequest(
    protocolRequest(initializeRequest, { accept: 'application/json' }),
    deps(),
  );

  assert.equal(response.status, 406);
  assert.match(await response.text(), /text\/event-stream/u);
});

test('SDK input limits keep the full project budget shape usable and report oversized arguments as input errors', async () => {
  const events: McpAuditEvent[] = [];
  let estimates = 0;
  const diagnostics: boolean[] = [];
  const local = deps({
    runtimeCapabilities: { paidGeneration: false, referenceUploads: false, audioGeneration: false },
    async recordEvent(event, afterInsert) {
      events.push(event);
      diagnostics.push(Boolean(afterInsert));
      return true;
    },
  });
  local.services = {
    ...createDefaultMaxVideoAiMcpServices(local.config, { clientIp: null, userAgent: null }, local.runtimeCapabilities!),
    async calculateProjectBudget(input) {
      estimates++;
      assert.equal(input.proposals.length, 4);
      assert.equal(input.proposals[3].lines[13].referenceRoles?.length, 70);
      throw new AgentApiError('REFERENCE_REQUIRED', 'Budget fixture reached the estimator.');
    },
  };
  const call = (args: object, name = 'calculate_project_budget') => protocolRequest({
    jsonrpc: '2.0', id: 21, method: 'tools/call',
    params: { name, arguments: args },
  });
  const line = {
    purpose: 'Talking portrait', engineId: 'happywan', mode: 'ref2v', clipCount: 1, attemptsPerClip: 1,
    referenceRoles: Array(70).fill('reference'),
    settings: { durationSec: 45, resolution: '720p', aspectRatio: '9:16', audio: true, fps: null, loop: null, keyframeIndexes: null },
  };
  const full = { proposals: Array.from({ length: 4 }, (_, n) => ({ name: 'Version ' + n, lines: Array(14).fill(line) })) };
  const accepted = await readProtocolPayload(await handleMcpHttpRequest(call(full), local));
  assert.equal(accepted.result.structuredContent.error.code, 'REFERENCE_REQUIRED');
  assert.equal(estimates, 1);

  const oversized = call({ proposals: [], privateNote: 'DO_NOT_ECHO', extra: Array(32_768).fill(0) });
  assert.ok((await oversized.clone().arrayBuffer()).byteLength < 128 * 1024);
  const refused = await readProtocolPayload(await handleMcpHttpRequest(oversized, local));
  assert.equal(refused.result.isError, true);
  assert.match(refused.result.content[0].text, /maximum of 32768 elements/);
  assert.equal(estimates, 1);
  const comparison = await readProtocolPayload(await handleMcpHttpRequest(
    call({ extra: Array(32_768).fill(0) }, 'compare_generation_prices'), local,
  ));
  assert.equal(comparison.result.isError, true);
  assert.match(comparison.result.content[0].text, /maximum of 32768 elements/);
  assert.deepEqual(events.map(event => event.errorCode), ['REFERENCE_REQUIRED', 'PARAMETER_INVALID', 'PARAMETER_INVALID']);
  assert.deepEqual(diagnostics, [true, false, false], 'Only normal failures should schedule schema diagnostics.');
  assert.doesNotMatch(JSON.stringify({ refused, events }), /DO_NOT_ECHO/);
});

test('streaming body limit cancels an oversized body before draining it', async () => {
  for (const extraHeaders of [{}, { 'content-length': '1' }]) {
    let pulls = 0;
    let tailRequested = false;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) {
          controller.enqueue(new Uint8Array(96 * 1024));
          return;
        }
        if (pulls === 2) {
          controller.enqueue(new Uint8Array(32 * 1024 + 1));
          return;
        }
        tailRequested = true;
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
      cancel() {
        cancelled = true;
      },
    }, { highWaterMark: 0 });

    const response = await handleMcpHttpRequest(streamingProtocolRequest(body, extraHeaders), deps());

    assert.equal(response.status, 413);
    assert.equal(pulls, 2);
    assert.equal(tailRequested, false);
    assert.equal(cancelled, true);
  }
});

test('streaming JSON preserves UTF-8 split across chunks', async () => {
  const encoded = new TextEncoder().encode(JSON.stringify({
    ...initializeRequest,
    params: {
      ...initializeRequest.params,
      clientInfo: { name: 'é', version: '1.0.0' },
    },
  }));
  const split = encoded.findIndex((byte, index) => byte >= 0x80 && index > 0) + 1;
  assert.ok(split > 0);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoded.slice(0, split));
      controller.enqueue(encoded.slice(split));
      controller.close();
    },
  });

  const response = await handleMcpHttpRequest(streamingProtocolRequest(body), deps());

  assert.equal(response.status, 200);
  assert.equal((await readProtocolPayload(response)).result.serverInfo.name, 'maxvideoai');
});

test('streaming body read errors preserve the 500 failure and release the reader', async () => {
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.error(new Error('read failed'));
    },
  });
  const request = {
    method: 'POST',
    headers: new Headers({
      authorization: 'Bearer access-token',
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      host: 'api.maxvideoai.com',
    }),
    body,
  } as unknown as Request;

  const response = await handleMcpHttpRequest(request, deps());

  assert.equal(response.status, 500);
  assert.match(await response.text(), /MCP request handling failed/u);
  const reader = body.getReader();
  reader.releaseLock();
});

test('a comparison trace joins the recorded audit row and keeps only catalog facts and safe failure fields', async t => {
  const logs: string[] = [];
  t.mock.method(console, 'info', (tag: string, data: string) => { if (tag === '[mcp:comparison]') logs.push(data); });
  const compare = async () => {
    throw new AgentApiError('PARAMETER_INVALID', 'PRIVATE-REASON', false, {
      type: 'generation_comparison', constraintMismatch: true, durationMismatch: false,
      validationFailures: [{ modelId: 'wan-3', field: 'references', reason: 'reference_invalid' },
        { modelId: 'PRIVATE-MODEL', field: 'PRIVATE-FIELD', reason: 'PRIVATE-REASON' }],
    });
  };
  const categories: unknown[] = [];
  const targets: unknown[] = [];
  const options = deps({
    recordEvent: async (event, afterInsert) => { targets.push(event.engineId); categories.push(event.diagnosticCode); afterInsert?.('511'); return true; },
    runtimeCapabilities: { paidGeneration: false, referenceUploads: false, audioGeneration: false },
  });
  options.services = {
    ...createDefaultMaxVideoAiMcpServices(options.config, { clientIp: null, userAgent: null }, options.runtimeCapabilities!),
    compareGenerationPrices: compare,
  };
  const args = {
    surface: 'video', mode: 'i2v', prompt: 'PRIVATE-PROMPT', candidateModelIds: ['wan-3', 'PRIVATE-MODEL'],
    references: [{ kind: 'asset', assetId: 'PRIVATE-ASSET', role: 'reference' }],
    settings: { durationSec: 5, negativePrompt: 'PRIVATE-PROMPT' },
  };
  for (const arguments_ of [args, { ...args, settings: { resolution: { credential: 'PRIVATE-SECRET' } } }]) {
    const response = await handleMcpHttpRequest(protocolRequest({
      jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'compare_generation_prices', arguments: arguments_ },
    }), options);
    assert.equal(response.status, 200);
    const payload = await readProtocolPayload(response);
    assert.ok(payload.result?.isError || payload.error);
  }
  assert.equal(logs.length, 2);
  assert.doesNotMatch(logs.join(' '), /PRIVATE-|user-1|client-1|access-token|credential/);
  const [failure, invalid] = logs.map(line => JSON.parse(line));
  assert.deepEqual(categories,['model_constraints','resolution']);
  assert.equal(failure.auditEventId, '511');
  assert.equal(failure.reason, 'candidate_constraints');
  assert.deepEqual(failure.requestedModels, ['wan-3', null]);
  assert.deepEqual(failure.roles, { reference: 1 });
  assert.deepEqual(failure.candidateFailures, [
    { model: 'wan-3', field: 'references', reason: 'reference_invalid' },
    { model: null, field: null, reason: null },
  ]);
  assert.equal(invalid.reason, 'input_schema');
  assert.deepEqual(invalid.schemaFields, ['settings.resolution']);
  for (const candidateModelIds of [['happywan'],['PRIVATE-MODEL'],['happywan','wan-3']]) {
    const response = await handleMcpHttpRequest(protocolRequest({
      jsonrpc:'2.0', id:11, method:'tools/call', params:{name:'compare_generation_prices',arguments:{...args,candidateModelIds}},
    }),options);
    assert.equal(response.status,200);
    await readProtocolPayload(response);
  }
  assert.deepEqual(targets,[null,null,'happywan',null,null]);
});

test('comparison diagnostics disclose only fixed frame slot patterns and known repair fields', async () => {
  const { buildComparisonDiagnostic } = await import('../frontend/src/server/mcp/comparison-diagnostic');
  const first = { kind: 'asset', role: 'first_frame', assetId: 'PRIVATE_FACE', slot: 0 };
  const last = { kind: 'asset', role: 'last_frame', assetId: 'PRIVATE_PLACE', slot: 1 };
  for (const [references, pattern] of [
    [[], 'none'], [[first], 'zero'], [[first, last], 'numbered_pair'],
    [[first, { ...last, slot: 7 }], 'other'], [[{ ...first, slot: null }], 'omitted'],
    [[{ ...last, role: 'reference' }], 'none'],
  ] as const) {
    const trace = buildComparisonDiagnostic('prepare_generation', { params: { arguments: { references } } }, {
      result: { structuredContent: { error: { nextAction: { field: 'references.slot' } } } },
    }, 'PARAMETER_INVALID');
    assert.equal(trace.fixedFrameSlots, pattern);
    assert.equal(trace.field, 'references.slot');
    assert.doesNotMatch(JSON.stringify(trace), /PRIVATE_|assetId/);
  }
  const unknown = buildComparisonDiagnostic('prepare_generation', {}, {
    result: { structuredContent: { error: { nextAction: { field: 'PRIVATE_PROMPT' } } } },
  }, 'PARAMETER_INVALID');
  assert.equal(unknown.field, null);
  assert.doesNotMatch(JSON.stringify(unknown), /PRIVATE_/);
});

test('comparison diagnostics retain only known settings independently of any recovery fields', async () => {
  const { buildComparisonDiagnostic } = await import('../frontend/src/server/mcp/comparison-diagnostic');
  const trace = (settings: Record<string, unknown>) => buildComparisonDiagnostic('compare_generation_prices',
    { params: { arguments: { settings } } }, { result: { structuredContent: { error: {
      nextAction: { type: 'generation_comparison', requestedSettings: { aspectRatio: 'private-marker', audio: true } },
    } } } }, 'REFERENCE_REQUIRED');
  const valid = { audio: false, aspectRatio: '1:1', durationSec: 5, resolution: '4K' };
  const { audio, aspectRatio, durationSec, resolution } = trace(valid);
  assert.deepEqual({ audio, aspectRatio, durationSec, resolution }, valid);
  const unknown = trace({ audio: 'private-marker', aspectRatio: '3210:1234', durationSec: 86401, resolution: '9754p' });
  assert.deepEqual([unknown.audio, unknown.aspectRatio, unknown.durationSec, unknown.resolution], [null, null, null, null]);
  assert.doesNotMatch(JSON.stringify(unknown), /private-marker|3210|9754|86401/);
});

test('success traces contain selected models and Luma failures report only recognized fields', async () => {
  const { buildComparisonDiagnostic } = await import('../frontend/src/server/mcp/comparison-diagnostic');
  const body = { params: { arguments: { engineId: 'luma-ray-3-2', mode: 'v2v', surface: 'video' } } };
  const success = buildComparisonDiagnostic('compare_generation_prices', body, {
    result: { structuredContent: { options: [{ modelId: 'wan-3', private: 'private-marker' }] } },
  }, null);
  assert.equal(success.reason, 'compared');
  assert.deepEqual(success.returnedModels, ['wan-3']);
  for (const [message, expected] of [
    ['The generation field "resolution" is invalid or missing for the selected model.', 'resolution'],
    ['The generation field "privateMarker" is invalid or missing for the selected model.', null],
    ['An internal message with private-marker.', null],
  ]) {
    const failure = buildComparisonDiagnostic('prepare_generation', body, {
      result: { isError: true, structuredContent: { error: { code: 'PARAMETER_INVALID', message } } },
    }, 'PARAMETER_INVALID');
    assert.equal(failure.field, expected);
    assert.doesNotMatch(JSON.stringify([success, failure]), /private-marker|privateMarker/);
  }
});


test('invalid Wan generation preparation traces the audit row and the validated field without the brief', async t => {
  const logs: string[] = [];
  t.mock.method(console, 'info', (tag: string, data: string) => { if (tag === '[mcp:comparison]') logs.push(data); });
  const options = deps({
    recordEvent: async (_event, afterInsert) => { afterInsert?.('523'); return true; },
    runtimeCapabilities: { paidGeneration: true, referenceUploads: false, audioGeneration: false },
  });
  options.services = {
    ...createDefaultMaxVideoAiMcpServices(options.config, { clientIp: null, userAgent: null }, options.runtimeCapabilities!),
    async prepareGeneration() {
      throw new AgentApiError('PARAMETER_INVALID', 'The generation field "durationSec" is invalid or missing for the selected model.');
    },
  };
  const response = await handleMcpHttpRequest(protocolRequest({
    jsonrpc: '2.0', id: 11, method: 'tools/call',
    params: { name: 'prepare_generation', arguments: {
      surface: 'video', engineId: 'wan-3', mode: 't2v', prompt: 'PRIVATE-BRIEF',
      settings: { durationSec: 7, negativePrompt: 'PRIVATE-SETTING' },
    } },
  }), options);
  assert.equal((await readProtocolPayload(response)).result.structuredContent.error.code, 'PARAMETER_INVALID');
  assert.equal(logs.length, 1);
  assert.doesNotMatch(logs[0]!, /PRIVATE-|access-token|user-1|client-1/);
  const { auditEventId, reason, field } = JSON.parse(logs[0]!);
  assert.deepEqual({ auditEventId, reason, field }, { auditEventId:'523', reason:'generation_field', field:'durationSec' });
});

test('native transfer telemetry separates empty and partial batches without logging handles or names', async t => {
  const traces: string[] = [];
  const events: McpAuditEvent[] = [];
  t.mock.method(console, 'info', (tag: string, value: string) => { if (tag === '[mcp:input]') traces.push(value); });
  const options = deps({
    runtimeCapabilities: { paidGeneration: false, referenceUploads: true, audioGeneration: false },
    recordEvent: async (event, after) => { events.push(event); after?.(String(events.length)); return true; },
  });
  const files = [0,1].map(n => ({download_url:'https://private.example/media/'+n,file_id:'secret-'+n,file_name:'private.png'}));
  const assets = files.map((_, index) => ({
    index, kind:'image' as const, fileName:'private.png', mimeType:'image/png', sizeBytes:88,assetId:'private-id-'+index,
  }));
  const failures = files.map((_, index) => ({ index, fileName:'private.png',code:'REFERENCE_INVALID' }));
  let batch = 0;
  options.services = {
    ...createDefaultMaxVideoAiMcpServices(options.config,{clientIp:null,userAgent:null},options.runtimeCapabilities!),
    importReferenceFiles: async () => {
      const completed = batch++;
      return {assets:assets.slice(0,completed), failures:failures.slice(completed),
        library:{type:'open_url', purpose:'media_library', url:'https://private.example/library',label:'Private'}};
    },
  };
  for (const input of [files, files, files, [{file_name:'private.png'}]]) {
    await handleMcpHttpRequest(protocolRequest({
      jsonrpc:'2.0', id:41, method:'tools/call', params:{name:'import_reference_files',arguments:{files:input}},
    }),options);
  }
  assert.equal(batch,3);
  assert.deepEqual(events.map(event=>event.errorCode), ['REFERENCE_INVALID',null,null,'PARAMETER_INVALID']);
  assert.deepEqual(events.map(event=>event.outcome),['failure','success','success','failure']);
  assert.doesNotMatch(JSON.stringify({traces,events}),/private|secret-|https:|file_name|\.png/i);
  const rows = traces.map(line=>JSON.parse(line));
  assert.deepEqual(rows.map(row=>[row.auditEventId,row.requested,row.imported,row.failed]),[
    ['1',2,0,2],['2',2,1,1],['3',2,2,0],['4',1,null,null],
  ]);
  assert.ok(rows.every(row=>Number.isSafeInteger(row.durationMs) && row.durationMs >= 0));
  assert.deepEqual(rows[3].schemaFields,['files.download_url','files.file_id']);
});

test('Audio and budget failures expose only the affected setting and known public mode', async () => {
  const { buildInputDiagnostic } = await import('../frontend/src/server/mcp/input-diagnostic');
  const secret = 'PRIVATE-DO-NOT-LOG';
  const audio = {params:{arguments:{
    mode:'voice_only', surface:'audio',engineId:'audio-voice-only',settings:{script:secret,voiceGender:'female'},
  }}};
  const err = (data:object) => ({result:{structuredContent:{error:{message:secret,nextAction:data}}}});
  const field = buildInputDiagnostic('prepare_audio_generation',audio,
    err({type:'revise_request',field:'settings.voiceGender'}),'PARAMETER_INVALID',9);
  assert.equal(field?.field,'settings.voiceGender');
  assert.equal(field?.mode,'voice_only');
  const invalid = buildInputDiagnostic('prepare_audio_generation',
    {params:{arguments:{...audio.params.arguments,mode:secret,settings:{[secret]:secret,language:secret}}}}, err({field:secret}),'PARAMETER_INVALID',2);
  assert.ok(invalid?.schemaFields.includes('settings.language'));
  const line = {mode:'ref2v',engineId:'happywan',purpose:secret,referenceRoles:['reference'],settings:{},clipCount:1};
  const budget = buildInputDiagnostic('calculate_project_budget',{params:{arguments:{proposals:[{name:secret,lines:[line]}]}}},
    err({type:'edit_project_line',proposalIndex:0,lineIndex:0,field:'referenceRoles'}),'REFERENCE_REQUIRED',9);
  assert.equal(budget?.mode,'ref2v');
  assert.equal(budget?.field,'referenceRoles');
  const { diagnosticCodeFor } = await import('../frontend/src/server/agent-api/audit-diagnostics');
  assert.equal(diagnosticCodeFor(field!), 'audio_voice');
  assert.equal(diagnosticCodeFor(budget!), 'reference_type');
  assert.equal(diagnosticCodeFor(invalid!), 'input_shape');
  assert.doesNotMatch(JSON.stringify({field,invalid,budget}),/PRIVATE|voice-only|female|happywan/);
  assert.equal(buildInputDiagnostic('prepare_audio_generation',audio,{},null,6),null);
  assert.equal(buildInputDiagnostic('calculate_project_budget',{},err({field:secret}),null,6),null);
  assert.equal(buildInputDiagnostic('unknown',audio,err({field:secret}),'PARAMETER_INVALID',6),null);
});
