import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { isIP } from 'node:net';
import { diagnosticCodeFor } from '@/server/agent-api/audit-diagnostics';
import { buildInputDiagnostic, traceInputFor } from '@/server/mcp/input-diagnostic';
import { buildComparisonDiagnostic } from '@/server/mcp/comparison-diagnostic';
import { classifyMcpClient } from '@/server/mcp/client-family';

import { getMcpRequestHost } from '@/lib/mcp-host-routing';
import { FEATURES } from '@/content/feature-flags';
import type { AgentAccountStatusWalletDeps } from '@/server/agent-api/account-status';
import { AgentApiError, AGENT_API_ERROR_CODES } from '@/server/agent-api/errors';
import { ZERO_CREDIT_BALANCE_REASON } from '@/server/agent-api/zero-credit-balance';
import { getFalEngineById } from '@/config/falEngines';
import { recordMcpEvent, type McpAuditEvent } from '@/server/agent-api/audit-events';
import {
  bindAuthenticatedMcpConnection,
  type McpConnectionBindingResult,
} from '@/server/agent-api/mcp-funnel';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import { resolveMcpRequestConfig, type McpConfig } from '@/server/mcp/config';
import { resolveMcpDistributionProfile, type McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { resolveMcpRequestServerOptions } from '@/server/mcp/directory-capabilities';
import { resolveMcpRequestPrincipal } from '@/server/mcp/oauth-adapter';
import type { McpAuthenticationContext } from '@/server/mcp/oauth-resource-policy';
import {
  createDefaultMaxVideoAiMcpServices,
  createMaxVideoAiMcpServer,
  MCP_MAX_TOOL_INPUT_ELEMENTS,
  type MaxVideoAiMcpServices,
} from '@/server/mcp/server';
import { isMcpFoundationFeatureEnabled } from '@/server/mcp/feature-access';
import {
  resolveMcpRuntimeCapabilities,
  type McpRuntimeCapabilities,
} from '@/server/mcp/operational-access';
import { isStudioMontageCreationEnabled } from '@/server/studio/feature-access';
import { withMcpNoindexHeaders } from '@/server/mcp/response-headers';
import { readRequestBearerAccessToken } from '@/lib/request-auth';
import type { TrialRiskRequestContext } from '@/server/agent-api/prepare-generation';

const MAX_BODY_BYTES = 128 * 1024;
const PRIVATE_CACHE_CONTROL = 'private, no-store, no-transform';
const SUPPORTED_METHODS = new Set(['GET', 'POST', 'DELETE']);

export type McpHttpHandlerDeps = {
  enabled: boolean;
  config: McpConfig;
  resolvePrincipal(request: Request, context: McpAuthenticationContext): Promise<AgentPrincipal>;
  recordEvent?(event: McpAuditEvent, afterInsert?: (eventId: string) => void): Promise<boolean>;
  recordConnection?(principal: AgentPrincipal): Promise<McpConnectionBindingResult>;
  accountStatusDeps?: AgentAccountStatusWalletDeps;
  services?: MaxVideoAiMcpServices;
  runtimeCapabilities?: McpRuntimeCapabilities;
  desktopMilo?: Parameters<typeof import('./desktop-milo').registerDesktopMilo>[2];
};

function jsonRpcError(status: number, code: number, message: string, headers?: HeadersInit): Response {
  return Response.json(
    { jsonrpc: '2.0', error: { code, message }, id: null },
    {
      status,
      headers: withMcpNoindexHeaders({
        'Cache-Control': PRIVATE_CACHE_CONTROL,
        ...headers,
      }),
    }
  );
}

function notFound(): Response {
  return Response.json(
    { error: 'not_found' },
    { status: 404, headers: withMcpNoindexHeaders({ 'Cache-Control': 'no-store' }) },
  );
}

function rejectsHtmlNegotiation(request: Request): boolean {
  const accept = request.headers.get('accept')?.toLowerCase() ?? '';
  return accept.includes('text/html') && !accept.includes('application/json') && !accept.includes('text/event-stream');
}

async function readBoundedJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { ok: false, response: jsonRpcError(413, -32600, 'Request body is too large.') };
  }

  const body = request.body;
  let text = '';
  if (body) {
    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > MAX_BODY_BYTES) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, response: jsonRpcError(413, -32600, 'Request body is too large.') };
        }
        chunks.push(chunk.value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder().decode(bytes);
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, response: jsonRpcError(400, -32700, 'Invalid JSON.') };
  }
}

