import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { registerCompareGenerationPricesTool } from '../frontend/src/server/mcp/tools/compare-generation-prices';
import { studioCurrentComparisonReply } from '../frontend/src/server/studio/conversation-current-comparison-reply';
import assert from "node:assert/strict";
import test from "node:test";
import { getFalEngineById } from "../frontend/src/config/falEngines";
import { compareGenerationPrices, type GenerationPriceComparison } from "../frontend/src/server/agent-api/generation-price-comparison";
import type { GenerationPricingReadDependencies } from "../frontend/src/server/agent-api/generation-pricing-read";
import type { AgentPublicGenerationEngine } from "../frontend/src/server/agent-api/model-catalog";

const actor = {
  authMethod: "studio-session" as const,
  userId: "owner",
  projectId: "project",
  clientId: null,
};
const membership = {
  tier: "member" as const,
  source: "app_receipts_rolling_30d" as const,
  spent30Cents: 0,
  thresholdCents: 0,
  discountPercent: 0,
};
function candidate(id: string): AgentPublicGenerationEngine {
  const entry = getFalEngineById(id)!;
  return {
    engine: entry.engine,
    surface: "video",
    publicModes: entry.engine.modes,
    modeCaps: Object.fromEntries(
      entry.modes.map((mode) => [mode.mode, mode.ui]),
    ),
  };
}
const ids = [
  "minimax-h3",
  "minimax-h3-max",
  "wan-3",
  "wan-3-prime",
  "seedance-2-5",
];

test('a bounded whole-film mismatch keeps the longest component durations visible instead of the first short models only',async()=>{
  const choices=['ltx-2-5-pro','veo-3-1','veo-3-1-fast','veo-3-1-lite','kling-3-pro','kling-3-standard','kling-o3-pro','kling-o3-standard','seedance-2-5','wan-3','ltx-2-5-fast'];
  await assert.rejects(compareGenerationPrices({surface:'video',mode:'t2v',prompt:'A full one-minute film',settings:{durationSec:60},references:[],candidateModelIds:choices},actor,dependencies({listPublicEngines:async()=>choices.map(candidate)})),(error:any)=>{
    const diagnostic=error.nextAction;
    assert.equal(diagnostic.durationMismatch,true);assert.equal(diagnostic.modelsTruncated,true);assert.equal(diagnostic.models.length,8);
    assert.ok(diagnostic.models.some((model:any)=>model.modelId==='seedance-2-5'&&model.duration.options.includes(30)));
    assert.ok(diagnostic.models.some((model:any)=>model.modelId==='ltx-2-5-fast'&&model.duration.options.includes(20)));
    return true;
  });
});
const prices: Record<string, number> = {
  "minimax-h3": 94,
  "minimax-h3-max": 125,
  "wan-3": 156,
  "wan-3-prime": 219,
  "seedance-2-5": 694,
};
function dependencies(
  overrides: Partial<Parameters<typeof compareGenerationPrices>[2]> = {},
): Parameters<typeof compareGenerationPrices>[2] {
  return {
    listPublicEngines: async () => ids.map(candidate),
    resolveMembershipPricing: async () => membership,
    resolveRequestExecutability: () => ({
      executable: true,
      reason: "available",
    }),
    priceGeneration: async (request, tier) => ({
      priceCents: prices[request.engineId],
      currency: "USD",
      membershipTier: tier,
      pricingSnapshot: {
        totalCents: prices[request.engineId],
        currency: "USD",
        membershipTier: tier,
      },
    }),
    ...overrides,
  };
}
const input = {
  surface: "video" as const,
  mode: "t2v" as const,
  prompt: "A puppet sings and waves her arms",
  settings: { durationSec: 12 },
  references: [],
};

type PriceRequest = Parameters<GenerationPricingReadDependencies['priceGeneration']>[0];
function verifiedPrice(amountFor: (request: PriceRequest) => number, currencyFor: (request: PriceRequest) => string = () => 'USD'): GenerationPricingReadDependencies['priceGeneration'] {
  return async (request, membershipTier) => {
    const priceCents = amountFor(request);
    const currency = currencyFor(request);
    return {priceCents, currency, membershipTier, pricingSnapshot: {totalCents: priceCents, currency, membershipTier}};
  };
}

test('Studio leads with eligible Create picks at verified entry prices and keeps explicit resolution and model choices',async()=>{
  const current=['kling-v4-flash','minimax-h3','wan-3','happywan-prime','kling-v4','seedance-2-5','happywan'];
  const deps=dependencies({
    listPublicEngines:async()=>current.map(candidate),
    priceGeneration:verifiedPrice(request=>(request.engineId==='minimax-h3'?1:20)+({ '480p': 1, '720p': 30, '1080p': 70, '4k': 350 }[String(request.settings.resolution)]??100)),
  });
  const scenario={...input,settings:{durationSec:6},modelOrder:'recommended' as const};
  const result=await compareGenerationPrices(scenario,actor,deps);
  assert.deepEqual(result.options.map(row=>row.modelId),['happywan','seedance-2-5','kling-v4']);
  const choices=await compareGenerationPrices({...scenario,candidateModelIds:['seedance-2-5','kling-v4-flash']},actor,deps);
  assert.deepEqual(choices.options.map(row=>row.modelId),['seedance-2-5','kling-v4-flash']);
  const first=choices.options[0];
  assert.equal(first.settings.resolution,'480p');
  assert.equal(first.price.amountCents,21);
  assert.ok(first.resolutionOptions?.some(row=>row.resolution==='4k'));
  const show=(data:GenerationPriceComparison)=>studioCurrentComparisonReply({action:'pricing.compare',...scenario,settings:[],outputCount:1,
    baselineModelId:null,baselineSettings:null,candidateModelIds:null} as never,{ok:true,action:'pricing.compare',data},0,'fr').reply!;
  const reply=show({...choices,options:[first]});
  assert.match(reply,/\$0\.21.*6s.*480p/);
  assert.match(reply,/mouvement et le cadrage/);
  assert.doesNotMatch(reply,/1080p|4k|\$3\.70/i);
  for(const resolution of ['1080p','4k']){
    const exact=await compareGenerationPrices({...scenario,candidateModelIds:['seedance-2-5'],settings:{durationSec:6,resolution}},actor,deps);
    assert.equal(exact.options[0].settings.resolution,resolution);
    assert.ok(show(exact).includes(resolution));
    assert.doesNotMatch(show(exact),/480p/);
  }
});

test('open Studio discovery does not pitch a costly 4K fallback after lower price lookups fail',async()=>{
  const deps=dependencies({
    listPublicEngines:async()=>['happywan','kling-v4'].map(candidate),
    priceGeneration:verifiedPrice(request=>{
      if(request.engineId==='kling-v4'){
        if(request.settings.resolution!=='4k')throw Error('missing base tariff');
        return 495;
      }
      return request.settings.resolution==='480p'?48:192;
    }),
  });
  const scenario={...input,settings:{durationSec:6,aspectRatio:'16:9',audio:true},modelOrder:'recommended' as const};
  const read=async(request:Parameters<typeof compareGenerationPrices>[0])=>(await compareGenerationPrices(request,actor,deps)).options.map(row=>[row.modelId,row.settings.resolution]);
  assert.deepEqual(await read(scenario),[['happywan','480p']]);
  assert.deepEqual(await read({...scenario,candidateModelIds:['kling-v4']}),[['kling-v4','4k']]);
  assert.deepEqual(await read({...scenario,settings:{...scenario.settings,resolution:'4k'}}),[['kling-v4','4k']]);
  assert.deepEqual(await read({...scenario,includeAllModels:true}),[['happywan','480p'],['kling-v4','4k']]);
});

test('open video resolution reads each executable ordinary setup and favors detail on an equal customer price', async () => {
  const calls: PriceRequest[] = [];
  const deps = dependencies({
    listPublicEngines: async () => [candidate('seedance-2-5')],
    priceGeneration: verifiedPrice(request => {
      calls.push(request);
      const resolution = String(request.settings.resolution);
      if (resolution === '4k') throw new Error('Tariff unavailable');
      return resolution === '480p' ? 100 : 75;
    }),
  });
  const scenario = {...input, settings: {durationSec: 6, aspectRatio: '9:16', audio: false}};
  const result = await compareGenerationPrices(scenario, actor, deps);
  assert.deepEqual(calls.map(request => request.settings.resolution), ['480p', '720p', '1080p', '4k']);
  assert.ok(calls.every(request => request.engineId === 'seedance-2-5' && !request.seedanceWorkflow
    && request.settings.durationSec === 6 && request.settings.aspectRatio === '9:16' && request.settings.audio === false));
  const [primary] = result.options;
  assert.equal(primary.settings.resolution, '1080p');
  assert.equal(primary.price.amountCents, 75);
  assert.ok(primary.defaultedSettings.includes('resolution'));
  assert.deepEqual(primary.resolutionOptions?.map(other => [other.resolution, other.price.amountCents]), [['720p', 75], ['480p', 100]]);
  assert.deepEqual(result.unavailable, []);

  calls.length = 0;
  const fixed = await compareGenerationPrices({...scenario, settings: {...scenario.settings, resolution: '480p'}}, actor, deps);
  assert.deepEqual(calls.map(request => request.settings.resolution), ['480p']);
  assert.equal(fixed.options[0].price.amountCents, 100);
  assert.equal(fixed.options[0].resolutionOptions, undefined);
  assert.ok(!fixed.options[0].defaultedSettings.includes('resolution'));
  await assert.rejects(compareGenerationPrices({...scenario, settings: {...scenario.settings, resolution: '4k'}}, actor, deps),
    (error: any) => error.nextAction.priceLookupRejected === true && !error.nextAction.constraintMismatch);
});

