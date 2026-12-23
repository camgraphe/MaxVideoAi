import { localeRegions, type AppLocale } from '@/i18n/locales';
import { computeCurrentPublicSnapshot } from '@/server/pricing/quote-public';
import { computeMarketingPricePoints, computeMarketingPriceRange, marketingVideoReference, type MarketingPricePoint } from '@/lib/pricing-marketing';
import { formatResolutionLabel } from '@/lib/resolution-labels';
import { formatPricePerUnit } from '@/lib/pricing-unit-display';
import type { EngineCaps } from '@/types/engines';

type PriceSpecRow = {
  id: 'pricePerSecond' | 'pricePerImage';
  key: 'pricePerSecond' | 'pricePerImage';
  label: string;
  value: string;
  valueLines?: string[];
};

type AudioPriceLabels = {
  on: string;
  off: string;
};

function formatPerSecond(locale: AppLocale, currency: string, amount: number) {
  return formatPricePerUnit(locale, currency, amount);
}

function formatCurrency(locale: AppLocale, currency: string, amount: number) {
  const region = localeRegions[locale] ?? 'en-US';
  return new Intl.NumberFormat(region, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatMarketingImagePricePoint(point: MarketingPricePoint, engineId: string, locale: AppLocale) {
  const amount = formatCurrency(locale, point.currency, point.cents / 100);
  const resolution = formatResolutionLabel(engineId, point.resolution);
  const quality = point.quality ? ` ${point.quality}` : '';
  return `${resolution}${quality} ${amount}/image`;
}

function formatPerSecondLabel(locale: AppLocale, currency: string, perSecond: number): string {
  return `${formatPerSecond(locale, currency, perSecond)}/s`;
}

function shouldUseExpandedPerSecondPriceContext(engineCaps: EngineCaps, locale: AppLocale): boolean {
  return locale === 'en' && ['pika-text-to-video', 'ltx-2-3-fast'].includes(engineCaps.id);
}

function resolvePerSecondRowLabel(engineCaps: EngineCaps, locale: AppLocale, rowLabel: string): string {
  if (locale === 'en' && engineCaps.id === 'pika-text-to-video') {
    return 'Pika 2.2 price per second';
  }
  return rowLabel;
}

function expandPerSecondPriceLabel(label: string): string {
  return label.replace(/\/s\b/g, ' per second');
}

function formatPerSecondResolutionLine(
  engineCaps: EngineCaps,
  locale: AppLocale,
  resolution: string,
  label: string
): string {
  const displayResolution = formatResolutionLabel(engineCaps.id, resolution);
  if (shouldUseExpandedPerSecondPriceContext(engineCaps, locale)) {
    return `${displayResolution}: ${expandPerSecondPriceLabel(label)}`;
  }
  return `${displayResolution} ${label}`;
}

function parseDurationValue(raw: number | string | null | undefined): number | null {
  if (raw == null) return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const numeric = Number(trimmed.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    return Math.round(numeric);
  }
  return null;
}

function selectQuickDurations(engine: EngineCaps): number[] {
  const durationField = engine.inputSchema?.optional?.find((field) =>
    field.id === 'duration_seconds' || field.id === 'duration'
  );
  const values = new Set<number>();

  if (Array.isArray(durationField?.values)) {
    durationField.values.forEach((value) => {
      const parsed = parseDurationValue(value);
      if (parsed) values.add(parsed);
    });
  }

  if (!values.size) {
    const minRaw = typeof durationField?.min === 'number' ? durationField.min : 1;
    const maxRaw = typeof durationField?.max === 'number' ? durationField.max : engine.maxDurationSec ?? minRaw;
    const min = Math.max(1, Math.round(minRaw));
    const max = Math.max(min, Math.round(maxRaw));
    const mid = Math.round((min + max) / 2);
    values.add(min);
    values.add(mid);
    values.add(max);
  }

  const sorted = Array.from(values).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (sorted.length <= 3) return sorted;

  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mid = sorted[Math.floor(sorted.length / 2)];
  return Array.from(new Set([min, mid, max]));
}

function resolveDefaultResolution(engine: EngineCaps): string | null {
  const resolutionField = engine.inputSchema?.optional?.find((field) => field.id === 'resolution');
  const defaultValue = typeof resolutionField?.default === 'string' ? resolutionField.default : null;
  const allowedValues = Array.isArray(resolutionField?.values) ? resolutionField.values : [];
  if (defaultValue && (!allowedValues.length || allowedValues.includes(defaultValue))) {
    return defaultValue;
  }
  const fallback = (engine.resolutions ?? []).find((value) => value && value !== 'auto');
  return fallback ?? null;
}

function resolvePricingResolutions(engineCaps: EngineCaps): string[] {
  const resolutions = (engineCaps.resolutions ?? []).filter((value) => value && value !== 'auto');
  if (resolutions.length) return Array.from(new Set(resolutions));
  const fallback = resolveDefaultResolution(engineCaps);
  return fallback ? [fallback] : [];
}

async function computePerSecondValue(
  engineCaps: EngineCaps,
  locale: AppLocale,
  resolution: string,
  addons?: Record<string, boolean>,
  currentSnapshot: typeof computeCurrentPublicSnapshot = computeCurrentPublicSnapshot,
): Promise<{ label: string; perSecond: number } | null> {
  const reference = marketingVideoReference(engineCaps, selectQuickDurations(engineCaps)[0]);
  try {
    const snapshot = await currentSnapshot({
      engine: engineCaps,
      ...reference,
      resolution,
      membershipTier: 'member',
      ...(addons ? { addons } : {}),
    });
    const seconds = typeof snapshot.base.seconds === 'number' ? snapshot.base.seconds : reference.durationSec;
    if (!seconds) return null;
    const perSecond = snapshot.totalCents / seconds / 100;
    const currency = snapshot.currency ?? 'USD';
    return { label: formatPerSecondLabel(locale, currency, perSecond), perSecond };
  } catch {
    return null;
  }
}

export async function buildPricePerSecondLabel(
  engine: EngineCaps, locale: AppLocale, currentSnapshot: typeof computeCurrentPublicSnapshot = computeCurrentPublicSnapshot,
): Promise<string | null> {
  const resolution = resolveDefaultResolution(engine);
  if (!resolution) return null;
  const reference = marketingVideoReference(engine, selectQuickDurations(engine)[0]);
  try {
    const snapshot = await currentSnapshot({
      engine,
      ...reference,
      resolution,
      membershipTier: 'member',
    });
    const seconds = typeof snapshot.base.seconds === 'number' ? snapshot.base.seconds : reference.durationSec;
    if (!seconds) return null;
    const perSecond = snapshot.totalCents / seconds / 100;
    return `${formatPerSecond(locale, snapshot.currency ?? 'USD', perSecond)}/s`;
  } catch {
    return null;
  }
}

export async function buildPricePerImageLabel(engine: EngineCaps, locale: AppLocale): Promise<string | null> {
  try {
    const range = await computeMarketingPriceRange(engine, { memberTier: 'member', limit: null, requireCurrentPolicy: true });
    if (!range) return null;
    return `${formatCurrency(locale, range.currency, range.min.cents / 100)}/image`;
  } catch {
    return null;
  }
}

export async function buildPricePerSecondRows(
  engineCaps: EngineCaps,
  locale: AppLocale,
  rowLabel: string,
  audioLabels: AudioPriceLabels,
  currentSnapshot: typeof computeCurrentPublicSnapshot = computeCurrentPublicSnapshot,
): Promise<PriceSpecRow[]> {
  const resolutions = resolvePricingResolutions(engineCaps);
  if (!resolutions.length) return [];

  const hasAudioOff = Boolean(engineCaps.pricingDetails?.addons?.audio_off);
  const rows: PriceSpecRow[] = [];
  const displayOn = new Map<string, string>();
  const displayOff = new Map<string, string>();

  for (const resolution of resolutions) {
    const onValue = await computePerSecondValue(engineCaps, locale, resolution, undefined, currentSnapshot);
    if (onValue) {
      displayOn.set(resolution, onValue.label);
    }
    if (hasAudioOff) {
      const offValue = await computePerSecondValue(engineCaps, locale, resolution, { audio_off: true }, currentSnapshot);
      if (offValue) {
        displayOff.set(resolution, offValue.label);
      }
    }
  }

  if (!displayOn.size) return [];

  const onValues = Array.from(displayOn.values());
  const onSame = new Set(onValues).size === 1;
  const offValues = Array.from(displayOff.values());
  const offSame = offValues.length ? new Set(offValues).size === 1 : false;
  const priceRowLabel = resolvePerSecondRowLabel(engineCaps, locale, rowLabel);

  if (hasAudioOff && displayOff.size === displayOn.size) {
    const audioDiffers = Array.from(displayOn.entries()).some(([resolution, value]) => displayOff.get(resolution) !== value);
    if (audioDiffers && onSame && offSame) {
      const onLabel = onValues[0];
      const offLabel = offValues[0];
      rows.push({
        id: 'pricePerSecond',
        key: 'pricePerSecond',
        label: priceRowLabel,
        value: `${audioLabels.on} ${onLabel} · ${audioLabels.off} ${offLabel}`,
      });
      return rows;
    }

    if (audioDiffers) {
      const lines = resolutions
        .map((resolution) => {
          const onLabel = displayOn.get(resolution);
          const offLabel = displayOff.get(resolution);
          if (!onLabel || !offLabel) return null;
          const displayResolution = formatResolutionLabel(engineCaps.id, resolution);
          const resolvedOnLabel = shouldUseExpandedPerSecondPriceContext(engineCaps, locale)
            ? expandPerSecondPriceLabel(onLabel)
            : onLabel;
          const resolvedOffLabel = shouldUseExpandedPerSecondPriceContext(engineCaps, locale)
            ? expandPerSecondPriceLabel(offLabel)
            : offLabel;
          return `${displayResolution}: ${audioLabels.on} ${resolvedOnLabel} · ${audioLabels.off} ${resolvedOffLabel}`;
        })
        .filter((line): line is string => Boolean(line));
      if (lines.length) {
        rows.push({
          id: 'pricePerSecond',
          key: 'pricePerSecond',
          label: priceRowLabel,
          value: lines[0],
          valueLines: lines,
        });
        return rows;
      }
    }
  }

  if (onSame) {
    const value = shouldUseExpandedPerSecondPriceContext(engineCaps, locale)
      ? expandPerSecondPriceLabel(onValues[0])
      : onValues[0];
    rows.push({
      id: 'pricePerSecond',
      key: 'pricePerSecond',
      label: priceRowLabel,
      value,
    });
    return rows;
  }

  const lines = resolutions
    .map((resolution) => {
      const label = displayOn.get(resolution);
      return label ? formatPerSecondResolutionLine(engineCaps, locale, resolution, label) : null;
    })
    .filter((line): line is string => Boolean(line));

  if (lines.length) {
    rows.push({
      id: 'pricePerSecond',
      key: 'pricePerSecond',
      label: priceRowLabel,
      value: lines[0],
      valueLines: lines,
    });
  }

  return rows;
}

export async function buildPricePerImageRows(
  engineCaps: EngineCaps,
  locale: AppLocale,
  rowLabel: string
): Promise<PriceSpecRow[]> {
  const points = await computeMarketingPricePoints(engineCaps, { memberTier: 'member', limit: null, requireCurrentPolicy: true });

  return buildPricePerImageRowsFromPoints(points, engineCaps.id, locale, rowLabel);
}

function buildPricePerImageRowsFromPoints(
  points: MarketingPricePoint[],
  engineId: string,
  locale: AppLocale,
  rowLabel: string
): PriceSpecRow[] {

  if (!points.length) return [];
  const values = points.map((point) => `${formatCurrency(locale, point.currency, point.cents / 100)}/image`);
  const same = new Set(values).size === 1;
  if (same) {
    return [
      {
        id: 'pricePerImage',
        key: 'pricePerImage',
        label: rowLabel,
        value: values[0],
      },
    ];
  }

  const lines = points.map((point) => formatMarketingImagePricePoint(point, engineId, locale));

  if (!lines.length) return [];
  return [
    {
      id: 'pricePerImage',
      key: 'pricePerImage',
      label: rowLabel,
      value: lines[0],
      valueLines: lines,
    },
  ];
}

/** One response owns its image grid; unrelated video readers can start together. */
export async function buildModelPagePriceProjection(
  engine: EngineCaps,
  locale: AppLocale,
  { isImageEngine, showPriceInSpecs, rowLabel, audioLabels, currentSnapshot = computeCurrentPublicSnapshot, imageGridSnapshot }: {
    isImageEngine: boolean;
    showPriceInSpecs: boolean;
    rowLabel: string;
    audioLabels: AudioPriceLabels;
    currentSnapshot?: typeof computeCurrentPublicSnapshot;
    imageGridSnapshot?: typeof computeCurrentPublicSnapshot;
  }
) {
  if (!isImageEngine) {
    const [pricePerSecondLabel, priceRows] = await Promise.all([
      buildPricePerSecondLabel(engine, locale, currentSnapshot),
      showPriceInSpecs ? buildPricePerSecondRows(engine, locale, rowLabel, audioLabels, currentSnapshot) : [],
    ]);
    return { pricePerSecondLabel, pricePerImageLabel: null, priceRows };
  }

  const points = await computeMarketingPricePoints(engine, {
    memberTier: 'member', limit: null, requireCurrentPolicy: true, currentSnapshot, imageGridSnapshot,
  }).catch(error => {
    if (showPriceInSpecs) throw error;
    return [];
  });
  const min = [...points].sort((a, b) => a.cents - b.cents)[0];
  let pricePerImageLabel: string | null = null;
  try {
    if (min) pricePerImageLabel = `${formatCurrency(locale, min.currency, min.cents / 100)}/image`;
  } catch {
    // Keep the standalone label's unavailable-format behavior.
  }
  return {
    pricePerSecondLabel: null,
    pricePerImageLabel,
    priceRows: showPriceInSpecs ? buildPricePerImageRowsFromPoints(points, engine.id, locale, rowLabel) : [],
  };
}
