'use client';
import { PricingWarnings } from '@/components/admin-system/pricing/PricingWarnings';

import type { PricingChangePreview } from '@/lib/admin/pricing-change-contract';
import { Button } from '@/components/ui/Button';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { AdminDataTable } from '@/components/admin-system/surfaces/AdminDataTable';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';

type AdminPricingChangePreviewDialogProps = {
  preview: PricingChangePreview;
  onConfirm: () => void;
  onCancel: () => void;
  busy: boolean;
  error?: string | null;
};

function asSnapshot(value:PricingChangePreview['currentState']) {
  return value && typeof value==='object' && !Array.isArray(value) ? value : null;
}

function currencyOf(value:PricingChangePreview['currentState']) {
  const code=asSnapshot(value)?.currency;
  return typeof code==='string' && /^[A-Z]{3}$/.test(code) ? code : 'USD';
}

function ProductChanges({preview}: {preview:PricingChangePreview}) {
  const before=asSnapshot(preview.currentState);
  const after=asSnapshot(preview.proposedState);
  if (!before || !after) return null;
  const fields={label:'Libellé',active:'Facturation',currency:'Devise',dynamicPriceMultiplier:'Coefficient',unitPriceCents:after.dynamicPriceMultiplier==null?'Prix unitaire':'Minimum'};
  const changes=(Object.keys(fields) as (keyof typeof fields)[]).filter(key=>before[key]!==after[key]);
  const display=(key:keyof typeof fields, value:typeof before)=>{
    const field=value[key];
    if (typeof field==='boolean') return field?'Activée':'Désactivée';
    if (key==='unitPriceCents' && typeof field==='number') return formatCents(field,currencyOf(value));
    return typeof field==='string'||typeof field==='number' ? String(field) : '—';
  };
  return <section className="pc-diff" aria-label="Changements du produit">
    <strong>{preview.targetId}</strong>
    {changes.length ? <dl>{changes.map(key=><div key={key}>
      <dt>{fields[key]}</dt><dd>{display(key,before)} → <strong>{display(key,after)}</strong></dd>
    </div>)}</dl> : <p>Aucun changement des paramètres de facturation.</p>}
  </section>;
}

