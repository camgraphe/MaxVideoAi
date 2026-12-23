// An editorial date is an ISO calendar day or an unambiguous ISO instant.
// Never turn malformed, scheduled or missing content dates into today's date.
export function editorialDay(value: unknown): string | undefined {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? editorialDay(value.toISOString()) : undefined;
  }
  if (typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) {
    return undefined;
  }
  const calendar = value.slice(0, 10);
  const day = new Date(calendar);
  const instant = new Date(value);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== calendar ||
    !Number.isFinite(instant.getTime()) || instant.getTime() > Date.now()) return undefined;
  return instant.toISOString().slice(0, 10);
}

export function latestEditorialDay(...values: unknown[]): string | undefined {
  let latest: string | undefined;
  for (const value of values) {
    const day = editorialDay(value);
    if (day && (!latest || day > latest)) latest = day;
  }
  return latest;
}