function protocolMethod(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const method = (body as { method?: unknown }).method;
  return typeof method === 'string' ? method : null;
}

const AUDITABLE_TOOL_NAMES = new Set([
  'list_creator_tools', 'prepare_creator_tool', 'confirm_creator_tool', 'get_creator_tool_operation',
  'get_subtitle_document', 'edit_subtitle_document', 'prepare_subtitle_export', 'export_subtitle_text',
  'prepare_studio_subtitles',
  'list_saved_characters', 'get_saved_character', 'select_saved_character', 'save_character',
  'prepare_recast', 'confirm_recast', 'get_recast_quote', 'get_recast_status',
  'prepare_character_builder', 'confirm_character_builder', 'get_character_builder_quote', 'get_character_builder_status',
  'get_account_status',
  'review_reference_rights', 'record_reference_choice',
  'get_studio_timeline', 'edit_studio_timeline',
  'prepare_studio_export', 'confirm_studio_export', 'get_studio_export',
  'list_models',
  'get_model_details',
  'recommend_models',
  'calculate_project_budget',
  'compare_generation_prices',
  'prepare_generation',
  'confirm_generation',
  'get_generation_download',
  'get_generation_status',
  'list_recent_generations',
  'present_generation',
  'create_topup_link',
  'list_media',
  'create_reference_upload_link',
  'import_reference_files',
  'prepare_montage',
  'list_audio_capabilities',
  'prepare_audio_generation',
  'confirm_audio_generation',
  'create_studio_montage',
]);

function parseSseJsonRpcPayload(body: string): unknown {
  for (const event of body.split(/\r?\n\r?\n/u)) {
    const data = event
      .split(/\r?\n/u)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trimStart())
      .join('\n');
    if (!data) continue;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }
  return null;
}

