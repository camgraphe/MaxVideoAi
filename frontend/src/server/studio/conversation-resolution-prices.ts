import type {GenerationPriceOption} from '@/server/agent-api/generation-price-comparison';
import {formatCustomerAmount} from '@/lib/customer-price-presentation';
import {videoResolutionHeight} from '@/server/agent-api/generation-price-scenario';

// An open recommendation leads with one verified price per model. Keep a lower
// delivery tier visible for comparisons on a common preset or a non-monotone tariff.
// The original variants stay intact in the receipt for an explicit follow-up.
export function studioEntryVariants<T extends {resolution:string}>(primary:unknown, variants?:readonly T[]) {
  const height=videoResolutionHeight(primary);
  return (variants??[]).filter(row=>videoResolutionHeight(row.resolution)>0 && videoResolutionHeight(row.resolution)<height).slice(0,1);
}

export function studioPreviewGuidance(locale:'en'|'fr'|'es') {
  return locale==='fr'?'480p pour tester le mouvement et le cadrage.'
    :locale==='es'?'480p para probar el movimiento y el encuadre.'
    :'Use 480p to check motion and framing.';
}

/** Keep each alternate price next to the model and settings that produced it. */
export function studioResolutionPrices(option: GenerationPriceOption): string {
  return studioEntryVariants(option.settings.resolution,option.resolutionOptions).map(({resolution, price}) =>
    `${resolution === '1080p' ? 'Full HD (1080p)' : resolution} · ${price.formattedAmount ?? formatCustomerAmount(price.amountCents, price.currency)}`
  ).join(' / ');
}
