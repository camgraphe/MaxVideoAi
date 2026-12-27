import 'server-only';
import directory from '../../../plugins/maxvideoai/openai-directory.json';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import { query } from '@/lib/db';
import { ACTIVITY_SQL, COHORT_SQL, PRODUCTION_SQL } from './queries';
import { reportingWindow, type Activity, type Cohort, type Consent, type Member, type PluginReport, type Production } from './types';

async function available<T>(source: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    console.warn('[admin/openai-plugin] source unavailable', source);
    return null;
  }
}

async function readConsents(from: string, until: string, excludeUserIds: string[]): Promise<Consent & { members: Member[] }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Auth unavailable');
  const response = await fetch(new URL('/rest/v1/rpc/openai_plugin_consent_window', url), {
    method: 'POST', cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_from: from, p_until: until, p_exclude_user_ids: excludeUserIds }),
  });
  if (!response.ok) throw new Error('Consent query unavailable');
  const data = await response.json();
  const counts = ['linked', 'grants', 'newAccounts', 'withinTenMinutes', 'revoked'];
  if (!data || counts.some(k => !Number.isSafeInteger(data[k]) || data[k] < 0)
      || !Array.isArray(data.members) || data.members.length !== Math.min(data.grants, 10_000)
      || data.members.some((m: Member) => !m || typeof m.session_seen !== 'boolean' || !/^[a-f0-9]{64}$/.test(m.key) || !Number.isFinite(Date.parse(m.since)))) {
    throw new Error('Invalid consent report');
  }
  return data;
}

async function aggregate<T>(sql: string, params: unknown[]): Promise<T> {
  const [row] = await query<{result: T}>(sql, params);
  if (!row?.result) throw new Error('Missing aggregate');
  return row.result;
}

export async function loadPluginReport(range: unknown, excludeInternal = true, date?: unknown): Promise<PluginReport> {
  const window = reportingWindow(range, new Date(), date);
  const { from, until } = window;
  const base = [directory.oauthClient.clientId, from, until];
  const excludeUserIds = excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [];
  const usageParams = [...base, excludeUserIds];
  const [auth, activity, production] = await Promise.all([
    available('auth', () => readConsents(from, until, excludeUserIds)),
    available('activity', () => aggregate<Activity>(ACTIVITY_SQL, [...usageParams, ADMIN_EXCLUDED_USER_IDS])),
    available('production', () => aggregate<Production>(PRODUCTION_SQL, usageParams)),
  ]);
  const cohortLimit = Boolean(auth && auth.members.length < auth.grants);
  const hours = (Date.parse(until) - Date.parse(from)) / 3_600_000;
  const interval = hours <= 48 ? '2 hours' : '1 day';
  const cohort = auth && !cohortLimit ? await available('cohort', () =>
    aggregate<Cohort>(COHORT_SQL, [...base, JSON.stringify(auth.members), interval])) : null;
  // The linking keys must never cross the server boundary (including JSON downloads).
  const consent = auth && { linked: auth.linked, grants: auth.grants, newAccounts: auth.newAccounts,
    withinTenMinutes: auth.withinTenMinutes, revoked: auth.revoked };
  return { window, excludeInternal, consent, activity, production, cohort, cohortLimit };
}
