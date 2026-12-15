import { query } from '@/lib/db';
import { adminCsvValue } from '@/lib/admin/csv';

type ConsentRow = {
  user_id: string; doc_key: string; doc_version: string; accepted: boolean; accepted_at: Date;
  ip?: string | null; user_agent?: string | null; locale: string | null; source: string | null;
};

const dateOnly = /^[1-9]\d{3}-\d\d-\d\d$/;
function parseDate(value: string) {
  if (!value) return null;
  if (!dateOnly.test(value) && !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d/.test(value)) return null;
  const day = new Date(value.slice(0, 10));
  const parsed = new Date(value);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10) !== value.slice(0,10) || !Number.isFinite(parsed.getTime())) return null;
  return parsed;
}

export function consentScope(params: URLSearchParams) {
  const from = (params.get('from') || '').trim();
  const to = (params.get('to') || '').trim();
  const doc = (params.get('doc') || '').trim();
  const start = parseDate(from);
  const end = parseDate(to);
  const exclusive = dateOnly.test(to);
  if (end && exclusive) end.setUTCDate(end.getUTCDate() + 1);
  const invalid = Boolean((from && !start) || (to && !end) || (start && end && (exclusive ? start >= end : start > end)));
  return { start, end, exclusive, doc, invalid, technical: params.get('columns') !== 'standard' };
}

type Scope = ReturnType<typeof consentScope>;
function selection(scope: Scope) {
  if (scope.invalid) throw new RangeError('Période incorrecte');
  return {
    where: `FROM user_consents
      WHERE ($1::timestamptz IS NULL OR accepted_at >= $1)
      AND ($2::timestamptz IS NULL OR accepted_at ${scope.exclusive ? '<' : '<='} $2)
      AND ($3::text IS NULL OR doc_key = $3)`,
    values: [scope.start, scope.end, scope.doc || null],
  };
}

export async function consentPreview(scope: Scope) {
  const { where, values } = selection(scope);
  const [counts] = await query<{total: number; accounts: number; accepted: number; earliest: Date | null; latest: Date | null}>(`
    SELECT count(*)::int AS total, count(DISTINCT user_id)::int AS accounts,
      count(*) FILTER (WHERE accepted)::int AS accepted,
      min(accepted_at) AS earliest, max(accepted_at) AS latest ${where}`,values);
  return counts;
}

export async function consentDocuments() {
  const rows = await query<{key:string}>(`SELECT doc_key AS key FROM user_consents
    UNION SELECT key FROM legal_documents ORDER BY key`);
  return rows.map(row => row.key);
}

export async function consentCsv(scope: Scope) {
  const { where, values } = selection(scope);
  const columns = ['user_id','doc_key','doc_version','accepted','accepted_at',
    ...(scope.technical ? ['ip','user_agent'] : []),'locale','source'];
  const rows = await query<ConsentRow>(`
    SELECT user_id, doc_key, doc_version, accepted, accepted_at,
      ${scope.technical ? 'ip::text, user_agent,' : ''} locale, source
    ${where} ORDER BY accepted_at DESC, id DESC`,values);
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push([row.user_id,row.doc_key,row.doc_version,row.accepted,row.accepted_at.toISOString(),
      ...(scope.technical ? [row.ip,row.user_agent] : []),row.locale,row.source].map(adminCsvValue).join(','));
  }
  return lines.join('\r\n');
}