test('a failed readiness check skips its tariff, and an unavailable tariff cannot replace an executable lower resolution', async () => {
  const calls: string[] = [];
  const result = await compareGenerationPrices({...input, settings: {durationSec: 6}, candidateModelIds: ['seedance-2-5']}, actor, dependencies({
    resolveRequestExecutability: request => ({executable: request.settings.resolution !== '1080p', reason: 'available'}),
    priceGeneration: verifiedPrice(request => {
      const value = String(request.settings.resolution);
      calls.push(value);
      if (value === '720p') throw new Error('Tariff unavailable');
      return value === '480p' ? 45 : 320;
    }),
  }));
  assert.deepEqual(calls, ['480p', '720p', '4k']);
  assert.deepEqual(result.options.map(option => [option.settings.resolution, option.price.amountCents]), [['480p', 45]]);
  assert.deepEqual(result.options[0].resolutionOptions?.map(other => [other.resolution, other.price.amountCents]), [['4k', 320]]);
});

test('open-resolution comparison shares its catalog and membership snapshot and bounds concurrent customer reads', async () => {
  let catalogReads = 0, membershipReads = 0, active = 0, highest = 0, total = 0;
  const price = verifiedPrice(request => prices[request.engineId]);
  await compareGenerationPrices(input, actor, dependencies({
    listPublicEngines: async () => { catalogReads++; return ids.map(candidate); },
    resolveMembershipPricing: async () => { membershipReads++; return membership; },
    priceGeneration: async (...args) => {
      active++;
      highest = Math.max(highest, active);
      total++;
      try {
        await new Promise<void>(resolve => setImmediate(resolve));
        return await price(...args);
      } finally { active--; }
    },
  }));
  assert.equal(catalogReads, 1);
  assert.equal(membershipReads, 1);
  assert.ok(total > ids.length);
  assert.ok(highest > 1 && highest <= 4);
});

test('each validated model keeps its own cheapest setup while model choice follows creative or explicit budget intent', async () => {
  const requested = ['seedance-2-5', 'wan-3-prime', 'wan-3', 'minimax-h3', 'minimax-h3-max'];
  const deps = dependencies({
    listPublicEngines: async () => [...ids, 'happywan'].map(candidate),
    priceGeneration: verifiedPrice((request) => request.engineId === 'happywan' ? 192 : prices[request.engineId]),
  });
  const recommend = (candidateModelIds?: string[], maxPriceCents?: number) =>
    compareGenerationPrices({...input, modelOrder: 'recommended', candidateModelIds, maxPriceCents}, actor, deps);
  const shortlist = await recommend(requested);
  assert.deepEqual(shortlist.options.map(option => option.modelId), requested.slice(0, 3));
  assert.deepEqual((await recommend()).options.map(option => option.modelId),
    ['happywan', 'seedance-2-5', 'wan-3'], 'current Create recommendations');
  assert.deepEqual((await recommend(requested, 156)).options.map(option => option.modelId), ['wan-3','minimax-h3','minimax-h3-max']);
  const cheapest = await compareGenerationPrices({...input, modelOrder: 'lowest_price', candidateModelIds: requested}, actor, deps);
  assert.deepEqual(cheapest.options.map(option => option.modelId), ['wan-3', 'wan-3-prime']);
  assert.equal(cheapest.comparisonAssumptions?.fps, 30, '24 fps models cannot establish a cheaper price for the selected 30 fps scenario');
  assert.deepEqual((await compareGenerationPrices({...input, modelOrder: 'recommended', includeAllModels: true, candidateModelIds: requested}, actor, deps)).options.map(option => option.modelId), requested);
  assert.deepEqual((await recommend(requested, 0)).options, []);
  await assert.rejects(recommend(requested, -1), {code: 'PARAMETER_INVALID'});
});

for (const mismatch of ['audio', 'aspectRatio'] as const) test(`cross-model minimum uses a common resolution and excludes an incompatible ${mismatch} default`, async () => {
  const models = ['wan-3', 'wan-3-prime', 'seedance-2-5'];
  const deps = dependencies({
    listPublicEngines: async () => models.map(id => {
      const entry = candidate(id);
      const competing = id === 'seedance-2-5';
      const silent = competing && mismatch === 'audio';
      const modeCaps = {...entry.modeCaps.t2v, fps: 30, audioToggle: !silent,
        aspectRatio: competing && mismatch === 'aspectRatio' ? ['9:16' as const] : ['16:9' as const],
        resolution: id === 'wan-3' ? ['480p' as const, '720p' as const, '1080p' as const] : ['720p' as const, '1080p' as const]};
      return {...entry, engine: {...entry.engine, audio: !silent}, modeCaps: {...entry.modeCaps, t2v: modeCaps}};
    }),
    priceGeneration: verifiedPrice(request => {
      if (request.engineId === 'seedance-2-5') return 2;
      if (request.settings.resolution === '480p') return 10;
      return (request.engineId === 'wan-3' ? 50 : 30) + (request.settings.resolution === '1080p' ? 100 : 0);
    }),
  });
  const result = await compareGenerationPrices({...input, modelOrder: 'lowest_price', settings: {durationSec: 6}}, actor, deps);
  assert.deepEqual(result.comparisonAssumptions, {resolution: '720p', aspectRatio: '16:9', durationSec: 6, audio: true, fps: 30});
  assert.deepEqual(result.options.map(option => [option.modelId, option.settings.resolution, option.price.amountCents]),
    [['wan-3-prime', '720p', 30], ['wan-3', '720p', 50]]);
  assert.ok(result.options[1].resolutionOptions?.some(other => other.resolution === '480p' && other.price.amountCents === 10));
  const original = await compareGenerationPrices({...input, modelOrder: 'lowest_price', settings: {durationSec: 6},
    baselineModelId: 'wan-3', baselineSettings: {durationSec: 6, resolution: '1080p', aspectRatio: '16:9'}}, actor, deps);
  assert.equal(original.comparisonAssumptions?.resolution, '1080p');
  assert.equal(original.options[0].savings?.amountCents, 20, 'savings use the actual compared resolution');
});

test('a budget admits only verified USD prices and alternatives, preserving the named original above the ceiling', async () => {
  const scenarios = ['wan-3', 'seedance-2-5'];
  const request = {...input, settings: {durationSec: 6}, baselineModelId: 'wan-3', baselineSettings: {durationSec: 6, resolution: '1080p'},
    candidateModelIds: scenarios, modelOrder: 'recommended' as const, maxPriceCents: 90};
  const result = await compareGenerationPrices(request, actor, dependencies({
    listPublicEngines: async () => scenarios.map(candidate),
    priceGeneration: verifiedPrice(scenario => {
      const tier = scenario.settings.resolution;
      return tier === '480p' ? 10 : tier === '720p' ? 90 : 140;
    }, scenario => scenario.engineId === 'seedance-2-5' || scenario.settings.resolution === '480p' ? 'EUR' : 'USD'),
  }));
  assert.equal(result.comparisonCurrency, 'USD');
  assert.deepEqual(result.options.map(option => [option.modelId, option.settings.resolution, option.price.amountCents]), [['wan-3', '720p', 90]]);
  assert.equal(result.options[0].resolutionOptions, undefined);
  assert.deepEqual(result.excludedCurrencies, scenarios.slice().sort().map(modelId => ({modelId, currency: 'EUR'})));
  assert.equal(result.baseline?.settings.resolution, '1080p');
  assert.equal(result.baseline?.price.amountCents, 140);
  assert.equal(result.options[0].savings?.amountCents, 50);
  assert.equal(result.options[0].savings?.configurationDiffers, true);
});

