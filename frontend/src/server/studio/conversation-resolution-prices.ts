import type {GenerationPriceOption} from '@/server/agent-api/generation-price-comparison';
import {formatCustomerAmount} from '@/lib/customer-price-presentation';

/** Keep each alternate price next to the model and settings that produced it. */
export function studioResolutionPrices(option: GenerationPriceOption): string {
  return (option.resolutionOptions ?? []).slice(0, 3).map(({resolution, price}) =>
    `${resolution === '1080p' ? 'Full HD (1080p)' : resolution} · ${price.formattedAmount ?? formatCustomerAmount(price.amountCents, price.currency)}`
  ).join(' / ');
}
