import { createHash } from 'node:crypto';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { z as protocol } from 'zod/v4';
import { query } from '@/lib/db';
import {
  STUDIO_SOL_CREDITS_PER_DOLLAR,
  MILO_LEVELS,
  miloLevelForModel,
  type StudioAssistanceStatus,
  type StudioAssistantModel,
} from '@/lib/studio/assistance-contract';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import { getActiveAccountRestrictionStrict } from '@/server/fraud-cleanup/restrictions';
import { desktopDraft, desktopField } from '@/server/prompt-assistance/desktop';
import {
  readPromptAssistance,
  recoverPromptAssistance,
  sendPromptAssistance,
} from '@/server/prompt-assistance/service';
import { schedulePromptAssistanceWorker } from '@/server/prompt-assistance/worker-host';
import { promptWorkersEnabled, promptWorkersReady } from '@/server/prompt-assistance/worker-policy';
import { readStudioAssistanceStatus } from '@/server/studio/assistance-ledger';
import { studioAssistancePolicy, type StudioAssistancePolicy } from '@/server/studio/assistance-policy';

// A private, text-only request on the delegated resource. No tool discovery,
// cookie authentication, arbitrary session reads, wallet or generation actions.
const pointer = { version: z.literal(1), sessionId: z.string().uuid(), requestId: z.string().uuid() };
const text = (size: number) =>
  z
    .string()
    .max(size)
    .refine((s) => {
      for (const char of s) {
        if ((char.charCodeAt(0) < 32 && !'\t\n\r'.includes(char)) || char.charCodeAt(0) === 127) return false;
      }
      return true;
    });
const command = z.discriminatedUnion('action', [
  z.object({ version: z.literal(1), action: z.literal('status') }).strict(),
  z.object({ action: z.literal('result'), ...pointer }).strict(),
  z.object({ action: z.literal('recover'), ...pointer }).strict(),
  z
    .object({
      action: z.literal('send'),
      ...pointer,
      level: z.enum(['standard', 'max']),
      revision: z.number().int().nonnegative(),
      offer: z.string().length(64),
      maxMessageCredits: z.number().int().positive().max(1000000),
      funding: z.enum(['included', 'allow_purchased']),
      field: desktopField,
      limit: z.number().int().positive().max(24000),
      message: text(4000).refine((s) => !!s.trim()),
      current: text(24000),
      candidate: text(6000),
      settings: text(800),
      locale: z.enum(['en', 'fr', 'es']),
    })
    .strict(),
]);

type Principal = AgentPrincipal & { clientId: string };
type Dependencies = {
  enabled?: boolean;
  workersEnabled?: boolean;
  policy?: StudioAssistancePolicy;
  authorize?: (userId: string) => Promise<string | null>;
  schedule?: typeof schedulePromptAssistanceWorker;
};
async function authorize(userId: string) {
  const { computeReconsentStatus } = await import('@/server/legal-reconsent-status');
  if ((await computeReconsentStatus(userId)).shouldBlock) return 'LEGAL_CONSENT_REQUIRED';
  if (await getActiveAccountRestrictionStrict(userId)) return 'ACCOUNT_RESTRICTED';
  return null;
}