async function readJsonRpcResponse(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const copy = response.clone();
    const contentType = copy.headers.get('content-type') ?? '';
    const payload = contentType.includes('text/event-stream')
      ? parseSseJsonRpcPayload(await copy.text())
      : await copy.json();
    return response.ok
      && payload != null
      && typeof payload === 'object'
      && !Array.isArray(payload)
      && (payload as { jsonrpc?: unknown }).jsonrpc === '2.0'
      ? payload as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export function auditableMcpToolName(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const params = (body as { params?: unknown }).params;
  if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
  const name = (params as { name?: unknown }).name;
  return typeof name === 'string' && AUDITABLE_TOOL_NAMES.has(name) ? name : null;
}

function toolOutcome(payload: Record<string, unknown>): 'success' | 'failure' {
  if (Object.prototype.hasOwnProperty.call(payload, 'error')) return 'failure';
  const result = payload.result;
  return result && typeof result === 'object' && !Array.isArray(result)
    && (result as { isError?: unknown }).isError === true
    ? 'failure'
    : 'success';
}

const PUBLIC_ERROR_CODES = new Set<string>(AGENT_API_ERROR_CODES);

const SDK_INPUT_LIMIT = Symbol('SDK input limit');

function classifyToolError(tool: string, payload: Record<string, unknown>): string | typeof SDK_INPUT_LIMIT | null {
  if (toolOutcome(payload) !== 'failure') return null;
  const protocolError = payload.error as { code?: unknown } | undefined;
  if (protocolError?.code === -32602 || protocolError?.code === -32600) return 'PARAMETER_INVALID';
  const result = payload.result as {
    content?: unknown;
    structuredContent?: { error?: { code?: unknown; nextAction?: { reason?: unknown } | null } };
  } | undefined;
  const error = result?.structuredContent?.error;
  const code = error?.code;
  if (tool === 'prepare_generation' && code === 'CONFIRMATION_REQUIRED'
    && error?.nextAction?.reason === 'REFERENCE_RIGHTS_REQUIRED') {
    return 'REFERENCE_RIGHTS_REQUIRED';
  }
  if ((tool === 'prepare_generation' || tool === 'prepare_audio_generation') && code === 'INSUFFICIENT_FUNDS'
    && error?.nextAction?.reason === ZERO_CREDIT_BALANCE_REASON) {
    return ZERO_CREDIT_BALANCE_REASON;
  }
  if (typeof code === 'string' && PUBLIC_ERROR_CODES.has(code)) return code;
  // The SDK wraps input and output validation in a text-only isError result;
  // the audit keeps just the classification, never the validation details.
  if (!result?.structuredContent && Array.isArray(result?.content) && result.content.length === 1) {
    const block = result.content[0];
    const message = block?.type === 'text' && typeof block.text === 'string' ? block.text : '';
    const limitError = `MCP error -32602: Invalid arguments for tool ${tool}: arguments contain more than the maximum of ${MCP_MAX_TOOL_INPUT_ELEMENTS} elements`;
    if (message === limitError) return SDK_INPUT_LIMIT;
    if (message.startsWith(`MCP error -32602: Input validation error: Invalid arguments for tool ${tool}:`)) {
      return 'PARAMETER_INVALID';
    }
    const outputPrefix = 'MCP error -32602: Output validation error: ';
    if (message.startsWith(`${outputPrefix}Invalid structured content for tool ${tool}:`)
      || message === `${outputPrefix}Tool ${tool} has an output schema but no structured content was provided`) {
      return 'MCP_OUTPUT_INVALID';
    }
  }
  return 'MCP_TOOL_ERROR';
}

function toolAuditDimensions(body: unknown, tool: string, failed: boolean): Pick<McpAuditEvent, 'surface' | 'engineId'> {
  const args = (body as { params?: { arguments?: Record<string, unknown> } } | null)?.params?.arguments;
  const surface = args?.surface === 'video' || args?.surface === 'image' ? args.surface : null;
  // A baseline is only a comparison point. Never assign a multi-model failure to it.
  const ids = args?.candidateModelIds;
  const singleTarget = Array.isArray(ids) && ids.length === 1
    && (args?.baselineModelId == null || args.baselineModelId === ids[0]) ? ids[0] : null;
  const id = tool === 'compare_generation_prices' ? (failed ? singleTarget : null) : args?.engineId ?? args?.id;
  const engineId = typeof id === 'string' ? getFalEngineById(id)?.id ?? null : null;
  return { surface, engineId };
}

async function recordProtocolActivity(
  body: unknown,
  response: Response,
  principal: AgentPrincipal,
  recorder: McpHttpHandlerDeps['recordEvent'],
  connectionRecorder: ((principal: AgentPrincipal) => Promise<McpConnectionBindingResult>) | undefined,
  startedAt: number,
): Promise<void> {
  const method = protocolMethod(body);
  if (!method) return;
  const payload = await readJsonRpcResponse(response);
  if (!payload) return;

  if (method === 'initialize' || method === 'tools/list') {
    if (Object.prototype.hasOwnProperty.call(payload, 'error')
      || !Object.prototype.hasOwnProperty.call(payload, 'result')) return;
    const eventType = method === 'initialize' ? 'connection_initialized' : 'tool_discovery';
    await recorder?.({
      eventType,
      ...(method === 'initialize' ? { clientFamily: classifyMcpClient(body) } : {}),
      userId: principal.userId,
      oauthClientId: principal.clientId,
      tool: null,
      outcome: 'success',
      surface: null,
      engineId: null,
      errorCode: null,
    }).catch(() => false);
    await connectionRecorder?.(principal).catch(() => 'unavailable');
    return;
  }

  if (method === 'tools/call' && recorder) {
    const tool = auditableMcpToolName(body);
    if (!tool) return;
    const failure = classifyToolError(tool, payload);
    // Keep the failed call in the audit. Detailed diagnostics would parse the rejected arguments again.
    const errorCode = failure === SDK_INPUT_LIMIT ? 'PARAMETER_INVALID' : failure;
    const dimensions = toolAuditDimensions(body, tool, errorCode !== null);
    const durationMs = performance.now() - startedAt;
    const traceComparison = tool === 'compare_generation_prices'
      || (tool === 'prepare_generation' && errorCode !== null
        && (errorCode === 'PARAMETER_INVALID' || dimensions.engineId === 'luma-ray-3-2'));
    let trace: ReturnType<typeof buildComparisonDiagnostic> | ReturnType<typeof buildInputDiagnostic> = null;
    if (failure !== SDK_INPUT_LIMIT) {
      try {
        if (traceComparison) trace = buildComparisonDiagnostic(tool, body, payload, errorCode);
        else if (traceInputFor(tool, errorCode)) trace = buildInputDiagnostic(tool, body, payload, errorCode, durationMs);
      } catch { /* Optional diagnostics must never prevent an audit event or a tool response. */ }
    }
    const diagnosticCode = trace && errorCode ? diagnosticCodeFor(trace) : undefined;
    await recorder({
      eventType: 'tool_call',
      userId: principal.userId,
      oauthClientId: principal.clientId,
      tool,
      outcome: toolOutcome(payload),
      ...dimensions,
      errorCode,
      ...(diagnosticCode ? { diagnosticCode } : {}),
    }, trace ? auditEventId => {
      console.info(traceComparison ? '[mcp:comparison]' : '[mcp:input]', JSON.stringify({ auditEventId, ...trace }));
    } : undefined).catch(() => false);
  }
}

function withPrivateCaching(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', PRIVATE_CACHE_CONTROL);
  const privateHeaders = withMcpNoindexHeaders(headers);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: privateHeaders,
  });
}

