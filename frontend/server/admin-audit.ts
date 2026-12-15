import { query } from '@/lib/db';
import { adminPageEmails } from './admin-page-emails';

type AdminAuditParams = {
  adminId: string;
  targetUserId?: string | null;
  action: string;
  route?: string | null;
  metadata?: Record<string, unknown> | null;
};

export async function logAdminAction({ adminId, targetUserId, action, route, metadata }: AdminAuditParams): Promise<void> {
  if (!process.env.DATABASE_URL) {
    return;
  }

  try {
    await query(
      `
        INSERT INTO admin_audit (admin_id, target_user_id, action, route, metadata, created_at)
        VALUES ($1::uuid, $2::uuid, $3, $4, $5::jsonb, NOW())
      `,
      [adminId, targetUserId ?? null, action, route ?? null, metadata ? JSON.stringify(metadata) : null]
    );
  } catch (error) {
    console.warn('[admin_audit] failed to record action', action, error);
  }
}

export type AdminAuditLog = {
  id: string | number;
  adminId: string;
  adminEmail: string | null;
  targetUserId: string | null;
  targetEmail: string | null;
  action: string;
  route: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

type FetchAdminAuditLogsParams = {
  limit?: number;
  action?: string | null;
  adminId?: string | null;
  targetUserId?: string | null;
  from?: string;
  to?: string;
  q?: string;
  cursor?: string;
};

type AuditRow = {
  id: string;
  admin_id: string;
  target_user_id: string | null;
  action: string;
  route: string | null;
  metadata: Record<string, unknown> | null;
  stamp: string;
};

type AuditPosition = { at: string; id: string; back: boolean };
function readPosition(encoded?: string): AuditPosition | null {
  if (!encoded || encoded.length > 512) return null;
  try {
    const value = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (typeof value?.at !== 'string' || typeof value.id !== 'string' || typeof value.back !== 'boolean'
      || !/^[1-9]\d{0,18}$/.test(value.id) || BigInt(value.id) > BigInt('9223372036854775807')
      || !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(value.at)
      || new Date(value.at).toISOString() !== value.at.slice(0, 23) + 'Z') return null;
    return value;
  } catch {
    return null;
  }
}

function position(row: AuditRow | undefined, back: boolean) {
  return row ? Buffer.from(JSON.stringify({ at: row.stamp, id: String(row.id), back })).toString('base64url') : null;
}

function accountCondition(key: 'admin_id' | 'target_user_id', text: string, values: string[]) {
  // Avoid a cast on the indexed column for an exact match.
  const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(text);
  return uuid ? `${key} = $${values.push(text)}::uuid` : `strpos(${key}::text, lower($${values.push(text)})) > 0`;
}

export async function fetchAdminAuditLogsPage({
  limit = 100, action, adminId, targetUserId, from, to, q, cursor,
}: FetchAdminAuditLogsParams = {}) {
  if (!process.env.DATABASE_URL) return { logs: [], previous: null, next: null };
  const pageSize = Number.isSafeInteger(limit) ? Math.min(500, Math.max(1, limit)) : 100;
  const boundary = readPosition(cursor);
  const conditions: string[] = [];
  const values: string[] = [];
  if (action) conditions.push(`action = $${values.push(action)}`);
  if (adminId) conditions.push(accountCondition('admin_id', adminId, values));
  if (targetUserId) conditions.push(accountCondition('target_user_id', targetUserId, values));
  if (from) conditions.push(`created_at >= ($${values.push(from)}::date::timestamp AT TIME ZONE 'Europe/Madrid')`);
  if (to) conditions.push(`created_at < (($${values.push(to)}::date + 1)::timestamp AT TIME ZONE 'Europe/Madrid')`);
  if (q) {
    const term = '$' + values.push(q);
    conditions.push(`(id::text = ltrim(${term}, '#') OR strpos(lower(concat_ws(' ', action, route,
      metadata->>'jobId', metadata->>'videoId', metadata->>'engineId', metadata->>'sectionKey',
      metadata->>'attemptId', metadata->>'reasonCode')), lower(${term})) > 0)`);
  }
  if (boundary) {
    conditions.push(`(created_at, id) ${boundary.back ? '>' : '<'} ($${values.push(boundary.at)}::timestamptz, $${values.push(boundary.id)}::bigint)`);
  }
  const order = boundary?.back ? 'ASC' : 'DESC';
  const rows = await query<AuditRow>(`
    SELECT id::text AS id, admin_id, target_user_id, action, route, metadata,
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp
      FROM admin_audit
      ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
      ORDER BY created_at ${order}, admin_audit.id ${order}
      LIMIT $${values.push(String(pageSize + 1))}::int`, values);

  const page = rows.slice(0, pageSize);
  if (boundary?.back) page.reverse();
  const identities = await adminPageEmails(page.flatMap(row => [row.admin_id, row.target_user_id]));
  const logs: AdminAuditLog[] = page.map(row => ({
    id: row.id,
    adminId: row.admin_id,
    adminEmail: identities.get(row.admin_id) ?? null,
    targetUserId: row.target_user_id,
    targetEmail: row.target_user_id ? identities.get(row.target_user_id) ?? null : null,
    action: row.action,
    route: row.route,
    metadata: row.metadata,
    createdAt: row.stamp,
  }));
  return {
    logs,
    previous: (boundary?.back ? rows.length > pageSize : !!boundary) ? position(page[0], true) : null,
    next: (boundary?.back || rows.length > pageSize) ? position(page.at(-1), false) : null,
  };
}

export async function fetchAdminAuditLogs(params: FetchAdminAuditLogsParams = {}): Promise<AdminAuditLog[]> {
  return (await fetchAdminAuditLogsPage(params)).logs;
}
