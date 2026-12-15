'use client';
import type { TariffBatchOperation, TariffBatchPrice } from '@/server/pricing-admin/tariff-batches/contract';
const modelNames = { 'kling-v4': 'Kling 4', 'kling-v4-flash': 'Kling 4.0 Flash',
  'seedance-2-5': 'Seedance 2.5', 'seedance-2-5-flash': 'Seedance 2.5 Flash',
  'gpt-image-2-6-flare': 'GPT Image 2.6 Flare', 'gpt-image-2-6-sunburst': 'GPT Image 2.6 Sunburst' };
const money = (cents: number | null) => cents === null ? 'Indisponible' : `$${(cents / 100).toFixed(2)}`;
function literal(price: TariffBatchPrice | undefined) {
  if (!price) return '—';
  if (price.kind === 'unit_components') {
    const component = price.components[0], term = component.terms[0];
    return `${component.flatCents}¢ minimum; + ${term.centsPerUnit}¢ per source second beyond ${term.includedUnits}s, total arrondi au supérieur`;
  }
  return price.kind === 'fixed' ? money(price.customerCents)
    : `${price.terms.map(term => `${term.centsPerUnit}¢ × ${term.unit.replaceAll('_', ' ')}`).join(' + ')}, total arrondi au supérieur`;
}
export function TariffBatchReview({ operation }: { operation: TariffBatchOperation }) {
  const { plan, receipt } = operation;
  return <div className="min-w-0 space-y-3">
    <p className="font-semibold">{plan.counts.create} à créer · {plan.counts.update} à modifier · {plan.counts.unchanged} sans changement · {plan.counts.conflict} conflit{plan.counts.conflict>1?"s":""}</p>
    <p className="text-sm text-text-secondary">{modelNames[plan.modelId]} · {plan.rows.length} sur {plan.fullScopeCount} variantes · USD · révision {plan.revision}. {plan.reason}</p>
    {plan.rows.some(row => row.supplierCostIncomplete) && <p role="note" className="text-sm text-text-secondary">L’estimation fournisseur couvre seulement les images produites. Le coût du texte et des références reste inconnu. Les réserves commerciales ne garantissent aucune marge. Les tailles et qualités automatiques conservent leur réglage avec une estimation prudente. Ces prix n’activent aucune génération.</p>}
    <p className="text-sm text-text-secondary">Chaque tarif modifié reçoit sa date depuis le serveur. Tout le lot devient visible en même temps. Les autres lignes conservent leur identifiant, leurs dates et leur historique.</p>
    <div className="max-h-[32rem] overflow-auto rounded-lg border border-border">
      <table className="w-full min-w-[850px] text-left text-sm"><caption className="sr-only">Détail du lot</caption>
        <thead className="sticky top-0 bg-surface"><tr>{['Variante', 'Exemple actuel', 'Proposition', 'Prix appliqué', 'Décision'].map(label => <th key={label} className="p-3">{label}</th>)}</tr></thead>
        <tbody>{plan.rows.map(row => <tr key={row.key} data-batch-review-row className="border-t border-border">
          <td className="p-3">{row.selector.mode} · {row.selector.resolution} · {row.selector.quality ? `${row.selector.durationSec} image(s) · ${row.selector.quality}` : row.selector.durationSec === 'continuous' ? 'durée source' : `${row.selector.durationSec}s`}{row.selector.aspectRatio && ` · ${row.selector.aspectRatio}`}{row.selector.workflowStep && ` · ${row.selector.workflowStep}`}<br />{row.selector.quality ? `${row.selector.referenceImageCount ?? '0'} référence(s)` : row.selector.billingInputType === 'video_input' ? 'Avec vidéo' : 'Sans vidéo'}</td>
          <td className="p-3">{row.currentCents === null && row.action === 'create' ? 'Absent' : money(row.currentCents)}</td><td className="p-3">{money(row.proposedCents)}<br /><span className="text-xs text-text-secondary">{row.rasterDomain?.conservativeOutput ? 'Estimation LIST prudente des sorties' : row.supplierCostIncomplete ? 'Estimation LIST des sorties' : 'Catalogue LIST'}: {money(row.supplierListCents)}</span></td>
          <td className="p-3"><p>Avant · {row.previousCell ? JSON.stringify(row.previousCell.price) : row.action === 'create' ? 'Absent' : 'Indisponible'}</p><p>Après · {literal(row.proposedCell?.price as TariffBatchPrice | undefined)}</p>{row.domain && <p className="text-xs text-text-secondary">Toutes les durées source acceptées jusqu’à {row.domain.maxInputSeconds}s vérifiées.</p>}{row.rasterDomain && <p className="text-xs text-text-secondary">{row.rasterDomain.checkedDimensions} tailles acceptées, 1–{row.rasterDomain.maxOutputCount} sorties et jusqu’à {row.rasterDomain.maxReferenceCount} références vérifiées. Les prix exacts restent prioritaires.</p>}</td>
          <td className="p-3">{{create:"Créer",update:"Mettre à jour",unchanged:"Conserver",conflict:"Conflit"}[row.action]??row.action}{row.issue && <p className="max-w-64 text-xs text-error">{row.issue}</p>}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <details className="text-sm"><summary className="cursor-pointer">Plan complet avant et après</summary>
      <p className="my-2 text-text-secondary">Sélecteurs, formules, identifiants, sources, versions et périodes d’application. Le serveur fixe les dates et versions définitives à la confirmation.</p>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all text-xs" data-batch-plan>{JSON.stringify(plan, null, 2)}</pre>
    </details>
    {receipt && <p className="text-sm">{receipt.changes.length} prix enregistrés. Révision {receipt.revisionBefore} → {receipt.revisionAfter}. {receipt.committedAt}</p>}
    <details className="text-sm"><summary className="cursor-pointer">Justificatif</summary><p className="break-all">Identifiant · {operation.id}<br />Empreinte · {operation.fingerprint}<br />Expiration · {operation.expiresAt}</p>
      {receipt && <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(receipt, null, 2)}</pre>}</details>
  </div>;
}
