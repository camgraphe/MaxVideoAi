import {listFalEngines} from '../../frontend/src/config/falEngines';
import {listPublicAgentGenerationEngines,type AgentPublicGenerationEngine} from '../../frontend/src/server/agent-api/model-catalog';
import {projectAgentModelModeDetails} from '../../frontend/src/server/agent-api/model-details';
import type {CanonicalGenerationRequest} from '../../frontend/src/server/agent-api/generation-types';
import type {ResolvedReference} from '../../frontend/src/server/agent-api/reference-types';
import type {StudioMediaIntent} from '../../frontend/lib/studio/conversation-media-contract';
import {resolveVideoOperationEngine,usesOperationReferenceSettlement} from '../../frontend/lib/video-operation';
import {isLumaRay2EngineId} from '../../frontend/src/lib/luma-ray2';
import {isSeedance26EngineId} from '../../frontend/lib/seedance-model-variants';
import {isHappyWanEngineId} from '../../frontend/lib/happywan';

export const workflowActor={authMethod:'studio-session' as const,userId:'10000000-0000-4000-8000-000000000200',projectId:'workflow-project',clientId:null};
export const workflowAssetIds={image:'ma_'+'1'.repeat(32),video:'ma_'+'2'.repeat(32),audio:'ma_'+'3'.repeat(32)};
export const workflowLastFrameId='ma_'+'5'.repeat(32);
export const workflowLumaVideoId='ma_'+'4'.repeat(32);
export const workflowInput={requestId:'123e4567-e89b-42d3-a456-426614174000',message:'Use these exact owned media.',references:[workflowAssetIds.image,workflowLastFrameId],attachments:[{type:'asset' as const,kind:'video' as const,assetId:workflowLumaVideoId},{type:'asset' as const,kind:'video' as const,assetId:workflowAssetIds.video},{type:'asset' as const,kind:'audio' as const,assetId:workflowAssetIds.audio}]};
export async function workflowCatalog(){const entries=listFalEngines();return(await listPublicAgentGenerationEngines({listEngines:async()=>entries.map(e=>e.engine),surfaceByEngineId:id=>entries.find(e=>e.id===id)?.category==='image'?'image':'video',isEngineExecutable:()=>true,isModeExecutable:()=>true})).filter(e=>e.surface==='video');}
export function workflowReference(kind:ResolvedReference['mediaKind'],role:ResolvedReference['role'],slot?:number,engineId?:string):ResolvedReference {
  const lumaVideo=kind==='video'&&engineId==='luma-ray-3-2';
  const closingImage=kind==='image'&&role==='last_frame';
  const assetId=closingImage?workflowLastFrameId:lumaVideo?workflowLumaVideoId:workflowAssetIds[kind];
  const extension=kind==='image'?'png':kind==='video'?'mp4':'wav';
  const originalName=`${closingImage?'workflow-end':lumaVideo?'luma-workflow':'workflow'}.${extension}`;
  return {assetId,role,mediaKind:kind,...(slot===undefined?{}:{slot}),storageUrl:`https://cdn.maxvideoai.com/${originalName}`,mimeType:kind==='image'?'image/png':kind==='video'?'video/mp4':'audio/wav',width:kind==='audio'?null:1920,height:kind==='audio'?null:1080,durationSec:kind==='image'?null:lumaVideo?5:6,sizeBytes:4096,originalName,
    ...(isHappyWanEngineId(engineId)&&kind==='video'?{fps:24}:{})};
}
export const workflowHappyWanMedia={video:async()=>({width:1920,height:1080,durationSec:6,fps:24})};
export function workflowAction(candidate:AgentPublicGenerationEngine,mode:CanonicalGenerationRequest['mode']):Extract<StudioMediaIntent,{action:'video.prepare'}> {
  const operation=mode==='v2v'?(candidate.engine.id==='minimax-h3-max'?'h3-recast':candidate.engine.id==='flux-3'?'flux-fast-edit':candidate.engine.id==='flux-3-draft'?'flux-draft-enhance':undefined)
    :candidate.engine.id==='ltx-2-3'&&mode==='reframe'?'ltx23-reframe':undefined;
  if(operation){const engine=resolveVideoOperationEngine(candidate.engine,mode as never,operation);candidate={...candidate,engine,modeCaps:engine.modeCaps!};}
  const sourceOperation=usesOperationReferenceSettlement(candidate.engine.id,mode,operation);
  const details=projectAgentModelModeDetails(candidate,mode);
  const pairs: [ResolvedReference['mediaKind'],ResolvedReference['role']][]=mode==='t2v'?[]:mode==='fl2v'?[['image','first_frame'],['image','last_frame']]:mode==='ref2v'?[['image','reference']]:mode==='r2v'?[['video','reference']]:mode==='a2v'?[['audio','source']]:['v2v','extend','retake','reframe'].includes(mode)?[['video','source']]:[['image','first_frame']];
  const settings=details.settings.filter(s=>s.default!==null&&s.type!=='multi_prompt'&&!['durationSec','resolution','aspectRatio','documentUrl','webpageUrl'].includes(s.key)).map(s=>({name:s.key,value:s.default}));
  if(['flux-3-max','flux-3','flux-3-draft'].includes(candidate.engine.id)&&mode==='ref2v')settings.push({name:'keyframeIndexes',value:'0'});
  const derived=mode==='a2v'||mode==='reframe'&&candidate.engine.id!=='luma-ray-3-2'||mode==='v2v'&&isLumaRay2EngineId(candidate.engine.id);
  if(!sourceOperation&&!((isHappyWanEngineId(candidate.engine.id)||isSeedance26EngineId(candidate.engine.id))&&mode==='v2v'))settings.push({name:'durationSec',value:derived?6:details.duration?.options?.[0]??details.duration?.range?.min??5});
  settings.push({name:'resolution',value:mode==='v2v'&&isLumaRay2EngineId(candidate.engine.id)?candidate.engine.resolutions.find(r=>r!=='auto')!:details.resolutions[0]});
  if(details.aspectRatios.length&&!sourceOperation)settings.push({name:'aspectRatio',value:details.aspectRatios.includes('16:9')?'16:9':details.aspectRatios[0]});
  if(operation==='h3-recast')pairs.push(['image','reference']);
  if(sourceOperation)for(let i=settings.length-1;i>=0;i--)if(['durationSec','durationOption','fps','audio','aspectRatio'].includes(settings[i].name))settings.splice(i,1);
  return {operation,action:'video.prepare',reply:'Review this exact media quote.',prompt:operation==='flux-draft-enhance'||operation==='ltx23-reframe'?'':'Continue the cinematic action with restrained motion.',aspectRatio:details.aspectRatios.includes('16:9')?'16:9':null,source:null,modelId:candidate.engine.id,mode:mode as never,settings,outputCount:1,references:pairs.map(([kind,role])=>({ref:{type:'asset',assetId:workflowReference(kind,role,undefined,candidate.engine.id).assetId,kind},role,slot:null}))};
}
export function workflowResolved(request:CanonicalGenerationRequest,action:Extract<StudioMediaIntent,{action:'video.prepare'}>):ResolvedReference[]{return request.references.map(reference=>{
  const selection=action.references!.find(r=>r.ref.type==='asset'&&reference.kind==='asset'&&r.ref.assetId===reference.assetId&&r.role===reference.role)!;
  return workflowReference(selection.ref.kind,reference.role,reference.slot,request.engineId);
});}

