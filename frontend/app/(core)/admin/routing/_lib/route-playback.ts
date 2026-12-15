import {
  nextPurchaseProvider,
  PROVIDER_LABELS,
  type PurchaseCandidate,
  type PurchaseDecision,
  type PurchaseProviderKey,
  type SubmitOutcome,
} from '@/lib/video-purchase-decision';

export function offerAccessLabel(offer: PurchaseCandidate<PurchaseProviderKey>, installed: boolean): string {
  if (offer.simulationOnly) return 'Estimation catalogue · simulation uniquement';
  if (offer.pilotOnly && !installed)
    return 'Pilote admin facultatif · accès requis';
  return '';
}

export type Response = SubmitOutcome | 'offline';
export type Conditions = Partial<Record<PurchaseProviderKey, Response>>;
export type Preset = 'best' | 'fallback' | 'double' | 'lost';
export const routingStrategies = {
  'lowest-cost':'Coût minimal',
  'preserve-fallback':'Conserver un relais',
};
export const presets: Record<Preset, string> = {
  best: 'Meilleur prix',
  fallback: 'Premier refus',
  double: 'Deux refus',
  lost: 'Réponse perdue',
};
export const responseLabels: Record<Response, string> = {
  accepted: 'Accepter',
  refused: 'Solde refusé',
  uncertain: 'Réponse perdue',
  invalid: 'Demande invalide',
  offline: 'Indisponible',
};

export function presetConditions(preset: Preset, ordered: PurchaseProviderKey[]): Conditions {
  if (preset === 'best' || !ordered.length) return {};
  if (preset === 'lost') return { [ordered[0]]: 'uncertain' };
  return Object.fromEntries(ordered.slice(0, preset === 'double' ? 2 : 1).map((key) => [key, 'refused']));
}

const usd = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'USD', currencyDisplay:'narrowSymbol',
  minimumFractionDigits: 2,
  maximumFractionDigits: 5,
});
export const dollars = (micros: number) => usd.format(micros / 1e6);

export type Frame = {
  kind: 'intake' | 'sending' | 'empty' | SubmitOutcome;
  provider?: PurchaseProviderKey;
  title: string;
  detail: string;
};

export function routeFrames(decision: PurchaseDecision, conditions: Conditions): Frame[] {
  const frames: Frame[] = [
    {
      kind: 'intake',
      title: 'Réception de la demande',
      detail: 'Vérification du mode, de la disponibilité et du plafond d’achat.',
    },
  ];
  if (!decision.order.length)
    return [
      ...frames,
      { kind: 'empty', title: 'Aucune option éligible', detail: 'Toutes les offres sont exclues. Aucune demande envoyée.' },
    ];
  let provider: PurchaseProviderKey | null = decision.order[0];
  while (provider) {
    const label = PROVIDER_LABELS[provider];
    const outcome: Response = conditions[provider] ?? 'accepted';
    if (outcome === 'offline') break; // Already filtered by rankQuotedOffers.
    frames.push({
      kind: 'sending',
      provider,
      title: 'Envoi à ' + label,
      detail:
        frames.length === 1
          ? decision.strategy === 'preserve-fallback' && decision.order.length > 1
            ? 'Un fournisseur de secours peut prendre le relais sous le plafond.'
            : 'Offre éligible la moins chère.'
          : 'Offre éligible suivante sous le même plafond.',
    });
    const next: PurchaseProviderKey | null = nextPurchaseProvider(decision.order, provider, outcome);
    const captions = {
      accepted: ['Acceptée par ' + label, 'Ce fournisseur prend en charge la demande.'],
      refused: [
        label + ' a refusé la demande',
        next
          ? 'Solde refusé avant acceptation. Essai de l’offre suivante.'
          : 'Tous les fournisseurs éligibles ont refusé. Fin des tentatives.',
      ],
      uncertain: [
        'En attente de ' + label,
        'Réception non confirmée. Vérifiez cette tentative avant tout nouvel envoi.',
      ],
      invalid: ['Demande refusée par ' + label, 'Demande invalide. Corrigez la demande avant de réessayer.'],
    } as const;
    const [title, detail] = captions[outcome];
    frames.push({ kind: outcome, provider, title, detail });
    provider = next;
  }
  return frames;
}
