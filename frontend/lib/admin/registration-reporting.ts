import { adminCalendarDayStart, adminReportingWindow } from './reporting-window';

export type AdminRegistrationPeriod = 'all' | 'today' | '24h' | '7d' | '30d' | 'custom';
export type AdminRegistrationWindow = { period: AdminRegistrationPeriod; from: string | null; to: string };
export type RegistrationProfileState = 'synced' | 'unsynced' | 'missing' | 'unavailable';
export type AdminRegistrationSummary = { registrations: number; confirmed: number; syncedProfiles: number | null };
export type AdminRegistrationVolume = { total: number; today: number; last7: number; last30: number };

export const REGISTRATION_STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'unconfirmed', label: 'Awaiting confirmation' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'profile-synced', label: 'Profile synced' },
  { value: 'confirmed-without-profile', label: 'Confirmed, profile missing' },
] as const;
export type RegistrationStatusFilter = typeof REGISTRATION_STATUS_OPTIONS[number]['value'];

export function resolveRegistrationStatus(value: string | null): RegistrationStatusFilter {
  return REGISTRATION_STATUS_OPTIONS.find((option) => option.value === value)?.value ?? 'all';
}

export function resolveRegistrationPeriod(value: string | null): Exclude<AdminRegistrationPeriod, 'custom'> {
  if (value === 'today' || value === '24h' || value === '7d' || value === '30d') return value;
  return 'all';
}

export function parseAdminReportingInstant(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19) ? date : null;
}

export function resolveAdminRegistrationWindow(params: URLSearchParams, now = new Date()): AdminRegistrationWindow | null {
  if (params.has('from') || params.has('to')) {
    const from = parseAdminReportingInstant(params.get('from'));
    const to = parseAdminReportingInstant(params.get('to'));
    if (!from || !to || from > to || to > now) return null;
    return { period: 'custom', from: from.toISOString(), to: to.toISOString() };
  }
  const period = resolveRegistrationPeriod(params.get('range'));
  if (period === 'today' || period === '24h') {
    const { from, to } = adminReportingWindow(period, now);
    return { period, from, to };
  }
  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30;
    return { period, from: adminCalendarDayStart(now, 1 - days).toISOString(), to: now.toISOString() };
  }
  return { period: 'all', from: null, to: now.toISOString() };
}

export function buildAdminUsersHref(window: { from: string; to: string }, excludeInternal: boolean) {
  const params = new URLSearchParams({ from: window.from, to: window.to, excludeAdmin: excludeInternal ? '1' : '0' });
  return '/admin/users?' + params.toString();
}
