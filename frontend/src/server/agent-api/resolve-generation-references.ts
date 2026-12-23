import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { isHappyWanEngineId } from '@/lib/happywan';
import { hasDuplicateFrameUrls } from '@/lib/video-input-schema';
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
import { verifyHappyWanReferenceFacts, type HappyWanMediaInspection } from './happywan-reference-facts';
import { normalizeControlledHttpsReferenceUrl } from './controlled-reference-url';
import { AgentApiError } from './errors';
import { isAllowedAssetHost } from '@/server/storage';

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

// Match the fl2v submission rule only after ownership and reference validation.
// Optional end frames on i2v have a separate contract and may intentionally loop.
export function assertDistinctGenerationFrames(
  request: CanonicalGenerationRequest,
  resolved: readonly ResolvedReference[],
): void {
  if (request.mode !== 'fl2v') return;
  const first = request.references.find(ref => ref.role === 'first_frame');
  const last = request.references.find(ref => ref.role === 'last_frame');
  if (!first || !last) return;

  const frameUrl = (ref: CanonicalGenerationRequest['references'][number]) => {
    if (ref.kind === 'https') return ref.url;
    const asset = resolved.find(item =>
      item.assetId === ref.assetId && item.role === ref.role && item.slot === ref.slot);
    if (!asset) return undefined;
    try {
      return normalizeControlledHttpsReferenceUrl(asset.storageUrl);
    } catch {
      throw new AgentApiError('REFERENCE_INVALID', 'Import the original frame again before requesting a new quote.');
    }
  };

  const sameAsset = first.kind === 'asset' && last.kind === 'asset' && first.assetId === last.assetId;
  if (sameAsset || hasDuplicateFrameUrls(frameUrl(first), frameUrl(last))) {
    throw new AgentApiError('REFERENCE_INVALID',
      'Choose a different image for the last frame (last_frame), then request a new quote.',
      false, { type: 'revise_request', field: 'references' });
  }
}

type VerifyResolvedGenerationReferencesDependencies = {
  klingV4MediaDependencies?: KlingV4OwnedMediaDependencies;
  happyWanMedia?: HappyWanMediaInspection;
};

export type ResolveGenerationReferencesDependencies = VerifyResolvedGenerationReferencesDependencies & {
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
  return verifyResolvedGenerationReferencesForActor(request, principal, resolved, dependencies);
}

/** Reuse only after a caller has established owned original identities (including Studio provenance locks). */
export async function verifyResolvedGenerationReferencesForActor(
  request: CanonicalGenerationRequest, principal: GenerationActor, resolved: ResolvedReference[],
  dependencies: VerifyResolvedGenerationReferencesDependencies = {},
): Promise<ResolvedReference[]> {
  if (request.orderedImageReferences && (resolved.length !== request.references.length || resolved.some(ref => ref.mediaKind !== 'image'))) {
    throw new AgentApiError('REFERENCE_INVALID', 'Select an owned image for each reference slot.');
  }
  if (isHappyWanEngineId(request.engineId)) {
    return verifyHappyWanReferenceFacts(principal.userId, resolved, dependencies.happyWanMedia);
  }
  if (isKlingV4FalQueueEngineId(request.engineId) && resolved.length) {
    if (request.references.some(reference=>reference.kind!=='asset')) throw new AgentApiError('REFERENCE_INVALID','Kling 4 requires owned original references.');
    const subjectSlots = new Set(request.subjects?.flatMap(subject => subject.kind === 'video' ? [subject.referenceSlot] : []) ?? []);
    const media = resolved.map((reference, index) => {
      const { role, slot, mediaKind: kind, storageUrl: url } = reference;
      if (isKlingV45EngineId(request.engineId)) {
        if (role !== 'source' && role !== 'first_frame' && role !== 'last_frame') {
          throw new AgentApiError('REFERENCE_INVALID', 'Choose a first frame and an optional last frame.');
        }
        return { fieldId: role === 'last_frame' ? 'end_image_url' : 'image_url', kind, url };
      }
      const subject = role === 'reference' && slot !== undefined && subjectSlots.has(slot);
      return { fieldId: `${subject ? 'canonical_subject_video' : 'canonical_reference'}.${index}`, kind, url };
    });
    const verified = await validateKlingV4OwnedMedia({engineId:request.engineId,mode:request.mode as 't2v'|'i2v'|'ref2v'|'v2v',userId:principal.userId,
      attachments:resolved.map((reference,index)=>({assetId:reference.assetId,kind:reference.mediaKind,url:reference.storageUrl,slotId:media[index].fieldId,name:reference.originalName??'reference',type:reference.mimeType,size:reference.sizeBytes??0})),
      referenceMediaItems:media,trustedResolvedReferences:resolved,deps:dependencies.klingV4MediaDependencies});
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
