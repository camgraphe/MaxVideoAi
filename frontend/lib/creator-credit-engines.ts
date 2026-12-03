import models from '../config/creator-credit-models.json';

type CreatorCreditModel = {
  engineId: string;
  label: string;
  resolutions: readonly string[];
};

export const CREATOR_CREDIT_MODELS: readonly CreatorCreditModel[] = models;

export function creatorCreditGenerationEligible(engineId: string | null | undefined, resolution: unknown): boolean {
  return typeof resolution === 'string' && CREATOR_CREDIT_MODELS.some(
    model => model.engineId === engineId && model.resolutions.includes(resolution)
  );
}

export function spendableCreatorCents(engineId: string | null | undefined, creatorCents: unknown, resolution: unknown): number {
  return creatorCreditGenerationEligible(engineId, resolution) && typeof creatorCents === 'number'
    && Number.isSafeInteger(creatorCents) && creatorCents > 0 ? creatorCents : 0;
}
