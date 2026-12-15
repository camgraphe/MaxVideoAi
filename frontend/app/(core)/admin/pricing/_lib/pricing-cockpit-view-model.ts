import type {
  PricingChangeEvent,
  PricingChangePreview,
  PricingChangePreviewProvenance,
} from '@/lib/admin/pricing-change-contract';
import { RECAST_PRICING_SELECTOR } from '@/lib/character-recast-pricing';

export type PricingPolicySelector = {
  engineId?: string;
  mode?: string;
  resolution?: string;
};

export type PricingPolicyRuleView = PricingPolicySelector & {
  id: string;
  marginPercent: number;
  marginFlatCents: number;
  surchargeAudioPercent: number;
  surchargeUpscalePercent: number;
  currency: string;
  compatibilityProfile?: string;
};

export type PricingPolicyRepresentativeQuote = {
  scenarioId: string;
  engineId: string;
  surface: string;
  vendorSubtotalCents: number;
  customerTotalCents: number;
  policyProvenance: PricingChangePreviewProvenance;
};

export type PricingPolicyInventoryRow = {
  selector: PricingPolicySelector;
  versionedRule: PricingPolicyRuleView | null;
  databaseOverride: PricingPolicyRuleView | null;
  effectiveProvenance: PricingChangePreviewProvenance | null;
  representativeQuotes: PricingPolicyRepresentativeQuote[];
  routingContext: {
    vendorAccountId?: string;
    effectiveFrom?: string;
    updatedAt?: string;
    updatedBy?: string;
  } | null;
  lastEvent: PricingChangeEvent | null;
};

export type PricingPolicyInventory = {
  modelTariffsActive?: boolean;
  versionedPolicyVersion: number;
  databaseStatus: 'loaded' | 'unavailable';
  warnings: string[];
  rows: PricingPolicyInventoryRow[];
  providerComparisons: ProviderCostComparisonRowView[];
};

export type ProviderCostComparisonRowView = {
  engineLabel?:string|null;
  scenarioId: string;
  brandId: string;
  familyId?: string;
  engineId: string;
  executionProvider: string;
  routeConfigured: boolean | null;
  generationDisabledReason?: 'local_sandbox' | 'route_unavailable' | null;
  mediaType: 'video' | 'image';
  workflowPairId: string | null;
  mode: string;
  resolution: string;
  step: 'normal' | 'draft' | 'final';
  durationSec: number | null;
  inputVideoDurationSec?: number | null;
  outputQuantity?: number | null;
  aspectRatio: string | null;
  billingInputType: 'no_video_input' | 'video_input' | null;
  audio: boolean | null;
  videoTokens: number | null;
  tokenEvidence: 'scenario_estimate' | 'provider_reported' | null;
  outputPixels: number[] | null;
  inputImages: number | null;
  supplierList: {
    status: 'published_list_estimate' | 'published_list_from_usage' | 'catalog_reference_estimate' | 'unavailable';
    amountUsd: number | null;
    unitPriceUsdPer1kTokens: number | null;
    sourceUrl: string | null;
    checkedAt: string | null;
    reason: string | null;
    sourceLabel?: string;
    referenceProvider?: string;
    routeMatches?: boolean;
    versionedAt?: string | null;
    rateBreakdown?: Array<{ label: string; quantity: number; unit: 'second' | 'image' | '1000_tokens' | 'task';
      unitPriceUsd: number; amountUsd: number }>;
  };
  publicPromotion: {
    amountUsd: number | null;
    unitPriceUsdPer1kTokens: number;
    startsAt: string;
    endsAt: string;
  } | null;
  supplierEffective: {
    status: 'confirmed' | 'account_contract_unconfirmed' | 'unavailable';
    amountUsd: number | null;
    source: string | null;
    confirmedAt: string | null;
    contract?: { id: string; sourceUrl: string; startsAt: string; endsAt: string; region: string;
      discountPercent: number; billingUnits: string[]; unitPriceUsdPer1kTokens: number | null };
  };
  supplierObserved: {
    status: 'invoice_observed' | 'unavailable';
    amountUsd: number | null;
    source: string | null;
    observedAt: string | null;
  };
  customerQuote: {
    totalCents: number;
    currency: string;
    source: 'database' | 'versioned';
    ruleId: string;
    pricingMode: 'legacy_margin_rule' | 'manual_tariff';
  } | null;
  indicativeDifferenceVsListCents: number | null;
  realizedGrossDifferenceCents: number | null;
};

