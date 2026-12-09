export const ADMIN_TIME_ZONE = 'Europe/Madrid';
export type AdminReportingPeriod = 'today' | '24h';

const reportingTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ADMIN_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatAdminReportingTime(value: string) {
  return reportingTimeFormatter.format(new Date(value));
}

const localClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: ADMIN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function localParts(date: Date) {
  return Object.fromEntries(localClock.formatToParts(date).map((part) => [part.type, part.value]));
}

/** Shift by Madrid calendar days and resolve the offset at the target midnight. */
export function adminCalendarDayStart(date: Date, dayOffset = 0): Date {
  const local = localParts(date);
  const midnight = Date.UTC(Number(local.year), Number(local.month) - 1, Number(local.day) + dayOffset);
  return resolveMadridMidnight(midnight);
}

export function adminCalendarMonthStart(date: Date, monthOffset = 0): Date {
  const local = localParts(date);
  return resolveMadridMidnight(Date.UTC(Number(local.year), Number(local.month) - 1 + monthOffset, 1));
}

export function adminMonthlyReportingWindow(to: string) {
  return { from: adminCalendarMonthStart(new Date(to), -11).toISOString(), to };
}

function resolveMadridMidnight(midnight: number): Date {
  let candidate = midnight;
  for (let i = 0; i < 3; i++) {
    const view = localParts(new Date(candidate));
    const localCandidate = Date.UTC(
      Number(view.year),
      Number(view.month) - 1,
      Number(view.day),
      Number(view.hour),
      Number(view.minute),
      Number(view.second)
    );
    if (localCandidate === midnight) break;
    candidate += midnight - localCandidate;
  }
  return new Date(candidate);
}

export function adminReportingWindow(period: string | undefined, now = new Date()) {
  const selected: AdminReportingPeriod = period === '24h' ? '24h' : 'today';
  const from = selected === 'today' ? adminCalendarDayStart(now) : new Date(now.getTime() - 86_400_000);
  return { period: selected, from: from.toISOString(), to: now.toISOString(), timeZone: ADMIN_TIME_ZONE };
}