for (const baseline of [false,true]) test(`reference comparisons preserve authored order across ordered and unordered candidates, baseline=${baseline}`,async()=>{
  const references=['z','a','b'].map((assetId,slot)=>({kind:'asset' as const,assetId,role:'reference' as const,slot}));
  const priced:import('../frontend/src/server/agent-api/generation-types').CanonicalGenerationRequest[]=[];
  const result=await compareGenerationPrices({...input,mode:'ref2v',settings:{durationSec:10,resolution:'720p',aspectRatio:'16:9',audio:true},references,
    candidateModelIds:['flux-3-max','wan-3'],...(baseline?{baselineModelId:'flux-3-max',baselineSettings:{durationSec:10,resolution:'720p',aspectRatio:'16:9',audio:true,keyframeIndexes:'0,120,216'}}:{})},actor,dependencies({
    listPublicEngines:async()=>['flux-3-max','wan-3'].map(candidate),
    resolveGenerationReferences:async request=>request.references.map(ref=>({assetId:ref.kind==='asset'?ref.assetId:'unexpected',role:ref.role,slot:ref.slot,mediaKind:'image',storageUrl:'https://cdn.maxvideoai.com/reference.png',mimeType:'image/png',width:1280,height:720,durationSec:null,sizeBytes:1024})),
    priceGeneration:async(request,tier)=>{priced.push(request);const amount=request.engineId==='wan-3'?90:300;return {priceCents:amount,currency:'USD',membershipTier:tier,pricingSnapshot:{totalCents:amount,currency:'USD',membershipTier:tier}};},
  }));
  assert.deepEqual(result.options.map(option=>option.modelId),['wan-3']);
  assert.deepEqual(priced.find(request=>request.engineId==='wan-3')?.references,['a','b','z'].map(assetId=>({kind:'asset',assetId,role:'reference'})));
  if(baseline){assert.equal(result.baseline?.modelId,'flux-3-max');assert.deepEqual(result.baseline?.references,references);assert.equal(result.options[0].savings?.amountCents,210);}
  else assert.equal(result.baseline,null);
  assert.ok(result.unavailable.some(option=>option.modelId==='flux-3-max'&&option.code==='PARAMETER_INVALID'),'Missing required keyframes are an incompatible candidate, not an internal failure.');
  assert.deepEqual(references.map(ref=>ref.slot),[0,1,2]);
});

test('a rejected image-to-video selection returns exact role and parameter facts for a bounded correction',async()=>{
  await assert.rejects(compareGenerationPrices({...input,mode:'i2v',candidateModelIds:['seedance-2-5'],references:[{kind:'asset',assetId:'frame',role:'reference'}]},actor,dependencies({
    resolveGenerationReferences:async()=>[{assetId:'frame',role:'reference',mediaKind:'image',storageUrl:'https://private.test/secret',mimeType:'image/png',width:1280,height:720}],
  })),(error:any)=>{
    assert.equal(error.nextAction.durationMismatch,false);
    const model=error.nextAction.models[0];
    assert.ok(model.references.some((ref:any)=>ref.roles.includes('first_frame')));
    assert.ok(Array.isArray(model.settings));
    assert.equal(error.nextAction.constraintMismatch,true,'a canonical validation rejection is reusable negative evidence');
    assert.doesNotMatch(JSON.stringify(error.nextAction),/private|secret|storageUrl/);
    return true;
  });
});

test('pricing outages are not cached as a proven incompatible input',async()=>{
  const {AgentApiError}=await import('../frontend/src/server/agent-api/errors');
  await assert.rejects(compareGenerationPrices({...input,candidateModelIds:['seedance-2-5']},actor,dependencies({priceGeneration:async()=>{throw new AgentApiError('ENGINE_UNAVAILABLE','Pricing unavailable',true);}})),(error:any)=>{
    assert.equal(error.nextAction.constraintMismatch,false);
    assert.equal(error.nextAction.priceLookupRejected,true);
    assert.match(error.message,/pricing lookup/i);
    return true;
  });
});

test("a one-minute single-output comparison reports live clip durations without pricing a shorter substitute", async () => {
  let priced = 0;
  await assert.rejects(compareGenerationPrices(
    { ...input, settings: { durationSec: 60, audio: true } }, actor,
    dependencies({listPublicEngines: async () => [candidate('ltx-2-5-pro')],
      priceGeneration: async () => { priced++; throw new Error('Unsupported duration must not be priced.'); }}),
  ), error => {
    const failure = error as {code: string; message: string; nextAction: Record<string, any>};
    assert.equal(failure.code, 'PARAMETER_INVALID');
    assert.equal(failure.nextAction?.type, 'generation_comparison');
    assert.equal(failure.nextAction?.reason, 'no_matching_scenario');
    assert.equal(failure.nextAction?.requestedDurationSec, 60);
    assert.equal(failure.nextAction?.durationMismatch, true);
    assert.equal(failure.nextAction?.models[0].modelId, 'ltx-2-5-pro');
    assert.equal(failure.nextAction?.models[0].mode, 't2v');
    assert.equal(failure.nextAction?.models[0].durationPolicy, 'requested');
    assert.deepEqual(failure.nextAction?.models[0].duration, {options: [6, 8, 10], range: null});
    assert.equal(failure.nextAction?.models[0].audio, 'optional');
    assert.deepEqual(failure.nextAction?.models[0].resolutions, ['720p', '1080p']);
    assert.match(failure.message, /single|one.*clip/i);
    assert.match(failure.message, /60/);
    assert.doesNotMatch(JSON.stringify(failure.nextAction), /"(?:prompt|quoteId|price|wallet|storageUrl)"/);
    return true;
  });
  assert.equal(priced, 0);
});

test('a missing image does not hide an incompatible Luma loop setting from comparison', async () => {
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  const model = 'luma-ray-3-2';
  await assert.rejects(compareGenerationPrices({
    ...input, mode:'i2v', candidateModelIds:[model],
    settings:{durationSec:10, resolution:'720p', aspectRatio:'16:9', loop:true},
  }, owner, dependencies({listPublicEngines:async () => [candidate(model)]})), (error: unknown) => {
    assert.ok(error instanceof Error);
    const failure = error as Error & {code: string; nextAction: Record<string, unknown>};
    assert.equal(failure.code, 'PARAMETER_INVALID');
    assert.deepEqual(failure.nextAction.validationFailures, [
      {modelId: model, code:'PARAMETER_INVALID', field:'loop', reason:'parameter_invalid'},
    ]);
    return true;
  });
});

test('comparison rejects a Luma duration incompatible with an image even before the image is supplied', async () => {
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  const model = 'luma-ray-3-2';
  await assert.rejects(compareGenerationPrices({
    ...input, mode:'i2v', candidateModelIds:[model],
    settings:{durationSec:10, resolution:'720p', aspectRatio:'16:9'},
  }, owner, dependencies({listPublicEngines:async () => [candidate(model)]})), (error: unknown) => {
    assert.ok(error instanceof Error);
    const failure = error as Error & {code: string; nextAction: Record<string, unknown>};
    assert.equal(failure.code, 'PARAMETER_INVALID');
    assert.deepEqual(failure.nextAction.validationFailures, [
      {modelId: model, code:'PARAMETER_INVALID', field:'durationSec', reason:'parameter_invalid'},
    ]);
    return true;
  });
});

test('a remaining HDR resolution can request the frame when the user left resolution open', async () => {
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  const model = 'luma-ray-3-2';
  const settings = {durationSec:5, aspectRatio:'16:9', hdr:true};
  const scenario = {...input, mode:'i2v' as const, settings, candidateModelIds:[model]};
  const deps = dependencies({listPublicEngines:async () => [candidate(model)]});
  await assert.rejects(compareGenerationPrices(scenario, owner, deps), {code:'REFERENCE_REQUIRED'});
  await assert.rejects(compareGenerationPrices({
    ...scenario, settings:{...settings, resolution:'540p'},
  }, owner, deps), {code:'PARAMETER_INVALID'});
});

test("a sound mismatch is not diagnosed as an unsupported duration", async () => {
  await assert.rejects(compareGenerationPrices(
    {...input, settings: {durationSec: 12, audio: false}, candidateModelIds: ['minimax-h3']}, actor, dependencies(),
  ), error => {
    const failure = error as {nextAction: Record<string, any>};
    assert.equal(failure.nextAction?.durationMismatch, false);
    assert.equal(failure.nextAction?.models[0].audio, 'always_generated');
    assert.deepEqual(failure.nextAction?.validationFailures.map((item: {field: string}) => item.field), ['audio']);
    return true;
  });
});

test("comparison offers three distinct current prices, preserves a repriced baseline and creates no quote", async () => {
  const result = await compareGenerationPrices(
    { ...input, baselineModelId: "seedance-2-5" },
    actor,
    dependencies(),
  );
  assert.equal(result.options.length, 3);
  assert.equal(
    new Set(result.options.map((option) => option.price.amountCents)).size,
    3,
  );
  assert.equal(result.options[0].modelId, "minimax-h3");
  assert.equal(result.baseline?.price.amountCents, 694);
  assert.equal(result.options[0].savings?.amountCents, 600);
  assert.equal(
    result.options[0].savings?.configurationDiffers,
    true,
    "768P and 720p are disclosed as different presets",
  );
  assert.equal(result.quoteRequired, true);
  assert.doesNotMatch(
    JSON.stringify(result),
    /"(?:quoteId|balance|providerCost|pricingSnapshot|storageUrl)"/,
  );
  const updated = await compareGenerationPrices(
    { ...input, baselineModelId: "seedance-2-5" },
    actor,
    dependencies({
      priceGeneration: async (request, tier) => {
        const amount =
          request.engineId === "seedance-2-5" ? 800 : prices[request.engineId];
        return {
          priceCents: amount,
          currency: "USD",
          membershipTier: tier,
          pricingSnapshot: {
            totalCents: amount,
            currency: "USD",
            membershipTier: tier,
          },
        };
      },
    }),
  );
  assert.equal(updated.options[0].savings?.amountCents, 706);
});

