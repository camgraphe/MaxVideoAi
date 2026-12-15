'use client';

import { useEffect, useMemo, useState } from 'react';
import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import { formatProviderComparisonScenario, type ProviderCostComparisonRowView } from '../_lib/pricing-cockpit-view-model';
import { customerCentsForTargetMargin, decisionBasisLabel, decisionPercent, decisionUsd,
  pricingDecisionMetrics, simulateCustomerUnitPrice } from '../_lib/pricing-decision';
import { useTariffModels } from '@/components/admin/ModelOptions.client';
import { tariffEditorSelection } from '../_lib/tariff-editor-selection';
import { SupplierPriceDetails, SupplierContractDetails } from './SupplierPriceDetails';
import { useCustomerTariffEditor, type CustomerTariffEditor } from '../_hooks/useCustomerTariffEditor';
import { TariffVariantControls } from './TariffVariantControls';
import { InlineTariffReview } from './InlineTariffReview';
import { ContinuousInputTariffEditor } from './ContinuousInputTariffEditor.client';

type Props = {
  row: ProviderCostComparisonRowView;
  disabled: boolean;
  onInspect: (row: ProviderCostComparisonRowView) => void;
  enabled?: boolean;
  onBusy?: (busy:boolean) => void;
  onScenarioRow?: (row:ProviderCostComparisonRowView) => void;
  onSaved?: () => void | Promise<void>;
};

export function PricingDecisionPanel({ row, disabled, onInspect, enabled = false, onBusy, onScenarioRow, onSaved }: Props) {
  const requiresAspect = useTariffModels();
  const selection = useMemo(() => tariffEditorSelection(requiresAspect, row), [requiresAspect, row]);
  const editor = useCustomerTariffEditor(selection, enabled, onSaved);
  const displayedRow = editor.displayed?.supplierComparison ?? row;
  useEffect(() => { onBusy?.(editor.busy); }, [editor.busy, onBusy]);
  useEffect(() => { onScenarioRow?.(displayedRow); }, [displayedRow, onScenarioRow]);
  if (editor.readDenied) return <p role="alert" className="ar-alert">Accès aux tarifs expiré. Reconnectez-vous.</p>;
  return <div className="pc-wrapper">
    <p className="text-sm font-semibold">{formatProviderComparisonScenario(displayedRow)}</p>
    {row.routeConfigured===false && <p className="ar-note">{row.generationDisabledReason==='local_sandbox'
      ?'Génération désactivée en local.':'Fournisseur d’exécution indisponible.'}</p>}
    {editor.loading && <p role="status" className="ar-note">Vérification des prix et des options…</p>}
    <TariffVariantControls editor={editor} disabled={disabled} />
    <PricingDecisionContent key={displayedRow.scenarioId} row={displayedRow} disabled={disabled}
      onInspect={onInspect} editor={editor} />
  </div>;
}

