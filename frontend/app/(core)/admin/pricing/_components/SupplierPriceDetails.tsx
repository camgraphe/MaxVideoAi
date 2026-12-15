import { ExternalLink } from 'lucide-react';
import type { ProviderCostComparisonRowView } from '../_lib/pricing-cockpit-view-model';

const REASONS: Record<string, string> = {
  supplier_rate_unverified_for_route: 'Aucun tarif pour le fournisseur d’exécution.',
  input_video_duration_unavailable: 'Ajoutez la durée vérifiée de la vidéo source. BytePlus facture entrée et sortie avec un minimum. La marge reste inconnue sans ce coût.',
  billable_tokens_unavailable: 'Impossible de déterminer le nombre de jetons vidéo facturables.',
  image_usage_unavailable: 'Dimensions de sortie ou nombre d’images en entrée manquants.',
  unsupported_model_options: 'Aucun tarif fournisseur pour ces options.',
};
const PROVIDERS: Record<string, string> = {
  fal: 'Fal', byteplus_modelark: 'BytePlus ModelArk', google_vertex_image: 'Google Vertex',
  google_vertex_veo_direct: 'Google Vertex Veo', google_vertex_omni_direct: 'Google Vertex Omni',
  alibaba_model_studio: 'Alibaba Model Studio', luma_agents_direct: 'Luma Agents', kling_direct: 'Kling direct', minimax: 'MiniMax',
};
const UNITS = { second: 'second', image: 'image', '1000_tokens': '1 000 jetons', task: 'task' };

export function supplierAmount(usd: number | null): string {
  return usd == null ? 'Indisponible' : new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 9,
  }).format(usd);
}

export function supplierEvidenceLabel(list: ProviderCostComparisonRowView['supplierList']): string {
  return list.status === 'catalog_reference_estimate' ? 'Référence catalogue'
    : list.status === 'unavailable' ? 'Données manquantes' : 'Estimation au tarif public';
}

export function SupplierContractDetails({ row }: { row: ProviderCostComparisonRowView }) {
  const contract = row.supplierEffective.contract;
  if (!contract) return null;
  const validThrough = new Date(Date.parse(contract.endsAt) - 1).toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
  return <div className="mt-1 space-y-1 rounded-md border border-info-border bg-info-bg p-2">
    <p className="font-semibold text-info">{contract.discountPercent}% de remise sur le tarif public · {contract.id}</p>
    <p>Valable {contract.startsAt.slice(0, 10)} → {validThrough} · Johor · USD hors taxes et crédits</p>
    {contract.unitPriceUsdPer1kTokens != null ? <p>Prix du contrat <strong>{supplierAmount(contract.unitPriceUsdPer1kTokens)} / 1 000 jetons</strong></p> : null}
    <details><summary className="cursor-pointer font-semibold text-info">Source du contrat et unités de facturation</summary>
      <div className="mt-1 space-y-1"><a href={contract.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-info">Ouvrir le contrat BytePlus <ExternalLink className="h-3 w-3" aria-hidden="true" /></a>
        {contract.billingUnits.map(unit => <p key={unit} className="break-all font-mono text-[10px]">{unit}</p>)}</div>
    </details>
  </div>;
}

/** Formats server evidence only; neither supplier nor customer prices are calculated in this view. */
export function SupplierPriceDetails({ row, showSettlement = true }: { row: ProviderCostComparisonRowView; showSettlement?: boolean }) {
  const list = row.supplierList;
  const reference = list.status === 'catalog_reference_estimate';
  return <div className="space-y-3 text-xs text-text-secondary">
    <span className={`inline-block rounded-full border px-2 py-1 font-semibold ${reference ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-info-border bg-info-bg text-info'}`}>
      {supplierEvidenceLabel(list)}
    </span>
    <p>Fournisseur d’exécution <strong>{PROVIDERS[row.executionProvider] ?? row.executionProvider}</strong>{row.routeConfigured === false ? ' · désactivé dans cet environnement' : ''}</p>
    {list.status === 'unavailable' ? <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">{REASONS[list.reason ?? ''] ?? 'Données fournisseur indisponibles pour ce scénario.'}</p> : <>
      {reference ? <p>Référence du catalogue · tarif fournisseur actuel à vérifier.</p> : <p>Estimation pour les options choisies.</p>}
      {list.routeMatches === false ? <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-900">Fournisseur de référence {PROVIDERS[list.referenceProvider ?? ''] ?? list.referenceProvider}. Tarif à confirmer pour le fournisseur d’exécution.</p> : null}
      <details className="rounded-lg border border-info-border bg-surface/70 p-3"><summary className="cursor-pointer font-semibold text-info">Tarifs et source</summary><div className="mt-3 space-y-3">
      {list.rateBreakdown?.length ? <div className="space-y-2 rounded-lg border border-info-border bg-surface/70 p-3">{list.rateBreakdown.map((line, index) => <div key={`${line.label}:${index}`}>
        <div className="flex justify-between gap-2"><span>{line.label}</span><strong className="text-text-primary">{supplierAmount(line.amountUsd)}</strong></div>
        <p className="mt-0.5 text-text-muted">{Number(line.quantity.toFixed(6)).toLocaleString('en-US')} × {supplierAmount(line.unitPriceUsd)} / {UNITS[line.unit]}</p>
      </div>)}</div> : null}
      <div className="space-y-1 border-t border-info-border pt-2">
        {list.sourceLabel ? <p className="break-words">{list.sourceLabel}</p> : null}
        {list.sourceUrl ? <a href={list.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-info-border bg-surface px-2 py-1.5 font-semibold text-info">Consulter la source fournisseur <ExternalLink className="h-3 w-3" aria-hidden="true" /></a> : <p>Lien public indisponible.</p>}
        {list.checkedAt ? <p>Tarif fournisseur vérifié le {list.checkedAt.slice(0, 10)}</p> : <p>Tarif fournisseur à vérifier.</p>}
        {list.versionedAt ? <p>Version au catalogue {list.versionedAt.slice(0, 10)} · date de version, tarif à vérifier séparément</p> : null}
      </div>
      </div></details>
    </>}
    {row.publicPromotion ? <p className="rounded-lg border border-info-border p-2">Offre publique <strong>{supplierAmount(row.publicPromotion.amountUsd)}</strong> jusqu’au {row.publicPromotion.endsAt.slice(0, 10)}. Éligibilité du compte à confirmer.</p> : null}
    {showSettlement ? <div className="grid gap-2 border-t border-info-border pt-3 sm:grid-cols-2">
      <div className="rounded-lg border border-border bg-surface p-2"><p>Contrat du compte</p><strong className="text-text-primary">{row.supplierEffective.amountUsd == null ? 'Non confirmé' : supplierAmount(row.supplierEffective.amountUsd)}</strong><SupplierContractDetails row={row} /></div>
      <div className="rounded-lg border border-border bg-surface p-2"><p>Facture observée</p><strong className="text-text-primary">{row.supplierObserved.amountUsd == null ? 'Facture indisponible' : supplierAmount(row.supplierObserved.amountUsd)}</strong></div>
    </div> : null}
  </div>;
}
