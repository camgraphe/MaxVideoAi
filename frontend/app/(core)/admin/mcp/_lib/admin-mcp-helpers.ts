import type { AdminMetricItem } from '@/components/admin-system/surfaces/AdminMetricGrid';
import type { AdminMcpMetrics, AdminMcpRange } from '@/server/admin-mcp-metrics';
import { MCP_METRIC_PRODUCER_CAPABILITIES } from '@/server/admin-mcp-producer-capabilities';
import { resolveMcpTrialToWalletWindowSeconds } from '@/server/agent-api/mcp-funnel';

export type AdminMcpRangeLabel = '24h' | '7d' | '30d' | '90d';

export const ADMIN_MCP_RANGE_OPTIONS: Array<{ value: AdminMcpRangeLabel; label: string }> = [
  { value: '24h', label: '24 h' },
  { value: '7d', label: '7 j' },
  { value: '30d', label: '30 j' },
  { value: '90d', label: '90 j' },
];

const RANGE_MILLISECONDS: Record<AdminMcpRangeLabel, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
  '90d': 90 * 24 * 60 * 60 * 1000,
};

const numberFormatter = new Intl.NumberFormat('fr-FR');
const moneyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percentFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function normalizeRange(candidate?: string | string[] | null): AdminMcpRangeLabel {
  const value = Array.isArray(candidate) ? candidate[0] : candidate;
  return ADMIN_MCP_RANGE_OPTIONS.some((option) => option.value === value) ? value as AdminMcpRangeLabel : '30d';
}

export function resolveAdminMcpRange(
  candidate?: string | string[] | null,
  now = new Date(),
): { label: AdminMcpRangeLabel; query: AdminMcpRange } {
  const label = normalizeRange(candidate);
  return {
    label,
    query: {
      from: new Date(now.getTime() - RANGE_MILLISECONDS[label]),
      to: now,
      timeZone: 'UTC',
      conversionWindowSeconds: resolveMcpTrialToWalletWindowSeconds(),
    },
  };
}

export function buildAdminMcpHref(range: AdminMcpRangeLabel): string {
  return `/admin/mcp?range=${range}`;
}

export function formatMcpNumber(value: number | null): string {
  return value === null ? '—' : numberFormatter.format(value);
}

export function formatMcpMoney(valueCents: number | null): string {
  return valueCents === null ? '—' : moneyFormatter.format(valueCents / 100);
}

export function formatMcpPercent(value: number | null): string {
  return value === null ? '—' : percentFormatter.format(value);
}

export function buildMcpOverviewCards(metrics: AdminMcpMetrics): AdminMetricItem[] {
  const activity = metrics.activity;
  return [
    {
      label: 'Comptes connectés',
      value: formatMcpNumber(activity?.connectedUsers ?? null),
      tone: activity === null ? 'warning' : 'info',
    },
    {
      label: 'Premières connexions',
      value: formatMcpNumber(activity?.newConnectedUsers ?? null),
      tone: activity === null ? 'warning' : 'success',
    },
    {
      label: 'Réussite des appels',
      value: formatMcpPercent(activity?.toolSuccessRate ?? null),
      tone: activity?.toolSuccessRate === null || activity === null ? 'warning' : 'success',
    },
    {
      label: 'Essais terminés',
      value: formatMcpNumber(metrics.funnel?.trial_completed ?? null),
      tone: metrics.funnel === null ? 'warning' : 'default',
    },
    {
      label: 'Premiers payeurs',
      value: formatMcpNumber(metrics.firstPaidUsers),
      tone: metrics.firstPaidUsers === null ? 'warning' : 'default',
    },
    {
      label: 'Débits MCP',
      value: formatMcpMoney(metrics.revenueCents),
      tone: metrics.revenueCents === null ? 'warning' : 'success',
    },
  ];
}

type Measurement = keyof AdminMcpMetrics['availability'];

const measurementLabels: Record<Measurement, string> = {
  funnel: 'parcours de conversion',
  audit: 'journal des appels',
  recommendationToQuote: 'passage de la recommandation au devis',
  receipts: 'débits attribués',
  providerCosts: 'coûts des fournisseurs',
  polling: 'suivis de statut',
  uploads: 'échecs d’envoi de fichiers',
  restorations: 'échecs de restitution d’essai',
  revocation: 'révocations OAuth',
  authentication: 'erreurs avant authentification',
};

export function describeAvailability(metrics: AdminMcpMetrics, producers = MCP_METRIC_PRODUCER_CAPABILITIES) {
  // Revocations and errors before login have no verified event source yet.
  const tracked: Record<Measurement, boolean> = { ...producers, revocation: false, authentication: false };
  const notTracked: string[] = [];
  const unavailable: string[] = [];
  for (const key of Object.keys(measurementLabels) as Measurement[]) {
    const state = metrics.availability[key];
    if (state.status === 'available') continue;
    const group = tracked[key] ? unavailable : notTracked;
    group.push(measurementLabels[key]);
  }
  return { notTracked, unavailable };
}
