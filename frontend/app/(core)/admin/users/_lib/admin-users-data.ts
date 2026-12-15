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

const numberFormatter = new Intl.NumberFormat('fr-FR');
const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
  timeZone: ADMIN_TIME_ZONE, day:'2-digit', month:'2-digit', year:'2-digit',hour:'2-digit',minute:'2-digit',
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
  return count == null ? 'Annuaire' : `${formatNumber(count)} compte${count === 1 ? '' : 's'}`;
}

export function buildUserVolumeItems(registration: UsersResponse['registration']): Array<{
  label: string; value: string; period?: AdminRegistrationPeriod;
}> {
  if (!registration) return [];
  const { summary, volume } = registration;
  if (volume) return [
    { label: 'Tous les comptes', value: formatNumber(volume.total) },
    { label: 'Aujourd’hui', value: formatNumber(volume.today), period: 'today' },
    { label: '7 jours', value: formatNumber(volume.last7), period: '7d' },
    { label: '30 jours', value: formatNumber(volume.last30), period: '30d' },
  ];
  return [
    { label: 'Inscriptions', value: formatNumber(summary.registrations) },
    { label: 'Confirmés', value: formatNumber(summary.confirmed) },
    { label: 'Profils synchronisés', value: summary.syncedProfiles === null ? 'Indisponible' : formatNumber(summary.syncedProfiles) },
  ];
}

export function normalizePositiveNumber(value: string | null | undefined, fallback: number) {
  const parsed = Number(value ?? fallback);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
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
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return dateTimeFormatter.format(new Date(value));
}