export type ProviderComparisonFilters = {
  brandId: string;
  executionProvider: string;
  mediaType: 'all' | 'video' | 'image';
  query: string;
};

export function filterProviderComparisonRows(
  rows: ProviderCostComparisonRowView[], filters: ProviderComparisonFilters,
): ProviderCostComparisonRowView[] {
  const search = (value:string)=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  const words = search(filters.query).split(/\s+/).filter(Boolean);
  return rows.filter((row) =>
    (filters.brandId === 'all' || (row.familyId ?? row.brandId) === filters.brandId) &&
    (filters.executionProvider === 'all' || row.executionProvider === filters.executionProvider) &&
    (filters.mediaType === 'all' || row.mediaType === filters.mediaType) &&
    (!words.length || words.every(word=>search([row.engineId,row.mode,row.resolution,row.scenarioId,
      row.engineLabel,row.executionProvider,formatProviderComparisonScenario(row)].join(' ')).includes(word))));
}

export function formatProviderComparisonScenario(row: ProviderCostComparisonRowView): string {
  const modeLabels: Record<string, string> = {
    t2v: 'Texte vers vidéo', i2v: 'Image vers vidéo', v2v: 'Vidéo vers vidéo', a2v: 'Audio vers vidéo',
    ref2v: 'Référence vers vidéo', t2i: 'Texte vers image', i2i: 'Image vers image',
  };
  return [
    row.step === 'draft' ? 'Brouillon' : row.step === 'final' ? 'Final' : null,
    modeLabels[row.mode] ?? row.mode.toUpperCase(),
    row.mediaType === 'image' && row.outputQuantity != null
      ? `${row.outputQuantity} ${row.outputQuantity === 1 ? 'image' : 'images'}`
      : row.durationSec != null ? `${row.durationSec} s` : null,
    row.resolution,
    row.aspectRatio,
    (row.inputVideoDurationSec ?? 0) > 0 ? `${row.inputVideoDurationSec} s en entrée`
      : row.billingInputType === 'video_input' ? 'vidéo en entrée' : null,
    row.audio === true ? 'avec audio' : row.audio === false ? 'sans audio' : null,
  ].filter(Boolean).join(' · ');
}

export function providerComparisonPolicySelectorKey(row: ProviderCostComparisonRowView): string {
  return pricingPolicySelectorKey({ engineId: row.engineId, mode: row.mode, resolution: row.resolution });
}

export type ProviderDraftFinalSummary = {
  workflowPairId: string;
  draftScenarioId: string;
  finalScenarioId: string;
  customerTotalCents: number | null;
  supplierListUsd: number | null;
};

export function summarizeProviderDraftFinalPairs(
  rows: ProviderCostComparisonRowView[],
): ProviderDraftFinalSummary[] {
  const byPair = new Map<string, { draft?: ProviderCostComparisonRowView; final?: ProviderCostComparisonRowView }>();
  for (const row of rows) {
    if (!row.workflowPairId || row.step === 'normal') continue;
    const pair = byPair.get(row.workflowPairId) ?? {};
    pair[row.step] = row;
    byPair.set(row.workflowPairId, pair);
  }
  return [...byPair].flatMap(([workflowPairId, pair]) => {
    if (!pair.draft || !pair.final) return [];
    const { draft, final } = pair;
    return [{
      workflowPairId,
      draftScenarioId: draft.scenarioId,
      finalScenarioId: final.scenarioId,
      customerTotalCents: draft.customerQuote && final.customerQuote &&
        draft.customerQuote.currency === final.customerQuote.currency
        ? draft.customerQuote.totalCents + final.customerQuote.totalCents : null,
      supplierListUsd: draft.supplierList.amountUsd != null && final.supplierList.amountUsd != null
        ? Number((draft.supplierList.amountUsd + final.supplierList.amountUsd).toFixed(6)) : null,
    }];
  });
}

