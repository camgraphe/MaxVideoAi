export const PUBLICATION = '2026-11-27T20:35:34.000Z';
export const PERIODS = { day: 1, week: 7, month: 30 } as const;
export type Period = keyof typeof PERIODS;

export function reportingWindow(range: unknown, now = new Date()) {
  const period: Period = range === 'day' || range === 'month' ? range : 'week';
  const from = new Date(Math.max(Date.parse(PUBLICATION), now.getTime() - PERIODS[period] * 86_400_000));
  return { period, from: from.toISOString(), until: now.toISOString() };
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
export type Activity = {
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
