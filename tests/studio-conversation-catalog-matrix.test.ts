import assert from 'node:assert/strict';
import test from 'node:test';
import {listFalEngines} from '../frontend/src/config/falEngines';
import {getRuntimeModelById,resolveRuntimeEngineInput} from '../frontend/config/model-runtime';
import {listPublicAgentGenerationEngines,type AgentModelCatalogDeps,type AgentPublicGenerationEngine} from '../frontend/src/server/agent-api/model-catalog';
import {createStudioImageGenerationService,createStudioVideoGenerationService} from '../frontend/src/server/studio/image-generation-service';
import {studioVisualCapabilityDetails,studioVisualCapabilitySummary,studioVisualCatalog} from '../frontend/src/server/studio/conversation-capabilities';
import {imageRequestFromDraft} from '../frontend/src/server/studio/image-conversation-service';
import {studioMediaRequest,type StudioMediaFactories} from '../frontend/src/server/studio/conversation-media-generation';
import {normalizeGenerationRequest} from '../frontend/src/server/agent-api/generation-normalization';
import {requireStudioGenerationRequest} from '../frontend/src/server/agent-api/generation-actor';
import {readGenerationPricing} from '../frontend/src/server/agent-api/generation-pricing-read';
import {recommendAgentModels} from '../frontend/src/server/agent-api/model-recommendations';
import type {CanonicalGenerationRequest} from '../frontend/src/server/agent-api/generation-types';
import type {ResolvedReference} from '../frontend/src/server/agent-api/reference-types';

const actor={authMethod:'studio-session' as const,userId:'catalog-owner',projectId:'catalog-project',clientId:null};
const entries=listFalEngines();
const sourceDeps:AgentModelCatalogDeps={
  listEngines:async()=>entries.map(entry=>entry.engine),
  surfaceByEngineId:id=>entries.find(entry=>entry.id===id)?.category==='image'?'image':'video',
  // Only external runtime readiness is replaced. Publication, lifecycle, modes,
  // schemas, Studio certification and request/quote validation remain real.
  isEngineExecutable:()=>true,isModeExecutable:()=>true,
};
const currentCertified=[
  ...['seedance-2-6','seedance-2-6-flash'].filter(id => getRuntimeModelById(id)?.publication.app.published),
  'gpt-image-2-6-flare','gpt-image-2-6-sunburst','kling-v4-flash','kling-v4-5-preview','kling-image-v4',
  'gemini-omni-flash','gpt-image-2-5-flare','gpt-image-2-5-sunburst','happy-horse-1-1','happywan','happywan-prime','magi-2',
  'kling-3-4k','kling-3-pro','kling-3-standard','kling-o3-4k','kling-o3-pro','kling-o3-standard','kling-v4',
  'luma-ray-3-2','luma-uni-1','luma-uni-1-max','minimax-h3','minimax-hailuo-02-text',
  'nano-banana-3','nano-banana-2-1','nano-banana-lite','nano-banana-pro',
  'seedance-2-0','seedance-2-0-fast','seedance-2-0-mini','seedance-2-5','seedance-2-5-flash','seedream','seedream-5-0-pro','seedream-5-0-flash','seedream-5-5',
  'veo-3-1','veo-3-1-fast','veo-3-1-lite','wan-3','wan-3-prime',
  'kling-3-turbo-pro','kling-3-turbo-standard','minimax-h3-max','ltx-2-5-fast','ltx-2-5-pro','grok-imagine-video-1-5','flux-3','flux-3-draft','flux-3-max',
];
const executableLegacy=['gpt-image-2','happy-horse-1-0','kling-2-5-turbo','kling-2-6-pro','ltx-2-3','ltx-2-3-fast','lumaRay2','lumaRay2_flash','nano-banana','nano-banana-2','wan-2-6'];
const archive=['pika-text-to-video','seedance-1-5-pro','sora-2','sora-2-pro','ltx-2','ltx-2-fast','wan-2-5'];
async function services(deps=sourceDeps) {
  const catalog=await listPublicAgentGenerationEngines(deps);
  const options={enabled:true,prepareDependencies:{listPublicEngines:async()=>catalog}};
  const image=createStudioImageGenerationService(actor,options);
  const video=createStudioVideoGenerationService(actor,options);
  return {image,video,catalog:[...await image.catalog(),...await video.catalog()]};
}

