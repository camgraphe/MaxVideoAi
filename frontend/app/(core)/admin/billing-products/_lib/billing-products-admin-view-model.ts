import type { PricingChangeEvent, PricingChangePreview } from '@/lib/admin/pricing-change-contract';
import type { BillingProductRecord } from '@/types/billing';
import { resolveDynamicToolPriceMultiplier, validateToolPriceMultiplier } from '@/lib/tools-dynamic-pricing';

export type BillingProductDraft = {
  productKey: string;
  label: string;
  currency: string;
  unitPriceCents: string;
  active: boolean;
  dynamicPriceMultiplier?: string;
};

export type BillingProductChangeProposal =
  | {
      operation: 'update';
      productKey: string;
      label: string;
      currency: string;
      unitPriceCents: number;
      active: boolean;
      dynamicPriceMultiplier?: number;
    }
  | { operation: 'rollback'; targetId: string; eventId: string };

export type BillingProductInventoryApiResponse = {
  ok: true;
  inventory: {
    databaseStatus: 'loaded' | 'unavailable';
    products: BillingProductRecord[];
    historicalProductCount: number;
    missingReferencedProductKeys: string[];
    warnings: string[];
  };
};

export type BillingProductHistoryApiResponse = { ok: true; events: PricingChangeEvent[] };
export type BillingProductPreviewApiResponse = { ok: true; preview: PricingChangePreview };
export type BillingProductConfirmApiResponse = {
  ok: true;
  confirmation: {
    committed: true;
    operationalWarnings: Array<{ code: string; message: string }>;
  };
};
export type BillingProductAdminError = { code: string; message: string };
export type BillingProductOperationalWarning = {
  code: 'post_commit_refresh_failed';
  message: string;
};

export function createBillingProductDraft(product: BillingProductRecord): BillingProductDraft {
  const multiplier = resolveDynamicToolPriceMultiplier(product.productKey, product.metadata);
  return {
    productKey: product.productKey,
    label: product.label,
    currency: product.currency,
    unitPriceCents: String(product.unitPriceCents),
    active: product.active,
    ...(multiplier == null ? {} : { dynamicPriceMultiplier: String(multiplier) }),
  };
}

export function buildBillingProductProposal(draft: BillingProductDraft): BillingProductChangeProposal {
  const unitPriceCents = Number(draft.unitPriceCents);
  if (!/^\d+$/.test(draft.unitPriceCents.trim()) || !Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0 || unitPriceCents > 2_147_483_647) {
    throw new Error('Indiquez un montant entier entre 0 et 2 147 483 647 centimes.');
  }
  return {
    operation: 'update',
    productKey: draft.productKey,
    label: draft.label,
    currency: draft.currency,
    unitPriceCents,
    active: draft.active,
    ...(draft.dynamicPriceMultiplier === undefined ? {} : {
      dynamicPriceMultiplier: validateToolPriceMultiplier(Number(draft.dynamicPriceMultiplier)),
    }),
  };
}

export function filterBillingProducts(products: BillingProductRecord[], query: string): BillingProductRecord[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return products;
  return products.filter((product) =>
    [product.productKey, product.label, product.surface].some((value) => value.toLowerCase().includes(normalized))
  );
}
