import { AgentApiError } from '@/server/agent-api/errors';
import type { CanonicalGenerationReference } from '@/server/agent-api/generation-types';

const fixedFrameRoles = new Set(['first_frame', 'middle_frame', 'last_frame']);

export function normalizeMcpFrameReference(reference: CanonicalGenerationReference): CanonicalGenerationReference {
  if (reference.slot === undefined || !fixedFrameRoles.has(reference.role)) return reference;
  if (reference.slot !== 0) {
    throw new AgentApiError('PARAMETER_INVALID',
      'Omit references.slot for a starting, middle or ending frame. Keep the same imported image and frame role.',
      false, { type: 'remove_reference_slot', field: 'references.slot' });
  }
  // The published schema accepts zero. A fixed frame's role already determines its position.
  const frame = { ...reference };
  delete frame.slot;
  return frame;
}