test("explicit resolution, audio and duration constraints filter before shortlisting, never relax to get three", async () => {
  const result = await compareGenerationPrices(
    {
      ...input,
      settings: { durationSec: 12, resolution: "720p", audio: true },
    },
    actor,
    dependencies(),
  );
  assert.ok(result.options.length > 0);
  assert.ok(
    result.options.every(
      (option) =>
        option.settings.resolution === "720p" &&
        option.settings.durationSec === 12,
    ),
  );
  assert.ok(
    result.options.every((option) => !option.modelId.startsWith("minimax")),
  );
  const few = await compareGenerationPrices(
    {
      ...input,
      candidateModelIds: ["wan-3", "minimax-h3"],
      settings: { durationSec: 12, resolution: "720p" },
    },
    actor,
    dependencies(),
  );
  assert.deepEqual(
    few.options.map((option) => option.modelId),
    ["wan-3"],
  );
  await assert.rejects(
    compareGenerationPrices(
      { ...input, settings: { durationSec: 1000 } },
      actor,
      dependencies(),
    ),
    { code: "PARAMETER_INVALID" },
  );
});

test("always-generated audio satisfies sound requirement but cannot satisfy a silent requirement", async () => {
  const withSound = await compareGenerationPrices(
    {
      ...input,
      candidateModelIds: ["minimax-h3"],
      settings: { durationSec: 12, audio: true },
    },
    actor,
    dependencies(),
  );
  assert.equal(withSound.options[0].audio, "always_generated");
  assert.equal(
    withSound.options[0].settings.audio,
    undefined,
    "fixed audio has no invented toggle",
  );
  await assert.rejects(
    compareGenerationPrices(
      {
        ...input,
        candidateModelIds: ["minimax-h3"],
        settings: { durationSec: 12, audio: false },
      },
      actor,
      dependencies(),
    ),
    { code: "PARAMETER_INVALID" },
  );
});

test("reference combinations and metadata are checked by canonical validation before pricing", async () => {
  const references = [
    { kind: "asset" as const, assetId: "image", role: "reference" as const },
    { kind: "asset" as const, assetId: "sound", role: "reference" as const },
  ];
  let priced = 0;
  const result = await compareGenerationPrices(
    { ...input, mode: "ref2v", references },
    actor,
    dependencies({
      resolveGenerationReferences: async () => [
        {
          assetId: "image",
          mediaKind: "image",
          role: "reference",
          storageUrl: "https://owned.example/image.png",
          mimeType: "image/png",
          width: 1072,
          height: 1959,
        },
        {
          assetId: "sound",
          mediaKind: "audio",
          role: "reference",
          storageUrl: "https://owned.example/sound.mp3",
          sizeBytes: 165973,
          mimeType: "audio/mpeg",
          durationSec: 10,
        },
      ],
      priceGeneration: async (request, tier) => {
        priced++;
        assert.ok(
          ["wan-3", "wan-3-prime", "seedance-2-5"].includes(request.engineId),
        );
        return {
          priceCents: prices[request.engineId],
          currency: "USD",
          membershipTier: tier,
          pricingSnapshot: {
            totalCents: prices[request.engineId],
            currency: "USD",
            membershipTier: tier,
          },
        };
      },
    }),
  );
  assert.ok(result.options.length > 0);
  assert.ok(result.options.every((option) => option.referenceCount === 2));
  assert.ok(priced > 0);
});

test("unavailable or malformed prices never become cheap options; missing baseline yields no savings", async () => {
  const result = await compareGenerationPrices(
    { ...input, baselineModelId: "seedance-2-5" },
    actor,
    dependencies({
      resolveRequestExecutability: (request) => ({
        executable: request.engineId !== "seedance-2-5",
        reason: "available",
      }),
      priceGeneration: async (request, tier) => ({
        priceCents: prices[request.engineId],
        currency: "USD",
        membershipTier: tier,
        pricingSnapshot: {
          totalCents:
            request.engineId === "minimax-h3" ? 0 : prices[request.engineId],
          currency: "USD",
          membershipTier: tier,
        },
      }),
    }),
  );
  assert.equal(result.baseline, null);
  assert.ok(
    result.options.every(
      (option) => option.modelId !== "minimax-h3" && !option.savings,
    ),
  );
  assert.ok(
    result.unavailable.some((option) => option.modelId === "seedance-2-5"),
  );
});

test("a different resolution on the same model compares against freshly repriced original settings", async () => {
  const result = await compareGenerationPrices(
    {
      ...input,
      baselineModelId: "wan-3",
      candidateModelIds: ["wan-3"],
      settings: { durationSec: 12, resolution: "480p", audio: true },
      baselineSettings: { durationSec: 12, resolution: "720p", audio: true },
    },
    actor,
    dependencies({
      priceGeneration: async (request, tier) => {
        const amount = request.settings.resolution === "720p" ? 800 : 450;
        return {
          priceCents: amount,
          currency: "USD",
          membershipTier: tier,
          pricingSnapshot: {
            totalCents: amount,
            currency: "USD",
            membershipTier: tier,
          },
        };
      },
    }),
  );
  assert.equal(result.options.length, 1);
  assert.equal(result.options[0].price.amountCents, 450);
  assert.equal(result.baseline?.price.amountCents, 800);
  assert.equal(result.baseline?.settings.resolution, "720p");
  assert.equal(result.options[0].savings?.amountCents, 350);
  assert.equal(result.options[0].savings?.configurationDiffers, true);
});

test("shortlisting keeps three distinct prices even when the baseline is cheapest and variants share a price", async () => {
  const amounts = [10, 20, 20, 100, 200];
  const result = await compareGenerationPrices(
    { ...input, baselineModelId: ids[0] },
    actor,
    dependencies({
      priceGeneration: async (request, tier) => {
        const amount = amounts[ids.indexOf(request.engineId)];
        return {
          priceCents: amount,
          currency: "USD",
          membershipTier: tier,
          pricingSnapshot: {
            totalCents: amount,
            currency: "USD",
            membershipTier: tier,
          },
        };
      },
    }),
  );
  assert.equal(result.options.length, 3);
  assert.equal(
    new Set(result.options.map((option) => option.price.amountCents)).size,
    3,
  );
});

test("a baseline sharing the cheapest price occupies one option and leaves room for two different prices", async () => {
  const amounts = [10, 10, 20, 100, 200];
  const result = await compareGenerationPrices(
    { ...input, baselineModelId: ids[1] },
    actor,
    dependencies({
      priceGeneration: async (request, tier) => {
        const amount = amounts[ids.indexOf(request.engineId)];
        return {
          priceCents: amount,
          currency: "USD",
          membershipTier: tier,
          pricingSnapshot: {
            totalCents: amount,
            currency: "USD",
            membershipTier: tier,
          },
        };
      },
    }),
  );
  assert.equal(result.options.length, 3);
  assert.equal(
    new Set(result.options.map((option) => option.price.amountCents)).size,
    3,
  );
  assert.ok(result.options.some((option) => option.modelId === ids[1]));
});

test("source-derived video comparison reports canonical fractional output timing, never the rounded request", async () => {
  const result = await compareGenerationPrices(
    {
      surface: "video",
      mode: "v2v",
      prompt: "Keep the supplied action",
      settings: { durationSec: 4, resolution: "720p", audio: true },
      references: [{ kind: "asset", assetId: "source", role: "source" }],
      candidateModelIds: ["gemini-omni-flash"],
    },
    actor,
    dependencies({
      listPublicEngines: async () => [candidate("gemini-omni-flash")],
      resolveGenerationReferences: async () => [
        {
          assetId: "source",
          role: "source",
          mediaKind: "video",
          storageUrl: "https://owned.example/source.mp4",
          mimeType: "video/mp4",
          width: 1920,
          height: 1080,
          durationSec: 3.25,
        },
      ],
      priceGeneration: async (_request, tier) => ({
        priceCents: 48,
        currency: "USD",
        membershipTier: tier,
        pricingSnapshot: {
          totalCents: 48,
          currency: "USD",
          membershipTier: tier,
          meta: { output_duration_sec: 3.25 },
        },
      }),
    }),
  );
  assert.equal(result.options[0].settings.durationSec, 4);
  assert.equal(result.options[0].outputDurationSec, 3.25);
});

