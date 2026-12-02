export function creatorCreditEngineEligible(engineId: string | null | undefined): boolean {
  return engineId === 'seedance-2-0-mini' || engineId === 'seedance-2-0-fast';
}

export function spendableCreatorCents(engineId: string | null | undefined, creatorCents: unknown): number {
  return creatorCreditEngineEligible(engineId) && typeof creatorCents === 'number'
    && Number.isSafeInteger(creatorCents) && creatorCents > 0 ? creatorCents : 0;
}
