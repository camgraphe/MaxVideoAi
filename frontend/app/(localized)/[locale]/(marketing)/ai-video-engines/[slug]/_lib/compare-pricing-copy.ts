import type { AppLocale } from '@/i18n/locales';
import type { ComparePricingDisplay } from './compare-page-types';

function getReferencePrice(display: ComparePricingDisplay, resolution: string): string | null {
  const { scenario } = display;
  if (
    display.quoteUnavailable ||
    scenario?.mode !== 't2v' ||
    scenario.durationSec !== 5 ||
    scenario.aspectRatio !== '16:9' ||
    scenario.audio !== true
  ) {
    return null;
  }
  return display.priceRows?.find((row) => row.resolution === resolution)?.totalPrice ?? null;
}

export function formatCompareReferencePrice(
  left: { name: string; pricing: ComparePricingDisplay },
  right: { name: string; pricing: ComparePricingDisplay },
  locale: AppLocale = 'en'
): string | null {
  const models = new Set([left.pricing.scenario?.modelId, right.pricing.scenario?.modelId]);
  let resolution = models.has('magi-2') ? '1080p' : '720p';
  if (models.has('minimax-h3') && models.has('minimax-h3-max')) resolution = '768P';
  if (models.has('happywan') && models.has('happywan-prime')) resolution = '480p';
  const leftPrice = getReferencePrice(left.pricing, resolution);
  const rightPrice = getReferencePrice(right.pricing, resolution);
  if (leftPrice === null || rightPrice === null) return null;
  if (locale === 'fr') return `Pour 5 s de vidéo à partir de texte en ${resolution} (16:9, son activé), le devis est de ${leftPrice} avec ${left.name} et de ${rightPrice} avec ${right.name}.`;
  if (locale === 'es') return `Un video de 5 s a partir de texto en ${resolution} (16:9, con sonido) cuesta aproximadamente ${leftPrice} con ${left.name} y ${rightPrice} con ${right.name}.`;
  return `On MaxVideoAI, a 5-second ${resolution} text-to-video clip (16:9, audio on) is estimated at ${leftPrice} with ${left.name} and ${rightPrice} with ${right.name}.`;
}

export function compareScenarioChips(display: ComparePricingDisplay, locale: AppLocale): string[] {
  const scenario = display.scenario;
  if (!scenario) return [];
  const mode = locale === 'fr' ? 'Texte vers vidéo' : locale === 'es' ? 'Texto a video' : 'Text to video';
  const audio = scenario.audio
    ? locale === 'fr' ? 'audio activé' : locale === 'es' ? 'audio activado' : 'audio on'
    : locale === 'fr' ? 'sans audio' : locale === 'es' ? 'sin audio' : 'audio off';
  return [mode, `${scenario.durationSec} s`, scenario.aspectRatio, audio].filter((value): value is string => typeof value === 'string' && value.length > 0);
}

export function compareQuoteGuidance(locale: AppLocale): string {
  return {
    en: 'Check the price in the app before generating',
    fr: 'Consultez le tarif dans l’application avant de générer',
    es: 'Consulta el precio en la aplicación antes de generar',
  }[locale];
}

export function comparePriceLines(display: ComparePricingDisplay, locale: AppLocale): string[] {
  if (display.quoteUnavailable) return [compareQuoteGuidance(locale)];
  const unit = locale === 'fr' ? 'par vidéo' : locale === 'es' ? 'por video' : 'per video';
  return display.priceRows?.length
    ? [compareScenarioChips(display, locale).join(' · '), ...display.priceRows.map(row => `${row.resolution}: ${row.totalPrice} ${unit} (${row.unitPrice})`)]
    : Array.from(new Set([display.headline, ...(display.secondaryLines ?? (display.subline ? [display.subline] : []))].filter(Boolean)));
}
