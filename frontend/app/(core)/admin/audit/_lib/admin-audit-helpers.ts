import type { AdminAuditLog } from '@/server/admin-audit';

export type SearchParamValue = string | string[] | undefined;
export type AuditFilters = Record<'action' | 'adminId' | 'targetUserId' | 'from' | 'to' | 'q' | 'cursor', string>;

export const ACTION_OPTIONS = [
  { value: '', label: 'Toutes les actions' },
  { value: 'IMPERSONATE_START', label: 'Accès au compte' },
  { value: 'IMPERSONATE_STOP', label: 'Fin de l’accès' },
  { value: 'FORCE_RESYNC_JOB', label: 'Resynchronisation' },
  { value: 'mcp_trial_manual_release', label: 'Essai MCP libéré' },
  { value: 'checkout_session_expired', label: 'Paiement clôturé' },
  { value: 'video_thumbnail_update', label: 'Vignette modifiée' },
  { value: 'SERVICE_NOTICE_UPDATE', label: 'Message de service' },
  { value: 'LEGAL_DOCUMENT_UPDATE', label: 'Document modifié' },
  { value: 'INFRA_COST_ALERT', label: 'Alerte de coût' },
  { value: 'THEME_TOKENS_UPDATE', label: 'Thème modifié' },
  { value: 'THEME_TOKENS_RESET', label: 'Thème réinitialisé' },
  { value: 'HOMEPAGE_SECTION_CREATE', label: 'Section ajoutée' },
  { value: 'HOMEPAGE_SECTION_UPDATE', label: 'Section modifiée' },
  { value: 'HOMEPAGE_SECTION_DELETE', label: 'Section supprimée' },
];

export function normalizeFilters(params?: Record<string, SearchParamValue>): AuditFilters {
  const value = (name: string, max = 160) => {
    const raw = params?.[name];
    return (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, max) ?? '';
  };
  return {
    q: value('q'), action: value('action'), adminId: value('adminId'), targetUserId: value('targetUserId'),
    from: value('from'), to: value('to'), cursor: value('cursor', 512),
  };
}

export function validDates({from, to}: AuditFilters) {
  return [from, to].every(day => !day || (/^[1-9]\d{3}-\d\d-\d\d$/.test(day)
    && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day))
    && (!from || !to || from <= to);
}

export function buildAuditHref(filters: AuditFilters, overrides: Partial<AuditFilters>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, cursor: '', ...overrides })) {
    if (value) params.set(key, value);
  }
  return '/admin/audit' + (params.size ? '?' + params : '');
}

export function buildAuditMetrics(logs: AdminAuditLog[]) {
  const count = (action: string) => formatNumber(logs.filter(log => log.action === action).length);
  return [
    ['Actions', formatNumber(logs.length)],
    ['Admins', formatNumber(new Set(logs.map(log => log.adminId)).size)],
    ['Comptes', formatNumber(new Set(logs.map(log => log.targetUserId).filter(Boolean)).size)],
    ['Accès ouverts / fermés', count('IMPERSONATE_START') + ' / ' + count('IMPERSONATE_STOP')],
    ['Resynchronisations', count('FORCE_RESYNC_JOB')],
  ];
}

export function describeActiveFilters({action, adminId, targetUserId, q, from, to}: AuditFilters) {
  return [action && formatActionLabel(action), adminId, targetUserId, q, from, to].filter(Boolean);
}

const formatter = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

export function formatNumber(value: number) {
  return value.toLocaleString('fr-FR');
}
export function formatDateTime(value: string) {
  return Number.isFinite(Date.parse(value)) ? formatter.format(new Date(value)) : '—';
}
export function formatActionLabel(value: string) {
  return ACTION_OPTIONS.find(item => item.value === value)?.label ?? value.replaceAll('_', ' ');
}
export function truncateId(value: string) {
  return value.length > 16 ? value.slice(0,8) + '…' + value.slice(-6) : value;
}