test('Milo catalog ranks current models for the actual mode, retaining named legacy access without recommending it',async()=>{
  const {image,video}=await services();
  const list=studioVisualCatalog((await video.catalog()).reverse());
  const pictures=studioVisualCatalog((await image.catalog()).reverse());
  assert.deepEqual(list.slice(0,3).map(row=>row.modelId),['happywan','seedance-2-5','kling-v4']);
  assert.equal(pictures[0].modelId,'gpt-image-2-6-flare');
  assert.equal(pictures[0].priorityByMode?.t2i,1);
  assert.equal(pictures[0].priorityByMode?.i2i,1);
  const order=(rows: ReturnType<typeof studioVisualCatalog>, mode:string)=>rows.filter(row=>row.priorityByMode?.[mode])
    .sort((a,b)=>a.priorityByMode![mode]-b.priorityByMode![mode]).map(row=>row.modelId);
  assert.deepEqual(order(list,'v2v').slice(0,3),['happywan','happywan-prime','wan-3']);
  assert.equal(order(list,'ref2v')[0],'happywan');
  for(const row of [...pictures,...list]){
    if(row.lifecycle!=='current')assert.equal(row.priorityByMode,undefined);
    for (const mode of Object.keys(row.priorityByMode??{})) assert.ok(row.modes.includes(mode));
  }
  const restricted=await services({...sourceDeps,isEngineExecutable:engine=>engine.id!=='happywan',
    isModeExecutable:(engine,mode)=>engine.id!=='seedance-2-5'||mode==='t2v'});
  const filtered=studioVisualCatalog(await restricted.video.catalog());
  assert.equal(filtered[0].modelId,'seedance-2-5');
  assert.equal(filtered[0].priorityByMode?.t2v,1);
  assert.ok(!order(filtered,'ref2v').includes('seedance-2-5'));
  assert.ok(!filtered.some(row=>row.modelId==='happywan'));
});

test('the real published catalog reaches Studio without the five-model pilot restriction',async()=>{
  const {catalog}=await services();
  assert.deepEqual(catalog.filter(entry=>getRuntimeModelById(entry.engine.id)?.lifecycle==='current').map(entry=>entry.engine.id).sort(),currentCertified.slice().sort());
  assert.deepEqual(catalog.find(entry=>entry.engine.id==='kling-v4')?.publicModes,['t2v','i2v','ref2v','v2v']);
  const preview = catalog.find(entry => entry.engine.id === 'kling-v4-5-preview');
  assert.deepEqual(preview?.publicModes, ['t2v', 'i2v']);
  const details45 = studioVisualCapabilityDetails(preview!);
  assert.equal(details45.maxReferences, 2);
  assert.equal('subjectReferenceAllowance' in details45, false);
  for(const id of [...archive,'seedance-2-0-fast-byteplus'])
    assert.equal(catalog.some(entry=>entry.engine.id===id),false,id);
  assert.deepEqual(catalog.filter(entry=>getRuntimeModelById(entry.engine.id)?.lifecycle==='legacy').map(entry=>entry.engine.id).sort(),executableLegacy.slice().sort(),'Published legacy explicit choices remain executable.');
  for(const candidate of catalog){
    if(candidate.surface==='image')assert.deepEqual(candidate.publicModes,['t2i','i2i'],candidate.engine.id);
    else assert.ok(candidate.publicModes.includes('t2v')&&candidate.publicModes.includes('i2v'),candidate.engine.id);
    const summary=studioVisualCapabilitySummary(candidate);
    assert.deepEqual(summary.modes,candidate.publicModes);
    assert.equal(summary.lifecycle,getRuntimeModelById(candidate.engine.id)?.lifecycle);
    const details=studioVisualCapabilityDetails(candidate);
    assert.notEqual(details.surface,'audio');
    if(details.surface!=='audio')assert.equal(details.lifecycle,summary.lifecycle);
  }
});

