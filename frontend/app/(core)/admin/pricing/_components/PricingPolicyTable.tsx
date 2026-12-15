'use client';

import { AdminFilterBar } from '@/components/admin-system/surfaces/AdminFilterBar';
import { AdminDataTable } from '@/components/admin-system/surfaces/AdminDataTable';
import {
  formatPercentRatio,
  formatPricingSelector,
  formatUsdCents,
  pricingPolicyRowKey,
  type PricingCockpitFilters,
  type PricingPolicyInventoryRow,
} from '../_lib/pricing-cockpit-view-model';

type PricingPolicyTableProps = {
  historical?: boolean;
  rows: PricingPolicyInventoryRow[];
  filters: PricingCockpitFilters;
  onFiltersChange: (filters: PricingCockpitFilters) => void;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  disabled: boolean;
};

export function PricingPolicyTable({
  rows,
  filters,
  onFiltersChange,
  selectedKey,
  onSelect,
  disabled,
  historical,
}: PricingPolicyTableProps) {
  return (
    <div>
      <AdminFilterBar onSubmit={(event) => event.preventDefault()} fieldsClassName="sm:grid-cols-[minmax(0,1fr)_185px_160px]">
        <label className="space-y-1 text-xs text-text-secondary">
          <span>Rechercher une règle</span>
          <input
            aria-label="Rechercher une règle"
            value={filters.query}
            disabled={disabled}
            onChange={(event) => onFiltersChange({ ...filters, query: event.target.value })}
            placeholder="Modèle, mode, résolution ou règle"
            className="ad-input"
          />
        </label>
        <label className="space-y-1 text-xs text-text-secondary">
          <span>Source de la règle</span>
          <select
            aria-label="Source de la règle"
            value={filters.source}
            disabled={disabled}
            onChange={(event) => onFiltersChange({ ...filters, source: event.target.value as PricingCockpitFilters['source'] })}
            className="ad-input"
          >
            <option value="all">Toutes les sources</option>
            <option value="database">Règles personnalisées</option>
            <option value="versioned">Règle d’origine</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-text-secondary">
          <span>État du calcul</span>
          <select
            aria-label="État du calcul"
            value={filters.status}
            disabled={disabled}
            onChange={(event) => onFiltersChange({
              ...filters,
              status: event.target.value as PricingCockpitFilters['status'],
            })}
            className="ad-input"
          >
            <option value="all">Tous les états</option>
            <option value="quoted">Prix disponible</option>
            <option value="unavailable">Prix indisponible</option>
          </select>
        </label>
      </AdminFilterBar>

      <div data-testid="pricing-policy-inventory">
        <AdminDataTable viewportClassName="ad-grid">
          <thead className="bg-surface">
            <tr>
              <th scope="col">Modèle, mode et résolution</th>
              <th scope="col">Source</th>
              <th scope="col">Marge</th>
              <th scope="col">Montant fixe</th>
              <th scope="col">Profil</th><th scope="col">Identifiant de règle</th>
              <th scope="col">{historical ? 'Ancien total' : 'Total indicatif'}</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr><td colSpan={7}>Aucune règle pour cette recherche. Modifiez les filtres ci-dessus.</td></tr>}
            {rows.map((row) => {
              const key = pricingPolicyRowKey(row);
              const rule = row.databaseOverride ?? row.versionedRule;
              const selected = selectedKey === key;
              return (
                <tr data-selectable={!disabled||undefined}
                  key={key}
                  data-selected={selected ? 'true' : undefined}
                  aria-disabled={disabled}
                  className={`${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-bg'} border-t border-hairline transition ${selected ? 'bg-info-bg' : ''}`}
                  onClick={() => { if (!disabled) onSelect(key); }}
                >
                  <td>
                    <button type="button" disabled={disabled} className="text-left" onClick={event => {event.stopPropagation();onSelect(key);}}>
                      <span className="ad-clip max-w-[302px] font-medium text-brand" title={formatPricingSelector(row.selector)}>{formatPricingSelector(row.selector)}</span>
                    </button>
                  </td>
                  <td className="text-text-secondary">
                    {row.databaseOverride ? 'Règle personnalisée' : 'Règle d’origine'}
                  </td>
                  <td className="text-text-secondary">{rule ? formatPercentRatio(rule.marginPercent) : '—'}</td>
                  <td className="text-text-secondary">{rule ? formatUsdCents(rule.marginFlatCents) : '—'}</td>
                  <td>{rule?.compatibilityProfile ?? 'standard'}</td>
                  <td><span className="ad-clip max-w-[140px]" title={rule?.id}>{rule?.id??'—'}</span></td>
                  <td className="text-text-secondary">
                    {row.representativeQuotes[0] ? formatUsdCents(row.representativeQuotes[0].customerTotalCents) : 'Indisponible'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminDataTable>
      </div>
    </div>
  );
}
