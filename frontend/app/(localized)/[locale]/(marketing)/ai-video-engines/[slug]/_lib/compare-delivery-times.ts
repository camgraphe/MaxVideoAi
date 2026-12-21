import trials from '@/config/compare-generation-trials.json';
import { localeRegions, type AppLocale } from '@/i18n/locales';
import { getBenchmarkLaunchReview } from '@/lib/benchmark-launch-reviews';
import type { ComparisonLatency } from '@/server/benchmark-lab-metrics';

type Batch = {
  mode: string;
  duration: number;
  resolution: string;
  fromDate: string;
  toDate: string;
  seconds: number[];
  source?: string;
};

const batchesBySlug: Record<string, Batch[]> = trials;

const copy = {
  en: {
    median: '30-day median', deliveries: 'deliveries', tests: 'MaxVideoAI trials', log: 'Recorded completion', supplier: 'Supplier timing',
    reference: 'Reference, edit, extend', generation: 'Generation', delivery: 'Delivery',
    modes: { t2v: 'Text', i2v: 'Image', v2v: 'Video', ref2v: 'References', fl2v: 'First and last frames' },
  },
  fr: {
    median: 'Médiane sur 30 jours', deliveries: 'livraisons', tests: 'Essais MaxVideoAI', log: 'Fin enregistrée', supplier: 'Temps fournisseur',
    reference: 'Références, retouche, prolongation', generation: 'Génération', delivery: 'Livraison',
    modes: { t2v: 'Texte', i2v: 'Image', v2v: 'Vidéo', ref2v: 'Références', fl2v: 'Première et dernière images' },
  },
  es: {
    median: 'Mediana de 30 días', deliveries: 'entregas', tests: 'Pruebas de MaxVideoAI', log: 'Finalización registrada', supplier: 'Tiempo del proveedor',
    reference: 'Referencias, edición, extensión', generation: 'Generación', delivery: 'Entrega',
    modes: { t2v: 'Texto', i2v: 'Imagen', v2v: 'Video', ref2v: 'Referencias', fl2v: 'Primer y último fotograma' },
  },
};

function date(value: string, locale: AppLocale) {
  return new Intl.DateTimeFormat(localeRegions[locale], {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(value));
}

function elapsed(milliseconds: number) {
  const total = Math.round(milliseconds / 1000);
  if (total < 60) return `${total} s`;
  return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`;
}

function range(times: number[]) {
  const min = Math.round(Math.min(...times));
  const max = Math.round(Math.max(...times));
  return min === max ? `${min} s` : `${min}–${max} s`;
}

export function trialTiming(batches: Batch[], locale: AppLocale) {
  const text = copy[locale];
  const seconds = batches.flatMap(batch => batch.seconds);
  if (seconds.length < 3 || !seconds.every(value => Number.isFinite(value) && value > 0)) return null;
  const source = batches[0].source;
  if (source !== undefined && source !== 'supplier' && source !== 'completion_log') return null;
  if (batches.some(batch => batch.source !== source || !batch.seconds.length ||
    !Object.prototype.hasOwnProperty.call(text.modes, batch.mode) || !batch.resolution || (!Number.isFinite(batch.duration) || batch.duration <= 0) ||
    !Number.isFinite(Date.parse(batch.fromDate)) || !Number.isFinite(Date.parse(batch.toDate)) ||
    batch.fromDate > batch.toDate)) return null;
  const label = source === 'supplier' ? text.supplier : source === 'completion_log' ? text.log : text.delivery;
  const lines = batches.map(batch => {
    const mode = text.modes[batch.mode as keyof typeof text.modes];
    const settings = `${mode} · ${batch.duration} s · ${batch.resolution}`;
    const detail = batches.length > 1 ? ` · ${range(batch.seconds)} (n = ${batch.seconds.length})` : '';
    const period = batch.fromDate === batch.toDate ? date(batch.toDate, locale)
      : new Intl.DateTimeFormat(localeRegions[locale], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
        .formatRange(new Date(batch.fromDate), new Date(batch.toDate));
    return `${settings}${detail} · ${period}`;
  });
  return { value: range(seconds), context: `${text.tests} · n = ${seconds.length} · ${label}`, lines, trial: true };
}

// Keep trial measurements separate from the rolling customer distribution.
export function compareDeliveryTime(slug: string, latency: ComparisonLatency | null | undefined, locale: AppLocale) {
  const text = copy[locale];
  if (latency?.modelSlug === slug && latency.medianDurationMs > 0) {
    const detail = latency.p90DurationMs === null
      ? `${latency.sampleSize} ${text.deliveries}`
      : `P90 · ${elapsed(latency.p90DurationMs)}`;
    return {
      value: elapsed(latency.medianDurationMs),
      context: `${detail} · ${date(latency.asOf, locale)}`, median: text.median,
      lines: [], trial: false,
    };
  }
  const review = getBenchmarkLaunchReview(slug);
  const runs = review?.criteria.speed_stability.generationTrials;
  if (review && runs) {
    const seconds = [runs.referenceSec, runs.editSec, runs.extendSec];
    if (runs.resolution && seconds.every(n => Number.isFinite(n) && n > 0)) {
      return {
        value: range(seconds), context: `${text.tests} · n = 3 · ${text.generation}`,
        lines: [`${text.reference} · ${runs.resolution} · ${date(review.criteriaReviewedAt, locale)}`], trial: true,
      };
    }
  }
  return trialTiming(batchesBySlug[slug] ?? [], locale);
}