test('Studio preserves runtime exclusions and mode-level eligibility instead of copying public availability',async()=>{
  const {catalog}=await services({...sourceDeps,
    isEngineExecutable:engine=>engine.id!=='wan-3-prime',
    isModeExecutable:(engine,mode)=>engine.id!=='veo-3-1'||mode==='t2v',
  });
  assert.equal(catalog.some(entry=>entry.engine.id==='wan-3-prime'),false);
  assert.deepEqual(catalog.find(entry=>entry.engine.id==='veo-3-1')?.publicModes,['t2v']);
  assert.ok(catalog.some(entry=>entry.engine.id==='wan-3'));
});

test('published retirement and legacy aliases survive the Studio integration',async()=>{
  for(const id of archive){
    const model=getRuntimeModelById(id)!;
    assert.equal(model.lifecycle,'deep_legacy',id);
    assert.equal(model.publication.app.published,false,id);
    assert.equal(model.publication.pricing.published,false,id);
    assert.equal(model.publication.model.published,true,id);
  }
  for(const [alias,id] of [['veo-3-fast','veo-3-1-fast'],['veo3fast','veo-3-1-fast'],['pika-image-to-video','pika-text-to-video']])
    assert.equal(resolveRuntimeEngineInput(alias)?.id,id,alias);
});

const assetId='ma_'+'a'.repeat(32);
const source:ResolvedReference={assetId,role:'reference',mediaKind:'image',storageUrl:'https://fixture.invalid/owned.png',mimeType:'image/png',width:1024,height:1024,durationSec:null,sizeBytes:1024,originalName:'owned.png'};
const input={requestId:'123e4567-e89b-42d3-a456-426614174000',message:'A quiet product shot with warm window light',references:[assetId]};
const membership={tier:'member' as const,source:'app_receipts_rolling_30d' as const,spent30Cents:0,thresholdCents:0,discountPercent:0};
function quoteDependencies(catalog:AgentPublicGenerationEngine[]){
  return {
    listPublicEngines:async()=>catalog,
    resolveGenerationReferences:async(request:CanonicalGenerationRequest)=>request.references.map(ref=>({...source,role:ref.role,...('slot' in ref?{slot:ref.slot}:{})})),
    resolveRequestExecutability:()=>({executable:true as const,reason:'available' as const}),
    resolveMembershipPricing:async()=>membership,
    // A fixture tariff, never a current price assertion. The shared quote gate
    // still validates exact settings, references and availability before pricing.
    priceGeneration:async()=>({priceCents:123,currency:'USD',membershipTier:'member' as const,pricingSnapshot:{totalCents:123,currency:'USD',membershipTier:'member'}}),
  };
}

test('direct new video quotes also start at preview size without changing explicit sizes, timing or renewals',async()=>{
  const {image,video}=await services();
  const factories={image:()=>image,video:()=>video,audio:()=>{throw new Error('No audio request');}} as StudioMediaFactories;
  const prepare=async(modelId:string,resolution?:string,renewal=false)=>{
    const request=await studioMediaRequest(actor,{action:'video.prepare',modelId,mode:'t2v',prompt:input.message,aspectRatio:'16:9',
      settings:resolution?[{name:'resolution',value:resolution}]:[],references:[],outputCount:1} as never,
      {...input,references:[],...(renewal?{renewedFromRequestId:input.requestId}:{})},factories,true) as CanonicalGenerationRequest;
    assert.equal(request.engineId,modelId);
    return request.settings;
  };
  for (const [modelId,resolution] of [['happywan','480p'],['seedance-2-5','480p'],['wan-3','480p'],['kling-v4','720p'],['kling-v4-5-preview','480p'],['minimax-h3','480P']]) {
    const initial=await prepare(modelId);
    const exact=await prepare(modelId,resolution);
    assert.deepEqual(initial,exact,modelId);
    assert.equal(initial.resolution,resolution);
    assert.equal((await prepare(modelId,undefined,true)).durationSec,initial.durationSec);
  }
  assert.equal((await prepare('happywan','1080p')).resolution,'1080p');
  assert.equal((await prepare('kling-v4-5-preview')).durationSec, 10);
  assert.equal((await prepare('kling-v4-5-preview','1080p')).resolution, '1080p');
  assert.equal((await prepare('happywan',undefined,true)).resolution,'1080p');
  await assert.rejects(prepare('happywan','999p'),/resolution/);
});

