import { ADMIN_TIME_ZONE } from '@/lib/admin/reporting-window';
import type { AdminRegistrationPeriod, AdminRegistrationSummary, AdminRegistrationVolume, AdminRegistrationWindow, RegistrationProfileState } from '@/lib/admin/registration-reporting';

export type AdminUser = {
  id: string;
  email: string | null;
  createdAt: string | null;
  confirmedAt: string | null;
  profileState: RegistrationProfileState;
  lastSignInAt: string | null;
  appMetadata: Record<string, unknown> | null;
  userMetadata: Record<string, unknown> | null;
  factors: number;
  isAdmin: boolean;
};

export type UsersResponse = {
  ok: boolean;
  users?: AdminUser[];
  registration?: {
    window: AdminRegistrationWindow;
    summary: AdminRegistrationSummary;
    volume: AdminRegistrationVolume | null;
    profileFilterUnavailable: boolean;
  };
  pagination?: {
    page: number;
    perPage: number;
    nextPage: number | null;
    returned: number;
    totalMatches: number | null;
  };
  message?: string;
  error?: string;
};

const numberFormatter = new Intl.NumberFormat('en-US');
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ADMIN_TIME_ZONE, dateStyle: 'medium', timeStyle: 'short',
});

export const fetchJson = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? body?.error ?? res.statusText);
  }
  return (await res.json()) as T;
};

export function buildDirectorySummary(pagination: UsersResponse['pagination']) {
  const count = pagination?.totalMatches;
  return count == null ? 'Member directory' : `${formatNumber(count)} matching account${count === 1 ? '' : 's'}`;
}

export function buildUserVolumeItems(registration: UsersResponse['registration']): Array<{
  label: string; value: string; period?: AdminRegistrationPeriod;
}> {
  if (!registration) return [];
  const { summary, volume } = registration;
  if (volume) return [
    { label: 'All time', value: formatNumber(volume.total) },
    { label: 'Today', value: formatNumber(volume.today), period: 'today' },
    { label: 'Last 7 days', value: formatNumber(volume.last7), period: '7d' },
    { label: 'Last 30 days', value: formatNumber(volume.last30), period: '30d' },
  ];
  return [
    { label: 'Accounts created', value: formatNumber(summary.registrations) },
    { label: 'Confirmed', value: formatNumber(summary.confirmed) },
    { label: 'Profiles synced', value: summary.syncedProfiles === null ? 'Unavailable' : formatNumber(summary.syncedProfiles) },
  ];
}

export function normalizePositiveNumber(value: string | null | undefined, fallback: number) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function resolveProvider(appMetadata: Record<string, unknown> | null) {
  if (!appMetadata) return null;
  const provider = appMetadata.provider;
  return typeof provider === 'string' && provider.trim() ? provider : null;
}

export function formatNumber(value: number | null | undefined) {
  return value == null ? '—' : numberFormatter.format(value);
}

export function formatDateTime(value: string | null) {
  if (!value) return '—';
  return dateTimeFormatter.format(new Date(value));
}