function unauthorized(config: McpConfig, request: Request): Response {
  const credentialRejected = readRequestBearerAccessToken(request) !== null;
  const message = credentialRejected
    ? 'Authentication required. Reconnect MaxVideoAI in your host to continue.'
    : 'Authentication required.';
  // Keep first-connect discovery unchanged; rejected credentials need a standard
  // challenge the host can act on. Never expose token contents or guess expiry.
  const challenge = `Bearer resource_metadata="${config.protectedResourceMetadataUrl}"`
    + (credentialRejected ? `, error="invalid_token", error_description="${message}"` : '');
  return jsonRpcError(401, -32001, message, {
    'WWW-Authenticate': challenge,
  });
}

export function resolveTrialRiskRequestContext(headers: Headers): TrialRiskRequestContext {
  const candidates = [
    headers.get('cf-connecting-ip'),
    headers.get('x-real-ip'),
    headers.get('x-vercel-forwarded-for'),
    headers.get('x-forwarded-for')?.split(',')[0] ?? null,
  ];
  let clientIp: string | null = null;
  for (const candidate of candidates) {
    if (candidate === null) continue;
    const normalized = candidate.trim();
    clientIp = isIP(normalized) === 0 ? null : normalized;
    break;
  }
  const rawUserAgent = headers.get('user-agent');
  const userAgent = rawUserAgent !== null
    && rawUserAgent.length <= 2_048
    && !/[\u0000\r\n]/u.test(rawUserAgent)
    ? rawUserAgent
    : null;
  return Object.freeze({ clientIp, userAgent });
}