test('Milo preserves the owned opening and closing images and inherits framing on Kling 4.5', async () => {
  const {image, video} = await services();
  const factories = {image: () => image, video: () => video, audio: () => { throw new Error('No audio request'); }} as StudioMediaFactories;
  const ids = [assetId, 'ma_' + 'b'.repeat(32)];
  const references = (['first_frame', 'last_frame'] as const).map((role, index) => ({
    ref: { type: 'asset' as const, assetId: ids[index], kind: 'image' as const }, role,
  }));
  const prepare = (aspectRatio: string | null) => studioMediaRequest(actor, {
    action: 'video.prepare', reply: 'Review the clip.', modelId: 'kling-v4-5-preview', source: null,
    prompt: 'The dancer spins through a doorway and lands on the blue mark.', aspectRatio, references,
  }, { ...input, references: ids }, factories, true, {
    resolveMedia: async (_, ref) => ({
      kind: 'image', url: `https://fixture.invalid/${ref.type === 'asset' ? ref.assetId : ref.outputId}.png`,
      mime: 'image/png', sizeBytes: 1234, originalName: 'frame.png', mediaFacts: { width: 1280, height: 720 },
    }) as never,
  });
  const request = await prepare(null) as CanonicalGenerationRequest;
  assert.equal(request.mode, 'i2v');
  assert.deepEqual(request.settings, { durationSec: 10, resolution: '480p' });
  assert.deepEqual(request.references, references.map(({ref, role}) => ({kind: 'asset', assetId: ref.assetId, role})));
  await assert.rejects(prepare('9:16'), /first image sets the framing/);
});

test('original image and text/first-frame video creation preserve request and quote validation',async t=>{
  const {catalog,image,video}=await services();
  const factories={image:()=>image,video:()=>video,audio:()=>{throw new Error('Audio is outside this matrix');}} as StudioMediaFactories;
  assert.ok(catalog.some(entry=>entry.engine.id==='seedance-2-5'),'Exercise the newly visible current catalog.');
  for(const candidate of catalog){
    const details=studioVisualCapabilityDetails(candidate);
    assert.notEqual(details.surface,'audio');
    if(details.surface==='audio')throw new Error('Expected visual facts');
    // Source-media modes have their complete owned-media matrix in
    // studio-video-catalog-workflows and studio-video-workflows-postgres.
    for(const mode of details.modes.filter(mode=>candidate.surface==='image'||['t2v','i2v'].includes(mode.mode)))await t.test(candidate.engine.id+' '+mode.mode,async()=>{
      const aspectRatio=mode.aspectRatios.includes(candidate.surface==='image'?'1:1':'16:9')?(candidate.surface==='image'?'1:1':'16:9'):mode.aspectRatios[0]??(candidate.surface==='image'?'auto':'16:9');
      const settings=mode.settings.filter(setting=>setting.default!==null&&setting.type!=='multi_prompt'&&!['imageWidth','imageHeight'].includes(setting.key)).map(setting=>({name:setting.key,value:setting.default}));
      settings.push({name:'resolution',value:mode.resolutions[0]});
      if(mode.duration)settings.push({name:'durationSec',value:mode.duration.options?.[0]??mode.duration.range?.min??5});
      // Some modes require one of several inputs (H3 accepts a start OR end frame).
      const reference=mode.references.find(ref=>ref.required&&ref.type==='image')
        ?? mode.references.find(ref=>ref.type==='image'&&mode.referenceRequirement?.alternatives.some(alternative=>
          'type' in alternative&&alternative.type==='image'&&alternative.roles.some(role=>ref.roles.includes(role))));
      const references=reference?[{ref:{type:'asset' as const,assetId,kind:'image' as const},role:reference.roles[0],slot:null}]:[];
      const selection={modelId:candidate.engine.id,mode:mode.mode,prompt:input.message,
        aspectRatio:mode.inheritsSourceFraming ? null : aspectRatio,settings,references,outputCount:1 as const};
      const request=candidate.surface==='image'
        ?imageRequestFromDraft({reply:'Review the selected request.',image:selection} as never,input,catalog)
        :await studioMediaRequest(actor,{action:'video.prepare',...selection} as never,input,factories,true,{
          resolveMedia:async()=>({kind:'image',url:source.storageUrl,mime:'image/png',sizeBytes:source.sizeBytes,originalName:source.originalName,mediaFacts:{width:1024,height:1024}}) as never,
        });
      assert.equal(request.surface,candidate.surface);
      const visual=request as CanonicalGenerationRequest;
      assert.equal(visual.engineId,candidate.engine.id,'Explicit choices must not be replaced.');
      assert.equal(visual.mode,mode.mode);
      assert.deepEqual(normalizeGenerationRequest(visual),visual);
      requireStudioGenerationRequest(visual);
      for(const setting of settings)assert.equal(visual.settings[setting.name],setting.value,'Preserve '+setting.name);
      const quote=await readGenerationPricing(visual,actor,quoteDependencies(catalog));
      assert.equal(quote.pricingSnapshot.engineId,candidate.engine.id);
      assert.equal(quote.pricing.priceCents,123);
      if(candidate.surface==='image'&&mode.resolutions.includes('custom')) {
        const custom={...visual,settings:{...visual.settings,resolution:'custom',imageWidth:1024,imageHeight:768}};
        assert.equal((await readGenerationPricing(custom,actor,quoteDependencies(catalog))).pricing.priceCents,123);
        await assert.rejects(readGenerationPricing({...custom,settings:{...custom.settings,imageWidth:3}},actor,quoteDependencies(catalog)),{code:'PARAMETER_INVALID'});
      }
      await assert.rejects(readGenerationPricing({...visual,settings:{...visual.settings,resolution:'unknown-resolution'}},actor,quoteDependencies(catalog)),{code:'PARAMETER_INVALID'});
      if(reference)await assert.rejects(readGenerationPricing({...visual,references:[]},actor,quoteDependencies(catalog)),{code:'REFERENCE_REQUIRED'});
    });
  }
});