test("different currencies cannot displace the cheapest comparable alternative or produce cross-currency savings", async () => {
  const result = await compareGenerationPrices(
    { ...input, baselineModelId: "seedance-2-5" },
    actor,
    dependencies({
      priceGeneration: async (request, tier) => {
        const amount = prices[request.engineId],
          currency = request.engineId === "minimax-h3-max" ? "EUR" : "USD";
        return {
          priceCents: amount,
          currency,
          membershipTier: tier,
          pricingSnapshot: {
            totalCents: amount,
            currency,
            membershipTier: tier,
          },
        };
      },
    }),
  );
  assert.equal(result.comparisonCurrency, "USD");
  assert.ok(result.options.every((option) => option.price.currency === "USD"));
  assert.equal(result.options[0].modelId, "minimax-h3");
  assert.ok(
    result.excludedCurrencies?.some(
      (option) =>
        option.modelId === "minimax-h3-max" && option.currency === "EUR",
    ),
  );
});


test('Edit comparison and Studio reply expose inherited source facts instead of ignored requested framing', async () => {
  const sourceVideoOutput = { durationSec: 4.25, width: 1280, height: 720, billedDurationSec: 5,
    pricingAspectRatio: '16:9', outputDuration: 'source', outputAspectRatio: 'source' };
  const request = { ...input, mode: 'v2v' as const, candidateModelIds: ['seedance-2-5'],
    settings: { durationSec: 9, aspectRatio: '9:16', resolution: '480p', audio: false },
    references: [{ kind: 'asset' as const, assetId: 'ma_' + 'a'.repeat(32), role: 'source' as const }] };
  const result = await compareGenerationPrices(request, actor, dependencies({
    listPublicEngines: async () => [candidate('seedance-2-5')],
    resolveGenerationReferences: async () => [{ role: 'source', mediaKind: 'video', assetId: request.references[0].assetId,
      storageUrl: 'https://owned.example/source.mp4', mimeType: 'video/mp4', sizeBytes: 1000, width: 1280, height: 720, durationSec: 4.25 }],
    priceGeneration: async (_request, tier) => ({ priceCents: 84, currency: 'USD', membershipTier: tier,
      pricingSnapshot: { totalCents: 84, currency: 'USD', membershipTier: tier, meta: { output_duration_sec: 4.25, seedanceEditSource: sourceVideoOutput } } }),
  }));
  assert.equal(result.options[0].outputDurationSec, 4.25);
  assert.deepEqual((result.options[0] as any).sourceVideoOutput, sourceVideoOutput);
  assert.equal(result.options[0].settings.durationSec, 9);
  assert.equal(result.options[0].settings.aspectRatio, '9:16');
  result.estimatedAt = '2026-10-25T19:16:27.097Z';
  const reply = studioCurrentComparisonReply({ action: 'pricing.compare', ...request,
    settings: Object.entries(request.settings).map(([name, value]) => ({ name, value })), outputCount: 1,
    baselineModelId: null, baselineSettings: null } as never, { ok: true, action: 'pricing.compare', data: result }, 0, 'fr');
  assert.equal(result.estimatedAt, '2026-10-25T19:16:27.097Z', 'The estimate keeps its original timestamp for audit.');
  assert.doesNotMatch(reply.reply!, /\d{4}-\d{2}-\d{2}T\d{2}:/);
  assert.match(reply.reply!, /Prix estimé par clip/);
  assert.match(reply.reply!, /Devis à confirmer avant création\./);
  const optionLine = reply.reply!.split('\n').find(line => line.startsWith('- '));
  assert.ok(optionLine);
  assert.ok(optionLine.includes(result.options[0].price.formattedAmount));
  assert.match(optionLine, /4,25s.*Format source.*Tarif 5s/);
  assert.doesNotMatch(optionLine, /9:16|\b9s\b/);
});

test('negative comparison evidence changes when a live prompt limit changes',async()=>{
  const {generationComparisonCatalogFingerprint}=await import('../frontend/src/server/agent-api/generation-price-comparison');
  const base=candidate('seedance-2-5'),small={...base,engine:{...base.engine,inputLimits:{...base.engine.inputLimits,promptMaxChars:10}}},large={...base,engine:{...base.engine,inputLimits:{...base.engine.inputLimits,promptMaxChars:1000}}};
  const scenario={...input,prompt:'A scene longer than ten chars',candidateModelIds:['seedance-2-5']};
  await assert.rejects(compareGenerationPrices(scenario,actor,dependencies({listPublicEngines:async()=>[small]})),(error:any)=>error.nextAction?.constraintMismatch===true);
  assert.equal((await compareGenerationPrices(scenario,actor,dependencies({listPublicEngines:async()=>[large]}))).options.length,1);
  assert.notEqual(generationComparisonCatalogFingerprint(scenario,[small]),generationComparisonCatalogFingerprint(scenario,[large]));
});

test('an incompatible original baseline is unavailable without losing compatible Edit quotes',async()=>{
 const priced:string[]=[];
 const result=await compareGenerationPrices({surface:'video',mode:'v2v',operation:'kling-edit',prompt:'Relight clip',settings:{},
  references:[{kind:'asset',assetId:'clip',role:'source'}],candidateModelIds:['kling-o3-standard'],baselineModelId:'wan-3',
  baselineSettings:{durationSec:5,resolution:'720p',aspectRatio:'16:9'}},actor,dependencies({
  listPublicEngines:async()=>['kling-o3-standard','wan-3'].map(candidate),
  resolveGenerationReferences:async()=>[{assetId:'clip',role:'source',mediaKind:'video',storageUrl:'https://example.com/clip.mp4',mimeType:'video/mp4',originalName:'clip.mp4',width:1280,height:720,durationSec:5,sizeBytes:1000}],
  priceGeneration:async(request,tier)=>{priced.push(request.engineId);assert.equal(request.operation,'kling-edit');return {priceCents:123,currency:'USD',membershipTier:tier,pricingSnapshot:{totalCents:123,currency:'USD',membershipTier:tier}};},
 }));
 assert.deepEqual(priced,['kling-o3-standard']);
 assert.deepEqual(result.options.map(option=>[option.modelId,option.operation]),[['kling-o3-standard','kling-edit']]);
 assert.equal(result.baseline,null);
 assert.ok(result.unavailable.some(item=>item.modelId==='wan-3'&&item.baseline===true&&item.code==='PARAMETER_INVALID'));
});

test('Studio recommends compatible edit models for the actual clip and keeps an explicit price objective', async()=>{
  const {studioEditComparisonPolicy}=await import('../frontend/src/server/studio/conversation-video-edit-preference');
  const source={assetId:'ma_'+'a'.repeat(32),mediaKind:'video' as const,role:'source' as const,width:1080,height:1920,durationSec:4.132,
    storageUrl:'https://cdn.maxvideoai.com/source.mov',mimeType:'video/quicktime',sizeBytes:100000};
  const refs=[{kind:'asset' as const,role:'source' as const,assetId:source.assetId}];
  const amounts:Record<string,number>={'gemini-omni-flash':36,'wan-3':72,'wan-3-prime':109,'luma-ray-3-2':118,'kling-o3-pro':130,'kling-o3-standard':115};
  const priced=dependencies({
    listPublicEngines:async()=>Object.keys(amounts).map(candidate),resolveGenerationReferences:async()=>[source],
    priceGeneration:async(request,tier)=>({priceCents:amounts[request.engineId],currency:'USD',membershipTier:tier,pricingSnapshot:{totalCents:amounts[request.engineId],currency:'USD',membershipTier:tier}}),
  });
  const compare=(message:string,settings:Record<string,number|string>={},candidateModelIds?:string[])=>compareGenerationPrices({
    surface:'video',mode:'v2v',prompt:'Make the hair glow.',settings,references:refs,candidateModelIds,studioEdit:studioEditComparisonPolicy(message)},actor,priced);
  const ordinary=await compare('J’aimerais que mes cheveux prennent feu dans la vidéo');
  assert.deepEqual(ordinary.options.map(option=>option.modelId),['wan-3','wan-3-prime','kling-o3-pro'],JSON.stringify(ordinary.unavailable));
  const kling = ordinary.options[2];
  assert.equal(kling.operation, 'kling-edit');
  assert.equal(kling.settings.resolution, '1080p');
  assert.deepEqual(kling.references, refs);
  const hd = await compare('Retouche en 720p', {resolution:'720p'});
  assert.deepEqual(hd.options.map(option=>option.modelId), ['wan-3','wan-3-prime','kling-o3-standard']);
  assert.equal(hd.options[2].operation, 'kling-edit');
  const luma = await compare('Utilise Luma pour retoucher ma vidéo', {}, ['luma-ray-3-2']);
  assert.deepEqual(luma.options.map(option=>option.modelId), ['luma-ray-3-2']);
  const tooLong = await compareGenerationPrices({
    surface:'video', mode:'v2v', prompt:'Edit this clip', settings:{}, references:refs,
    studioEdit:studioEditComparisonPolicy('Edit this clip'),
  }, actor, {...priced, resolveGenerationReferences:async()=>[{...source, durationSec:16}]});
  assert.ok(tooLong.unavailable.some(row=>row.modelId==='kling-o3-pro' && row.code==='REFERENCE_INVALID'));
  assert.ok(!tooLong.options.some(row=>row.modelId==='kling-o3-pro'));
  for(const wan of ordinary.options.slice(0,2)){
    assert.equal(wan.settings.durationSec,4);assert.equal(wan.settings.aspectRatio,'9:16');
    assert.deepEqual(wan.references,refs);
  }
  assert.equal(source.durationSec,4.132);
  assert.equal((await compare('Retouche en gardant mon visage reconnaissable')).options[0].modelId,'wan-3');
  assert.equal((await compare('Le moins cher possible')).options[0].modelId,'gemini-omni-flash');
  for(const brief of ['Je ne cherche pas le moins cher, je veux garder mon visage.','I have no budget limit, keep the original framing.','Quiero mantener la cara, no busco el más barato.'])
    assert.equal((await compare(brief)).options[0].modelId,'wan-3',brief);
  const explicit=await compare('Wan 3, sortie en 5 secondes et en 16:9',{durationSec:5,aspectRatio:'16:9'},['wan-3']);
  assert.equal(explicit.options[0].settings.durationSec,5);assert.equal(explicit.options[0].settings.aspectRatio,'16:9');
  await assert.rejects(compare('Exact output required',{durationSec:4.132},['wan-3']),{code:'PARAMETER_INVALID'});
});