// Explicit owned lineage fixture for the new generation-anchor workflow.
export const workflowLumaSource = {
  sourceJobId: 'workflow-luma-source', outputId: 'workflow-luma-source:video:0',
  ownerId: workflowActor.userId, assetId: workflowLumaVideoId,
  originalUrl: workflowReference('video', 'source', undefined, 'luma-ray-3-2').storageUrl,
};
export const workflowLumaSourceRow = {
  owner_id: workflowLumaSource.ownerId, source_job_id: workflowLumaSource.sourceJobId,
  engine_id: 'luma-ray-3-2', surface: 'video', status: 'completed', provider: 'luma_agents_direct',
  provider_job_id: 'private-workflow-generation', attempt_id: 1, attempt_provider: 'luma_agents_direct',
  attempt_model: 'ray-3.2', attempt_status: 'completed', attempt_provider_job_id: 'private-workflow-generation',
  output_id: workflowLumaSource.outputId, output_owner: workflowLumaSource.ownerId, output_status: 'ready',
  original_url: workflowLumaSource.originalUrl, output_url: workflowLumaSource.originalUrl,
  asset_id: workflowLumaSource.assetId, asset_owner: workflowLumaSource.ownerId, asset_status: 'ready',
};


export const workflowDraftSource = {ownerId:workflowActor.userId,jobId:'workflow-draft-source',outputId:'workflow-draft-output',
  providerRequestId:'fixture-draft-request',attemptId:1,provenance:{kind:'provider_attempt' as const},endpoint:'blackforestlabs/flux-3/image-to-video/draft',
  outputUrl:workflowReference('video','source').storageUrl,outputSha256:'a'.repeat(64),cacheUrl:'https://v3.fal.media/cache.bin',
  cacheIdentity:'b'.repeat(64),providerVideoUrl:'https://v3.fal.media/draft.mp4',durationSec:10.041667,fps:24,decodedFrameCount:241,
  fingerprint:'c'.repeat(64),expiresAt:null,invalidatedAt:null};
