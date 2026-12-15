import { isDatabaseConfigured, query } from '@/lib/db';
import { adminPageEmails } from './admin-page-emails';
import { readAdminRegistrations } from './admin-registrations';

type MarketingOptInRow = { user_id: string; marketing_opt_in_at: Date | null };
export type MarketingOptInRecord = { userId: string; email: string | null; optedInAt: string | null };
export type MarketingPeriod = 'all' | '7d' | '30d' | 'undated';
type Filters = { range: MarketingPeriod; q: string };
export const marketingPageSize = 100;

export function marketingFilters(input: {range?: unknown; q?: unknown}): Filters {
  const { range, q } = input;
  return { range:range === '7d' || range === '30d' || range === 'undated' ? range : 'all',
    q: typeof q === 'string' ? q.trim().toLowerCase().slice(0,200) : '' };
}

// Bulk exports and address searches use the same paged Auth scan as the directory.
// Only matched opt-ins are returned to the admin. Regular pages hydrate at most 100 records.
async function matching(filters: Filters, includeAllEmails: boolean) {
  const {range,q} = filters;
  const searchEmails = !!q && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) && !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(q);
  const accounts = searchEmails || includeAllEmails ? await readAdminRegistrations() : null;
  if ((searchEmails || (includeAllEmails && process.env.SUPABASE_SERVICE_ROLE_KEY)) && !accounts) {
    throw new Error('Annuaire indisponible');
  }
  const emails = accounts ? new Map(accounts.map(item => [item.id, item.email ?? null])) : null;
  const ids = searchEmails ? accounts?.filter(item => item.email?.toLowerCase().includes(q)).map(item => item.id) : [];
  const clause = range === 'undated' ? 'p.marketing_opt_in_at IS NULL'
    : range === '7d' || range === '30d'
      ? `p.marketing_opt_in_at BETWEEN now() - interval '${range === '7d' ? 168 : 720} hours' AND now()` : 'TRUE';
  return {
    emails,
    where: `FROM profiles p WHERE p.marketing_opt_in IS TRUE AND ${clause}
      AND ($1::text = '' OR strpos(p.id::text, $1) > 0 OR p.id::text = ANY($2::text[]))`,
    values: [q, ids ?? []],
  };
}

function records(rows: MarketingOptInRow[], emails: Map<string, string | null>): MarketingOptInRecord[] {
  return rows.map(row => ({
    userId: row.user_id, email: emails.get(row.user_id) ?? null,
    optedInAt: row.marketing_opt_in_at?.toISOString() ?? null,
  }));
}
const select = 'SELECT p.id AS user_id, p.marketing_opt_in_at';
const order = 'ORDER BY p.marketing_opt_in_at DESC NULLS LAST, p.id';

export async function fetchMarketingOptIns(filters = marketingFilters({})): Promise<MarketingOptInRecord[]> {
  if (!isDatabaseConfigured()) return [];
  const { where, values, emails } = await matching(filters, true);
  const rows = await query<MarketingOptInRow>(`${select} ${where} ${order}`, values);
  return records(rows, emails ?? new Map());
}

type Summary = { total: number; week: number; month: number; undated: number; latest: Date | null };
export async function marketingPage(filters: Filters, requested: number) {
  const { where, values, emails } = await matching(filters, false);
  const [summary, total] = await Promise.all([
    query<Summary>(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE marketing_opt_in_at BETWEEN now()-interval '168 hours' AND now())::int AS week,
      count(*) FILTER (WHERE marketing_opt_in_at BETWEEN now()-interval '720 hours' AND now())::int AS month,
      count(*) FILTER (WHERE marketing_opt_in_at IS NULL)::int AS undated,
      max(marketing_opt_in_at) AS latest FROM profiles WHERE marketing_opt_in IS TRUE`),
    query<{count:number}>(`SELECT count(*)::int AS count ${where}`, values),
  ]);
  const count = total[0].count;
  const pages = Math.max(1, Math.ceil(count / marketingPageSize));
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  const start = (page - 1) * marketingPageSize;
  const rows = await query<MarketingOptInRow>(`${select} ${where} ${order} LIMIT $3 OFFSET $4`,
    [...values, marketingPageSize, start]);
  return {
    summary:summary[0], count, pages, page, start,
    rows:records(rows, emails ?? await adminPageEmails(rows.map(row => row.user_id))),
  };
}
