'use client';

import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import { AdminInspectorPanel } from '@/components/admin-system/shell/AdminInspectorPanel';
import type {
  PricingPolicyDraft,
  PricingPolicyInventoryRow,
} from '../_lib/pricing-cockpit-view-model';
import { formatAdminTimestamp, formatUsdCents } from '../_lib/pricing-cockpit-view-model';

type PricingPolicyInspectorProps = {
  historical?: boolean;
  row: PricingPolicyInventoryRow;
  draft: PricingPolicyDraft;
  busy: boolean;
  locked: boolean;
  onChange: (field: keyof PricingPolicyDraft, value: string) => void;
  onPreview: () => void;
  onPreviewDelete: () => void;
};

const EDITABLE_FIELDS: Array<{
  field: keyof PricingPolicyDraft;
  label: string;
  type?: 'text' | 'number';
  step?: string;
}> = [
  { field: 'engineId', label: 'Modèle', type: 'text' },
  { field: 'mode', label: 'Mode', type: 'text' },
  { field: 'resolution', label: 'Résolution', type: 'text' },
  { field: 'marginPercent', label: 'Marge (%)', type: 'number', step: '0.01' },
  { field: 'marginFlatCents', label: 'Marge fixe (centimes)', type: 'number', step: '1' },
  { field: 'surchargeAudioPercent', label: 'Supplément audio (%)', type: 'number', step: '0.01' },
  { field: 'surchargeUpscalePercent', label: 'Supplément agrandissement (%)', type: 'number', step: '0.01' },
  { field: 'currency', label: 'Devise', type: 'text' },
  { field: 'compatibilityProfile', label: 'Profil de compatibilité', type: 'text' },
];

export function PricingPolicyInspector({
  row,
  draft,
  busy,
  locked,
  onChange,
  onPreview,
  onPreviewDelete,
  historical,
}: PricingPolicyInspectorProps) {
  const vendorAccount = row.routingContext?.vendorAccountId ?? 'Routage par défaut';
  const canDelete = Boolean(row.databaseOverride && row.databaseOverride.id !== 'default' && draft.id === row.databaseOverride.id);

  return (
    <AdminInspectorPanel sticky={false} className="pc-editor"
      title="Paramètres de la règle"
      description={historical ? 'Formule historique. Les prix en vigueur se modifient dans Vidéo et Image.' : 'Une règle peut modifier plusieurs devis. Vérifiez tous les scénarios dans l’aperçu.'}
    >
      <div className="space-y-4">
        <label className="block space-y-1 text-xs text-text-secondary">
          <span>Identifiant de règle</span>
          <input
            value={draft.id}
            disabled={locked}
            readOnly={Boolean(row.databaseOverride)}
            onChange={(event) => onChange('id', event.target.value)}
            className="min-h-[34px] w-full rounded-input border border-border bg-bg px-3 font-mono text-sm text-text-primary read-only:text-text-muted focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>

        <p className="text-xs text-text-secondary">Saisissez 30 pour 30 %. Le serveur calcule les prix client.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {EDITABLE_FIELDS.map(({ field, label, type = 'text', step }) => (
            <label key={field} className="block space-y-1 text-xs text-text-secondary">
              <span>{label}</span>
              <input
                name={field}
                aria-label={label}
                type={type}
                min={type === 'number' ? 0 : undefined}
                step={step}
                value={draft[field]}
                disabled={locked}
                onChange={(event) => onChange(field, event.target.value)}
                className="min-h-[34px] w-full rounded-input border border-border bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          ))}
        </div>

        <AdminNotice>
          <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted">Compte fournisseur</span>
          <span className="mt-1 block break-all font-mono text-xs">{vendorAccount}</span>
          <span className="mt-2 block text-xs">Le routage est consultable en lecture seule.</span>
        </AdminNotice>

        <details className="text-xs text-text-secondary">
          <summary className="cursor-pointer font-semibold text-text-primary">Règle appliquée</summary>
          <dl className="grid gap-2">
            <div>
              <dt className="font-medium text-text-muted">Règle d’origine</dt>
              <dd className="font-mono">{row.versionedRule?.id ?? 'Aucune règle correspondante'}</dd>
            </div>
            <div>
              <dt className="font-medium text-text-muted">Règle personnalisée</dt>
              <dd className="font-mono">{row.databaseOverride?.id ?? 'Règle d’origine en vigueur'}</dd>
            </div>
            <div>
              <dt className="font-medium text-text-muted">Source effective</dt>
              <dd>
                {row.effectiveProvenance
                  ? `${row.effectiveProvenance?.source} · ${row.effectiveProvenance?.matchedBy} · ${row.effectiveProvenance?.sourceRuleId}`
                  : 'Indisponible'}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-text-muted">Dernière modification</dt>
              <dd>
                {row.lastEvent
                  ? `${row.lastEvent?.actorId} · ${formatAdminTimestamp(row.lastEvent?.createdAt)}`
                  : 'Aucune modification enregistrée'}
              </dd>
            </div>
          </dl>
        </details>

        <details>
          <summary className="cursor-pointer font-semibold text-text-primary">Exemples de prix calculés</summary>
          {row.representativeQuotes.length ? (
            <ul className="space-y-3">
              {row.representativeQuotes.map((quote) => (
                <li key={quote.scenarioId} className="border-b border-hairline py-2 text-xs text-text-secondary">
                  <span className="block font-medium text-text-primary">{quote.surface}</span>
                  <span className="mt-1 block break-all font-mono text-[11px] text-text-muted">{quote.scenarioId}</span>
                  <span className="mt-2 block">{quote.scenarioId.startsWith('admin-') ? 'Référence fournisseur' : 'Base tarifaire historique'} · {formatUsdCents(quote.vendorSubtotalCents)}</span>
                  <span className="block">{quote.scenarioId.startsWith('admin-') ? 'Estimation catalogue, contrat et facture à confirmer.' : 'Cette base historique peut intégrer une marge commerciale. Le coût fournisseur reste à vérifier.'}</span>
                  <span className="block">{historical ? 'Ancien total' : 'Total facturé / public'} · {formatUsdCents(quote.customerTotalCents)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-text-muted">Aucun exemple de prix pour cette règle.</p>
          )}
        </details>

        {!historical && <div className="pc-editor-actions flex flex-wrap gap-2">
          <AdminActionButton type="button" variant="primary" onClick={onPreview} disabled={locked}>
            {busy ? 'Calcul en cours…' : 'Prévisualiser la règle'}
          </AdminActionButton>
          {canDelete ? (
            <AdminActionButton type="button" onClick={onPreviewDelete} disabled={locked || Boolean(row.routingContext?.vendorAccountId)}>
              Prévisualiser la suppression
            </AdminActionButton>
          ) : null}
        </div>}
      </div>
    </AdminInspectorPanel>
  );
}