test('an MCP edit takes its timing from the original and a conflicting duration is never silently discarded', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-18T02:00:00Z') });
  const owner = { authMethod: 'oauth' as const, userId: 'owner', clientId: 'client', emailVerified: true };
  const source = {
    assetId: 'ma_' + 'b'.repeat(32), mediaKind: 'video' as const, role: 'source' as const,
    width: 1080, height: 1920, durationSec: 4.132, fps: 24,
    storageUrl: 'https://cdn.maxvideoai.com/private-original.mp4', mimeType: 'video/mp4', sizeBytes: 100_000,
  };
  const scenario = {
    surface: 'video' as const, mode: 'v2v' as const, prompt: 'Keep my gesture, change only the setting.',
    modelOrder: 'recommended' as const, settings: { resolution: '720p' },
    references: [{ kind: 'asset' as const, role: 'source' as const, assetId: source.assetId }],
  };
  let reads = 0;
  const deps = dependencies({
    listPublicEngines: async () => ['happywan-prime', 'happywan'].map(candidate),
    comparisonMedia: { happyWanMedia: { video: async () => source } },
    resolveGenerationReferences: async () => [source],
    priceGeneration: async (request, tier) => {
      reads++;
      const priceCents = request.engineId === 'happywan' ? 119 : 81;
      return { priceCents, currency: 'USD', membershipTier: tier, pricingSnapshot: {
        totalCents: priceCents, currency: 'USD', membershipTier: tier, meta: { output_duration_sec: source.durationSec },
      } };
    },
  });
  const comparison = await compareGenerationPrices(scenario, owner, deps);
  assert.deepEqual(comparison.options.map(row => row.modelId), ['happywan', 'happywan-prime']);
  assert.ok(comparison.options.every(row => row.outputDurationSec === source.durationSec && row.settings.durationSec === undefined));
  const priced = reads;
  await assert.rejects(compareGenerationPrices({
    ...scenario, settings: { ...scenario.settings, durationSec: 5 }, candidateModelIds: ['happywan'],
  }, owner, deps), error => {
    assert.ok(error instanceof Error);
    assert.match(error.message, /source video.*durationSec.*different length/i);
    assert.doesNotMatch(JSON.stringify(error), /private-original|Keep my gesture/);
    return true;
  });
  for (const aspectRatio of ['9:16', '16:9']) {
    await assert.rejects(compareGenerationPrices({
      ...scenario, settings: { ...scenario.settings, aspectRatio }, candidateModelIds: ['happywan'],
    }, owner, deps), error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /source video.*aspectRatio.*refram/i);
      assert.doesNotMatch(JSON.stringify(error), /private-original|Keep my gesture/);
      return true;
    });
  }
  assert.equal(reads, priced);
});

test('Studio compares both HappyWan variants first for a compatible edit with exact inherited timing', async () => {
  const { studioEditComparisonPolicy } = await import('../frontend/src/server/studio/conversation-video-edit-preference');
  const durationSec = 4.132;
  const source = {
    assetId: 'ma_' + 'a'.repeat(32), mediaKind: 'video' as const, role: 'source' as const,
    width: 1080, height: 1920, durationSec, fps: 24,
    storageUrl: 'https://cdn.maxvideoai.com/source.mp4', mimeType: 'video/mp4', sizeBytes: 100_000,
  };
  const references = [{ kind: 'asset' as const, role: 'source' as const, assetId: source.assetId }];
  const amounts: Record<string, number> = { 'wan-3': 72, 'happywan-prime': 142, happywan: 133 };
  const result = await compareGenerationPrices({
    surface: 'video', mode: 'v2v', prompt: 'Shift the light on the same actor.',
    settings: { resolution: '720p' }, references,
    studioEdit: studioEditComparisonPolicy('Which model would you recommend?'),
  }, actor, dependencies({
    listPublicEngines: async () => Object.keys(amounts).map(candidate),
    comparisonMedia: { happyWanMedia: { video: async () => source } },
    resolveGenerationReferences: async () => [source],
    priceGeneration: async (request, tier) => {
      const priceCents = amounts[request.engineId];
      const isInherited = request.engineId === 'happywan' || request.engineId === 'happywan-prime';
      return { priceCents, currency: 'USD', membershipTier: tier, pricingSnapshot: {
        totalCents: priceCents, currency: 'USD', membershipTier: tier,
        ...(isInherited ? { meta: { output_duration_sec: durationSec } } : {}),
      } };
    },
  }));
  assert.deepEqual(result.options.map((option) => option.modelId), ['happywan', 'happywan-prime', 'wan-3']);
  for (const option of result.options.slice(0, 2)) {
    assert.equal(option.settings.durationSec, undefined);
    assert.equal(option.settings.aspectRatio, undefined);
    assert.equal(option.outputDurationSec, durationSec);
    assert.deepEqual(option.references, references);
  }
  assert.equal(result.options[2].settings.aspectRatio, '9:16');
});

test('empty original settings have the same meaning as an omitted baseline through the directory MCP tool', async () => {
  const server = new McpServer({ name: 'comparison-test', version: '1' });
  const owner = { authMethod: 'oauth' as const, userId: 'owner', clientId: 'client', emailVerified: true };
  registerCompareGenerationPricesTool(server, owner, {
    getAccountStatus: async () => { throw new Error('unexpected account read'); },
    getModelDetails: async () => { throw new Error('unexpected details read'); },
    listModels: async () => [],
    recommendModels: async () => ({ recommendations: [], nextAction: 'clarify_requirements' }),
    compareGenerationPrices: (request, principal) => compareGenerationPrices(request, principal, dependencies()),
  }, 'openai-directory');
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'comparison-replay', version: '1' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    for (const baselineSettings of [undefined, null, {}, { audio: null, durationSec: null }, { audio: false }]) {
      const result = await client.callTool({
        name: 'compare_generation_prices',
        arguments: { ...input, baselineSettings },
      });
      if (baselineSettings?.audio === false) {
        assert.equal(result.isError, true);
        assert.equal((result.structuredContent as any)?.error.code, 'PARAMETER_INVALID');
      } else {
        assert.ok(!result.isError, JSON.stringify(baselineSettings));
        assert.equal((result.structuredContent as any)?.options.length, 3);
      }
    }
    const named = await client.callTool({
      name: 'compare_generation_prices',
      arguments: { ...input, baselineModelId: 'wan-3', baselineSettings: { durationSec: 6 } },
    });
    assert.ok(!named.isError);
    assert.equal((named.structuredContent as any)?.baseline?.settings.durationSec, 6);
  } finally {
    await client.close();
    await server.close();
  }
});

test('a mix of invalid input and failed pricing never attributes every candidate to the tariff lookup', async () => {
  await assert.rejects(compareGenerationPrices({
    ...input, settings: { durationSec: 12, audio: false }, candidateModelIds: ['minimax-h3', 'wan-3'],
  }, actor, dependencies({ priceGeneration: async () => { throw new Error('fixture'); } })), (error: any) => {
    assert.equal(error.nextAction.constraintMismatch, false);
    assert.equal(error.nextAction.priceLookupRejected, undefined);
    return true;
  });
});