function PricingDecisionContent({ row, disabled, onInspect, editor }: Pick<Props, 'row' | 'disabled' | 'onInspect'> & { editor: CustomerTariffEditor }) {
  const current = pricingDecisionMetrics(row);
  const [price, setPrice] = useState(current.customerUnitUsd == null ? '' : String(current.customerUnitUsd));
  const [priceEdited, setPriceEdited] = useState(false);
  useEffect(() => {
    if (!priceEdited) setPrice(current.customerUnitUsd == null ? '' : String(current.customerUnitUsd));
  }, [current.customerUnitUsd, priceEdited]);
  const [fees, setFees] = useState('');
  const suffix = current.unit === 'second' ? '/s' : '/image';
  const extraCostPerUnit = current.quantity ? Number(fees || 0) / current.quantity : Number.NaN;
  const simulation = price.trim() ? simulateCustomerUnitPrice(row, Number(price), extraCostPerUnit, 100) : null;
  const locked = disabled || editor.busy || editor.loading;
  const canEdit = editor.editable && editor.exact?.scenarioId === row.scenarioId;
  const selectTarget = (percent: number) => {
    const cents = customerCentsForTargetMargin(row, percent, extraCostPerUnit);
    if (cents != null && current.quantity) { setPriceEdited(true); setPrice(String(Number((cents / 100 / current.quantity).toFixed(9)))); editor.cancelPreview(); }
  };
  return <div>
    <div className="pc-columns">
      <section className="min-w-0" aria-label="Rentabilité du scénario">
        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-bold text-text-primary">Rentabilité du scénario</h4>
          <span className={`rounded border px-1.5 py-0.5 text-xs ${current.costBasis === 'contract' ? 'border-info-border bg-info-bg text-info' : 'border-warning/30 bg-warning/10 text-warning'}`}>{decisionBasisLabel(current.costBasis)}{row.supplierEffective.contract ? ` · ${row.supplierEffective.contract.discountPercent}% de remise sur le tarif public` : ''}</span></div>
        <table className="mt-2 w-full text-xs"><thead className="text-xs text-text-muted"><tr><th className="py-1 text-left font-medium">USD</th><th className="text-right font-medium">{suffix}</th><th className="text-right font-medium">Total · {current.quantity ?? '?'} {current.unit === 'second' ? 's' : 'images'}</th></tr></thead>
          <tbody className="divide-y divide-hairline">
            <tr><th className="py-1.5 text-left font-medium text-info">Coût fournisseur</th><td className="text-right tabular-nums">{decisionUsd(current.supplierUnitUsd)}</td><td className="text-right tabular-nums">{decisionUsd(current.supplierTotalUsd)}</td></tr>
            {row.supplierEffective.contract ? <tr className="text-text-muted"><th className="py-1 text-left font-normal">Tarif public</th><td className="text-right tabular-nums">{decisionUsd(current.quantity && row.supplierList.amountUsd != null ? row.supplierList.amountUsd / current.quantity : null)}</td><td className="text-right tabular-nums">{decisionUsd(row.supplierList.amountUsd)}</td></tr> : null}
            <tr><th className="py-1.5 text-left font-medium text-brand">Prix client</th><td className="text-right tabular-nums">{decisionUsd(current.customerUnitUsd)}</td><td className="text-right tabular-nums">{decisionUsd(current.customerTotalUsd)}</td></tr>
            <tr><th className="py-1.5 text-left font-semibold">Écart brut</th><td className="text-right font-semibold tabular-nums">{decisionUsd(current.grossUnitUsd)}</td><td className="text-right font-semibold tabular-nums">{decisionUsd(current.grossTotalUsd)}</td></tr>
          </tbody></table>
        <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-hairline pt-2">
          <div><p className="text-xs text-text-muted">Taux de marque</p><p className="text-base font-bold tabular-nums">{decisionPercent(current.marginPercent)}</p></div>
          <div><p className="text-xs text-text-muted">Taux de marge</p><p className="text-base font-semibold tabular-nums">{decisionPercent(current.markupPercent)}</p></div>
          <div><p className="text-xs text-text-muted">Prix / coût</p><p className="text-base font-semibold tabular-nums">{current.resaleMultiple == null ? 'Indisponible' : `×${current.resaleMultiple.toFixed(2)}`}</p></div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-text-secondary">Le taux de marque rapporte l’écart au prix de vente. Le taux de marge le rapporte au coût fournisseur. Les frais de paiement, les nouvelles tentatives et les coûts d’exploitation sont à ajouter dans la simulation.</p>
        {(row.inputVideoDurationSec ?? 0) > 0 ? <p className="mt-1 text-xs text-text-secondary">Le total inclut {row.inputVideoDurationSec} s de vidéo source et {row.durationSec} s de sortie. Le prix par seconde est calculé sur la durée de sortie.</p> : null}
        {current.costBasis === 'other_provider' ? <p className="mt-1 text-xs text-warning">Ce coût concerne un autre fournisseur. La rentabilité du parcours réel reste inconnue.</p> : null}
        <div className="mt-2 flex flex-wrap gap-2 border-t border-hairline pt-2">
          <AdminActionButton type="button" size="sm" disabled={locked || !row.customerQuote} onClick={() => onInspect(row)}>Voir la règle</AdminActionButton>
        </div>
      </section>
      <section className="min-w-0" aria-label="Simulateur de prix">
        <h4 className="text-xs font-bold text-brand">Simuler un prix client</h4>
        {editor.exact?.continuousInputTariff ? <ContinuousInputTariffEditor
          key={JSON.stringify(editor.exact.continuousInputTariff.price)} editor={editor} disabled={disabled}
          inputSeconds={editor.exact.continuousInputTariff.kind === 'audio'
            ? Number(editor.exact.selector.inputAudioDurationSec) : row.inputVideoDurationSec ?? 0}
          outputSeconds={Number(editor.exact.selector.durationSec)} /> : <>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-xs text-text-secondary">Prix client {suffix} · USD<input aria-label={`Prix client proposé / ${current.unit==='second'?'seconde':'image'} (USD)`} type="number" min="0" step="any" value={price} disabled={locked}
            onChange={(event) => { setPriceEdited(true); setPrice(event.target.value); editor.cancelPreview(); }} className="mt-1 h-8 w-full rounded-md border border-border bg-surface px-2 text-sm tabular-nums text-text-primary" /></label>
          <label className="text-xs text-text-secondary">Frais par génération · USD<input aria-label="Frais par génération (USD)" type="number" min="0" step="0.01" value={fees} placeholder="Non saisis" disabled={locked}
            onChange={(event) => { setFees(event.target.value); editor.cancelPreview(); }} className="mt-1 h-8 w-full rounded-md border border-border bg-surface px-2 text-sm tabular-nums text-text-primary" /></label>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Raccourcis de marge"><span className="mr-1 text-xs text-text-secondary">Marge sur vente visée</span>{[30, 50, 60].map((value) =>
          <button key={value} type="button" disabled={locked || customerCentsForTargetMargin(row, value, extraCostPerUnit) == null} onClick={() => selectTarget(value)}
            className="min-h-7 rounded-md border border-border bg-surface px-2 text-xs font-semibold text-brand disabled:opacity-40">{value}%</button>)}
          <button type="button" disabled={locked || current.customerUnitUsd == null} onClick={() => { setPriceEdited(false); setPrice(String(current.customerUnitUsd)); editor.cancelPreview(); }} className="min-h-7 rounded-md border border-border bg-surface px-2 text-xs">Prix actuel</button></div>
        <div className="pc-numbers" aria-live="polite">
          <div><p className="text-xs text-text-muted">Prix total arrondi</p><strong className="tabular-nums">{decisionUsd(simulation?.metrics.customerTotalUsd ?? null)}</strong><span className="ml-1 text-xs text-text-muted">{decisionUsd(simulation?.metrics.customerUnitUsd ?? null)}{suffix}</span></div>
          <div><p className="text-xs text-text-muted">Marge sur vente après frais</p><strong className={`tabular-nums ${simulation?.contributionTotalUsd != null && simulation.contributionTotalUsd < 0 ? 'text-error' : 'text-text-primary'}`}>{decisionPercent(simulation?.contributionPercent ?? null)}</strong></div>
          <div><p className="text-xs text-text-muted">Seuil de rentabilité {suffix}</p><strong className="tabular-nums">{decisionUsd(simulation?.breakEvenUnitUsd ?? null)}</strong></div>
          <div><p className="text-xs text-text-muted">Écart sur 100 générations</p><strong className="tabular-nums">{decisionUsd(simulation?.volumeContributionUsd ?? null)}</strong></div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2"><AdminActionButton type="button" variant="primary" size="sm" disabled={locked || !canEdit || !simulation}
          onClick={() => { if (simulation) void editor.requestPreview(simulation.customerCents); }}>Prévisualiser le tarif</AdminActionButton>
          <span className="text-xs text-text-secondary">{editor.loading ? 'Chargement du tarif…' : !editor.editable ? 'Tarif en lecture seule.' : editor.inventory?.active ? 'Confirmation requise avant application.' : 'Tarif préparé, sans activation.'}</span></div>
        </>}
        <InlineTariffReview editor={editor} disabled={disabled} />
      </section>
    </div>
    <details className="pc-block text-xs"><summary className="cursor-pointer font-semibold text-text-secondary">Sources, contrat et facture fournisseur</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><div><h5 className="mb-2 font-semibold">Tarif public fournisseur</h5><SupplierPriceDetails row={row} showSettlement={false} /></div>
        <dl className="space-y-2 break-words text-xs text-text-secondary">
          <div><dt className="font-semibold">Total client · règle active</dt><dd>{row.customerQuote ? `${row.customerQuote.ruleId} · ${row.customerQuote.source} · ${row.customerQuote.pricingMode}` : 'Devis client indisponible'}</dd></div>
          <div><dt className="font-semibold">Facture observée</dt><dd>{row.supplierObserved.amountUsd == null ? 'Aucune facture observée' : decisionUsd(row.supplierObserved.amountUsd)}{row.supplierObserved.source ? ` · ${row.supplierObserved.source}` : ''}{row.supplierObserved.observedAt ? ` · Observée le ${row.supplierObserved.observedAt.slice(0, 10)}` : ''}</dd></div>
          <div><dt className="font-semibold">Prix contractuel</dt><dd>{row.supplierEffective.amountUsd == null ? 'Contrat non confirmé' : decisionUsd(row.supplierEffective.amountUsd)}{row.supplierEffective.source ? ` · ${row.supplierEffective.source}` : ''}{row.supplierEffective.confirmedAt ? ` · Confirmé le ${row.supplierEffective.confirmedAt.slice(0, 10)}` : ''}<SupplierContractDetails row={row} /></dd></div>
          <div><dt className="font-semibold">Identifiant du scénario</dt><dd className="break-all font-mono text-xs">{row.scenarioId}</dd></div>
        </dl></div>
    </details>
  </div>;
}
