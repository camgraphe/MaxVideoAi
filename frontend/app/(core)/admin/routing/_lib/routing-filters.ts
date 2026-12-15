export type RoutingSearch = Record<string, string | string[] | undefined>;
export const resultFilters = [
  ['', 'Tous les états'], ['completed','Livrées'], ['failed','En échec'],
  ['fallback','Avec relais'], ['recovered','Récupérées'], ['pending','En attente'],
] as const;
export type RoutingFilters = ReturnType<typeof routingFilters>;

export function routingFilters(params: RoutingSearch) {
  const value = (key: string) => typeof params[key] === 'string' ? params[key].trim() : '';
  const from = value('from'), to = value('to');
  const valid = (date: string) => !date || (/^(?!0000)\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date);
  const scope = value('scope') === 'tracked' ? 'tracked' : '';
  return {
    q: value('q').slice(0,160), engine: value('engine').slice(0,120), scope, from, to,
    status: resultFilters.find(([id])=>id===value('status'))?.[0] ?? '',
    internal: value('internal')==='1' || (!scope && value('internal')!=='0'),
    invalid: !valid(from) || !valid(to) || !!(from && to && from > to),
    cursor: value('cursor').slice(0,513),
  };
}

export function attemptHref(filters: RoutingFilters, cursor?: string | null) {
  const params = new URLSearchParams({ view: 'attempts' });
  for (const key of ['q','engine','status','from','to','scope'] as const) {
    if (filters[key]) params.set(key,filters[key]);
  }
  params.set('internal',filters.internal ? '1' : '0');
  if (cursor) params.set('cursor', cursor);
  return '/admin/routing?'+params;
}
