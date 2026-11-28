import type { PurchaseCandidate, PurchaseProviderKey } from '@/lib/video-purchase-decision';
import { isWan3EngineId } from '@/lib/wan3-pricing';
import { videoRouterWanExclusion } from '@/server/video-providers/purchase/wan';
import { quoteVideoPurchase } from '@/server/video-providers/purchase-router';
import { apimartH3, h3MaxFalQuote } from './catalogue/minimax-h3';
import { falBackedBrokerOffer, klingV4FalQuote } from './catalogue/fal-backed';
import { waveSpeedWan } from './catalogue/wavespeed-wan';
import type { CatalogueCard, CatalogueQuote, ComparisonRequest } from './catalogue/types';

export type { ComparisonRequest } from './catalogue/types';

const catalogueCards: readonly CatalogueCard[] = [waveSpeedWan, apimartH3];

function baselineOffers(request: ComparisonRequest) {
  if (request.engineId !== 'kling-v4' && request.engineId !== 'minimax-h3-max') return quoteVideoPurchase(request, 'comparison');
  const baseline = request.engineId === 'kling-v4' ? klingV4FalQuote(request) : h3MaxFalQuote(request);
  return { strategy: 'lowest-cost' as const, baselineMicros: baseline.costMicros ?? -1, candidates: [baseline] };
}

/** Both admin views use this registry. A catalogue card has no submission capability. */
export function quoteComparisonRequest(request: ComparisonRequest, cards = catalogueCards) {
  const quote = baselineOffers(request);
  if (!quote) return null;
  const candidates: (PurchaseCandidate<PurchaseProviderKey> & Pick<CatalogueQuote, 'excludedAtEveryRatio'>)[] = [...quote.candidates];
  if (request.engineId === 'minimax-h3' || request.engineId === 'minimax-h3-max' || request.engineId === 'kling-v4') {
    candidates.unshift(falBackedBrokerOffer(request));
  } else if (isWan3EngineId(request.engineId) && !candidates.some(c => c.provider === 'videorouter')) {
    const excluded = videoRouterWanExclusion(request);
    if (excluded) candidates.push({ provider: 'videorouter', tariff: 'BotSmart · standard fee', excluded, costMicros: null });
  }
  for (const card of cards) {
    if (card.engines.some(id => id === request.engineId)) {
      candidates.push({ ...card.quote(request), provider: card.provider, simulationOnly: true });
    }
  }
  return { ...quote, candidates };
}