export async function handleMcpHttpRequest(
  request: Request,
  injectedDeps?: McpHttpHandlerDeps
): Promise<Response> {
  const requestHost = getMcpRequestHost(request.headers);
  const capabilities = injectedDeps?.runtimeCapabilities
    ?? resolveMcpRuntimeCapabilities(process.env, requestHost);
  const studioMontageCreation = isStudioMontageCreationEnabled(
    process.env,
    requestHost,
    FEATURES.mcp.studioMontageCreation,
  );
  const enabled =
    injectedDeps?.enabled ??
    (isMcpFoundationFeatureEnabled('transport', process.env, requestHost) &&
      isMcpFoundationFeatureEnabled('oauth', process.env, requestHost));
  if (!enabled) return notFound();

  let config: McpConfig | null;
  try {
    config = resolveMcpRequestConfig(requestHost, process.env, injectedDeps?.config);
  } catch {
    return jsonRpcError(503, -32603, 'MCP resource configuration is unavailable.');
  }
  if (!config) return notFound();
  if (!SUPPORTED_METHODS.has(request.method)) {
    return jsonRpcError(405, -32600, 'Unsupported HTTP method.', { Allow: 'GET, POST, DELETE' });
  }
  if (rejectsHtmlNegotiation(request)) {
    return jsonRpcError(406, -32600, 'MCP requires JSON or event-stream response negotiation.');
  }

  let distributionProfile: McpDistributionProfile;
  let serverOptions;
  try {
    distributionProfile = resolveMcpDistributionProfile(process.env, requestHost, config);
    serverOptions = resolveMcpRequestServerOptions(requestHost, distributionProfile, process.env, {
      ...capabilities, studioMontageCreation,
      creatorTools: process.env.CREATOR_TOOLS_ENABLED === '1' && process.env.MCP_CREATOR_TOOLS_ENABLED === '1',
    });
  } catch {
    return jsonRpcError(503, -32603, 'MCP distribution configuration is unavailable.');
  }

  let principal: AgentPrincipal;
  try {
    principal = await (injectedDeps?.resolvePrincipal ?? resolveMcpRequestPrincipal)(request, {
      resourceUrl: config.resourceUrl, distributionProfile,
    });
  } catch (error) {
    if (error instanceof AgentApiError && error.code === 'AUTH_REQUIRED') return unauthorized(config, request);
    return jsonRpcError(500, -32603, 'Authentication could not be completed.');
  }

  let parsedBody: unknown;
  if (request.method === 'POST') {
    let parsed: Awaited<ReturnType<typeof readBoundedJson>>;
    try {
      parsed = await readBoundedJson(request);
    } catch {
      return jsonRpcError(500, -32603, 'MCP request handling failed.');
    }
    if (!parsed.ok) return parsed.response;
    parsedBody = parsed.value;
  }

  const server = createMaxVideoAiMcpServer(
    principal,
    injectedDeps?.services ?? createDefaultMaxVideoAiMcpServices(
      config,
      resolveTrialRiskRequestContext(request.headers),
      {
        ...capabilities,
        distributionProfile,
        paidGeneration: serverOptions.paidGeneration ?? capabilities.paidGeneration,
        referenceUploads: serverOptions.referenceUploads ?? capabilities.referenceUploads,
        audioGeneration: serverOptions.audioGeneration ?? capabilities.audioGeneration,
        creatorTools: serverOptions.creatorTools,
        characterStudio: serverOptions.characterStudio ?? capabilities.characterStudio,
        characterBuilder: serverOptions.characterBuilder ?? capabilities.characterBuilder,
      },
      injectedDeps?.accountStatusDeps,
    ),
    { ...serverOptions, accountUrl: config.accountUrl },
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: false,
    maxRequestBodySize: MAX_BODY_BYTES,
  });

  try {
    if (distributionProfile === 'direct' && (serverOptions.paidGeneration ?? capabilities.paidGeneration)
      && protocolMethod(parsedBody) === 'com.maxvideoai/milo') {
      const { registerDesktopMilo } = await import('./desktop-milo');
      registerDesktopMilo(server, principal, injectedDeps?.desktopMilo);
    }
    await server.connect(transport);
    const startedAt = performance.now();
    const response = await transport.handleRequest(request, { parsedBody });
    const recorder: McpHttpHandlerDeps['recordEvent'] = injectedDeps ? injectedDeps.recordEvent
      : (event, afterInsert) => recordMcpEvent(event, undefined, afterInsert);
    const connectionRecorder = injectedDeps
      ? injectedDeps.recordConnection
      : bindAuthenticatedMcpConnection;
    await recordProtocolActivity(parsedBody, response, principal, recorder, connectionRecorder, startedAt);
    return withPrivateCaching(response);
  } catch {
    return jsonRpcError(500, -32603, 'MCP request handling failed.');
  } finally {
    await server.close().catch(() => undefined);
  }
}
