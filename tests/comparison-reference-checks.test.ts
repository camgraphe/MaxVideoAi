import test from 'node:test';
import assert from 'node:assert/strict';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { compareGenerationPrices } from '../frontend/src/server/agent-api/generation-price-comparison';
import { resolveGenerationReferencesForActor } from '../frontend/src/server/agent-api/resolve-generation-references';
import { createComparisonReferenceChecks } from '../frontend/src/server/agent-api/comparison-reference-checks';
import { normalizeGenerationComparisonRequest } from '../frontend/src/server/agent-api/generation-normalization';
import type { ResolvedReference } from '../frontend/src/server/agent-api/reference-types';

const oauth = {authMethod:'oauth' as const,userId:'owner',clientId:'client',emailVerified:true};
const studio = {authMethod:'studio-session' as const,userId:'owner',projectId:'film',clientId:null};
const member = {tier:'member' as const,source:'app_receipts_rolling_30d' as const,spent30Cents:0,thresholdCents:0,discountPercent:0};
const facts = {width:1280,height:720,durationSec:5.125,fps:30};
const models = ['happywan','happywan-prime'];
const references = ['a','b','c'].map((letter,i) => ({
  kind:'asset' as const,role:i ? 'reference' as const : 'source' as const,assetId:'ma_'+letter.repeat(32),...(i?{slot:i-1}:{}),
}));
const input = {surface:'video' as const,mode:'v2v' as const,prompt:'Change the background.',settings:{audio:true},references,candidateModelIds:models};
const assets: ResolvedReference[] = references.map((ref,i)=>({
  ...ref, mediaKind:i?'image':'video',mimeType:i?'image/png':'video/mp4',sizeBytes:500000,width:1280,height:720,durationSec:i?null:5,
  storageUrl:'https://cdn.maxvideoai.com/'+i+(i?'.png':'.mp4'),
}));
function fixture(ids = models, source:typeof facts|null = facts, library=assets) {
  const calls = {reads:0, probes:0, prices:new Set<string>()};
  const deps: Parameters<typeof compareGenerationPrices>[2] = {
    listPublicEngines:async()=>ids.map(id=>{
      const entry=getFalEngineById(id)!;
      return {engine:entry.engine, surface:'video', publicModes:entry.engine.modes,modeCaps:Object.fromEntries(entry.modes.map(row=>[row.mode,row.ui]))};
    }),
    resolveMembershipPricing:async()=>member,
    resolveRequestExecutability:()=>({executable:true,reason:'available'}),
    resolveGenerationReferences:async(request,actor)=>resolveGenerationReferencesForActor(request,actor,{
      resolveOwnedReferenceAsset:async(owner,id)=>{
        assert.equal(owner.userId,'owner');
        calls.reads++;
        return library.find(asset=>asset.assetId===id)!;
      },
      happyWanMedia:{video:async()=>assert.fail('No baseline-specific inspection during ownership resolution')},
    }),
    comparisonMedia:{happyWanMedia:{video:async(url,user)=>{
      calls.probes++;
      assert.equal(user,'owner');
      assert.equal(url,assets[0].storageUrl);
      return source;
    }}},
    priceGeneration:async(request,tier,context)=>{
      calls.prices.add(request.engineId);
      if (models.includes(request.engineId)) {
        const video=context?.resolvedReferences?.find(ref=>ref.role==='source');
        assert.equal(video?.fps,30);
        assert.equal(video?.durationSec,5.125);
      }
      return {priceCents:50,currency:'USD',membershipTier:tier,pricingSnapshot:{totalCents:50,currency:'USD',membershipTier:tier}};
    },
  };
  return {deps,calls};
}

for (const actor of [oauth,studio]) test(actor.authMethod+' measures an edit with two guides once, with and without a baseline',async()=>{
  for (const baselineModelId of [undefined,...models]) {
    const {deps,calls}=fixture();
    const result=await compareGenerationPrices({...input,baselineModelId},actor,deps);
    assert.deepEqual(new Set(result.options.map(row=>row.modelId)),new Set(models));
    assert.equal(calls.reads,3);
    assert.equal(calls.probes,1);
    assert.deepEqual(calls.prices,new Set(models));
    assert.equal(assets[0].fps,undefined);
    assert.equal(assets[0].durationSec,5);
  }
});

test('one inspection failure cannot reject a compatible alternative or authorize an unverified edit',async()=>{
  const ids = [...models,'wan-3'];
  const {deps,calls}=fixture(ids,null);
  const result=await compareGenerationPrices({...input,settings:{},references:references.slice(0,1),candidateModelIds:ids,baselineModelId:models[0]},oauth,deps);
  assert.deepEqual(result.options.map(row=>row.modelId),['wan-3']);
  assert.deepEqual([...calls.prices],['wan-3']);
  assert.equal(calls.probes,1);
  assert.equal(result.baseline,null);
  assert.deepEqual(result.unavailable.map(row=>row.code),['REFERENCE_INVALID','REFERENCE_INVALID']);
});

test('invalid fps and missing ownership remain hard stops',async()=>{
  const {deps,calls}=fixture(models,{...facts,fps:12});
  await assert.rejects(compareGenerationPrices(input,oauth,deps),{code:'PARAMETER_INVALID'});
  assert.equal(calls.prices.size,0);
  await assert.rejects(compareGenerationPrices(input,oauth,{...deps,resolveGenerationReferences:async()=>{throw new Error('ownership denied');}}),/ownership denied/);
  assert.equal(calls.probes,1);
});

