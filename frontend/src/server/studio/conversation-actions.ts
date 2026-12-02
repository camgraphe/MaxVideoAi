import {studioEditComparisonPolicy} from './conversation-video-edit-preference';
import type {StudioCharacterBuilderIntent} from '@/lib/studio/conversation-character-authoring-contract';
import type {StudioCreatorTools} from './conversation-creator';
import type {StudioCreatorPreparation,StudioCreatorQuote} from '@/lib/studio/conversation-creator-contract';
import { readCreatorToolDiscovery } from '@/server/tools/creator-discovery';
import type { CharacterStudioIntegration } from '@/server/character-studio/integration';
import type { StudioRecastIntent } from '@/lib/studio/conversation-character-contract';
import { normalizeVideoOperation } from '@/lib/video-operation';
import type {StudioPreparedExport,StudioConversationRender} from '@/lib/studio/conversation-export-contract';
import {studioActionRequestSchema, type StudioActionRequest, type StudioActionResult} from '@/lib/studio/conversation-action-contract';
import {AgentApiError, toAgentApiFailure} from '@/server/agent-api/errors';
import {requireGenerationActor, type StudioGenerationActor} from '@/server/agent-api/generation-actor';
import {createStudioImageGenerationService} from './image-generation-service';
import {readStudioConversationProject, saveStudioConversationMemory} from './conversation-run-repository';
import type {PreparedGeneration} from '@/server/agent-api/prepare-generation';
import type {PreparedAudioGeneration} from '@/server/agent-api/prepare-audio-generation';
import type {StudioMediaIntent} from '@/lib/studio/conversation-media-contract';
import type {AgentGenerationStatus} from '@/server/generations/generation-status';
import {readStudioProjectMedia,studioPricingSourceSelection,studioLumaPricingSource,studioFluxPricingSource, type StudioMediaFactories} from './conversation-media-generation';
import {readStudioConversationTimeline} from './conversation-timeline';
import type {ConversationEditResult} from './conversation-edit-command';
import type {StudioQuoteDiscardResult} from './conversation-quote-command';
import {studioVisualCapabilityDetails,studioVisualCapabilitySummary,studioAudioCapabilityDetails} from './conversation-capabilities';
import {conversationSelectionSettings} from '@/lib/studio/conversation-creation-contract';
import {studioAudioCapabilitySummary} from './conversation-audio-discovery';
import {studioModelIdFromSpelling} from './conversation-model-choice';
import {priceStudioFilm} from './conversation-film-pricing';