test('four owned images can guide one clip together but cannot all be its first frame', async () => {
  const imageIds = ['photo-a', 'photo-b', 'photo-c', 'photo-d'];
  const models = ['wan-3', 'seedance-2-5'];
  const deps = dependencies({
    listPublicEngines: async () => models.map(candidate),
    resolveGenerationReferences: async request => request.references.map(ref => {
      assert.equal(ref.kind, 'asset');
      const assetId = (ref as {assetId: string}).assetId;
      return { assetId, role: ref.role, mediaKind: 'image', storageUrl: 'https://fixture.invalid/' + assetId,
        width: 1920, height: 1080, mimeType: 'image/png', sizeBytes: 250000 };
    }),
  });
  for (const mode of ['i2v', 'ref2v'] as const) {
    const role = mode === 'i2v' ? 'first_frame' : 'reference';
    const result = compareGenerationPrices({
      ...input, mode, candidateModelIds: models, settings: {durationSec: 6, resolution: '1080p'},
      references: imageIds.map(assetId => ({ kind: 'asset', assetId, role })),
    }, actor, deps);
    if (mode === 'i2v') {
      await assert.rejects(result, (error: any) => {
        assert.deepEqual(error.nextAction?.validationFailures.map((item: {field: string}) => item.field), ['references', 'references']);
        return true;
      });
    } else {
      assert.deepEqual((await result).options.map(option => option.modelId), models);
    }
  }
});

test('plugin compares a set of owned photos as guides for one shot and preserves explicitly pinned frames', async t => {
  const models = ['wan-3-prime', 'seedance-2-5'];
  const ids = ['photo-d', 'photo-b', 'photo-c', 'photo-a'];
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  let reads = 0;
  const deps = dependencies({
    listPublicEngines: async () => models.map(candidate),
    resolveGenerationReferences: async request => {
      reads++;
      return request.references.map(ref => {
        assert.ok(ref.kind === 'asset');
        return {assetId:ref.assetId, role:ref.role, slot:ref.slot, mediaKind:'image',
          storageUrl:'https://fixture.invalid/' + ref.assetId, width:1920, height:1080, mimeType:'image/png', sizeBytes:250000};
      });
    },
  });
  const server = new McpServer({name:'image-intent',version:'1'});
  registerCompareGenerationPricesTool(server, owner, {
    getAccountStatus: async () => { throw new Error('unexpected wallet read'); },
    getModelDetails: async () => { throw new Error('unexpected details read'); },
    listModels: async () => [],
    recommendModels: async () => ({recommendations:[],nextAction:'clarify_requirements'}),
    compareGenerationPrices: (request,principal) => compareGenerationPrices(request,principal,deps),
  }, 'openai-directory');
  const [a,b] = InMemoryTransport.createLinkedPair();
  const client = new Client({name:'replay',version:'1'});
  await server.connect(b);
  await client.connect(a);
  t.after(async () => { await client.close(); await server.close(); });
  const compare = async (roles: ('reference'|'first_frame'|'last_frame')[], candidateModelIds=models, slot?: number) => {
    const result = await client.callTool({name:'compare_generation_prices', arguments:{
      ...input, mode:'i2v', settings:{durationSec:6,resolution:'1080p'}, candidateModelIds,
      references:roles.map((role,i)=>({kind:'asset',assetId:ids[i],role,...(slot === undefined ? {} : {slot})})),
    }});
    assert.ok(!result.isError, JSON.stringify(result.structuredContent));
    return result.structuredContent as GenerationPriceComparison;
  };
  for (const roles of [['reference'], ['reference','reference'], Array(4).fill('first_frame')] as const) {
    const result = await compare([...roles]);
    assert.ok(result.options.length > 0);
    for (const option of result.options) {
      assert.equal(option.mode,'ref2v');
      assert.equal(option.referenceCount,roles.length);
      assert.ok(option.references.every(ref => ref.role === 'reference'));
      if (option.modelId === 'wan-3-prime') assert.deepEqual(option.references.map(ref=>ref.kind==='asset'&&ref.assetId),ids.slice(0,roles.length));
    }
  }
  for (const roles of [['first_frame'], ['first_frame','last_frame']] as const) {
    const result = await compare([...roles],['seedance-2-5']);
    assert.equal(result.options[0].mode,'i2v');
    assert.deepEqual(result.options[0].references.map(ref=>ref.role),roles);
  }
  const legacyFrame = await compare(['first_frame', 'last_frame'], ['seedance-2-5'], 0);
  assert.deepEqual(legacyFrame.options[0].references, [
    {kind:'asset', assetId:ids[0], role:'first_frame'},
    {kind:'asset', assetId:ids[1], role:'last_frame'},
  ]);
  const numbered = await client.callTool({name:'compare_generation_prices', arguments:{
    ...input, mode:'i2v', settings:{durationSec:6,resolution:'1080p'}, candidateModelIds:['seedance-2-5'],
    references:[{kind:'asset',assetId:ids[0],role:'first_frame',slot:0},{kind:'asset',assetId:ids[1],role:'last_frame',slot:1}],
  }});
  assert.ok(!numbered.isError, JSON.stringify(numbered.structuredContent));
  const selected = (numbered.structuredContent as GenerationPriceComparison).options[0];
  assert.deepEqual(selected.references, legacyFrame.options[0].references);
  assert.deepEqual(selected.price, legacyFrame.options[0].price);
  assert.equal(reads,7,'each selection resolves its private assets only once');
  const sixteenGuides = { ...input, mode:'i2v', settings:{durationSec:6,resolution:'1080p'},
    references:Array.from({length:16}, (_,i)=>({kind:'asset',assetId:'image-'+i,role:'first_frame'})) };
  const accepted = await client.callTool({name:'compare_generation_prices', arguments:{...sixteenGuides,candidateModelIds:['seedance-2-5']}});
  assert.ok(!accepted.isError);
  assert.equal((accepted.structuredContent as GenerationPriceComparison).options[0].referenceCount,16);
  const overCapacity = await client.callTool({name:'compare_generation_prices', arguments:{...sixteenGuides,candidateModelIds:['wan-3-prime']}});
  assert.equal(overCapacity.isError,true,'must keep the entire set and the named model');
  assert.equal((overCapacity.structuredContent as any).error.nextAction.mode,'ref2v');
});

test('a comparison without a required starting image tells the host how to resume the same request', async () => {
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  const models = ['kling-o3-pro', 'kling-o3-standard', 'wan-3', 'seedance-2-5'];
  let priced = 0;
  await assert.rejects(compareGenerationPrices({
    ...input, mode:'i2v', baselineModelId:models[0], candidateModelIds:models.slice(1),
    settings:{durationSec:4, resolution:'1080p', audio:false},
  }, owner, dependencies({
    listPublicEngines:async () => models.map(candidate),
    priceGeneration:async () => { priced++; throw new Error('Missing media must prevent pricing'); },
  })), (error: unknown) => {
    assert.ok(error instanceof Error);
    const failure = error as Error & {code: string; nextAction: Record<string, unknown>};
    assert.equal(failure.code, 'REFERENCE_REQUIRED');
    assert.match(failure.message, /frame image.*already imported/i);
    assert.equal(failure.nextAction.frameImageRequired, true);
    assert.equal(failure.nextAction.mode, 'i2v');
    return true;
  });
  assert.equal(priced, 0);
});

test('an open ten-second image comparison can request a frame even when shorter models reject the duration', async () => {
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  const request = {...input, mode:'i2v' as const, settings:{durationSec:10}, references:[]};
  const catalog = ['happywan', 'veo-3-1', 'seedance-2-5'];
  const deps = dependencies({
    listPublicEngines:async () => catalog.map(candidate),
    priceGeneration:async () => assert.fail('No owned image, no price comparison'),
  });
  await assert.rejects(compareGenerationPrices(request, owner, deps), (error:any) => {
    assert.ok(error.nextAction.validationFailures.some((v:any) => v.code === 'REFERENCE_REQUIRED'));
    assert.ok(error.nextAction.validationFailures.some((v:any) => v.field === 'durationSec'));
    assert.equal(error.code, 'REFERENCE_REQUIRED');
    assert.equal(error.nextAction.frameImageRequired, true);
    assert.match(error.message, /calculate_project_budget.*referenceRoles/);
    assert.match(error.message, /some models/i);
    return true;
  });
  for (const pinned of [{candidateModelIds:catalog}, {baselineModelId:'veo-3-1'}, {candidateModelIds:['veo-3-1']}]) {
    await assert.rejects(compareGenerationPrices({...request,...pinned}, owner, deps), {code:'PARAMETER_INVALID'});
  }
  await assert.rejects(compareGenerationPrices(request, actor, deps), {code:'PARAMETER_INVALID'});
});

test('a missing MiniMax H3 frame exposes the supported start-or-end choice', async () => {
  const owner = {authMethod:'oauth' as const, userId:'owner', clientId:'client', emailVerified:true};
  await assert.rejects(compareGenerationPrices({
    ...input, mode:'i2v', candidateModelIds:['minimax-h3'],
    settings:{durationSec:6, resolution:'768P'},
  }, owner, dependencies()), (error: unknown) => {
    assert.ok(error instanceof Error);
    const failure = error as Error & {code: string; nextAction: {
      models: Array<{referenceRequirement: { alternatives: Array<{ roles: string[] }> }}>;
    }};
    assert.equal(failure.code, 'REFERENCE_REQUIRED', JSON.stringify(failure.nextAction));
    assert.ok(failure.nextAction.models[0].referenceRequirement.alternatives.some(
      alternative => alternative.roles.includes('last_frame'),
    ));
    return true;
  });
});