function formatCents(cents: number | null, currency='USD') {
  if (cents == null) return 'Indisponible';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

function formatProvenance(value: PricingChangePreview['rows'][number]['currentProvenance']) {
  if (!value) return 'Aucune règle tarifaire applicable';
  return `${value.source}:${value.sourceRuleId} · ${value.matchedBy} · ${value.compatibilityProfile}`;
}

export function AdminPricingChangePreviewDialog({
  preview,
  onConfirm,
  onCancel,
  busy,
  error,
}: AdminPricingChangePreviewDialogProps) {
  const { dialogRef, onDialogKeyDown } = useAccessibleModal<HTMLElement>({ onClose: onCancel, closeDisabled: busy });
  const titleId = `pricing-preview-${preview.previewFingerprint.slice(0, 12)}`;
  const productState = preview.domain === 'billing_product' && preview.proposedState && typeof preview.proposedState === 'object'
    && !Array.isArray(preview.proposedState) ? preview.proposedState : null;
  const rule = preview.domain === 'policy_rule' ? asSnapshot(preview.proposedState) : null;
  const audioBase = rule?.engineId === 'audio-generation' && !rule.mode && !rule.resolution;
  // Compare durations in numeric order without mutating the server's preview.
  const displayRows = audioBase
    ? [...preview.rows].sort((a, b) => a.scenarioId.localeCompare(b.scenarioId, 'fr', { numeric: true }))
    : preview.rows;
  const targetLabel = audioBase ? 'Règle générale audio'
    : typeof productState?.label === 'string' ? productState.label : preview.targetId;
  const beforeCurrency=currencyOf(preview.currentState);
  const afterCurrency=currencyOf(preview.proposedState);
  const changedPrices = preview.rows.filter(row => row.currentTotalCents !== row.proposedTotalCents).length;

  return (
    <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-surface-on-media-dark-60 px-3 py-4 backdrop-blur-sm">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-audio-review={audioBase || undefined}
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-hairline bg-bg shadow-2xl"
      >
        <header className="border-b border-hairline bg-surface px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-text-muted">Vérification du changement</p>
          <h2 id={titleId} className="break-all mt-1 text-xl font-semibold text-text-primary">
            {preview.operation === 'rollback' ? 'Restaurer le prix' : 'Modification de prix'} · {targetLabel}
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            {preview.rows.length} scénario{preview.rows.length===1?'':'s'} · {changedPrices} {changedPrices === 1 ? 'prix modifié' : 'prix modifiés'}
          </p>
        </header>

        <div className="space-y-4 overflow-y-auto px-5 py-5">
          {error ? <AdminNotice tone="error"><span role="alert" aria-live="assertive">{error}</span></AdminNotice> : null}
          {audioBase && rule.marginPercent === 2 && rule.marginFlatCents === 0 && rule.currency === 'USD' &&
            rule.compatibilityProfile === 'audio-tripled-rounded' &&
            <p className="text-sm text-text-secondary">
              Coût total des pistes ×3, arrondi une seule fois aux 0,05 $ supérieurs.
              Les règles propres à un mode restent prioritaires.
            </p>}
          {preview.domain==='billing_product' && <ProductChanges preview={preview}/>}
          <PricingWarnings warnings={preview.warnings}/>
          <AdminDataTable viewportClassName="ad-grid pc-preview-table" tableClassName="w-full min-w-[480px]">
            <thead className="bg-surface">
              <tr className="text-xs text-text-muted">
                <th className="px-3 py-2 font-semibold">Scénario</th>
                <th className="px-4 py-3 font-semibold">Actuel</th>
                <th className="px-4 py-3 font-semibold">Proposé</th>
                <th className="px-4 py-3 font-semibold">Écart</th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row) => (
                <tr key={row.scenarioId} className="border-t border-hairline align-top">
                  <td className="px-3 py-2">
                    <span className="block font-medium text-text-primary">{(row.scenarioLabel ?? row.scenarioId).replace('Minimum per run','Minimum par exécution').replace('1 run','1 exécution')}</span>
                  </td>
                  <td className="px-3 py-2 tabular-nums text-text-secondary">{formatCents(row.currentTotalCents,beforeCurrency)}</td>
                  <td className="px-3 py-2 tabular-nums font-medium text-text-primary">{formatCents(row.proposedTotalCents,afterCurrency)}</td>
                  <td className={`px-3 py-2 tabular-nums font-medium ${row.deltaCents == null || row.deltaCents === 0 ? 'text-text-muted' : row.deltaCents > 0 ? 'text-warning' : 'text-success'}`}>
                    {beforeCurrency!==afterCurrency ? 'Devises différentes' : <>{row.deltaCents != null && row.deltaCents > 0 ? '+' : ''}{row.deltaCents == null ? 'Aucun prix actuel' : formatCents(row.deltaCents,afterCurrency)}
                    <span className="mt-1 block text-xs text-text-muted">
                      {row.deltaPercent == null ? 'Pas de référence en pourcentage' : `${(row.deltaPercent * 100).toFixed(2)}%`}
                    </span></>}
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminDataTable>
          <details className="border-t border-hairline py-3 text-xs text-text-secondary">
            <summary className="cursor-pointer font-medium">Sources et détails du calcul</summary>
            <p className="mt-3">Pages concernées {preview.affectedSurfaces.join(', ') || 'aucune'}</p>
            <ul className="mt-2 space-y-3">{preview.rows.map(row => <li key={row.scenarioId} className="break-words">
              <strong className="block">{row.scenarioId}</strong>
              <span className="block">{row.surface} · {row.engineId}</span>
              <span className="block">Actuel {formatProvenance(row.currentProvenance)}</span>
              <span className="block">Proposé {formatProvenance(row.proposedProvenance)}</span>
            </li>)}</ul>
          </details>
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-hairline bg-surface px-5 py-4">
          <Button type="button" variant="outline" className="pc-cancel" onClick={onCancel} disabled={busy} data-modal-initial-focus="true">
            Annuler
          </Button>
          <Button type="button" className="pc-approve" onClick={onConfirm} disabled={busy}>
            {busy ? 'Application…' : 'Confirmer et appliquer maintenant'}
          </Button>
        </footer>
      </section>
    </div>
  );
}