export type PricingPolicyDraft = {
  id: string;
  engineId: string;
  mode: string;
  resolution: string;
  marginPercent: string;
  marginFlatCents: string;
  surchargeAudioPercent: string;
  surchargeUpscalePercent: string;
  currency: string;
  compatibilityProfile: string;
};

export type PricingPolicyProposal =
  | { operation: 'create'; rule: PricingPolicyRuleView }
  | { operation: 'update'; targetId: string; rule: PricingPolicyRuleView }
  | { operation: 'delete'; targetId: string }
  | { operation: 'rollback'; targetId: string; eventId: string };

export type PricingCockpitFilters = {
  query: string;
  source: 'all' | 'database' | 'versioned';
  status: 'all' | 'quoted' | 'unavailable';
};

export type PricingCockpitError = {
  code: string;
  message: string;
};

export type PricingCockpitOperationalWarning = {
  code: 'post_commit_refresh_failed';
  message: string;
};

export type PricingInventoryApiResponse =
  | { ok: true; inventory: PricingPolicyInventory }
  | { ok: false; error: string; message?: string };

export type PricingHistoryApiResponse =
  | { ok: true; events: PricingChangeEvent[] }
  | { ok: false; error: string; message?: string };

export type PricingPreviewApiResponse =
  | { ok: true; preview: PricingChangePreview }
  | { ok: false; error: string; message?: string };

export type PricingConfirmApiResponse =
  | {
      ok: true;
      confirmation: {
        committed: true;
        preview: PricingChangePreview;
        operationalWarnings: Array<{ code: string; message: string }>;
      };
    }
  | { ok: false; error: string; message?: string };

function selectorPart(value: string | undefined) {
  return value?.trim() || '*';
}

export function pricingPolicyRowKey(row: PricingPolicyInventoryRow): string {
  return pricingPolicySelectorKey(row.selector);
}

export function pricingPolicySelectorKey(selector: PricingPolicySelector): string {
  return [selector.engineId, selector.mode, selector.resolution].map(selectorPart).join('|');
}

export function reconcilePricingPolicySelection(
  visibleRows: PricingPolicyInventoryRow[],
  selectedKey: string | null
): string | null {
  if (!visibleRows.length) return null;
  if (selectedKey && visibleRows.some((row) => pricingPolicyRowKey(row) === selectedKey)) return selectedKey;
  return pricingPolicyRowKey(visibleRows[0]!);
}

export function pricingPolicyProposalSelectorKey(proposal: PricingPolicyProposal): string | null {
  return proposal.operation === 'create' || proposal.operation === 'update'
    ? pricingPolicySelectorKey(proposal.rule)
    : null;
}

export function formatPricingSelector(selector: PricingPolicySelector): string {
  return [selector.engineId ?? 'Tous les modèles', selector.mode ?? 'Tous les modes', selector.resolution ?? 'Toutes les résolutions'].join(' · ');
}

export function formatUsdCents(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function formatPercentRatio(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 }).format(value);
}

export function formatAdminTimestamp(value: string): string {
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime()) ? value : timestamp.toLocaleString('fr-FR');
}

function ratioToPercentInput(value: number): string {
  return String(value * 100);
}

function makeGeneratedRuleId(selector: PricingPolicySelector): string {
  const suffix = [selector.engineId ?? 'global', selector.mode, selector.resolution]
    .filter(Boolean)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  return `admin-${suffix}`;
}

function selectorsMatch(left: PricingPolicySelector, right: PricingPolicySelector) {
  return left.engineId === right.engineId && left.mode === right.mode && left.resolution === right.resolution;
}