test('directory compares a single text-to-video scenario when only original fields were populated', async t => {
  const owner = { authMethod: 'oauth' as const, userId: 'owner', clientId: 'client', emailVerified: true };
  const named = { ...input, prompt: 'A speaker walks towards the camera.', settings: null, candidateModelIds: ['happywan'] };
  const baselineSettings = { durationSec: 15, aspectRatio: '9:16', audio: true };
  for (const profile of ['openai-directory', 'direct'] as const) {
    const server = new McpServer({ name: 'single-scenario-test', version: '1' });
    const reads: PriceRequest[] = [];
    let catalogs = 0;
    const deps = dependencies({
      listPublicEngines: async () => { catalogs++; return ['happywan', 'wan-3'].map(candidate); },
      priceGeneration: verifiedPrice(request => {
        reads.push(request);
        return request.settings.resolution === '480p' ? 100 : 200;
      }),
    });
    registerCompareGenerationPricesTool(server, owner, {
      getAccountStatus: async () => { throw new Error('unexpected wallet read'); },
      getModelDetails: async () => { throw new Error('unexpected details read'); },
      listModels: async () => [],
      recommendModels: async () => ({ recommendations: [], nextAction: 'clarify_requirements' }),
      compareGenerationPrices: (request, principal) => compareGenerationPrices(request, principal, deps),
    }, profile);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'single-scenario-replay', version: '1' });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const call = (extra: Record<string, unknown>) => client.callTool({
      name: 'compare_generation_prices', arguments: { ...named, baselineSettings, ...extra },
    });
    try {
      if (profile === 'direct') {
        assert.equal((await call({})).isError, true, 'Other profiles keep explicit baseline semantics');
        continue;
      }
      for (const baselineModelId of [null, 'happywan']) {
        await t.test('one scenario with original model ' + baselineModelId, async () => {
          reads.length = 0;
          catalogs = 0;
          const result = await call({ baselineModelId, settings: baselineModelId ? { durationSec: null, audio: null } : null });
          assert.ok(!result.isError, JSON.stringify(result.structuredContent));
          const data = result.structuredContent as GenerationPriceComparison;
          assert.equal(catalogs, 1);
          assert.equal(data.quoteRequired, true);
          assert.equal(data.options.length, 1);
          assert.equal(data.options[0].modelId, 'happywan');
          assert.equal(data.options[0].savings, undefined);
          assert.equal(data.baseline?.modelId ?? null, baselineModelId);
          assert.ok(reads.length > 0);
          assert.ok(reads.every(r => r.engineId === 'happywan' && r.settings.durationSec === 15
            && r.settings.aspectRatio === '9:16' && r.settings.audio === true));
          assert.equal(new Set(reads.map(r => r.settings.resolution)).size, reads.length);
        });
      }
      await t.test('keeps explicit silence and a hard budget on the requested clip', async () => {
        reads.length = 0;
        const muted = {
          prompt: 'Une personne avance vers la caméra, sans son.',
          baselineSettings: { ...baselineSettings, audio: false },
        };
        const result = await call(muted);
        assert.ok(!result.isError, JSON.stringify(result.structuredContent));
        const data = result.structuredContent as GenerationPriceComparison;
        assert.equal(data.options.length, 1);
        assert.equal(data.options[0].settings.audio, false);
        assert.ok(reads.length > 0 && reads.every(r => r.settings.audio === false));
        const capped = await call({ ...muted, maxPriceCents: 0 });
        assert.ok(!capped.isError);
        assert.deepEqual((capped.structuredContent as GenerationPriceComparison).options, []);
      });
      await t.test('unknown model IDs give a discovery step and no substitute', async () => {
        reads.length = 0;
        const result = await call({ candidateModelIds: ['unlisted-name'], baselineSettings: null });
        assert.equal(result.isError, true);
        const error = (result.structuredContent as { error: { code: string; message: string } }).error;
        assert.equal(error.code, 'PARAMETER_INVALID');
        assert.match(error.message, /list_models.*get_model_details.*settings/);
        assert.doesNotMatch(error.message, /unlisted-name|speaker walks/);
        assert.equal(reads.length, 0);
      });
      await t.test('unsupported timing, ambiguous settings, and genuine comparisons retain their constraints', async () => {
        for (const extra of [
          { candidateModelIds: ['happywan', 'wan-3'] }, { candidateModelIds: null },
          { baselineModelId: 'wan-3' }, { baselineSettings: { durationSec: 15, audio: true } },
          { settings: { audio: false } }, { baselineSettings: { ...baselineSettings, durationSec: 60 } },
          { modelOrder: 'lowest_price' }, { mode: 'v2v' }, { surface: 'image', mode: 't2i' },
          { baselineSettings: { ...baselineSettings, resolution: '1080p' } },
        ]) assert.equal((await call(extra)).isError, true, JSON.stringify(extra));
        const changed = await call({ baselineModelId: 'happywan', settings: { ...baselineSettings, durationSec: 8 } });
        assert.ok(!changed.isError);
        const data = changed.structuredContent as GenerationPriceComparison;
        assert.equal(data.baseline?.settings.durationSec, 15);
        assert.equal(data.options[0].settings.durationSec, 8);
      });
    } finally {
      await client.close();
      await server.close();
    }
  }
});

test('directory can recheck one owned frame without dropping square composition or explicit silence', async t => {
  const owner = { authMethod: 'oauth' as const, userId: 'owner', clientId: 'client', emailVerified: true };
  const settings = { durationSec: 5, aspectRatio: '1:1', audio: false, resolution: '720p' };
  const reads: PriceRequest[] = [];
  let assets = 0;
  const deps = dependencies({
    listPublicEngines: async () => ['happywan', 'wan-3', 'veo-3-1'].map(candidate),
    priceGeneration: verifiedPrice(request => { reads.push(request); return 174; }),
    resolveGenerationReferences: async request => {
      assets++;
      return request.references.map(ref => {
        assert.ok(ref.kind === 'asset');
        assert.equal(ref.assetId, 'approved-image');
        return { assetId: ref.assetId, role: ref.role, mediaKind: 'image',
          storageUrl: 'https://fixture.invalid/frame', width: 1080, height: 1080, mimeType: 'image/png', sizeBytes: 125000 };
      });
    },
  });
  const server = new McpServer({ name: 'frame-recovery', version: '1' });
  registerCompareGenerationPricesTool(server, owner, {
    getAccountStatus: async () => assert.fail('no wallet read during a comparison'),
    getModelDetails: async () => assert.fail('no automatic details request'),
    listModels: async () => [],
    recommendModels: async () => ({ recommendations: [], nextAction: 'clarify_requirements' }),
    compareGenerationPrices: (request, principal) => compareGenerationPrices(request, principal, deps),
  }, 'openai-directory', { paidGeneration: true, referenceUploads: true });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'frame-replay', version: '1' });
  await server.connect(b);
  await client.connect(a);
  t.after(async () => { await client.close(); await server.close(); });
  const name = 'compare_generation_prices';
  const base = { surface: 'video', mode: 'i2v', prompt: 'A cyclist folds a bicycle lock.' };
  const missing = await client.callTool({ name, arguments: { ...base, settings, references: [] } });
  assert.equal(missing.isError, true);
  const error = missing.structuredContent?.error as { code: string; message: string; nextAction: Record<string, unknown> };
  assert.equal(error.code, 'REFERENCE_REQUIRED');
  assert.match(error.message, /calculate_project_budget.*get_account_status.*review_reference_rights/);
  assert.deepEqual(error.nextAction.requestedSettings, settings);
  assert.equal(error.nextAction.frameImageRequired, true);
  assert.equal(assets, 0);
  assert.equal(reads.length, 0);
  const resumed = await client.callTool({ name, arguments: {
    ...base, settings: error.nextAction.requestedSettings,
    references: [{ kind: 'asset', role: 'first_frame', assetId: 'approved-image' }],
  } });
  assert.ok(!resumed.isError, JSON.stringify(resumed.structuredContent));
  assert.equal(assets, 1);
  assert.ok(reads.length > 0);
  assert.ok(reads.every(r => r.settings.audio === false && r.settings.aspectRatio === '1:1'
    && r.settings.durationSec === 5 && r.settings.resolution === '720p'));
  const compared = resumed.structuredContent as GenerationPriceComparison;
  assert.equal(compared.quoteRequired, true);
  assert.ok(compared.options.some(row => row.modelId === 'happywan'));
  assert.ok(compared.options.every(row => row.settings.aspectRatio === '1:1' && row.settings.audio === false));
});
