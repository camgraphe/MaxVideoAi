import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import type { CustomerTariffEditor } from '../_hooks/useCustomerTariffEditor';
import { decisionUsd } from '../_lib/pricing-decision';
import { formatProviderComparisonScenario } from '../_lib/pricing-cockpit-view-model';

export function InlineTariffReview({ editor, disabled }: { editor: CustomerTariffEditor; disabled: boolean }) {
  const locked = disabled || editor.busy || !editor.editable;
  const scope = editor.exact?.continuousInputTariff ? { scope: 'continuous_input' as const } : {};
  const prepared = editor.exact?.continuousInputTariff?.prepared ?? (editor.exact?.stagedCents != null);
  return <>
    {editor.error ? <p role="alert" className="ar-alert">{editor.error}</p> : null}
    {editor.notice ? <p role="status" className="mt-2 text-success">{editor.notice}</p> : null}
    {editor.preview ? <div className="pc-review" aria-label="Vérifier le tarif de ce scénario">
      <p className="font-bold text-text-primary">Vérifier le tarif de ce scénario</p>
      <p className="mt-1">{decisionUsd(editor.preview.currentCents == null ? null : editor.preview.currentCents / 100)} → <strong>{editor.preview.proposedCents == null ? 'Retirer le prix préparé' : decisionUsd(editor.preview.proposedCents / 100)}</strong></p>
      <p className="mt-1 text-xs text-text-secondary">{editor.displayed ? formatProviderComparisonScenario(editor.displayed.supplierComparison) : ''}</p>
      {editor.preview.warnings.map(warning => <p key={warning} className="mt-1 text-xs text-warning">{warning}</p>)}
      {editor.preview.continuousInputRange ? <p className="mt-1 text-xs text-text-secondary">{editor.preview.continuousInputRange.unbounded
        ? `Vérification de toutes les valeurs entières pour ${editor.preview.continuousInputRange.quantityUnit === 'reference_tokens' ? 'les budgets de jetons de référence' : 'les secondes de sortie facturées'} sans plafond arbitraire`
        : `Durées source jusqu’à ${editor.preview.continuousInputRange.maxInputSeconds} s vérifiées`} · écart minimal au coût de référence {decisionUsd(editor.preview.continuousInputRange.minimumGrossCents / 100)}.</p> : null}
      <div className="mt-2 flex gap-2"><AdminActionButton type="button" variant="primary" size="sm" disabled={locked} onClick={() => void editor.confirm()}>Confirmer</AdminActionButton>
        <AdminActionButton type="button" size="sm" disabled={editor.busy} onClick={editor.cancelPreview}>Annuler</AdminActionButton></div>
    </div> : null}
    {!editor.exact?.continuousInputTariff && editor.exact?.stagedCents != null ? <p className="mt-2 text-xs text-warning">Valeur préparée {decisionUsd(editor.exact.stagedCents / 100)}{editor.inventory?.active ? ' · en vigueur' : ' · non activée'}</p> : null}
    {editor.exact ? <details className="mt-2 border-t border-border pt-2 text-xs text-text-secondary"><summary className="cursor-pointer font-semibold">Prix préparé et historique</summary>
      {!editor.inventory?.active && prepared ? <div className="mt-2"><AdminActionButton type="button" size="sm" disabled={locked} onClick={() => void editor.requestPreview(undefined, { operation: 'delete', scenarioId: editor.exact!.scenarioId, ...scope })}>Retirer le prix préparé</AdminActionButton></div> : null}
      {editor.historyError ? <p className="mt-2 text-warning">Historique des tarifs indisponible.</p> : !editor.history?.length ? <p className="mt-2">Aucune modification enregistrée.</p> : <div className="mt-2 space-y-1">{editor.history.map(event => <div key={event.id} className="flex flex-wrap items-center justify-between gap-2">
        <span>{event.operation} · {new Date(event.createdAt).toLocaleString('fr-FR')}</span><AdminActionButton type="button" size="sm" disabled={locked} onClick={() => void editor.requestPreview(undefined, { operation: 'rollback', scenarioId: editor.exact!.scenarioId, eventId: event.id, ...scope })}>Prévisualiser le retour</AdminActionButton>
      </div>)}</div>}
    </details> : null}
  </>;
}
