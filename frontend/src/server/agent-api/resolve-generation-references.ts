import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { hasDuplicateFrameUrls } from '@/lib/video-input-schema';
import { isAllowedAssetHost } from '@/server/storage';
import {validateKlingV4OwnedMedia,type KlingV4OwnedMediaDependencies} from '@/app/api/generate/_lib/kling-v4-owned-media';
import { qualifyFluxLtxSourceReference } from './flux-ltx-source-reference';
import { inspectOwnedFluxLtxSource } from '@/server/video-excerpts/flux-ltx-source';
import { qualifyH3SourceReference } from './h3-source-reference';
import { inspectOwnedH3Source } from '@/server/video-excerpts/h3-relight';
import type { CanonicalGenerationRequest } from './generation-types';
import type { AgentPrincipal } from './principal';
import { requireOAuthGenerationActor, type GenerationActor } from './generation-actor';
import {
  resolveOwnedReferenceAssetForActor,
  type OwnedReferenceAsset,
} from './reference-assets';
import type { ResolvedReference } from './reference-types';
import { AgentApiError } from './errors';
import { normalizeControlledHttpsReferenceUrl } from './controlled-reference-url';

const DISTINCT_FRAME_QUOTE_BRANDS = new Set(['black-forest-labs', 'google-veo', 'google-gemini']);

/** Match submission URL admissibility before a quote or wallet reservation exists. */
export function assertGenerationReferenceUrls(request: CanonicalGenerationRequest): void {
  for (const reference of request.references) {
    if (reference.kind === 'https' && !isAllowedAssetHost(reference.url)) {
      throw new AgentApiError(
        'REFERENCE_INVALID',
        'This reference link cannot be used. Import the original file into MaxVideoAI before preparing a new quote. No credits were charged.',
        false,
        { type: 'import_reference_files' },
      );
    }
  }
}

export function assertDistinctGenerationFrames(
  request: CanonicalGenerationRequest,
  brandId: string | undefined,
  resolvedReferences: readonly ResolvedReference[],
): void {
  if (request.mode !== 'fl2v' || !DISTINCT_FRAME_QUOTE_BRANDS.has(brandId ?? '')) return;

  const frameUrl = (role: 'first_frame' | 'last_frame') => {
    const reference = request.references.find((candidate) => candidate.role === role);
    if (!reference || reference.kind === 'https') return reference?.url;
    const resolved = resolvedReferences.find((candidate) =>
      candidate.assetId === reference.assetId && candidate.role === role && candidate.slot === reference.slot);
    if (!resolved) return undefined;
    try {
      return normalizeControlledHttpsReferenceUrl(resolved.storageUrl);
    } catch {
      return undefined;
    }
  };

  if (hasDuplicateFrameUrls(frameUrl('first_frame'), frameUrl('last_frame'))) {
    throw new AgentApiError('REFERENCE_INVALID', 'Choose a different image for the last frame (last_frame).');
  }
}

export type ResolveGenerationReferencesDependencies = {
  klingV4MediaDependencies?: KlingV4OwnedMediaDependencies;
  inspectFluxLtxSource?: typeof inspectOwnedFluxLtxSource;
  inspectH3Source?: typeof inspectOwnedH3Source;
  resolveOwnedReferenceAsset(
    principal: GenerationActor,
    assetId: string,
  ): Promise<OwnedReferenceAsset>;
};

const defaultDependencies: ResolveGenerationReferencesDependencies = {
  resolveOwnedReferenceAsset: (principal, assetId) => resolveOwnedReferenceAssetForActor(principal, assetId),
};

export async function resolveGenerationReferencesForActor(
  request: CanonicalGenerationRequest,
  principal: GenerationActor,
  dependencies: ResolveGenerationReferencesDependencies = defaultDependencies,
): Promise<ResolvedReference[]> {
  const resolved: ResolvedReference[] = [];
  for (const reference of request.references) {
    if (reference.kind !== 'asset') continue;
    const asset = await dependencies.resolveOwnedReferenceAsset(principal, reference.assetId);
    const referenceFacts = { ...asset, role: reference.role, ...(reference.slot === undefined ? {} : { slot: reference.slot }) };
    resolved.push(request.engineId === 'minimax-h3-max'
      ? await qualifyH3SourceReference(referenceFacts, request.operation, principal.userId, dependencies.inspectH3Source)
      : await qualifyFluxLtxSourceReference(referenceFacts,request.operation,principal.userId,dependencies.inspectFluxLtxSource));
  }
  return verifyResolvedGenerationReferencesForActor(request, principal, resolved, dependencies.klingV4MediaDependencies);
}

/** Reuse only after a caller has established owned original identities (including Studio provenance locks). */
export async function verifyResolvedGenerationReferencesForActor(
  request: CanonicalGenerationRequest, principal: GenerationActor, resolved: ResolvedReference[],
  klingV4MediaDependencies?: KlingV4OwnedMediaDependencies,
): Promise<ResolvedReference[]> {
  if (request.orderedImageReferences && (resolved.length !== request.references.length || resolved.some(ref => ref.mediaKind !== 'image'))) {
    throw new AgentApiError('REFERENCE_INVALID', 'Select an owned image for each reference slot.');
  }
  if (isKlingV4FalQueueEngineId(request.engineId) && resolved.length) {
    if (request.references.some(reference=>reference.kind!=='asset')) throw new AgentApiError('REFERENCE_INVALID','Kling 4 requires owned original references.');
    const subjectSlots = new Set(request.subjects?.flatMap(subject => subject.kind === 'video' ? [subject.referenceSlot] : []) ?? []);
    const media = resolved.map((reference,index)=>({fieldId:`${reference.role === 'reference' && reference.slot !== undefined && subjectSlots.has(reference.slot) ? 'canonical_subject_video' : 'canonical_reference'}.${index}`,kind:reference.mediaKind,url:reference.storageUrl}));
    const verified = await validateKlingV4OwnedMedia({engineId:request.engineId,mode:request.mode as 't2v'|'i2v'|'ref2v'|'v2v',userId:principal.userId,
      attachments:resolved.map((reference,index)=>({assetId:reference.assetId,kind:reference.mediaKind,url:reference.storageUrl,slotId:media[index].fieldId,name:reference.originalName??'reference',type:reference.mimeType,size:reference.sizeBytes??0})),
      referenceMediaItems:media,trustedResolvedReferences:resolved,deps:klingV4MediaDependencies});
    if (!verified.ok) throw new AgentApiError('REFERENCE_INVALID',verified.body.message as string);
    return resolved.map((reference,index)=>{
      const facts=verified.trustedMediaReferences[index];
      if (!facts || facts.assetId!==reference.assetId || facts.url!==reference.storageUrl) throw new AgentApiError('REFERENCE_INVALID','The verified original no longer matches this reference.');
      return {...reference,width:facts.width??null,height:facts.height??null,durationSec:facts.durationSec??null,...(facts.fps===undefined?{}:{fps:facts.fps})};
    });
  }
  return resolved;
}

export function resolveGenerationReferences(request: CanonicalGenerationRequest, principal: AgentPrincipal, dependencies: ResolveGenerationReferencesDependencies = defaultDependencies): Promise<ResolvedReference[]> {
  requireOAuthGenerationActor(principal);
  return resolveGenerationReferencesForActor(request, principal, dependencies);
}
