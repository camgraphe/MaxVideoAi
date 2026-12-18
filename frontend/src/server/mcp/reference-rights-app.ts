import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import directory from '@/config/mcp-openai-directory.json';
import { resolveMcpAcquisitionSigningSecret } from '@/lib/mcp-acquisition';
import { REFERENCE_RIGHTS_VERSION } from '@/lib/reference-rights';
import { acceptReferenceRights, hasReferenceRights } from '@/server/reference-rights';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import { referenceAccountHandoff } from '@/server/agent-api/reference-rights';
import { withToolErrorOutput } from './output-schemas/tool-errors';
import { runAgentTool, successfulToolResult } from './tool-result';
import { buildReferenceRightsCard, REFERENCE_RIGHTS_CARD } from './reference-rights-card';
import { MAXVIDEOAI_WIDGET_DOMAIN } from './widget-metadata';

const lifetime = 10 * 60;
const now = () => Math.floor(Date.now() / 1000);

function signature(principal: AgentPrincipal, challenge: string) {
  const purpose = ['chatgpt-reference-acceptance', directory.resourceUrl, principal.clientId,
    principal.userId, REFERENCE_RIGHTS_VERSION, challenge];
  return createHmac('sha256', resolveMcpAcquisitionSigningSecret()).update(JSON.stringify(purpose)).digest();
}

function issueChallenge(principal: AgentPrincipal) {
  if (principal.clientId !== directory.oauthClientId) return null;
  const challenge = String(now()) + '.' + randomBytes(16).toString('hex');
  try {
    return challenge + '.' + signature(principal, challenge).toString('hex');
  } catch {
    // When widget signing is unavailable the first-party account link still works.
    return null;
  }
}

function validChallenge(principal: AgentPrincipal, token: string) {
  if (principal.clientId !== directory.oauthClientId) return false;
  const match = /^(\d{10})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return false;
  const age = now() - Number(match[1]);
  if (age < 0 || age >= lifetime) return false;
  try {
    return timingSafeEqual(signature(principal, match[1] + '.' + match[2]), Buffer.from(match[3], 'hex'));
  } catch {
    return false;
  }
}

const readSchema = z.object({
  status: z.enum(['accepted', 'awaiting_user', 'open_account']),
  accountUrl: z.string().url(),
});
const choiceSchema = z.object({ status: z.enum(['accepted', 'open_account']), accountUrl: z.string().url() });

export function registerReferenceRightsApp(server: McpServer, principal: AgentPrincipal, accountUrl: string) {
  const handoff = referenceAccountHandoff(principal.userId, accountUrl);
  const csp = { connectDomains: [], resourceDomains: [], redirectDomains: [new URL(handoff).origin] };
  const meta = {
    ui: { domain: MAXVIDEOAI_WIDGET_DOMAIN, csp, prefersBorder: true },
    'openai/widgetDomain': MAXVIDEOAI_WIDGET_DOMAIN,
    'openai/widgetCSP': { connect_domains: [], resource_domains: [], redirect_domains: csp.redirectDomains },
  };
  server.registerResource('reference-rules', REFERENCE_RIGHTS_CARD, {
    title: 'Reference permissions', mimeType: 'text/html;profile=mcp-app', _meta: meta,
  }, async () => ({ contents: [{ uri: REFERENCE_RIGHTS_CARD, mimeType: 'text/html;profile=mcp-app',
    _meta: meta, text: buildReferenceRightsCard() }] }));

  server.registerTool('review_reference_rights', {
    title: 'Review reference permissions',
    description: 'Check before an authorized reference import or when an action returns REFERENCE_RIGHTS_REQUIRED. If already accepted, proceed without asking again. Otherwise show this card and wait. Only the connected person may accept. If the card is unavailable, show its account link. Resume preparation after acceptance and ask separately before any paid action.',
    inputSchema: z.object({}).strict(), outputSchema: withToolErrorOutput(readSchema),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: REFERENCE_RIGHTS_CARD }, 'ui/resourceUri': REFERENCE_RIGHTS_CARD,
      'openai/outputTemplate': REFERENCE_RIGHTS_CARD },
  }, async () => {
    const accepted = await hasReferenceRights(principal.userId).catch(() => null);
    const challenge = accepted === false ? issueChallenge(principal) : null;
    const status = accepted ? 'accepted' : challenge ? 'awaiting_user' : 'open_account';
    return { ...successfulToolResult({ status, accountUrl: handoff }), ...(challenge ? { _meta: { challenge } } : {}) };
  });

  server.registerTool('record_reference_choice', {
    title: 'Save my reference permissions',
    description: 'Record the affirmative choice made on the MaxVideoAI reference permissions card.',
    inputSchema: z.object({ challenge: z.string().max(128), locale: z.enum(['fr', 'es', 'en']),
      accepted: z.literal(true), version: z.literal(REFERENCE_RIGHTS_VERSION) }).strict(),
    outputSchema: withToolErrorOutput(choiceSchema),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { visibility: ['app'] }, 'openai/visibility': 'private', 'openai/widgetAccessible': true },
  }, async input => runAgentTool(async () => {
    if (!validChallenge(principal, input.challenge)) return { status: 'open_account', accountUrl: handoff };
    await acceptReferenceRights(principal.userId, input.locale, undefined, 'chatgpt_reference_confirmation');
    return { status: 'accepted', accountUrl: handoff };
  }));
}