export function createPricingPolicyDraft(row: PricingPolicyInventoryRow, scopeToSelector = false): PricingPolicyDraft {
  const recast = row.selector.engineId === RECAST_PRICING_SELECTOR.engineId;
  const base = recast ? (row.databaseOverride && selectorsMatch(row.databaseOverride, RECAST_PRICING_SELECTOR)
    ? row.databaseOverride : { ...RECAST_PRICING_SELECTOR, id: makeGeneratedRuleId(RECAST_PRICING_SELECTOR),
      marginPercent: 1, marginFlatCents: 0, surchargeAudioPercent: 0, surchargeUpscalePercent: 0,
      currency: 'USD', compatibilityProfile: 'standard' }) : row.databaseOverride ?? row.versionedRule;
  if (!base) {
    throw new Error('Pricing inventory row has no policy rule');
  }
  const createScoped = (scopeToSelector || recast) && row.databaseOverride && !selectorsMatch(row.databaseOverride, row.selector);
  const draftSelector = createScoped ? row.selector : row.databaseOverride ?? row.selector;
  const id = createScoped ? makeGeneratedRuleId(row.selector) : row.databaseOverride?.id ?? (selectorsMatch(base, row.selector) ? base.id : makeGeneratedRuleId(row.selector));
  return {
    id,
    engineId: draftSelector.engineId ?? '',
    mode: draftSelector.mode ?? '',
    resolution: draftSelector.resolution ?? '',
    marginPercent: ratioToPercentInput(base.marginPercent),
    marginFlatCents: String(base.marginFlatCents),
    surchargeAudioPercent: ratioToPercentInput(base.surchargeAudioPercent),
    surchargeUpscalePercent: ratioToPercentInput(base.surchargeUpscalePercent),
    currency: base.currency,
    compatibilityProfile: (!recast && createScoped ? row.effectiveProvenance?.compatibilityProfile : undefined) ?? base.compatibilityProfile ?? 'standard',
  };
}

function optionalText(value: string): string | undefined {
  const normalized = value.trim();
  return normalized || undefined;
}

function requiredNumber(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  return parsed;
}

function percentInputToRatio(value: string, label: string): number {
  return requiredNumber(value, label) / 100;
}

export function buildPricingPolicyProposal(
  row: PricingPolicyInventoryRow,
  draft: PricingPolicyDraft
): PricingPolicyProposal {
  if (draft.engineId === RECAST_PRICING_SELECTOR.engineId && !draft.marginPercent.trim()) {
    throw new Error('A supplier cost coefficient is required.');
  }
  const rule: PricingPolicyRuleView = {
    id: draft.id.trim(),
    ...(optionalText(draft.engineId) ? { engineId: optionalText(draft.engineId) } : {}),
    ...(optionalText(draft.mode) ? { mode: optionalText(draft.mode) } : {}),
    ...(optionalText(draft.resolution) ? { resolution: optionalText(draft.resolution) } : {}),
    marginPercent: percentInputToRatio(draft.marginPercent, 'Margin'),
    marginFlatCents: requiredNumber(draft.marginFlatCents, 'Flat margin'),
    surchargeAudioPercent: percentInputToRatio(draft.surchargeAudioPercent, 'Audio surcharge'),
    surchargeUpscalePercent: percentInputToRatio(draft.surchargeUpscalePercent, 'Upscale surcharge'),
    currency: draft.currency.trim().toUpperCase(),
    ...(optionalText(draft.compatibilityProfile)
      ? { compatibilityProfile: optionalText(draft.compatibilityProfile) }
      : {}),
  };
  if (!rule.id) throw new Error('Rule ID is required.');
  return row.databaseOverride && draft.id === row.databaseOverride.id
    ? { operation: 'update', targetId: row.databaseOverride.id, rule }
    : { operation: 'create', rule };
}

export function filterPricingPolicyRows(
  rows: PricingPolicyInventoryRow[],
  filters: PricingCockpitFilters
): PricingPolicyInventoryRow[] {
  const query = filters.query.trim().toLowerCase();
  return rows.filter((row) => {
    const sourceMatches =
      filters.source === 'all' ||
      (filters.source === 'database' ? Boolean(row.databaseOverride) : !row.databaseOverride);
    if (!sourceMatches) return false;
    const statusMatches =
      filters.status === 'all' ||
      (filters.status === 'quoted' ? row.representativeQuotes.length > 0 : row.representativeQuotes.length === 0);
    if (!statusMatches) return false;
    if (!query) return true;
    return [
      row.databaseOverride?.id,
      row.versionedRule?.id,
      row.selector.engineId,
      row.selector.mode,
      row.selector.resolution,
    ].some((value) => value?.toLowerCase().includes(query));
  });
}
