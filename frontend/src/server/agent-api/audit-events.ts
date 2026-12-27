import { isMcpDiagnosticCode, type McpDiagnosticCode } from './audit-diagnostics';
import { query, type QueryExecutor } from '@/lib/db';
import { ensureMcpSchema } from '@/lib/schema/mcp-schema';
import { MCP_CLIENT_FAMILIES, type McpClientFamily } from '@/server/mcp/client-family';

export type McpAuditEvent = {
  eventType: 'connection_initialized' | 'tool_discovery' | 'tool_call' | 'grant_revoked';
  userId: string;
  oauthClientId: string | null;
  tool: string | null;
  outcome: 'success' | 'failure';
  surface: 'video' | 'image' | null;
  engineId: string | null;
  errorCode: string | null;
  clientFamily?: McpClientFamily;
  diagnosticCode?: McpDiagnosticCode;
};

export type McpAuditDeps = {
  executor: QueryExecutor;
  ensureSchema(): Promise<void>;
};

const ALLOWED_KEYS = new Set<keyof McpAuditEvent>([
  'eventType',
  'userId',
  'oauthClientId',
  'tool',
  'outcome',
  'surface',
  'engineId',
  'errorCode',
  'clientFamily',
  'diagnosticCode',
]);
const SENSITIVE_KEY = /prompt|email|token|secret|reference.?url|raw.?url|provider.?(?:body|response)|payment|fraud/i;
const EVENT_TYPES = new Set<McpAuditEvent['eventType']>([
  'connection_initialized',
  'tool_discovery',
  'tool_call',
  'grant_revoked',
]);
const CLIENT_FAMILIES = new Set<McpClientFamily>(MCP_CLIENT_FAMILIES);

const defaultDeps: McpAuditDeps = {
  executor: { query },
  ensureSchema: ensureMcpSchema,
};

function nullableBoundedString(value: unknown, maxLength = 256): value is string | null {
  return value === null || (typeof value === 'string' && value.length > 0 && value.length <= maxLength);
}

function isMcpAuditEvent(value: unknown): value is McpAuditEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.some((key) => SENSITIVE_KEY.test(key) || !ALLOWED_KEYS.has(key as keyof McpAuditEvent))) return false;
  if (keys.length !== ALLOWED_KEYS.size - Number(record.clientFamily === undefined) - Number(record.diagnosticCode === undefined)) return false;
  if (record.diagnosticCode !== undefined && (record.eventType !== 'tool_call' || record.outcome !== 'failure'
    || !isMcpDiagnosticCode(record.diagnosticCode))) return false;
  if (record.clientFamily !== undefined
    && (record.eventType !== 'connection_initialized'
      || typeof record.clientFamily !== 'string'
      || !CLIENT_FAMILIES.has(record.clientFamily as McpClientFamily))) return false;
  if (!EVENT_TYPES.has(record.eventType as McpAuditEvent['eventType'])) return false;
  if (typeof record.userId !== 'string' || record.userId.length < 1 || record.userId.length > 128) return false;
  if (!nullableBoundedString(record.oauthClientId)) return false;
  if (!nullableBoundedString(record.tool, 128)) return false;
  if (record.outcome !== 'success' && record.outcome !== 'failure') return false;
  if (record.surface !== null && record.surface !== 'video' && record.surface !== 'image') return false;
  if (!nullableBoundedString(record.engineId)) return false;
  if (!nullableBoundedString(record.errorCode, 128)) return false;
  return true;
}

export async function recordMcpEvent(
  input: McpAuditEvent,
  deps: McpAuditDeps = defaultDeps,
  afterInsert?: (eventId: string) => void,
): Promise<boolean> {
  if (!isMcpAuditEvent(input)) return false;
  try {
    await deps.ensureSchema();
    const insert = (diagnostic?: McpDiagnosticCode) => deps.executor.query<{ id: string }>(
      `INSERT INTO mcp_audit_events (
        event_type, user_id, oauth_client_id, tool_name, outcome, surface, engine_id, error_code, client_family${diagnostic ? ', diagnostic_code' : ''}
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9${diagnostic ? ', $10' : ''})${afterInsert ? ' RETURNING id::text' : ''}`,
      [
        input.eventType, input.userId, input.oauthClientId, input.tool, input.outcome, input.surface,
        input.engineId, input.errorCode, input.clientFamily ?? null, ...(diagnostic ? [diagnostic] : []),
      ]
    );
    const rows = await insert(input.diagnosticCode).catch((error: unknown) => {
      // Only PostgreSQL undefined_column proves the new INSERT never ran. Never retry ambiguous writes.
      if (input.diagnosticCode && error && typeof error === 'object' && 'code' in error && error.code === '42703') return insert();
      throw error;
    });
    if (afterInsert && rows[0] && /^[1-9][0-9]{0,18}$/u.test(rows[0].id)) {
      try { afterInsert(rows[0].id); } catch { /* The event is already recorded. */ }
    }
    return true;
  } catch {
    return false;
  }
}
