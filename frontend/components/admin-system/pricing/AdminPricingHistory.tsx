'use client';

import type { PricingChangeEvent } from '@/lib/admin/pricing-change-contract';
import { AdminEmptyState } from '@/components/admin-system/feedback/AdminEmptyState';
import { AdminLoadingPanel } from '@/components/admin-system/feedback/AdminLoadingPanel';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { AdminDataTable } from '@/components/admin-system/surfaces/AdminDataTable';

type AdminPricingHistoryProps = {
  events: PricingChangeEvent[];
  title: string;
  description: string;
  emptyLabel: string;
  loading: boolean;
  locked: boolean;
  onPreviewRollback?: (event: PricingChangeEvent) => void;
};

function isRestorable(event: PricingChangeEvent): boolean {
  if (event.previousState !== null) return true;
  return event.domain === 'policy_rule' && event.operation === 'create';
}

function formatDelta(event: PricingChangeEvent): string {
  const minimumDeltaCents = event.previewSummary.minimumDeltaCents;
  const maximumDeltaCents = event.previewSummary.maximumDeltaCents;
  if (
    typeof minimumDeltaCents === 'number' && Number.isFinite(minimumDeltaCents) &&
    typeof maximumDeltaCents === 'number' && Number.isFinite(maximumDeltaCents)
  ) {
    const format = (value: number) => `${value > 0 ? '+' : ''}${value.toLocaleString('fr-FR')}¢`;
    return minimumDeltaCents === maximumDeltaCents
      ? format(minimumDeltaCents)
      : `${format(minimumDeltaCents)} to ${format(maximumDeltaCents)}`;
  }
  const deltaCents = event.previewSummary.deltaCents;
  if (typeof deltaCents !== 'number' || !Number.isFinite(deltaCents)) return 'Non enregistré';
  const sign = deltaCents > 0 ? '+' : '';
  return `${sign}${deltaCents.toLocaleString('fr-FR')}¢`;
}

export function AdminPricingHistory({
  events,
  title,
  description,
  emptyLabel,
  loading,
  locked,
  onPreviewRollback,
}: AdminPricingHistoryProps) {
  return (
    <AdminSection className="pc-rules" title={title} description={description}>
      {loading ? (
        <AdminLoadingPanel rows={3} />
      ) : events.length ? (
        <AdminDataTable viewportClassName="ad-grid pc-history">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.14em] text-text-muted">
              <th className="px-2 py-1 font-semibold">Date</th>
              <th className="px-2 py-1 font-semibold">Cible</th>
              <th className="px-2 py-1 font-semibold">Opération</th>
              <th className="px-2 py-1 font-semibold">Auteur</th>
              <th className="px-2 py-1 font-semibold">Écart</th>
              <th className="px-2 py-1 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id} className="border-t border-hairline text-sm">
                <td className="px-2 py-1 text-text-secondary">{new Date(event.createdAt).toLocaleString('fr-FR')}</td>
                <td className="px-2 py-1 font-mono text-xs text-text-primary">{event.targetId}</td>
                <td className="px-2 py-1 font-medium text-text-primary">{event.operation}</td>
                <td className="px-2 py-1 font-mono text-xs text-text-muted">{event.actorId}</td>
                <td className="px-2 py-1 text-text-secondary">{formatDelta(event)}</td>
                <td className="px-2 py-1">
                  {onPreviewRollback && isRestorable(event) ? (
                    <button
                      type="button"
                      className="text-brand font-medium text-xs"
                      aria-label={`Prévisualiser le retour pour ${event.targetId} (${event.operation}, événement ${event.id})`}
                      onClick={() => onPreviewRollback(event)}
                      disabled={locked}
                    >
                      Prévisualiser le retour
                    </button>
                  ) : (
                    <span className="text-text-muted">{onPreviewRollback ? 'Non restaurable' : 'Lecture seule'}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </AdminDataTable>
      ) : (
        <AdminEmptyState>{emptyLabel}</AdminEmptyState>
      )}
    </AdminSection>
  );
}