function identity(actor: Principal, ...parts: unknown[]) {
  return createHash('sha256')
    .update(JSON.stringify(['desktop-milo-v1', actor.userId, actor.clientId, ...parts]))
    .digest('hex');
}
function scopedId(actor: Principal, ...parts: string[]) {
  const h = identity(actor, ...parts);
  return [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
}

function account(actor: Principal, status: StudioAssistanceStatus) {
  const { revision, policyVersion, launch, credits, paid, unresolvedCalls } = status;
  if (!status.enabled || !credits) throw new Error('ASSISTANCE_DISABLED');
  const { remaining, reserved, total, renewsAt } = credits.included;
  const maxMessageCredits = launch?.maxMessageCredits ?? null;
  return {
    revision,
    offer: identity(actor, 'offer', policyVersion, revision, launch?.endsAt, maxMessageCredits, paid.enabled),
    included: { remaining, reserved, total, renewsAt },
    creditsPerDollar: credits.creditsPerDollar,
    purchased: { enabled: paid.enabled, remaining: credits.purchased.remaining },
    maxMessageCredits,
    giftAvailable: launch?.giftAvailable ?? false,
    endsAt: launch?.endsAt ?? null,
    unresolved: unresolvedCalls > 0,
    blocked: status.blockedReason === 'campaign_exhausted',
  };
}

const errors = new Set([
  'ASSISTANCE_DISABLED',
  'WORKER_UNAVAILABLE',
  'ASSISTANCE_SELECTION_CHANGED',
  'REQUEST_CONFLICT',
  'REQUEST_CLOSED',
  'REQUEST_PENDING',
  'REQUEST_NOT_FOUND',
  'SESSION_EXPIRED',
  'SESSION_FULL',
  'SESSION_SCOPE_CHANGED',
  'ASSISTANCE_RECOVERY_REQUIRED',
  'ACCOUNT_RESTRICTED',
  'LEGAL_CONSENT_REQUIRED',
  'ENGINE_UNAVAILABLE',
  'CONTEXT_TOO_LARGE',
  'REQUEST_DEADLINE',
  'REQUEST_INTERRUPTED',
  'OUTPUT_INCOMPLETE',
  'OUTPUT_REFUSED',
  'OUTPUT_TOO_LONG',
  'OUTPUT_INVALID',
  'USAGE_UNRESOLVED',
]);
function code(value: unknown) {
  return typeof value === 'string' && errors.has(value) ? value : 'ASSISTANCE_UNAVAILABLE';
}

// The acknowledged credit ceiling applies to this request only. Never save a
// new global model choice, authorize a purchase or downgrade to another level.
export async function desktopMilo(principal: AgentPrincipal, raw: unknown, deps: Dependencies = {}) {
  const failure = (error: string) => ({ version: 1, ok: false, error });
  if (principal.authMethod !== 'oauth' || !principal.userId || !principal.clientId || !principal.emailVerified)
    return failure('AUTH_REQUIRED');
  const actor = { ...principal, clientId: principal.clientId };
  const { userId } = actor;
  const parsed = command.safeParse(raw);
  if (!parsed.success) return failure('INVALID_REQUEST');
  const cmd = parsed.data;
  const policy = deps.policy ?? studioAssistancePolicy();
  if (!(deps.enabled ?? process.env.PROMPT_ASSISTANCE_ENABLED === 'true') || !policy.enabled || !policy.credits)
    return failure('ASSISTANCE_DISABLED');
  try {
    const denial = await (deps.authorize ?? authorize)(userId);
    if (denial) return failure(code(denial));
    const workersEnabled = deps.workersEnabled ?? promptWorkersEnabled();
    if (cmd.action === 'status') {
      if (!workersEnabled || !(await promptWorkersReady())) return failure('WORKER_UNAVAILABLE');
      return { version: 1, ok: true, account: account(actor, await readStudioAssistanceStatus(userId, policy)) };
    }
    const sessionId = scopedId(actor, 'session', cmd.sessionId);
    const requestId = scopedId(actor, 'message', cmd.sessionId, cmd.requestId);
    let result;
    if (cmd.action === 'send') {
      const structured = cmd.field === 'edit' || cmd.field === 'plan';
      if (
        (!structured &&
          (cmd.limit > 6000 || cmd.current.length > cmd.limit || cmd.candidate.length > cmd.limit)) ||
        (structured && (cmd.candidate || cmd.settings)) ||
        (cmd.field === 'plan' && cmd.current)
      )
        return failure('INVALID_REQUEST');
      const current = account(actor, await readStudioAssistanceStatus(userId, policy));
      if (
        current.revision !== cmd.revision ||
        current.offer !== cmd.offer ||
        (current.maxMessageCredits !== null && cmd.maxMessageCredits > current.maxMessageCredits) ||
        (cmd.funding === 'allow_purchased' && !current.purchased.enabled)
      )
        return failure('ASSISTANCE_SELECTION_CHANGED');
      result = await sendPromptAssistance(
        userId,
        {
          sessionId,
          requestId,
          draftRevision: 0,
          assistanceRevision: cmd.revision,
          assistanceModel: MILO_LEVELS[cmd.level].model,
          locale: cmd.locale,
          message: cmd.message,
          draft: desktopDraft(cmd.field, cmd.current, cmd.limit, cmd.settings),
          ...(cmd.candidate ? { activeSuggestion: cmd.candidate } : {}),
        },
        {
          policy,
          workersEnabled,
          clientSurface: 'desktop',
          funding: cmd.funding,
          maxMessageCredits: cmd.maxMessageCredits,
        },
      );
      if (result.state === 'pending')
        (deps.schedule ?? schedulePromptAssistanceWorker)({ userId, sessionId, requestId });
    } else if (cmd.action === 'recover') {
      result = await recoverPromptAssistance(userId, sessionId, requestId, policy);
    } else {
      result = await readPromptAssistance(userId, sessionId, requestId, policy);
    }
    const receipt =
      result.state === 'complete'
        ? (
            await query<{
              model: StudioAssistantModel;
              field: string;
              charged: number | null;
            }>(
              `SELECT r.model,r.input_json->'draft'->'settings'->>'field' AS field,f.charged_cents AS charged
        FROM prompt_assistance_requests r LEFT JOIN studio_assistance_credit_funding f ON f.call_id=r.call_id
        WHERE r.user_id=$1 AND r.session_id=$2 AND r.request_id=$3 AND r.context_json->>'clientSurface'='desktop'`,
              [userId, sessionId, requestId],
            )
          )[0]
        : null;
    if (result.state === 'complete' && (!receipt || !result.reply)) return failure('ASSISTANCE_UNAVAILABLE');
    return {
      version: 1,
      ok: true,
      sessionId: cmd.sessionId,
      requestId: cmd.requestId,
      state: result.state,
      account: account(actor, result.assistance),
      phase: result.phase,
      ...(result.state === 'failed' ? { error: result.nextAction?.reason ?? code(result.error) } : {}),
      ...(receipt && result.reply
        ? {
            level: miloLevelForModel(receipt.model),
            field: receipt.field,
            chargedCredits:
              receipt.charged === null ? null : (receipt.charged * STUDIO_SOL_CREDITS_PER_DOLLAR) / 100,
            reply: { message: result.reply.reply, text: result.reply.text },
          }
        : {}),
    };
  } catch (error) {
    return failure(code(error instanceof Error ? error.message : null));
  }
}

export function registerDesktopMilo(server: McpServer, actor: AgentPrincipal, deps?: Dependencies) {
  // Parse the payload inside the handler so SDK validation never reflects a private draft.
  server.server.setRequestHandler(
    protocol.object({ method: protocol.literal('com.maxvideoai/milo'), params: protocol.unknown() }),
    async (request) => desktopMilo(actor, request.params, deps),
  );
}