export function createStudioActionExecutor(actor: StudioGenerationActor, dependencies: {
  enabled: boolean;
  accountUrl?: string;
  selectedModelId?: string;
  clientMessage?: string;
  creator?: Pick<StudioCreatorTools,'executionEnabled'|'read'|'readDocument'|'editDocument'>;
  prepareCreator?(request:StudioCreatorPreparation):Promise<StudioCreatorQuote>;
  readProject?: typeof readStudioConversationProject;
  referenceFingerprint?: string;
  generation?: ReturnType<typeof createStudioImageGenerationService>;
  prepareImage(request: Extract<StudioActionRequest, {action: 'image.prepare'}>): Promise<PreparedGeneration>;
  mediaEnabled?: boolean;
  character?: Pick<CharacterStudioIntegration,'list'|'get'|'select'>;
  saveCharacter?(input:{quoteId:string;name:string}):Promise<import('@/lib/studio/conversation-character-authoring-contract').StudioCharacterSaveResult>;
  prepareCharacterBuilder?(request:StudioCharacterBuilderIntent):Promise<PreparedGeneration>;
  prepareRecast?(request:StudioRecastIntent):Promise<PreparedGeneration>;
  factories?: StudioMediaFactories;
  prepareMedia?(request: StudioMediaIntent): Promise<PreparedGeneration | PreparedAudioGeneration>;
  recover?(quoteId: string): Promise<AgentGenerationStatus | null>;
  editingEnabled?: boolean;
  exportsEnabled?: boolean;
  prepareExport?(request: Extract<StudioActionRequest,{action: 'export.prepare'}>): Promise<StudioPreparedExport>;
  readExport?(request:Extract<StudioActionRequest,{action:'export.read'}>): Promise<StudioConversationRender | null>;
  editTimeline?(request: Extract<StudioActionRequest,{action: 'timeline.edit'}>): Promise<ConversationEditResult>;
  discardQuote?(quoteId: string): Promise<StudioQuoteDiscardResult>;
  attachedImageIds?: readonly string[];
  attachedMedia?:readonly {assetId:string;mediaKind:'image'|'video'|'audio'}[];
  analysisEnabled?:boolean;
  recallProject?(query:string):Promise<NonNullable<import('@/lib/studio/conversation-action-contract').StudioConversationProject['authoredNotes']>>;
  prepareAnalysis?(request:Extract<StudioActionRequest,{action:'analysis.prepare'}>):Promise<import('@/lib/studio/media-analysis-contract').StudioPreparedAnalysis>;
  readAnalysis?(id:string):Promise<import('@/lib/studio/media-analysis-contract').StudioAnalysisStatus>;
}) {
  requireGenerationActor(actor);
  if (actor.authMethod !== 'studio-session') throw new AgentApiError('AUTH_REQUIRED', 'Studio session required.');
  const generation = dependencies.generation ?? createStudioImageGenerationService(actor, {enabled: dependencies.enabled});
  return async (value: StudioActionRequest): Promise<StudioActionResult> => {
    const request = studioActionRequestSchema.parse(value);
    // The raw tool call keeps its replay identity. Current catalog and preparation checks use the exact model ID.
    if ((request.action === 'image.prepare' || request.action === 'video.prepare') && dependencies.selectedModelId) {
      request.modelId = dependencies.selectedModelId;
    } else if ((request.action === 'model.details' || request.action === 'image.prepare' || request.action === 'video.prepare' ||
        request.action === 'pricing.read') && request.modelId) {
      request.modelId = studioModelIdFromSpelling(request.modelId, dependencies.selectedModelId);
    }
    try {
      if (!dependencies.enabled) throw new AgentApiError('ENGINE_UNAVAILABLE', 'Studio actions are unavailable.');
      const project = await (dependencies.readProject ?? readStudioConversationProject)(actor,{exportsEnabled:dependencies.editingEnabled&&dependencies.exportsEnabled});
      switch (request.action) {
        case 'tools.read':
          return {ok: true, action: request.action, data: readCreatorToolDiscovery({enabled: dependencies.creator?.executionEnabled === true,
            accountUrl: dependencies.accountUrl ?? 'https://maxvideoai.com', surface: 'studio'})};
        case 'character.save':
          if(!dependencies.saveCharacter)throw new AgentApiError('ENGINE_UNAVAILABLE','Character saving is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.saveCharacter(request)};
        case 'character.select':
          if(!dependencies.character)throw new AgentApiError('ENGINE_UNAVAILABLE','Character selection is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.character.select({characterId:request.characterId,lookId:request.lookId})};
        case 'character.prepare':
          if(!dependencies.prepareCharacterBuilder)throw new AgentApiError('ENGINE_UNAVAILABLE','Character Builder preparation is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.prepareCharacterBuilder(request)};
        case 'creator.prepare': case 'creator.subtitle-export.prepare': case 'creator.studio-subtitles.prepare':
          if(request.action==='creator.studio-subtitles.prepare'&&!dependencies.editingEnabled)throw new AgentApiError('ENGINE_UNAVAILABLE','Studio sequence tools are unavailable.');
          if(!dependencies.creator?.executionEnabled||!dependencies.prepareCreator)throw new AgentApiError('ENGINE_UNAVAILABLE','Creator preparation is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.prepareCreator(request)};
        case 'creator.read':
          if(!dependencies.creator)throw new AgentApiError('ENGINE_UNAVAILABLE','Creator recovery is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.creator.read(request)};
        case 'creator.subtitle.read':
          if(!dependencies.creator)throw new AgentApiError('ENGINE_UNAVAILABLE','Subtitle documents are unavailable.');
          return {ok:true,action:request.action,data:await dependencies.creator.readDocument(request)};
        case 'creator.subtitle.edit':
          if(!dependencies.creator)throw new AgentApiError('ENGINE_UNAVAILABLE','Subtitle documents are unavailable.');
          return {ok:true,action:request.action,data:await dependencies.creator.editDocument(request)};
        case 'analysis.prepare':
          if(!dependencies.analysisEnabled||!dependencies.prepareAnalysis)throw new AgentApiError('ENGINE_UNAVAILABLE','Studio analysis is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.prepareAnalysis(request)};
        case 'analysis.read':
          if(!dependencies.readAnalysis)throw new AgentApiError('ENGINE_UNAVAILABLE','Studio analysis results are unavailable.');
          return {ok:true,action:request.action,data:await dependencies.readAnalysis(request.analysisId)};
        case 'pricing.read': case 'pricing.compare': {
          const operation = request.action==='pricing.read' && request.surface==='video'
            ? normalizeVideoOperation(request.modelId,request.mode,request.operation??undefined) : request.operation??undefined;
          if (request.references.some(({ref})=>ref.type==='asset'&&!(ref.kind==='image'?dependencies.attachedImageIds?.includes(ref.assetId):dependencies.attachedMedia?.some(attached=>attached.assetId===ref.assetId&&attached.mediaKind===ref.kind)))) {
            throw new AgentApiError('REFERENCE_INVALID','Attach this saved library media before estimating its use.');
          }
          const service=request.surface==='image' ? generation : dependencies.mediaEnabled && dependencies.factories
            ? dependencies.factories.video(actor,{enabled:dependencies.enabled}) : null;
          if (!service) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio video estimates are unavailable.');
          const selected=studioPricingSourceSelection(actor,request.references,{references:[...dependencies.attachedImageIds??[]],attachments:dependencies.attachedMedia?.filter(ref=>ref.mediaKind!=='image').map(ref=>({type:'asset' as const,assetId:ref.assetId,kind:ref.mediaKind}))});
          const lumaSource = request.surface === 'video' && request.mode === 'extend' && (request.operation === 'luma-extend' || (request.action === 'pricing.read' && request.modelId === 'luma-ray-3-2'))
            ? await studioLumaPricingSource(actor, request.references, { references: [...dependencies.attachedImageIds ?? []], attachments: dependencies.attachedMedia?.filter(ref => ref.mediaKind !== 'image').map(ref => ({ type: 'asset' as const, assetId: ref.assetId, kind: ref.mediaKind })) }) : undefined;
          const fluxSource=operation==='flux-draft-enhance'?await studioFluxPricingSource(actor,request.references,{references:[...dependencies.attachedImageIds??[]],attachments:dependencies.attachedMedia?.filter(ref=>ref.mediaKind!=='image').map(ref=>({type:'asset' as const,assetId:ref.assetId,kind:ref.mediaKind}))}):undefined;
          const scenario={surface:request.surface,mode:request.mode,...(operation ? {operation}:{}),
            settings:conversationSelectionSettings(request.settings),references:selected.references, ...lumaSource,...fluxSource};
          if(request.action==='pricing.compare') {
            const ordinaryEdit = dependencies.clientMessage && request.surface === 'video' && request.mode === 'v2v'
              && !request.filmDurationSec && !operation;
            const comparison={...scenario,prompt:request.prompt,
              ...(request.surface==='video' || request.modelOrder ? {modelOrder:request.modelOrder??'recommended' as const} : {}),
              ...(request.maxPriceCents!=null ? {maxPriceCents:request.maxPriceCents} : {}),
              ...(ordinaryEdit ? {studioEdit:studioEditComparisonPolicy(dependencies.clientMessage!,request.modelOrder??'recommended')} : {}),
              ...(request.baselineModelId?{baselineModelId:request.baselineModelId}:{}),...(request.baselineSettings?{baselineSettings:conversationSelectionSettings(request.baselineSettings)}:{}),...(request.candidateModelIds?{candidateModelIds:request.candidateModelIds}:{})};
            const pricingService={...service,compare:(input:Parameters<typeof service.compare>[0])=>service.compare(input,selected.resolveReferences)};
            return {ok:true,action:request.action,data:request.filmDurationSec?await priceStudioFilm(comparison,request.filmDurationSec,pricingService):await pricingService.compare(comparison)};
          }
          return {ok:true,action:request.action,data:await service.estimate({...scenario,...(operation ? {operation}:{}),...(request.elements ? {elements:request.elements}:{}),engineId:request.modelId,prompt:['h3-relight','ltx23-reframe','flux-draft-enhance'].includes(operation??'')?'':'Studio pricing scenario',outputCount:1},selected.resolveReferences)};
        }
        case 'export.prepare':
          if (!dependencies.editingEnabled || !dependencies.exportsEnabled || !dependencies.prepareExport) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio export tools are unavailable.');
          return {ok: true,action: request.action,data: await dependencies.prepareExport(request)};
        case 'export.read':
          if (!dependencies.editingEnabled || !dependencies.exportsEnabled || !dependencies.readExport) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio export tools are unavailable.');
          return {ok: true,action: request.action,data: await dependencies.readExport(request)};
        case 'project.read': return {ok: true, action: request.action, data: project};
        case 'project.recall':
          if(!dependencies.recallProject)throw new AgentApiError('ENGINE_UNAVAILABLE','Owned task memory is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.recallProject(request.query)};
        case 'timeline.read':
          if (!dependencies.editingEnabled) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio editing tools are unavailable.');
          return {ok: true,action: request.action,data: (await readStudioConversationTimeline(actor)).data};
        case 'timeline.edit':
          if (!dependencies.editingEnabled || !dependencies.editTimeline) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio editing tools are unavailable.');
          return {ok: true,action: request.action,data: await dependencies.editTimeline(request)};
        case 'project.remember': return {ok: true, action: request.action, data: await saveStudioConversationMemory(actor, {revision: request.revision, brief: request.brief, decisions: request.decisions, projectTitle: request.projectTitle})};
        case 'catalog.read': {
          const image = (await generation.catalog()).map(studioVisualCapabilitySummary);
          if (!dependencies.mediaEnabled || !dependencies.factories) return {ok: true, action: request.action, data: image};
          const video = (await dependencies.factories.video(actor, {enabled: dependencies.enabled}).catalog()).map(studioVisualCapabilitySummary);
          const audio = (await dependencies.factories.audio(actor, {enabled: dependencies.enabled}).catalog()).modes
            .filter(entry => entry.variants.some(variant => variant.available))
            .map(studioAudioCapabilitySummary);
          return {ok: true, action: request.action, data: [...image, ...video, ...audio]};
        }
        case 'model.details': {
          const image=(await generation.catalog()).find(candidate=>candidate.engine.id===request.modelId);
          if (image) return {ok: true,action: request.action,data: studioVisualCapabilityDetails(image)};
          if (dependencies.mediaEnabled && dependencies.factories) {
            const video=(await dependencies.factories.video(actor,{enabled: dependencies.enabled}).catalog()).find(candidate=>candidate.engine.id===request.modelId);
            if (video) return {ok: true,action: request.action,data: studioVisualCapabilityDetails(video)};
            const audio=studioAudioCapabilityDetails(await dependencies.factories.audio(actor,{enabled: dependencies.enabled}).catalog(),request.modelId);
            if (audio) return {ok: true,action: request.action,data: audio};
          }
          throw new AgentApiError('ENGINE_UNAVAILABLE','This model is not available in the current Studio catalog. Read catalog_read to choose an executable model.');
        }
        case 'character.list': {
          if (!dependencies.character) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio character tools are unavailable.');
          const {characters,nextCursor} = await dependencies.character.list({name:request.name??undefined,cursor:request.cursor});
          return {ok:true,action:request.action,data:{characters:characters.map(({id,name,lookCount})=>({id,name,lookCount})),nextCursor}};
        }
        case 'character.get': {
          if (!dependencies.character) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio character tools are unavailable.');
          const {id,name,looks,nextLookCursor} = await dependencies.character.get({characterId:request.characterId,lookName:request.lookName??undefined,lookCursor:request.lookCursor});
          return {ok:true,action:request.action,data:{id,name,looks:looks.map(({id,name})=>({id,name})),nextLookCursor}};
        }
        case 'recast.prepare':
          if (!dependencies.mediaEnabled || !dependencies.prepareRecast) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio Recast preparation is unavailable.');
          return {ok:true,action:request.action,data:await dependencies.prepareRecast(request)};
        case 'image.prepare': return {ok: true, action: request.action, data: await dependencies.prepareImage(request)};
        case 'generation.read': return {ok: true, action: request.action, data: await (dependencies.recover ?? generation.recover)(request.quoteId)};
        case 'quote.discard':
          if (!dependencies.discardQuote) throw new AgentApiError('ENGINE_UNAVAILABLE','Studio quote actions are unavailable.');
          return {ok: true,action: request.action,data: await dependencies.discardQuote(request.quoteId)};
        case 'media.read': {
          if (!dependencies.mediaEnabled) throw new AgentApiError('ENGINE_UNAVAILABLE', 'Studio media tools are unavailable.');
          return {ok: true, action: request.action, data: await readStudioProjectMedia(actor)};
        }
        case 'video.prepare': case 'voice.prepare': case 'music.prepare': case 'audio.prepare': {
          if (!dependencies.mediaEnabled || !dependencies.prepareMedia) throw new AgentApiError('ENGINE_UNAVAILABLE', 'Studio media tools are unavailable.');
          return {ok: true, action: request.action, data: await dependencies.prepareMedia(request)} as StudioActionResult;
        }
      }
    } catch (error) {
      // Only an exact single-clip validation failure can be reused across messages.
      // A failed film component does not prove every possible full-film cut impossible.
      if(request.action==='pricing.compare'&&!request.filmDurationSec&&dependencies.referenceFingerprint&&error instanceof AgentApiError
        &&error.nextAction?.type==='generation_comparison'&&error.nextAction.constraintMismatch===true)
        error=new AgentApiError(error.code,error.message,error.retryable,{...error.nextAction,referenceFingerprint:dependencies.referenceFingerprint});
      return {...toAgentApiFailure(error instanceof AgentApiError ? error : new AgentApiError('INTERNAL_ERROR', 'Studio could not complete this action. Resume the saved request.', true)), action: request.action};
    }
  };
}
