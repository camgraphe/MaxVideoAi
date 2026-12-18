import { AgentApiError } from '@/server/agent-api/errors';
import type { CanonicalGenerationReference } from '@/server/agent-api/generation-types';

const fixedFrameRoles = new Set(['first_frame', 'middle_frame', 'last_frame']);

export function normalizeMcpFrameReferences(
  references: CanonicalGenerationReference[],
  directory: boolean,
): CanonicalGenerationReference[] {
  const [first, last] = references;
  // Some clients number the two fixed endpoints as a list. Only strip
  // redundant indices when both roles, positions and distinct assets agree.
  // Never infer a missing role, swap frames or alter ordered guide slots.
  const numberedPair = directory && references.length === 2
    && first.kind === 'asset' && first.role === 'first_frame' && first.slot === 0
    && last.kind === 'asset' && last.role === 'last_frame' && last.slot === 1
    && first.assetId.trim() !== last.assetId.trim();
  return references.map(reference => normalizeFrame(reference, numberedPair));
}

function normalizeFrame(reference: CanonicalGenerationReference, numberedPair: boolean): CanonicalGenerationReference {
  if (reference.slot === undefined || !fixedFrameRoles.has(reference.role)) return reference;
  if (reference.slot !== 0 && !numberedPair) {
    throw new AgentApiError('PARAMETER_INVALID',
      'Omit references.slot for a starting, middle or ending frame. Keep the same imported image and frame role.',
      false, { type: 'remove_reference_slot', field: 'references.slot' });
  }
  // The published schema accepts zero. A fixed frame's role already determines its position.
  const frame = { ...reference };
  delete frame.slot;
  return frame;
}
