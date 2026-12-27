import { isHappyWanEngineId } from '@/lib/happywan';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isH3SourceOperation } from '@/lib/h3-source-operations';
import { isFluxLtxSourceOperation } from '@/lib/flux-ltx-operations';
import { detectVideoMetadata } from '@/server/media/detect-has-audio';
import { AgentApiError } from './errors';
import { qualifyFluxLtxSourceReference } from './flux-ltx-source-reference';
import type { GenerationActor } from './generation-actor';
import type { CanonicalGenerationRequest } from './generation-types';
import { qualifyH3SourceReference } from './h3-source-reference';
import type { ResolvedReference } from './reference-types';
import { verifyResolvedGenerationReferencesForActor, type ResolveGenerationReferencesDependencies } from './resolve-generation-references';

export type ComparisonMediaChecks = Omit<ResolveGenerationReferencesDependencies, 'resolveOwnedReferenceAsset'>;

/** All inputs here have already passed the caller's ownership / Studio project checks.
 * Cache only within that comparison, for that exact set of originals. Never allow the
 * baseline's constraints to reject another candidate or to supply its pricing facts. */
export function createComparisonReferenceChecks(
  base: CanonicalGenerationRequest, actor: GenerationActor, owned: ResolvedReference[],
  checks: ComparisonMediaChecks = {},
) {
  const verified = new Map<string, Promise<ResolvedReference[]>>();
  const klingProbes = new Map<string, ReturnType<typeof detectVideoMetadata>>();
  const detect = checks.klingV4MediaDependencies?.detectVideoMetadataFn ?? detectVideoMetadata;
  const probe: typeof detectVideoMetadata = (url, options) => {
    const cached = klingProbes.get(url);
    if (cached) return cached;
    const pending = detect(url, options);
    klingProbes.set(url, pending);
    return pending;
  };

  async function measure(engineId: string, operation: CanonicalGenerationRequest['operation']) {
    try {
      if (isH3SourceOperation(operation) || isFluxLtxSourceOperation(operation)) {
        const measured: ResolvedReference[] = [];
        for (const ref of owned) {
          measured.push(isH3SourceOperation(operation)
            ? await qualifyH3SourceReference(ref, operation, actor.userId, checks.inspectH3Source)
            : await qualifyFluxLtxSourceReference(ref, operation, actor.userId, checks.inspectFluxLtxSource));
        }
        return measured;
      }
      return await verifyResolvedGenerationReferencesForActor({ ...base, engineId }, actor, owned, {
        happyWanMedia: checks.happyWanMedia,
        klingV4MediaDependencies: { ...checks.klingV4MediaDependencies, detectVideoMetadataFn: probe },
      });
    } catch (error) {
      if (error instanceof AgentApiError) throw error;
      throw new AgentApiError('INTERNAL_ERROR', 'The original media could not be verified.', true);
    }
  }

  return async (engineId: string, operation: CanonicalGenerationRequest['operation']) => {
    if (!owned.length) return owned;
    const happyWan = isHappyWanEngineId(engineId);
    if (!happyWan && !isKlingV4FalQueueEngineId(engineId)
      && !isH3SourceOperation(operation) && !isFluxLtxSourceOperation(operation)) return owned;
    // Both HappyWan variants use the same inspection. Kling Flash has its own limits.
    const key = happyWan ? 'happywan' : [engineId, operation].join(':');
    let pending = verified.get(key);
    if (!pending) {
      pending = measure(engineId, operation);
      verified.set(key, pending);
    }
    return pending;
  };
}