test('Studio preserves Nano Banana 3 transparent mode and the model reference limit', async () => {
  const { catalog } = await services();
  const candidate = catalog.find(({ engine }) => engine.id === 'nano-banana-3');
  assert.ok(candidate);
  const details = studioVisualCapabilityDetails(candidate);
  assert.equal(details.surface, 'image');
  if (details.surface !== 'image') throw new Error('Expected image model details');
  assert.equal(details.maxReferences, 14);
  assert.equal(details.modes.find(mode => mode.mode === 'i2i')?.references[0]?.max, 14);

  const references = Array.from({ length: 15 }, (_, index) => {
    const assetId = `ma_${index.toString(16).padStart(32, '0')}`;
    return { ref: { type: 'asset' as const, assetId, kind: 'image' as const }, role: 'reference' as const };
  });
  const image = {
    prompt: input.message, aspectRatio: '1:1', modelId: 'nano-banana-3', mode: 'i2i' as const,
    settings: [{ name: 'background', value: 'transparent' }, { name: 'resolution', value: '4k' }],
  };
  const attached = { ...input, references: references.map(({ ref }) => ref.assetId) };
  const request = imageRequestFromDraft({ reply: 'Review the edit.', image: { ...image, references: references.slice(0, 14) } }, attached, catalog);
  assert.equal(request.references.length, 14);
  assert.equal(request.settings.background, 'transparent');
  assert.equal(request.settings.outputFormat, undefined);
  assert.equal(request.settings.resolution, '4k');
  assert.throws(() => imageRequestFromDraft({ reply: 'Review the edit.', image: { ...image, references } }, attached, catalog), /Choose at most 14 references/);
});

