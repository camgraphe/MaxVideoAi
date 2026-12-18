import { isHappyWanEngineId } from '@/lib/happywan';

export const PROJECT_REFERENCE_ROLES = ['source', 'first_frame', 'last_frame', 'reference', 'reference_image'] as const;
export type ProjectReferenceRole = typeof PROJECT_REFERENCE_ROLES[number];

// Estimates can omit the files only when the declared media determine the pricing basis.
// This role belongs to project budgets. Generation still uses actual, verified references.
export function supportsImageOnlyReferenceBudget(engineId: string, mode: string): boolean {
  return mode === 'ref2v' && isHappyWanEngineId(engineId);
}
