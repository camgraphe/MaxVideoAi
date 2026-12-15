import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import { PURCHASE_ROUTING_ENGINE_IDS } from '@/lib/video-purchase-decision';
import { readPosition } from '@/server/admin-register-position';
import type { RoutingFilters } from './routing-filters';

export function routingQuery(filters: RoutingFilters) {
  if (filters.invalid) throw new RangeError('Invalid period');
  const boundary = readPosition(filters.cursor);
  const values: unknown[] = [];
  const param = (value:unknown)=>'$'+values.push(value);
  const conditions = ["j.surface = 'video'"];
  if (filters.scope) conditions.push(`j.engine_id = ANY(${param(PURCHASE_ROUTING_ENGINE_IDS)}::text[])`);
  if (!filters.internal) conditions.push(`(j.user_id IS NULL OR j.user_id::text <> ALL(${param(ADMIN_EXCLUDED_USER_IDS)}::text[]))`);
  if (filters.engine) conditions.push(`j.engine_id = ${param(filters.engine)}`);
  if (filters.q) {
    const term = param(filters.q);
    conditions.push(`(strpos(lower(j.job_id),lower(${term}))>0 OR strpos(lower(j.engine_id),lower(${term}))>0
      OR strpos(lower(j.provider),lower(${term}))>0 OR EXISTS (SELECT 1 FROM provider_attempts a
        WHERE a.job_id=j.id AND strpos(lower(a.provider),lower(${term}))>0))`);
  }
  if (filters.from) conditions.push(`j.created_at >= (${param(filters.from)}::date::timestamp AT TIME ZONE 'UTC')`);
  if (filters.to) conditions.push(`j.created_at < ((${param(filters.to)}::date + 1)::timestamp AT TIME ZONE 'UTC')`);
  if (filters.status === 'fallback' || filters.status === 'recovered') {
    // Match the link constraints used for the supplier cost report. Two attempts alone are not a handoff.
    conditions.push(`EXISTS (SELECT 1 FROM provider_attempts a JOIN provider_attempts n
      ON n.id=a.fallback_to_attempt_id AND n.job_id=a.job_id AND n.attempt_index=a.attempt_index+1 AND n.provider<>a.provider
      WHERE a.job_id=j.id ${filters.status === 'recovered' ?
        "AND j.status='completed' AND n.status='completed' AND n.provider=j.provider" : ''})`);
  } else if (filters.status) conditions.push(`j.status = ${param(filters.status)}`);
  if (boundary) conditions.push(`(j.created_at, j.id) ${boundary.back ? '>' : '<'}
    (${param(boundary.at)}::timestamptz, ${param(boundary.id)}::bigint)`);
  return { where: conditions.join(' AND '), values, order:boundary?.back ? 'ASC' : 'DESC', boundary };
}
