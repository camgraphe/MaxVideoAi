import type { McpDiagnosticCode } from '@/server/agent-api/audit-diagnostics';

export const PUBLICATION = '2026-11-27T20:35:34.000Z';
export const PERIODS = { day: 1, week: 7, month: 30, utcDay: 1, utcWeek: 7 } as const;
export type Period = keyof typeof PERIODS;

const DAY = 86_400_000;
const isoDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** UTC ranges end at the first midnight after the selected day. Never include a partial current day. */
export function reportingWindow(range: unknown, now = new Date(), date?: unknown) {
  const today = Math.floor(now.getTime() / DAY) * DAY;
  const maxDate = isoDate(today - DAY);
  const utc = (range === 'utcDay' || range === 'utcWeek') && today > Date.parse(PUBLICATION);
  const period: Period = utc ? range : range === 'day' || range === 'month' ? range : 'week';
  const selected = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && date >= PUBLICATION.slice(0, 10) && date <= maxDate && Number.isFinite(Date.parse(date))
    && isoDate(Date.parse(date)) === date ? date : maxDate;
  const end = utc ? Date.parse(selected) + DAY : now.getTime();
  const start = Math.max(Date.parse(PUBLICATION), end - PERIODS[period] * DAY);
  return { period, from: new Date(start).toISOString(), until: new Date(end).toISOString(),
    utc, date: utc ? selected : null, maxDate };
}

export type Consent = { linked: number; grants: number; revoked: number; newAccounts: number; withinTenMinutes: number };
export type Member = { key: string; since: string; session_seen: boolean };
export type Bucket = { start: string; granted: number; active: number };
export type Cohort = {
  journeys: { path: string; accounts: number }[];
  initialized: number; sessionWithoutInit: number; connected: number; sessionWithoutConnection: number; active: number; quoted: number; submitted: number; ready: number;
  eligibleWeek: number; returnedWeek: number; medianSeconds: number | null; timeline: Bucket[];
};
export type Tool = { name: string; accounts: number; calls: number; failures: number };
export type Failure = { tool: string; code: string; calls: number; accounts: number };
export type FailureDetail = Failure & { diagnostic: McpDiagnosticCode | null; internal: boolean; model: string | null; lastAt: string };
export type Activity = {
  internalCalls: number; internalFailures: number; failureDetails: FailureDetail[];
  initialized: number; active: number; calls: number; failures: number; technical: number;
  firstSteps: { step: 'references' | 'preparation'; accounts: number; checked: number | null; succeeded: number; blocked: number; other: number }[];
  friction: { affected: number; recovered: number; unobserved: number; observing: number; repeated: number };
  zeroBalance: { affected: number; resumed: number; unobserved: number; observing: number };
  recent: number; tools: Tool[]; errors: Failure[];
};
export type PluginReport = {
  window: ReturnType<typeof reportingWindow>;
  excludeInternal: boolean; consent: Consent | null; cohort: Cohort | null;
  activity: Activity | null; production: Production | null; cohortLimit: boolean;
};

export type Production = {
  launchAccounts: number; readyAccounts: number; repeatDays: number; convertedAccounts: number;
  quotes: number; quotingAccounts: number; expired: number; pending: number;
  surfaces: { surface: string; submitted: number; ready: number; failed: number; pending: number }[];
};
