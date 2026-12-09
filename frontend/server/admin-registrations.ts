import { isDatabaseConfigured, query } from '@/lib/db';
import type { AdminRegistrationSummary, AdminRegistrationVolume, RegistrationProfileState, RegistrationStatusFilter } from '@/lib/admin/registration-reporting';
import { adminCalendarDayStart } from '@/lib/admin/reporting-window';
import { getSupabaseAdmin } from '@/server/supabase-admin';
import { boundedRead } from './admin-overview-read';

export type AdminAuthAccount = {
  id: string;
  created_at: string;
  confirmed_at?: string | null;
  last_sign_in_at?: string | null;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
  factors?: unknown[] | null;
};

const PAGE_SIZE = 1000;
const MAX_PAGES = 100;

export async function scanAuthRegistrationPages(
  signal: AbortSignal,
  listPage: (page: number) => Promise<{ users: AdminAuthAccount[]; total?: number }>
) {
  const accounts = new Map<string, AdminAuthAccount>();
  let total: number | undefined;

  for (let page = 1; page <= MAX_PAGES; page++) {
    signal.throwIfAborted();
    const result = await listPage(page);
    signal.throwIfAborted();
    if (result.total != null) {
      if (total != null && total !== result.total) throw new Error('Auth account count changed during the scan');
      total = result.total;
    }

    for (const account of result.users) {
      if (!account.id || !Number.isFinite(Date.parse(account.created_at)) || accounts.has(account.id)) {
        throw new Error('Auth registrations could not be enumerated consistently');
      }
      accounts.set(account.id, account);
    }

    if (result.users.length < PAGE_SIZE || accounts.size === total) {
      if (total != null && accounts.size !== total) throw new Error('Incomplete Auth registration scan');
      return [...accounts.values()].sort(
        (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id)
      );
    }
  }
  throw new Error('Auth registration scan limit reached');
}

export function readAdminRegistrations(signal?: AbortSignal) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Promise.resolve(null);
  const read = (readSignal: AbortSignal) => {
    const admin = getSupabaseAdmin();
    return scanAuthRegistrationPages(readSignal, async (page) => {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
      if (error) throw error;
      // SDK reports zero when the upstream total header is absent.
      return { users: data.users, total: data.total > 0 ? data.total : undefined };
    });
  };
  return signal ? read(signal) : boundedRead(read, 5000);
}

export async function readRegistrationProfiles(accounts: readonly AdminAuthAccount[]) {
  if (!isDatabaseConfigured()) return null;
  if (!accounts.length) return new Map<string, boolean>();
  const ids = accounts.map((account) => account.id);
  return boundedRead(async () => {
    const rows = await query<{ id: string; synced: boolean }>(
      'SELECT id::text, synced_from_supabase AS synced FROM profiles WHERE id::text = ANY($1::text[])',
      [ids]
    );
    return new Map(rows.map((row) => [row.id, row.synced]));
  }, 5000);
}

export function registrationProfileState(id: string, profiles: ReadonlyMap<string, boolean> | null): RegistrationProfileState {
  if (profiles === null) return 'unavailable';
  if (!profiles.has(id)) return 'missing';
  return profiles.get(id) ? 'synced' : 'unsynced';
}

export function summarizeAdminRegistrations(
  accounts: readonly AdminAuthAccount[],
  profiles: ReadonlyMap<string, boolean> | null
): AdminRegistrationSummary {
  return {
    registrations: accounts.length,
    confirmed: accounts.filter((account) => Boolean(account.confirmed_at)).length,
    syncedProfiles: profiles === null ? null : accounts.filter((account) => profiles.get(account.id)).length,
  };
}

export function summarizeRegistrationVolume(accounts: readonly AdminAuthAccount[], to: string): AdminRegistrationVolume {
  const date = new Date(to);
  const calendarCount = (days: number) => selectAdminRegistrations(
    accounts, { from: adminCalendarDayStart(date, 1 - days).toISOString(), to }, []
  ).length;
  return { total: accounts.length, today: calendarCount(1), last7: calendarCount(7), last30: calendarCount(30) };
}

export function filterRegistrationDirectory(
  accounts: readonly AdminAuthAccount[],
  profiles: ReadonlyMap<string, boolean> | null,
  status: RegistrationStatusFilter,
  search: string
) {
  return accounts.filter((account) => {
    if (search && !account.id.toLowerCase().includes(search) && !account.email?.toLowerCase().includes(search)) return false;
    if (status === 'unconfirmed') return !account.confirmed_at;
    if (status === 'confirmed') return Boolean(account.confirmed_at);
    if (status === 'profile-synced') return profiles?.get(account.id) === true;
    if (status === 'confirmed-without-profile') return Boolean(account.confirmed_at) && registrationProfileState(account.id, profiles) === 'missing';
    return true;
  });
}

/** Match the same half-open interval for every signup count and its row list. */
export function selectAdminRegistrations(
  accounts: readonly AdminAuthAccount[],
  { from, to }: { from: string | null; to: string },
  excludedUserIds: readonly string[]
) {
  const lower = from == null ? -Infinity : Date.parse(from);
  const upper = Date.parse(to);
  const excluded = new Set(excludedUserIds);
  return accounts.filter((account) => {
    const registeredAt = Date.parse(account.created_at);
    return registeredAt >= lower && registeredAt < upper && !excluded.has(account.id);
  });
}
