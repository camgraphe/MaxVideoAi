'use client';

import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import { RECAST_PRICING_SELECTOR } from '@/lib/character-recast-pricing';
import type { PricingPolicyDraft, PricingPolicyInventoryRow } from '../_lib/pricing-cockpit-view-model';

type Props = {
  row: PricingPolicyInventoryRow;
  draft: PricingPolicyDraft;
  locked: boolean;
  busy: boolean;
  onChange: (field: keyof PricingPolicyDraft, value: string) => void;
  onPreview: () => void;
  onClose: () => void;
};

export function ProductPolicyEditor({ row, draft, locked, busy, onChange, onPreview, onClose }: Props) {
  const recast = draft.engineId === RECAST_PRICING_SELECTOR.engineId;
  const field = (key: keyof PricingPolicyDraft, label: string, step = '0.01') => <label className="space-y-1 text-xs">
    <span className="block">{label}</span>
    <input aria-label={label} type="number" min={0} step={step} value={draft[key]} disabled={locked}
      onChange={(event) => onChange(key, event.target.value)} className="w-36 rounded-md border border-border bg-surface px-3 py-2 text-sm" />
  </label>;
  return <div className="pc-product-editor space-y-3" aria-label="Règle tarifaire du produit">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="text-sm">{draft.engineId} · {draft.mode || 'tous les modes'} · {draft.currency}</strong>
      <button type="button" disabled={locked} onClick={onClose} className="text-xs underline">Fermer l’éditeur</button>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      {recast ? <label className="space-y-1 text-xs"><span className="block">Coefficient du coût fournisseur (×)</span>
        <input aria-label="Coefficient du coût fournisseur (×)" type="number" min={1} max={10} step="0.01" disabled={locked}
          value={draft.marginPercent === '' ? '' : Number(draft.marginPercent) / 100 + 1}
          onChange={event => onChange('marginPercent', event.target.value === '' ? '' : String(Number(((Number(event.target.value) - 1) * 100).toFixed(8))))}
          className="w-36 rounded-md border border-border bg-surface px-3 py-2 text-sm" /></label>
        : <>{field('marginPercent', 'Majoration du coût fournisseur (%)')}{field('marginFlatCents', 'Forfait supplémentaire (centimes)', '1')}</>}
      <AdminActionButton type="button" variant="primary" disabled={locked} onClick={onPreview}>
        {busy ? 'Préparation de l’aperçu…' : 'Prévisualiser la règle'}
      </AdminActionButton>
    </div>
    <p className="text-xs text-text-secondary">{recast
      ? 'Le prix de Recast correspond au coût fournisseur multiplié par le coefficient et arrondi au centime. Un coefficient de 2 représente une majoration de 100 % et une marge brute d’environ 50 %. Les durées de la source et du résultat comptent toutes les deux si une vidéo est fournie.'
      : 'La majoration s’applique au coût fournisseur. La marge brute se mesure sur le prix client. Avant de confirmer, vérifiez l’aperçu de chaque variante avec ses arrondis et ses minimums.'}</p>
    <details className="pc-block text-xs">
      <summary className="cursor-pointer font-semibold">Périmètre, suppléments et source</summary>
      <p className="my-2 break-all font-mono">{draft.id} · {draft.mode || 'tous les modes'} · {draft.resolution || 'tous les niveaux'} · {draft.compatibilityProfile}</p>
      <p className="mb-2 text-text-secondary">Source actuelle · {row.effectiveProvenance?.sourceRuleId ?? (recast ? 'indisponible, créez une règle spécifique' : 'règle versionnée')}. La règle conserve le périmètre sélectionné.</p>
      {recast ? <p>USD · facturation standard · sans forfait ni supplément audio ou agrandissement.</p>
        : <div className="flex flex-wrap gap-3">{field('surchargeAudioPercent', 'Supplément audio (%)')}{field('surchargeUpscalePercent', 'Supplément d’agrandissement (%)')}</div>}
    </details>
  </div>;
}
