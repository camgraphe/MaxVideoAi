'use client';

import { currencyLocale } from '@/i18n/currency-locale';
import { useEffect, useMemo, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { CUSTOMER_PRICING_REFRESH_EVENT } from '@/lib/customer-tariff-revision';
import type { PricingSnapshot } from '@/types/engines';
import { STORYBOARD_EDIT_SOURCE, STORYBOARD_IMAGE_ENGINE_ID, STORYBOARD_SOURCE } from '@/lib/storyboard-pricing';
import { storyboardRetouchLayout } from '@/lib/storyboard-retouch';
import { isGridCount, type GridCount, type StoryboardLayout } from '@/lib/storyboard-grid';
import type { StoryboardTargetModel } from '../_lib/storyboard-prompt';
import {
  getStoryboardTemplateSize,
  STORYBOARD_TIER_OPTIONS,
  getStoryboardEditOutputConfig,
  getStoryboardOutputConfig,
  type StoryboardOrientation,
  type StoryboardOutputConfig,
  type StoryboardTier,
} from '../_lib/storyboard-templates';

export type StoryboardPriceValue = { cents: number; currency: string; pricing?: PricingSnapshot } | null;
export type StoryboardPriceState = Record<StoryboardTier, StoryboardPriceValue>;

export type UseStoryboardPricingParams = {
  locale: string;
  frameCount?: GridCount;
  layout?: StoryboardLayout;
  enabled?: boolean;
  storyboardOrientation: StoryboardOrientation;
  storyboardTier: StoryboardTier;
  targetModel: StoryboardTargetModel;
  referenceImageCount: number;
  editBoard?: { frameCount: number; layout: StoryboardLayout };
  selectedImage: {
    url?: string | null;
    width?: number | null;
    height?: number | null;
  } | null;
};

export function formatStoryboardPrice(value: StoryboardPriceValue, locale: string): string {
  if (!value) return '...';
  try {
    return new Intl.NumberFormat(currencyLocale(locale), { style: 'currency', currency: value.currency }).format(value.cents / 100);
  } catch {
    return `${value.currency} ${(value.cents / 100).toFixed(2)}`;
  }
}

export function useStoryboardPricing({
  locale,
  layout = 'annotated',
  frameCount = 6,
  enabled = true,
  storyboardOrientation,
  storyboardTier,
  targetModel,
  referenceImageCount,
  selectedImage, editBoard,
}: UseStoryboardPricingParams): {
  tierConfig: StoryboardOutputConfig;
  editOutputConfig: StoryboardOutputConfig;
  activePrice: string;
  priceUnavailable: boolean;
  editPriceUnavailable: boolean;
  retryPrice: () => void;
  editPriceLabel: string;
  editRate: (quantity: number) => { selection: boolean; priceLabel: string; unavailable: boolean; pricing: PricingSnapshot | null };
  showRates: () => void;
  separateEditsPrice: (count: number) => string | null;
  tierPriceLabels: Record<StoryboardTier, string>;
  generationPricingSnapshot: PricingSnapshot | null;
  editPricingSnapshot: PricingSnapshot | null;
} {
  const [tierQuotes, setTierQuotes] = useState<{ key: string; prices: StoryboardPriceState } | null>(null);
  const [editQuotes, setEditQuotes] = useState<{ key: string; prices: Record<number, StoryboardPriceValue> }>();
  const [expanded, setExpanded] = useState(false);
  const [priceRefresh, setPriceRefresh] = useState(0);
  useEffect(() => {
    const refresh = () => setPriceRefresh((value) => value + 1);
    window.addEventListener(CUSTOMER_PRICING_REFRESH_EVENT, refresh);
    return () => window.removeEventListener(CUSTOMER_PRICING_REFRESH_EVENT, refresh);
  }, []);
  const tierConfig = getStoryboardOutputConfig(storyboardTier, storyboardOrientation, layout, frameCount);
  const selectedUrl = selectedImage?.url;
  // Before the first render, show a public estimate for one revision of
  // the chosen sheet size. Only an owned output unlocks a binding edit quote.
  const [tierWidth, tierHeight] = tierConfig.resolution.split('x').map(Number);
  const selectedWidth = selectedUrl ? selectedImage?.width ?? null : tierConfig.customImageSize?.width ?? tierWidth;
  const selectedHeight = selectedUrl ? selectedImage?.height ?? null : tierConfig.customImageSize?.height ?? tierHeight;
  const editOutputConfig = useMemo(() => getStoryboardEditOutputConfig({ width: selectedWidth, height: selectedHeight }),
    [selectedWidth, selectedHeight]);
  const tierKey = `${layout}:${frameCount}:${storyboardOrientation}:${targetModel}:${referenceImageCount}:${priceRefresh}`;
  const selectionCount = selectedUrl ? editBoard?.frameCount : frameCount;
  const visual = (selectedUrl ? editBoard?.layout : layout) === 'visual';
  // Prices depend on the raster and tariff, never a private URL or prompt.
  const editKey = JSON.stringify([!!selectedUrl, selectedWidth, selectedHeight, visual, selectionCount, priceRefresh]);
  const tierPrices = tierQuotes?.key === tierKey ? tierQuotes.prices : null;
  const quotes = editQuotes?.key === editKey ? editQuotes.prices : {};
  const regions = useMemo(() => {
    const choices = new Map<number, { frameCount: GridCount; quantity: number }>();
    if (visual && selectionCount && isGridCount(selectionCount)) {
      for (let quantity = 1; quantity <= 4; quantity++) {
        const selection = { frameCount: selectionCount, quantity };
        if (storyboardRetouchLayout({ width: selectedWidth, height: selectedHeight }, selection)) choices.set(quantity, selection);
      }
    }
    return choices;
  }, [selectionCount, visual, selectedWidth, selectedHeight]);
  const editPrice = quotes[regions.has(1) ? 1 : 0] ?? null;
  function editRate(quantity: number) {
    const selection = regions.has(quantity);
    const price = quotes[selection ? quantity : 0];
    const unavailable = price === null;
    return {
      selection, unavailable, priceLabel: unavailable ? '—' : formatStoryboardPrice(price ?? null, locale),
      pricing: selectedUrl ? price?.pricing ?? null : null,
    };
  }

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function loadPrices() {
      const entries = await Promise.all(
        STORYBOARD_TIER_OPTIONS.map(async (tier) => {
          const config = getStoryboardOutputConfig(tier, storyboardOrientation, layout, frameCount);
          const response = await authFetch('/api/images/estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              engineId: STORYBOARD_IMAGE_ENGINE_ID,
              mode: 'i2i',
              numImages: 1,
              referenceImageSizes: [getStoryboardTemplateSize(storyboardOrientation, layout, frameCount)],
              referenceImageCount,
              resolution: config.resolution,
              customImageSize: config.customImageSize,
              quality: config.quality,
              source: STORYBOARD_SOURCE,
              metadata: { storyboard: { role: 'board', targetModel } },
            }),
          });
          const payload = (await response.json().catch(() => null)) as {
            ok?: boolean;
            pricing?: PricingSnapshot;
          } | null;
          return [
            tier,
            payload?.ok && payload.pricing?.totalCents != null
              ? { cents: payload.pricing.totalCents, currency: payload.pricing.currency ?? 'USD', pricing: payload.pricing }
              : null,
          ] as const;
        })
      );
      if (!active) return;
      setTierQuotes({ key: tierKey, prices: Object.fromEntries(entries) as StoryboardPriceState });
    }
    void loadPrices().catch(() => {
      if (active) setTierQuotes({ key: tierKey, prices: { hd: null, '4k': null, ultra: null } });
    });
    return () => {
      active = false;
    };
  }, [enabled, layout, frameCount, storyboardOrientation, targetModel, referenceImageCount, tierKey]);

  const showEditPrice = enabled && (!!selectedUrl || !!tierPrices?.[storyboardTier]?.pricing);
  // Show single and pair prices on entry. Only load the full table for an existing
  // board or on an explicit request to compare prices. Reuse across edits.
  const detailed = !!selectedUrl || expanded;
  const estimates = useMemo(() => ({
    key: editKey, pending: new Map<number, Promise<StoryboardPriceValue>>(),
  }), [editKey]);
  useEffect(() => {
    if (!showEditPrice) return;
    let active = true;
    async function loadEditPrice(quantity: number): Promise<StoryboardPriceValue> {
      const response = await authFetch('/api/images/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: STORYBOARD_IMAGE_ENGINE_ID,
          mode: 'i2i',
          numImages: 1,
          referenceImageSizes: [{ width: selectedWidth, height: selectedHeight }],
          resolution: editOutputConfig.resolution,
          customImageSize: editOutputConfig.customImageSize,
          quality: editOutputConfig.quality,
          source: STORYBOARD_EDIT_SOURCE,
          storyboardSelection: regions.get(quantity),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        pricing?: PricingSnapshot;
      } | null;
      return payload?.ok && payload.pricing?.totalCents != null
        ? { cents: payload.pricing.totalCents, currency: payload.pricing.currency ?? 'USD', pricing: payload.pricing }
        : null;
    }
    const keys = detailed ? [...regions.keys(), 0] : regions.has(2) ? [1, 2] : [0];
    for (const quantity of keys) {
      const pending = estimates.pending.get(quantity) ?? loadEditPrice(quantity).catch(() => null);
      estimates.pending.set(quantity, pending);
      void pending.then(price => {
        if (active) setEditQuotes(old => ({
          key: estimates.key, prices: { ...(old?.key === estimates.key ? old.prices : {}), [quantity]: price },
        }));
      });
    }
    return () => { active = false; };
  }, [showEditPrice, selectedWidth, selectedHeight, editOutputConfig, regions, detailed, estimates]);

  const tierPriceLabels = useMemo(() => Object.fromEntries(
    STORYBOARD_TIER_OPTIONS.map(tier => [tier, formatStoryboardPrice(tierPrices?.[tier] ?? null, locale)])
  ) as Record<StoryboardTier, string>, [locale, tierPrices]);
  const activePrice = tierPriceLabels[storyboardTier];
  const editPriceLabel = useMemo(() => formatStoryboardPrice(editPrice, locale), [editPrice, locale]);

  return {
    tierConfig,
    editOutputConfig,
    activePrice,
    priceUnavailable: tierQuotes?.key === tierKey && !tierPrices?.[storyboardTier]?.pricing,
    editPriceUnavailable: editRate(1).unavailable,
    editRate, showRates: () => setExpanded(true),
    retryPrice: () => setPriceRefresh((value) => value + 1),
    editPriceLabel,
    separateEditsPrice: count => editPrice && count > 1
      ? formatStoryboardPrice({ cents: editPrice.cents * count, currency: editPrice.currency }, locale) : null,
    tierPriceLabels,
    generationPricingSnapshot: tierPrices?.[storyboardTier]?.pricing ?? null,
    editPricingSnapshot: selectedUrl ? editPrice?.pricing ?? null : null,
  };
}