test('Kling shares measurements across tiers but Flash limits and other models remain independent',async()=>{
  const base=normalizeGenerationComparisonRequest({surface:'video',mode:'v2v',prompt:'An edit',settings:{},engineId:'comparison',references:references.slice(0,1)});
  let calls=0;
  const check=createComparisonReferenceChecks(base,oauth,assets.slice(0,1),{klingV4MediaDependencies:{
    detectVideoMetadataFn:async()=>{calls++;return {...facts,durationSec:24};},
  }});
  assert.equal((await check('kling-v4',undefined))[0].durationSec,24);
  await assert.rejects(check('kling-v4-flash',undefined),{code:'REFERENCE_INVALID'});
  assert.equal((await check('wan-3',undefined))[0].fps,undefined);
  assert.equal(calls,1);
});

test('operation probes reuse exact source facts only for the selected operation, without rewriting shared assets',async()=>{
  const base=normalizeGenerationComparisonRequest({surface:'video',mode:'v2v',prompt:'An edit',settings:{},engineId:'comparison',references:references.slice(0,1)});
  const reads:string[] = [];
  const inspect=async(url:string,operation:string,user:string)=>{
    assert.equal(user,'owner');
    assert.equal(url,assets[0].storageUrl);
    reads.push(operation);
    return {...facts,fps:24,decodedFrameCount:123,constantFrameRate:true,sourceSha256:'e'.repeat(64),sizeBytes:123456,mimeType:'video/mp4' as const,hasAudio:true,kind:'video' as const,videoCodec:'h264',audioCodec:'aac'};
  };
  const lookup=createComparisonReferenceChecks(base,oauth,assets.slice(0,1),{inspectH3Source:inspect,inspectFluxLtxSource:inspect});
  for (const [model,operation] of [['minimax-h3-max','h3-relight'],['minimax-h3-max','h3-recast'],['flux-3','flux-fast-edit'],['ltx-2-3','ltx23-reframe']] as const) {
    const [a,b]=await Promise.all([lookup(model,operation),lookup(model,operation)]);
    assert.equal(a,b);
    assert.equal(a[0].durationSec,facts.durationSec);
    assert.equal(a[0].sourceSha256,'e'.repeat(64));
    assert.equal(a[0].fps,operation.startsWith('h3-')?24:undefined);
  }
  assert.deepEqual(reads,['h3-relight','h3-recast','flux-fast-edit','ltx23-reframe']);
  assert.equal(assets[0].durationSec,5);
  assert.equal(assets[0].sourceSha256,undefined);
});

test('HappyWan does not substitute an approximate duration for a soundtrack and never leaks across comparisons',async()=>{
  const base=normalizeGenerationComparisonRequest({surface:'video',mode:'ref2v',prompt:'A scene',settings:{},engineId:'comparison',references:references.slice(1)});
  const audio:ResolvedReference={...assets[1],mediaKind:'audio',mimeType:'audio/mpeg',storageUrl:'https://fixture.invalid/audio'};
  for (const duration of [6.25,8.5]) {
    let count=0;
    const lookup=createComparisonReferenceChecks(base,oauth,[audio,assets[2]],{happyWanMedia:{audio:async()=>{count++;return duration;}}});
    for (const id of models) assert.equal((await lookup(id,undefined))[0].durationSec,duration);
    assert.equal(count,1);
    assert.equal(audio.durationSec,null);
  }
});

test('one source and six visual guides stay distinct for HappyWan and Prime, even with no baseline',async()=>{
  const guides = Array.from({length:6},(_,slot)=>({...references[1],slot,assetId:'ma_'+String(slot+1).repeat(32)}));
  const owned = [assets[0],...guides.map(g=>({...assets[1],...g,storageUrl:'https://media.maxvideoai.com/user-assets/guide-'+g.slot+'.png'}))];
  const {deps,calls}=fixture(models,facts,owned);
  const result=await compareGenerationPrices({...input,references:[references[0],...guides]},oauth,deps);
  assert.equal(result.options.length,2);
  assert.equal(calls.reads,7);
  assert.equal(calls.probes,1);
  for (const option of result.options) {
    assert.equal(option.referenceCount,7);
    assert.equal(option.references.filter(r=>r.role==='source').length,1);
    assert.deepEqual(option.references.filter(r=>r.role==='reference').map(r=>r.slot),[0,1,2,3,4,5]);
  }
});

test('one incoming video leaves Kling 4 source timing intact while disclosing the Wan 3 default',async()=>{
  const ids=['kling-v4','wan-3'];
  const {deps}=fixture(ids);
  const reference=references[0];
  const result=await compareGenerationPrices({...input,settings:{},references:[reference],candidateModelIds:ids},oauth,
    {...deps,comparisonMedia:{klingV4MediaDependencies:{detectVideoMetadataFn:async()=>facts}}});
  const byModel = Object.fromEntries(result.options.map(option=>[option.modelId,option]));
  assert.equal(byModel['kling-v4'].settings.durationSec,undefined);
  assert.equal(byModel['wan-3'].settings.durationSec,5);
  assert.ok(byModel['wan-3'].defaultedSettings.includes('durationSec'));
});