test('action-specific recommendations preserve exact compatible choices and exclude archived Pika',async context=>{
  context.mock.timers.enable({apis:['Date'],now:new Date('2026-12-09T12:00:00Z')});
  const {catalog,image,video}=await services();
  const deps:AgentModelCatalogDeps={
    ...sourceDeps,listEngines:async()=>catalog.map(entry=>({...entry.engine,modes:entry.publicModes as typeof entry.engine.modes,modeCaps:entry.modeCaps})),
  };
  const imageSuggestions=await recommendAgentModels({surface:'image',mode:'t2i'},deps);
  assert.equal(imageSuggestions.recommendations[0]?.model.id, 'nano-banana-3');
  assert.ok(imageSuggestions.recommendations.every(item=>item.model.lifecycle==='current'));
  const open=await recommendAgentModels({surface:'video',mode:'t2v',aspectRatio:'16:9'},deps);
  assert.ok(open.recommendations.length>0&&open.recommendations.length<=3);
  assert.equal(open.recommendations[0].model.id, 'happywan');
  assert.ok(open.recommendations[0].reasons.includes('MaxVideoAI default for compatible open video requests.'));
  assert.notEqual(open.recommendations[0].model.id,'pika-text-to-video');
  const pika=await recommendAgentModels({id:'pika-text-to-video',surface:'video',mode:'i2v'},deps);
  assert.deepEqual(pika.recommendations,[],'Archived Pika must not become a current recommendation or a substituted model.');
  const fourK=await recommendAgentModels({surface:'video',mode:'t2v',resolution:'4k',preferredModelIds:['seedance-2-5']},deps);
  assert.ok(fourK.recommendations.length>0);
  assert.equal(fourK.recommendations[0].model.id,'seedance-2-5', 'Milo preserves the explicitly preferred model now that it supports 4K.');
  assert.ok(fourK.recommendations[0].model.resolutions.includes('4k'));
  const unavailable=await recommendAgentModels({id:'seedance-2-0-fast-byteplus',surface:'video',mode:'t2v'},deps);
  assert.deepEqual(unavailable.recommendations,[],'An exact unavailable choice must not silently become another model.');
  assert.throws(()=>imageRequestFromDraft({reply:'Review.',image:{prompt:input.message,aspectRatio:'1:1',modelId:'uncertified-image-fixture'}} as never,{...input,references:[]},catalog),{code:'ENGINE_UNAVAILABLE'});
  const factories={image:()=>image,video:()=>video,audio:()=>{throw new Error('Audio is outside this matrix');}} as StudioMediaFactories;
  await assert.rejects(studioMediaRequest(actor,{action:'video.prepare',modelId:'seedance-2-0-fast-byteplus',mode:'t2v',prompt:input.message,aspectRatio:'16:9'} as never,input,factories,true),{code:'ENGINE_UNAVAILABLE'});
  await assert.rejects(studioMediaRequest(actor,{action:'video.prepare',modelId:'wan-3',mode:'fl2v',prompt:input.message,aspectRatio:'16:9',references:[]} as never,input,factories,true),{code:'MODE_UNSUPPORTED'});
});

test('compact discovery finds a current custom-size model whose real preparation retains exact client dimensions',async()=>{
  const {catalog}=await services();
  const candidate=catalog.find(candidate=>candidate.surface==='image'&&getRuntimeModelById(candidate.engine.id)?.lifecycle==='current'
    &&'customImageSize' in studioVisualCapabilitySummary(candidate)&&studioVisualCapabilitySummary(candidate).customImageSize===true);
  assert.ok(candidate,'An exact-size client must be able to discover a compatible current model before spending a model-details call.');
  const details=studioVisualCapabilityDetails(candidate);
  assert.ok(details.surface==='image');
  const mode=details.modes.find(mode=>mode.mode==='t2i');assert.ok(mode);
  assert.ok(mode.resolutions.includes('custom'));
  assert.ok(mode.settings.some(setting=>setting.key==='imageWidth'));
  assert.ok(mode.settings.some(setting=>setting.key==='imageHeight'));
  const request=imageRequestFromDraft({reply:'Review this exact-size image quote.',image:{prompt:'A quiet illustrated phone flyer',aspectRatio:'3:4',modelId:candidate.engine.id,mode:'t2i',settings:[{name:'resolution',value:'custom'},{name:'imageWidth',value:1024},{name:'imageHeight',value:1360}],references:[],outputCount:1}},
    {requestId:'00000000-0000-4000-8000-000000000099',message:'My phone flyer must be exactly1024 by1360 pixels.',references:[]},catalog);
  assert.equal(request.settings.imageWidth,1024);assert.equal(request.settings.imageHeight,1360);assert.equal(request.settings.resolution,'custom');
  const fixed=catalog.find(candidate=>candidate.engine.id==='nano-banana-2');assert.ok(fixed);
  assert.equal(studioVisualCapabilitySummary(fixed).customImageSize,false);
  const video=catalog.find(candidate=>candidate.surface==='video');assert.ok(video);
  assert.equal(studioVisualCapabilitySummary(video).customImageSize,undefined);
});
