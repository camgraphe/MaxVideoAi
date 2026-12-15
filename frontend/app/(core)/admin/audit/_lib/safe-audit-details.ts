import type { AdminAuditLog } from '@/server/admin-audit';

function displayValue(value: unknown, depth: number): unknown {
  if (depth > 6) return '…';
  if (Array.isArray(value)) return value.slice(0, 100).map(item => displayValue(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key, /(?:token|secret|cookie|authorization|signature|api[_-]?key|password)/i.test(key) ? '••••' : displayValue(item, depth + 1),
    ]));
  }
  if (typeof value !== 'string') return value;
  const text = value.replace(/(https?:\/\/[^\s?]+)\?[^\s]+/gi, '$1').replace(/\bBearer\s+\S+/gi, 'Bearer ••••');
  return text.length > 2000 ? text.slice(0, 2000) + '…' : text;
}

export function safeAuditDetails(log: AdminAuditLog): AdminAuditLog {
  return {
    ...log,
    route: log.route?.split('?')[0] ?? null,
    metadata: displayValue(log.metadata, 0) as AdminAuditLog['metadata'],
  };
}
